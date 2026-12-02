import { createECDH, createHash } from 'node:crypto';
import webpush from 'web-push';
import type { PushSub } from '@demodogs/shared';

/**
 * Web Push for invites to a game that is closed. The server signs with a VAPID key pair; phones
 * subscribe with its public half (GET /push-key). The pair must stay the same across restarts or
 * every subscription goes dead, so it comes from the environment:
 *   VAPID_PRIVATE_KEY + VAPID_PUBLIC_KEY (base64url, as `web-push generate-vapid-keys` prints), or
 *   VAPID_SEED: any long secret; the pair is worked out from it (render.yaml has Render make one).
 * Without either the server makes a pair for this run only and says so.
 */
export interface Pusher {
  publicKey: string;
  send: (sub: PushSub, payload: string) => Promise<boolean>;
}

/** Where a browser's push service lives. Nothing else is ever sent to (no fetching any URL asked). */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
  /^web\.push\.apple\.com$/,
  /\.push\.apple\.com$/,
];

export function pushHostOk(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

const b64url = (b: Buffer) => b.toString('base64url');

/** A VAPID pair from a seed: the private key is the seed's SHA-256 (a valid P-256 scalar). */
export function keysFromSeed(seed: string): { publicKey: string; privateKey: string } {
  const priv = createHash('sha256').update(`demodogs-vapid:${seed}`).digest();
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(priv);
  return { publicKey: b64url(ecdh.getPublicKey()), privateKey: b64url(priv) };
}

export function makePusher(env: NodeJS.ProcessEnv = process.env): Pusher {
  let keys: { publicKey: string; privateKey: string };
  if (env.VAPID_PRIVATE_KEY && env.VAPID_PUBLIC_KEY) {
    keys = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
  } else if (env.VAPID_SEED) {
    keys = keysFromSeed(env.VAPID_SEED);
  } else {
    keys = webpush.generateVAPIDKeys();
    console.warn('push: no VAPID_SEED set, push keys last only until this server restarts');
  }
  const subject = env.VAPID_SUBJECT ?? 'https://slimboyfats.github.io/DemoDogs---Revisited/';
  return {
    publicKey: keys.publicKey,
    async send(sub, payload) {
      if (!pushHostOk(sub.endpoint)) return false;
      try {
        await webpush.sendNotification(sub, payload, {
          TTL: 15 * 60,
          urgency: 'high',
          vapidDetails: { subject, publicKey: keys.publicKey, privateKey: keys.privateKey },
        });
        return true;
      } catch (e) {
        console.log(`push failed: ${(e as { statusCode?: number }).statusCode ?? e}`);
        return false;
      }
    },
  };
}
