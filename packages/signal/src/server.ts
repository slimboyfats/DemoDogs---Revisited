// Ported from mudders (packages/signal).
import { serve, type ServerType } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { createNodeWebSocket } from '@hono/node-ws';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { PROTOCOL_VERSION } from '@demodogs/shared';
import { Halls, type Door } from './halls';
import { Lobby, type LobbyOptions } from './lobby';

/** Bytes waiting to go to somebody whose connection is stuck: more than that would only come too late. */
const STUCK = 200_000;

export interface SignalServer {
  server: ServerType;
  port: number;
  lobby: Lobby;
  halls: Halls;
  close: () => Promise<void>;
}

export interface AppOptions extends Partial<LobbyOptions> {
  /** The public VAPID key phones subscribe with (see push.ts). */
  pushKey?: string;
}

export function createApp(opts: AppOptions = {}) {
  const app = new Hono();
  const lobby = new Lobby(opts);
  const halls = new Halls(opts.now);
  const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });

  app.use('*', cors());
  // the key a phone subscribes to push with (empty: this server sends no pushes)
  app.get('/push-key', (c) => c.json({ key: opts.pushKey ?? '' }));
  app.get('/health', (c) => c.json({ ok: true, protocolVersion: PROTOCOL_VERSION }));
  // §6.4: which path links ended up on, so the TURN decision is data-driven
  app.get('/stats', (c) =>
    c.json({
      rooms: lobby.roomCount,
      publicRooms: lobby.publicRooms().length,
      paths: lobby.stats(),
      relay: lobby.relayStats(),
      halls: halls.stats,
      friendsOnline: lobby.friends.online,
      pushes: lobby.friends.pushes,
      uptimeS: Math.round(process.uptime()),
    }),
  );

  app.get(
    '/ws',
    upgradeWebSocket((c) => {
      // behind Render's proxy the client address is in x-forwarded-for
      const fwd = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
      let addr = fwd ?? '?';
      if (!fwd) {
        try {
          addr = getConnInfo(c).remote.address ?? '?';
        } catch {
          // not available in every runtime
        }
      }
      let handle: ReturnType<Lobby['connect']> | null = null;
      return {
        onOpen(_event, ws) {
          handle = lobby.connect(
            (msg) => {
              if (ws.readyState === 1) ws.send(JSON.stringify(msg));
            },
            () => ws.close(),
            addr,
          );
        },
        onMessage(event) {
          handle?.message(String(event.data));
        },
        onClose() {
          handle?.close();
          handle = null;
        },
      };
    }),
  );

  // where V3 meets (packages/v3)
  app.get(
    '/hall',
    upgradeWebSocket(() => {
      let door: Door | null = null;
      return {
        onOpen(_event, ws) {
          const raw = ws.raw as { readonly bufferedAmount: number } | undefined;
          door = halls.connect(
            (text) => {
              if (ws.readyState === 1 && (raw?.bufferedAmount ?? 0) < STUCK) ws.send(text);
            },
            () => ws.close(),
          );
        },
        onMessage(event) {
          door?.message(String(event.data));
        },
        onClose() {
          door?.close();
          door = null;
        },
      };
    }),
  );

  return { app, injectWebSocket, lobby, halls };
}

export function startServer(port: number, opts: AppOptions = {}): Promise<SignalServer> {
  const { app, injectWebSocket, lobby, halls } = createApp(opts);
  const sweep = setInterval(() => {
    lobby.sweep();
    halls.sweep();
  }, 5_000);
  sweep.unref();
  return new Promise((resolve) => {
    const server = serve({ fetch: app.fetch, port }, (info) => {
      resolve({
        server,
        port: info.port,
        lobby,
        halls,
        close: () =>
          new Promise<void>((done, fail) => {
            clearInterval(sweep);
            server.close((err) => (err ? fail(err) : done()));
          }),
      });
    });
    injectWebSocket(server);
  });
}
