import { PushSubSchema, type PushSub } from '@demodogs/shared';

/**
 * Notifications from outside the page: a phone told of an invite while the game sits behind
 * another app (the page shows it through its service worker), and, with Web Push, while it is
 * closed (the lobby server wakes the service worker, public/sw.js). On an iPhone that needs the
 * game added to the home screen first; elsewhere a browser that can do it asks once.
 */
export type NotifyState = 'on' | 'off' | 'denied' | 'unsupported';

const supported = () =>
  typeof Notification !== 'undefined' && 'serviceWorker' in navigator && isSecureContext;

export function notifyState(push: PushSub | null): NotifyState {
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && push ? 'on' : 'off';
}

let reg: Promise<ServiceWorkerRegistration | null> | null = null;

/** The service worker that shows notifications (registered once, only once it is wanted). */
export function worker(): Promise<ServiceWorkerRegistration | null> {
  if (!supported()) return Promise.resolve(null);
  reg ??= navigator.serviceWorker.register('./sw.js').then(
    () => navigator.serviceWorker.ready,
    () => null,
  );
  return reg;
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(
    b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4),
  );
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/**
 * Ask to be told of invites. Resolves with this phone's push subscription (null where the server
 * or the browser has no push: then invites still show while the game is open in the background).
 */
export async function turnOn(baseUrl: string): Promise<{ ok: boolean; push: PushSub | null }> {
  if (!supported()) return { ok: false, push: null };
  const p = await Notification.requestPermission();
  if (p !== 'granted') return { ok: false, push: null };
  const r = await worker();
  if (!r || !('pushManager' in r)) return { ok: true, push: null };
  try {
    const res = await fetch(`${baseUrl}/push-key`);
    const { key } = (await res.json()) as { key?: string };
    if (!key) return { ok: true, push: null };
    const old = await r.pushManager.getSubscription();
    // a server with a new key: the old subscription is no good
    if (old) await old.unsubscribe();
    const sub = await r.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(key),
    });
    const parsed = PushSubSchema.safeParse(sub.toJSON());
    return { ok: true, push: parsed.success ? parsed.data : null };
  } catch {
    return { ok: true, push: null };
  }
}

export async function turnOff(): Promise<void> {
  const r = await worker();
  const sub = await r?.pushManager?.getSubscription();
  await sub?.unsubscribe();
}

/** Tell the player while the page is out of view (in view, the toast says it). */
export function tell(title: string, body: string, url: string, tag: string): void {
  if (!supported() || Notification.permission !== 'granted' || !document.hidden) return;
  void worker().then((r) =>
    r?.showNotification(title, {
      body,
      tag,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      data: { url },
    }),
  );
}
