import { createHash } from 'node:crypto';
import {
  friendCodeOf,
  type ClientMessage,
  type PushSub,
  type ServerError,
  type ServerMessage,
} from '@demodogs/shared';

/**
 * Friends and invites, kept in memory like the rooms. The server remembers nobody: a player is a
 * key on their phone (its friend code is a hash of it, so only the key's holder can be that code),
 * each phone keeps its own friend list and its friends' push subscriptions, and says so again every
 * time it connects (`me`). What the server holds is only for those online now, plus friend requests
 * and invites waiting for someone to come online, and those are lost on a restart; a phone asks
 * again on its next connect, so a request is never lost for good.
 */
export interface FriendsOptions {
  now: () => number;
  /** Wake a phone with a notification. Resolves false when the subscription is dead or push is off. */
  push: ((sub: PushSub, payload: string) => Promise<boolean>) | null;
  /** Is this room waiting for drivers (exists, not started)? */
  roomOpen: (code: string) => boolean;
  /** Friend requests or invites one player may send a minute. */
  sendsPerMinute: number;
  /** An unanswered friend request is kept this long. */
  askMs: number;
  /** An invite to someone offline is kept this long (a room does not wait much longer). */
  inviteMs: number;
}

export const DEFAULT_FRIENDS_OPTIONS: FriendsOptions = {
  now: () => Date.now(),
  push: null,
  roomOpen: () => true,
  sendsPerMinute: 30,
  askMs: 7 * 24 * 60 * 60_000,
  inviteMs: 15 * 60_000,
};

/** The side of a connection this needs: a way to talk to it. */
export interface FriendConn {
  send: (msg: ServerMessage) => void;
}

interface Player {
  code: string;
  name: string;
  friends: Set<string>;
  push: PushSub | null;
  room: string | null;
  conns: Set<FriendConn>;
  sends: number[];
}

interface Ask {
  name: string;
  at: number;
}

interface Held {
  from: string;
  name: string;
  room: string;
  summary: string;
  at: number;
}

/** Most requests waiting for one player, and invites held for one. */
const ASKS_MAX = 50;
const HELD_MAX = 10;

export function codeOfKey(key: string): string {
  return friendCodeOf(new Uint8Array(createHash('sha256').update(key).digest()));
}

export class Friends {
  private readonly opts: FriendsOptions;
  private readonly players = new Map<string, Player>();
  private readonly byConn = new Map<FriendConn, Player>();
  /** to → from → request. */
  private readonly asks = new Map<string, Map<string, Ask>>();
  private readonly held = new Map<string, Held[]>();
  pushes = { sent: 0, failed: 0 };

  constructor(opts: Partial<FriendsOptions> = {}) {
    this.opts = { ...DEFAULT_FRIENDS_OPTIONS, ...opts };
  }

  get online(): number {
    return this.players.size;
  }

  /** The code a connection speaks for, once it said `me`. */
  codeOf(conn: FriendConn): string | null {
    return this.byConn.get(conn)?.code ?? null;
  }

  handle(conn: FriendConn, msg: ClientMessage): void {
    if (msg.type === 'me') return this.me(conn, msg);
    const p = this.byConn.get(conn);
    if (!p) {
      if (
        msg.type === 'friendAsk' ||
        msg.type === 'friendAnswer' ||
        msg.type === 'invite' ||
        msg.type === 'inviteNo'
      )
        this.err(conn, 'notMe', 'say who you are first');
      return;
    }
    switch (msg.type) {
      case 'friendAsk':
        return this.ask(conn, p, msg.to);
      case 'friendAnswer':
        return this.answer(p, msg.to, msg.accept);
      case 'invite':
        return this.invite(conn, p, msg);
      case 'inviteNo': {
        const to = this.players.get(msg.to);
        if (to && this.mutual(p, to))
          this.tell(to, { type: 'inviteNo', from: p.code, name: p.name, room: msg.room });
        return;
      }
    }
  }

  /** A socket closed: the player goes offline once their last one has. */
  drop(conn: FriendConn): void {
    const p = this.byConn.get(conn);
    if (!p) return;
    this.byConn.delete(conn);
    p.conns.delete(conn);
    if (p.conns.size) return;
    this.players.delete(p.code);
    for (const f of this.mutuals(p)) this.tell(f, this.presence(p, false));
  }

  /** Forget old requests and invites. */
  sweep(): void {
    const now = this.opts.now();
    for (const [to, m] of this.asks) {
      for (const [from, a] of m) if (now - a.at >= this.opts.askMs) m.delete(from);
      if (!m.size) this.asks.delete(to);
    }
    for (const [to, list] of this.held) {
      const keep = list.filter((h) => now - h.at < this.opts.inviteMs);
      if (keep.length) this.held.set(to, keep);
      else this.held.delete(to);
    }
  }

  private me(conn: FriendConn, msg: Extract<ClientMessage, { type: 'me' }>): void {
    const code = codeOfKey(msg.key);
    const was = this.byConn.get(conn);
    if (was && was.code !== code) this.drop(conn);
    let p = this.players.get(code);
    const fresh = !p;
    const before = p ? new Set(this.mutuals(p).map((f) => f.code)) : new Set<string>();
    const room = msg.room && this.opts.roomOpen(msg.room) ? msg.room : null;
    if (!p) {
      p = {
        code,
        name: msg.name,
        friends: new Set(),
        push: null,
        room: null,
        conns: new Set(),
        sends: [],
      };
      this.players.set(code, p);
    }
    const changed =
      p.name !== msg.name || p.room !== room || JSON.stringify(p.push) !== JSON.stringify(msg.push);
    p.name = msg.name;
    p.friends = new Set(msg.friends.filter((f) => f !== code));
    p.push = msg.push;
    p.room = room;
    const newConn = !p.conns.has(conn);
    if (newConn) {
      p.conns.add(conn);
      this.byConn.set(conn, p);
      conn.send({ type: 'you', code });
    }
    const now = this.mutuals(p);
    for (const f of now) {
      // a new socket hears of every friend online; the friend hears of this one when it is news
      if (fresh || !before.has(f.code) || changed) this.tell(f, this.presence(p, true));
      if (newConn || !before.has(f.code)) conn.send(this.presence(f, true));
    }
    // friends no longer named hear this player go quiet
    for (const c of before) {
      if (p.friends.has(c)) continue;
      const f = this.players.get(c);
      if (f) this.tell(f, this.presence(p, false));
    }
    // what waited for this player
    for (const [from, a] of this.asks.get(code) ?? []) {
      conn.send({ type: 'friendAsked', from, name: a.name });
    }
    const held = this.held.get(code);
    if (held) {
      const t = this.opts.now();
      for (const h of held) {
        if (!p.friends.has(h.from) || !this.opts.roomOpen(h.room)) continue;
        conn.send({
          type: 'invited',
          from: h.from,
          name: h.name,
          room: h.room,
          summary: h.summary,
          ago: Math.max(0, Math.round(t - h.at)),
        });
      }
      this.held.delete(code);
    }
  }

  private ask(conn: FriendConn, p: Player, to: string): void {
    if (to === p.code) return this.err(conn, 'bad', 'that is your own code');
    if (!this.allow(p)) return this.err(conn, 'rateLimited', 'slow down');
    let m = this.asks.get(to);
    if (!m) this.asks.set(to, (m = new Map()));
    if (!m.has(p.code) && m.size >= ASKS_MAX) return;
    m.set(p.code, { name: p.name, at: this.opts.now() });
    const t = this.players.get(to);
    if (t) this.tell(t, { type: 'friendAsked', from: p.code, name: p.name });
  }

  private answer(p: Player, to: string, accept: boolean): void {
    this.asks.get(p.code)?.delete(to);
    const t = this.players.get(to);
    if (!t) return;
    this.tell(t, { type: 'friendAnswered', from: p.code, name: p.name, accept });
  }

  private invite(
    conn: FriendConn,
    p: Player,
    msg: Extract<ClientMessage, { type: 'invite' }>,
  ): void {
    if (!this.allow(p)) return this.err(conn, 'rateLimited', 'slow down');
    if (!this.opts.roomOpen(msg.room)) return this.err(conn, 'notFound', 'that room is not open');
    const t = this.players.get(msg.to);
    if (t) {
      if (!t.friends.has(p.code))
        return this.err(conn, 'notFriend', 'they have not added you back');
      this.tell(t, {
        type: 'invited',
        from: p.code,
        name: p.name,
        room: msg.room,
        summary: msg.summary,
        ago: 0,
      });
      return conn.send({ type: 'inviteSent', to: msg.to, how: 'live' });
    }
    // offline: keep it for when they come, and wake their phone if it gave us a way
    const list = (this.held.get(msg.to) ?? []).filter((h) => h.from !== p.code);
    list.push({
      from: p.code,
      name: p.name,
      room: msg.room,
      summary: msg.summary,
      at: this.opts.now(),
    });
    this.held.set(msg.to, list.slice(-HELD_MAX));
    const push = this.opts.push;
    if (!msg.push || !push) return conn.send({ type: 'inviteSent', to: msg.to, how: 'held' });
    const payload = JSON.stringify({
      kind: 'invite',
      from: p.name,
      room: msg.room,
      summary: msg.summary,
    });
    const to = msg.to;
    void push(msg.push, payload).then(
      (ok) => {
        if (ok) this.pushes.sent++;
        else this.pushes.failed++;
        conn.send({ type: 'inviteSent', to, how: ok ? 'push' : 'held' });
      },
      () => {
        this.pushes.failed++;
        conn.send({ type: 'inviteSent', to, how: 'held' });
      },
    );
  }

  private presence(p: Player, online: boolean): ServerMessage {
    return {
      type: 'presence',
      code: p.code,
      name: p.name,
      online,
      room: online && p.room && this.opts.roomOpen(p.room) ? p.room : null,
      push: p.push,
    };
  }

  private mutual(a: Player, b: Player): boolean {
    return a.friends.has(b.code) && b.friends.has(a.code);
  }

  private mutuals(p: Player): Player[] {
    const out: Player[] = [];
    for (const c of p.friends) {
      const f = this.players.get(c);
      if (f && f.friends.has(p.code)) out.push(f);
    }
    return out;
  }

  private tell(p: Player, msg: ServerMessage): void {
    for (const c of p.conns) c.send(msg);
  }

  private err(conn: FriendConn, code: ServerError['code'], reason: string): void {
    conn.send({ type: 'error', code, reason });
  }

  private allow(p: Player): boolean {
    const now = this.opts.now();
    p.sends = p.sends.filter((t) => now - t < 60_000);
    if (p.sends.length >= this.opts.sendsPerMinute) return false;
    p.sends.push(now);
    return true;
  }
}
