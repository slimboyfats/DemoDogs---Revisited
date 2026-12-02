import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION } from '@demodogs/shared';
import { SignalClient } from './signal';

/** A socket that answers hello with a welcome, and joinRoom / createRoom as a lobby would. */
class FakeSocket {
  static last: FakeSocket | null = null;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.last = this;
    queueMicrotask(() => {
      this.readyState = 1;
      this.onopen?.();
    });
  }
  private say(m: unknown): void {
    queueMicrotask(() => this.onmessage?.({ data: JSON.stringify(m) }));
  }
  send(raw: string): void {
    const m = JSON.parse(raw) as { type: string };
    if (m.type === 'hello')
      this.say({
        type: 'welcome',
        ok: true,
        protocolVersion: PROTOCOL_VERSION,
        id: 'peer-me-0001',
        secret: 'secret-0001-abcd',
      });
    if (m.type === 'joinRoom')
      this.say({ type: 'error', code: 'notFound', reason: 'no room with that code' });
  }
  close(): void {
    this.readyState = 3;
  }
}

afterEach(() => vi.unstubAllGlobals());

describe('SignalClient', () => {
  it('a second connect on an open socket resolves at once (join failed, then HOST)', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('fetch', () => Promise.reject(new Error('no network')));
    const s = new SignalClient('http://lobby.test');
    await s.connect();
    expect(s.status).toBe('open');
    s.send({ type: 'joinRoom', code: 'ABCDEF', rejoin: false });
    await expect(s.next('roomUpdate')).rejects.toThrow(/no room/);
    const opened = FakeSocket.last;
    const again = await Promise.race([
      s.connect().then(() => 'connected'),
      new Promise((r) => setTimeout(() => r('stuck'), 200)),
    ]);
    expect(again).toBe('connected');
    // the same socket, not a new one
    expect(FakeSocket.last).toBe(opened);
    s.close();
  });
});
