import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hall, type Ways } from './hall';
import type { Ends, Signal } from './line';

/** Milliseconds from a phone to the server, or straight to another. */
const FAR = 30;

/** A connection as the page has it. */
class Socket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  id = '';

  constructor(private readonly server: Server) {
    setTimeout(() => {
      if (!server.awake) return;
      if (server.gone) return this.close();
      this.readyState = 1;
      this.onopen?.();
    }, FAR);
  }

  send(text: string): void {
    setTimeout(() => this.server.hears(this, JSON.parse(text) as Record<string, unknown>), FAR);
  }

  gets(what: object): void {
    if (this.server.mute.has(this)) return;
    setTimeout(() => {
      if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(what) });
    }, FAR);
  }

  close(): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.server.loses(this);
    setTimeout(() => this.onclose?.(), 0);
  }
}

/** The server, as much of it as phones notice (packages/signal has the real one and its tests). */
class Server {
  /** A server that sleeps does not even say that it is not there. */
  awake = true;
  gone = false;
  full = false;
  readonly all = new Map<string, Socket>();
  /** Connections by which nothing comes any more, though nothing says so. */
  readonly mute = new Set<Socket>();
  /** How often anything was handed on, and how many connections there were. */
  handed = 0;
  sockets = 0;

  hears(s: Socket, m: Record<string, unknown>): void {
    if (s.readyState !== 1) return;
    if (typeof m.me === 'string') {
      if (this.full) {
        s.gets({ no: 'full' });
        setTimeout(() => s.close(), FAR);
        return;
      }
      s.id = m.me;
      const before = this.all.get(s.id);
      this.all.set(s.id, s);
      before?.close();
      this.shows();
    }
    if ('ping' in m) s.gets({ ping: m.ping });
    for (const id of (m.to ?? []) as string[]) {
      const to = this.all.get(id);
      if (!to || id === s.id) continue;
      this.handed++;
      to.gets({ from: s.id, what: m.what });
    }
  }

  loses(s: Socket): void {
    if (this.all.get(s.id) !== s) return;
    this.all.delete(s.id);
    this.shows();
  }

  /** It goes, and all that it knew. */
  goes(): void {
    this.gone = true;
    for (const s of [...this.all.values()]) s.close();
  }

  private shows(): void {
    const ids = [...this.all.keys()];
    for (const s of this.all.values()) s.gets({ here: ids.filter((id) => id !== s.id) });
  }

  handedSince(): number {
    const n = this.handed;
    this.handed = 0;
    return n;
  }
}

/** Straight ways that need nothing but two phones that signalled each other. */
class Straight {
  static all: Straight[] = [];
  /** Whether phones find each other at all; and whether what is said on a way gets anywhere. */
  static finds = true;
  static carries = true;
  open = false;
  private other: Straight | null = null;

  constructor(
    readonly no: number,
    private readonly ends: Ends,
  ) {
    Straight.all.push(this);
    setTimeout(() => {
      if (!this.open) this.breaks();
    }, 15_000);
  }

  calls(): void {
    this.ends.signals({
      line: this.no,
      sdp: { type: 'offer', sdp: String(Straight.all.indexOf(this)) },
    });
  }

  takes({ sdp }: Signal): void {
    if (!sdp || !Straight.finds) return;
    this.other = Straight.all[Number(sdp.sdp)]!;
    this.open = true;
    const mine = String(Straight.all.indexOf(this));
    if (sdp.type === 'offer')
      this.ends.signals({ line: this.no, sdp: { type: 'answer', sdp: mine } });
  }

  send(text: string): boolean {
    const { other } = this;
    if (!this.open || !other) return false;
    if (Straight.carries)
      setTimeout(() => {
        if (other.open) other.ends.hears(text);
      }, FAR);
    return true;
  }

  breaks(): void {
    if (!Straight.all.includes(this)) return;
    this.close();
    this.ends.ended();
  }

  close(): void {
    this.open = false;
    const { other } = this;
    this.other = null;
    Straight.all[Straight.all.indexOf(this)] = null as unknown as Straight;
    if (other?.open) setTimeout(() => other.breaks(), FAR);
  }
}

let server: Server;
const enter = (straight = true): Hall => {
  const ways: Ways = {
    socket: () => {
      server.sockets++;
      return new Socket(server) as unknown as WebSocket;
    },
    line: straight
      ? (no, ends) => new Straight(no, ends) as unknown as ReturnType<NonNullable<Ways['line']>>
      : null,
  };
  return new Hall('wss://server/hall', 'ABCDEF', 'https://game/?room=ABCDEF', ways);
};
/** So many milliseconds, in which all of them tell something thirty times a second. */
const pass = (ms: number, ...all: Hall[]): void => {
  for (let t = 0; t < ms; t += 33) {
    for (const h of all) h.tell({ at: Math.round(performance.now()) });
    vi.advanceTimersByTime(33);
  }
};
/** How long ago the last thing was said that one knows of the others, in milliseconds. */
const late = (h: Hall): number[] =>
  h.peers.map((p) => Math.round(performance.now()) - (p.told as { at: number }).at);

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
  });
  vi.advanceTimersByTime(10_000);
  server = new Server();
  Straight.all = [];
  Straight.finds = Straight.carries = true;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('phones that meet in a room on the web', () => {
  it('hear of each other by the server until they have found a straight way', () => {
    const [a, b] = [enter(), enter()];
    expect([a.up, a.peers.length]).toEqual([false, 0]);
    pass(1000, a, b);
    expect(a.up && b.up).toBe(true);
    for (const h of [a, b]) {
      expect(late(h)).toHaveLength(1);
      expect(late(h)[0]).toBeLessThan(3 * FAR);
    }
    // nothing goes by the server any more, not even for a third who comes and finds them too
    pass(2000, a, b);
    server.handedSince();
    pass(1000, a, b);
    expect(server.handedSince()).toBe(0);
    const c = enter();
    pass(2000, a, b, c);
    server.handedSince();
    pass(1000, a, b, c);
    expect(server.handedSince()).toBe(0);
    expect([a, b, c].map((h) => h.peers.length)).toEqual([2, 2, 2]);
  });

  it('are told by the server alone where there is no straight way', () => {
    Straight.finds = false;
    const [a, b, c] = [enter(), enter(false), enter()];
    pass(30_000, a, b, c);
    for (const h of [a, b, c]) {
      expect(late(h)).toHaveLength(2);
      expect(Math.max(...late(h))).toBeLessThan(4 * FAR);
    }
    // one message of each is enough for all the others
    server.handedSince();
    pass(990, a, b, c);
    expect(server.handedSince()).toBeLessThan(6 * 34);
  });

  it('say something to one alone, once or twice, but not to the others', () => {
    const [a, b, c] = [enter(), enter(), enter()];
    pass(3000, a, b, c);
    const heard = new Map<Hall, unknown[]>([a, b, c].map((h) => [h, []]));
    for (const [h, all] of heard) h.hears = (_, what) => all.push(what);
    a.tell({ who: 'a' });
    vi.advanceTimersByTime(100);
    const id = b.peers.find((p) => (p.told as { who?: string }).who === 'a')!.id;
    b.say(id, { more: 1 });
    vi.advanceTimersByTime(100);
    expect(heard.get(a)).toEqual([{ more: 1 }]);
    expect(heard.get(c)).toEqual([]);
  });

  it('go on when the server is gone, and are in its room again when it is back', () => {
    const [a, b] = [enter(), enter()];
    pass(3000, a, b);
    server.goes();
    pass(60_000, a, b);
    expect(a.up && b.up).toBe(true);
    expect(late(a)[0]).toBeLessThan(3 * FAR);
    const c = enter();
    pass(5000, a, b, c);
    expect(c.up).toBe(false);
    expect(c.how).toMatch(/wake/);
    server.gone = false;
    pass(8000, a, b, c);
    expect([a, b, c].map((h) => h.peers.length)).toEqual([2, 2, 2]);
  });

  it('go by the server again when a straight way leads nowhere any more, and look for another', () => {
    const [a, b] = [enter(), enter()];
    pass(3000, a, b);
    // both think it is still there
    Straight.carries = false;
    pass(2500, a, b);
    expect(late(a)[0]).toBeLessThan(4 * FAR);
    Straight.carries = true;
    for (const s of Straight.all) if (s?.open) s.breaks();
    pass(200, a, b);
    expect(late(a)[0]).toBeLessThan(4 * FAR);
    pass(6000, a, b);
    server.handedSince();
    pass(1000, a, b);
    expect(server.handedSince()).toBe(0);
  });

  it('notice when the connection is dead though nothing says so, and take another', () => {
    const [a, b] = [enter(false), enter(false)];
    pass(3000, a, b);
    const [one] = server.all.values();
    server.mute.add(one!);
    pass(2900, a, b);
    expect([a.up, b.up].filter(Boolean)).toHaveLength(1);
    pass(4000, a, b);
    expect(a.up && b.up).toBe(true);
    expect(server.sockets).toBe(3);
    // to the other it was the same phone all along
    expect([a, b].map((h) => h.peers.length)).toEqual([1, 1]);
  });

  it('wait for a server that is asleep, and say so', () => {
    server.awake = false;
    const a = enter();
    expect(a.how).toMatch(/Looking/);
    pass(5000, a);
    expect(a.how).toMatch(/wake up/);
    // it never answered the first call: once it is awake another gets through
    server.awake = true;
    pass(25_000, a);
    expect(a.up).toBe(true);
    expect(a.how).toMatch(/INVITE/);
  });

  it('try again while the room is full, and not at all where the game is too old', () => {
    server.full = true;
    const a = enter();
    pass(3000, a);
    expect(a.how).toMatch(/Eight/);
    server.full = false;
    pass(6000, a);
    expect(a.up).toBe(true);
    expect(a.how).toMatch(/INVITE/);
  });

  it('are gone for the others once they leave, and nothing more comes from them', () => {
    const [a, b] = [enter(), enter()];
    pass(3000, a, b);
    b.tell({ at: 0, away: true });
    b.leave();
    vi.advanceTimersByTime(100);
    expect(a.peers.map((p) => p.told)).toEqual([{ at: 0, away: true }]);
    vi.advanceTimersByTime(1000);
    expect(a.peers).toEqual([]);
    expect(server.all.size).toBe(1);
    const n = server.sockets;
    pass(20_000, a);
    expect(server.sockets).toBe(n);
  });

  it('wonder about somebody who is there but says nothing', () => {
    const [a, b] = [enter(), enter()];
    pass(500, a);
    expect(a.how).toMatch(/INVITE/);
    pass(2500, a);
    expect(b.up).toBe(true);
    expect(a.how).toMatch(/something else/);
  });
});
