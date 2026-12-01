import {
  MAX_FRIENDS,
  PlayerKeySchema,
  PushSubSchema,
  friendCodeOfKey,
  type ClientMessage,
  type PushSub,
} from '@demodogs/shared';
import { SignalClient, type SignalStatus } from './signal';

/**
 * Friends, kept on this phone. A player is a key made here once (never shown); their friend code
 * is worked out from it, so it is theirs alone and the same on every visit. The lobby server keeps
 * no lists: each phone says who its friends are whenever it connects, and two players who name each
 * other see each other online, and can invite each other into a room.
 */
export interface Friend {
  code: string;
  name: string;
  /** Their phone's push subscription, to wake it with an invite (null: they have none). */
  push: PushSub | null;
}

export interface FriendBook {
  key: string;
  friends: Friend[];
  /** Requests this player sent and nobody has answered: asked again on every connect. */
  sent: { code: string; at: number }[];
  /** Requests waiting for this player's answer. */
  got: { code: string; name: string; at: number }[];
  /** Codes this player said no to: their requests are turned down without asking again. */
  no: string[];
  /** This phone's own push subscription (notifications on). */
  push: PushSub | null;
}

const STORE = 'dd-friends-v1';

export function newKey(random: (bytes: Uint8Array<ArrayBuffer>) => void): string {
  const b = new Uint8Array(24);
  random(b);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function emptyBook(key: string): FriendBook {
  return { key, friends: [], sent: [], got: [], no: [], push: null };
}

/** A book out of storage, whatever state it is in (a broken one starts afresh, with a new key). */
export function parseBook(raw: string | null, key: () => string): FriendBook {
  try {
    const v = JSON.parse(raw ?? '') as Partial<FriendBook>;
    if (!PlayerKeySchema.safeParse(v.key).success) throw new Error('no key');
    const code = /^[A-Z2-9]{8}$/;
    const push = (p: unknown) => (PushSubSchema.safeParse(p).success ? (p as PushSub) : null);
    return {
      key: v.key!,
      friends: (Array.isArray(v.friends) ? v.friends : [])
        .filter((f) => f && code.test(f.code) && typeof f.name === 'string')
        .map((f) => ({ code: f.code, name: f.name.slice(0, 12), push: push(f.push) }))
        .slice(0, MAX_FRIENDS),
      sent: (Array.isArray(v.sent) ? v.sent : []).filter((s) => s && code.test(s.code)),
      got: (Array.isArray(v.got) ? v.got : []).filter((s) => s && code.test(s.code)),
      no: (Array.isArray(v.no) ? v.no : []).filter((s) => typeof s === 'string' && code.test(s)),
      push: push(v.push),
    };
  } catch {
    return emptyBook(key());
  }
}

export const isFriend = (b: FriendBook, code: string) => b.friends.some((f) => f.code === code);

/** Ask someone: they go on the list at once (the server shows them online once they add back). */
export function ask(b: FriendBook, code: string, now: number): FriendBook {
  if (code === friendCodeOfKey(b.key) || b.friends.length >= MAX_FRIENDS) return b;
  // asking someone who already asked us is saying yes
  const got = b.got.find((g) => g.code === code);
  return {
    ...b,
    friends: isFriend(b, code)
      ? b.friends
      : [...b.friends, { code, name: got?.name ?? '', push: null }],
    sent: got || b.sent.some((s) => s.code === code) ? b.sent : [...b.sent, { code, at: now }],
    got: b.got.filter((g) => g.code !== code),
    no: b.no.filter((n) => n !== code),
  };
}

/**
 * Someone asked. Returns the book and what to answer at once: yes when they are on the list already
 * (we asked them too, or a phone forgot), no when this player turned them down before, else nothing
 * (it waits for the player).
 */
export function asked(
  b: FriendBook,
  code: string,
  name: string,
  now: number,
): { book: FriendBook; answer: boolean | null } {
  if (isFriend(b, code)) {
    return { book: named(b, code, name, undefined), answer: true };
  }
  if (b.no.includes(code)) return { book: b, answer: false };
  if (b.got.some((g) => g.code === code)) return { book: b, answer: null };
  return { book: { ...b, got: [...b.got, { code, name, at: now }] }, answer: null };
}

/** This player's answer to a request. */
export function answer(b: FriendBook, code: string, yes: boolean): FriendBook {
  const g = b.got.find((x) => x.code === code);
  const got = b.got.filter((x) => x.code !== code);
  if (!yes) return { ...b, got, no: b.no.includes(code) ? b.no : [...b.no, code].slice(-200) };
  return {
    ...b,
    got,
    friends: isFriend(b, code)
      ? b.friends
      : [...b.friends, { code, name: g?.name ?? '', push: null }].slice(0, MAX_FRIENDS),
  };
}

/** The other side answered a request of ours. */
export function answered(b: FriendBook, code: string, name: string, yes: boolean): FriendBook {
  const sent = b.sent.filter((s) => s.code !== code);
  if (yes) return named({ ...b, sent }, code, name, undefined);
  return { ...b, sent, friends: b.friends.filter((f) => f.code !== code) };
}

export function unfriend(b: FriendBook, code: string): FriendBook {
  return {
    ...b,
    friends: b.friends.filter((f) => f.code !== code),
    sent: b.sent.filter((s) => s.code !== code),
  };
}

/** What a friend calls themself now, and their push subscription (undefined: unchanged). */
export function named(
  b: FriendBook,
  code: string,
  name: string,
  push: PushSub | null | undefined,
): FriendBook {
  let changed = false;
  const friends = b.friends.map((f) => {
    if (f.code !== code) return f;
    const next = { ...f, name, push: push === undefined ? f.push : push };
    changed ||= next.name !== f.name || JSON.stringify(next.push) !== JSON.stringify(f.push);
    return next;
  });
  // seen online means they have us too: no need to ask any more
  const sent = b.sent.filter((s) => s.code !== code);
  return changed || sent.length !== b.sent.length ? { ...b, friends, sent } : b;
}

/** An invite that came in. */
export interface Invite {
  from: string;
  name: string;
  room: string;
  summary: string;
}

export interface FriendsHooks {
  /** Anything on the friends screen changed. */
  changed(): void;
  asked(code: string, name: string): void;
  answered(code: string, name: string, yes: boolean): void;
  invited(inv: Invite): void;
  /** A friend said no to an invite. */
  declined(name: string): void;
  /** What happened to an invite this player sent. */
  sent(name: string, how: 'live' | 'push' | 'held'): void;
  error(reason: string): void;
}

/**
 * The friends socket: a lobby connection of its own (its own identity, so it never trips over a
 * room's), open while the game is, that says who this player is and keeps saying it.
 */
export class FriendsLink {
  book: FriendBook;
  readonly code: string;
  /** Friends online now, and the room each waits in. */
  readonly online = new Map<string, { room: string | null }>();
  private signal: SignalClient | null = null;
  private room: string | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly name: () => string,
    private readonly hooks: FriendsHooks,
  ) {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(STORE);
    } catch {
      // private mode: friends last as long as the page
    }
    this.book = parseBook(raw, () => newKey((b) => crypto.getRandomValues(b)));
    this.code = friendCodeOfKey(this.book.key);
    this.save();
  }

  get status(): SignalStatus | 'off' {
    return this.signal?.status ?? 'off';
  }

  /** Worth connecting as the game opens: there is somebody to hear from. */
  get wanted(): boolean {
    const b = this.book;
    return b.friends.length + b.sent.length + b.got.length > 0;
  }

  start(): void {
    if (this.signal) return;
    const s = new SignalClient(this.baseUrl, 'dd-signal-friends');
    this.signal = s;
    s.subscribe(() => {
      if (s.status === 'open') this.hello();
      else this.online.clear();
      // a free server asleep: keep knocking, slowly
      if (s.status === 'offline' && !this.retry)
        this.retry = setTimeout(() => {
          this.retry = null;
          s.wake();
        }, 60_000);
      this.hooks.changed();
    });
    s.on('presence', (m) => {
      if (m.online) this.online.set(m.code, { room: m.room });
      else this.online.delete(m.code);
      this.set(named(this.book, m.code, m.name, m.push));
      this.hooks.changed();
    });
    s.on('friendAsked', (m) => {
      const r = asked(this.book, m.from, m.name, Date.now());
      this.set(r.book);
      if (r.answer !== null) this.send({ type: 'friendAnswer', to: m.from, accept: r.answer });
      else this.hooks.asked(m.from, m.name);
      this.hooks.changed();
    });
    s.on('friendAnswered', (m) => {
      if (!this.book.sent.some((x) => x.code === m.from) && !isFriend(this.book, m.from)) return;
      const was = this.book.sent.some((x) => x.code === m.from);
      this.set(answered(this.book, m.from, m.name, m.accept));
      this.hello();
      if (was) this.hooks.answered(m.from, m.name, m.accept);
      this.hooks.changed();
    });
    s.on('invited', (m) => {
      if (!isFriend(this.book, m.from)) return;
      this.hooks.invited({ from: m.from, name: m.name, room: m.room, summary: m.summary });
    });
    s.on('inviteNo', (m) => this.hooks.declined(m.name));
    s.on('inviteSent', (m) => {
      const f = this.book.friends.find((x) => x.code === m.to);
      this.hooks.sent(f?.name || m.to, m.how);
    });
    s.on('error', (m) => {
      if (m.code === 'notFriend') this.hooks.error('They haven’t added you back yet.');
      else if (m.code === 'notFound') this.hooks.error('That room isn’t open any more.');
      else if (m.code === 'rateLimited') this.hooks.error('Slow down a little.');
    });
    void s.connect();
    addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') s.wake();
    });
    addEventListener('online', () => s.wake(true));
  }

  /** Back in view after a while: the socket may have died while the phone slept. */
  wake(): void {
    this.signal?.wake();
  }

  /** Who this player is, again (a new socket, a new name, a new friend, a room). */
  hello(): void {
    const s = this.signal;
    if (!s || s.status !== 'open') return;
    s.send({
      type: 'me',
      key: this.book.key,
      name: this.name(),
      friends: this.book.friends.map((f) => f.code),
      push: this.book.push,
      room: this.room,
    });
    for (const x of this.book.sent) s.send({ type: 'friendAsk', to: x.code });
  }

  /** The room this player waits in (null: none, or racing): friends see it and can join. */
  setRoom(code: string | null): void {
    if (code === this.room) return;
    this.room = code;
    this.hello();
  }

  add(code: string): string | null {
    if (code === this.code) return 'That’s your own code.';
    if (!/^[A-Z2-9]{8}$/.test(code)) return 'A friend code is 8 letters and numbers.';
    if (isFriend(this.book, code)) return 'Already on your list.';
    if (this.book.friends.length >= MAX_FRIENDS) return 'Your list is full.';
    const got = this.book.got.some((g) => g.code === code);
    this.set(ask(this.book, code, Date.now()));
    this.start();
    if (got) this.send({ type: 'friendAnswer', to: code, accept: true });
    this.hello();
    this.hooks.changed();
    return null;
  }

  reply(code: string, yes: boolean): void {
    this.set(answer(this.book, code, yes));
    this.send({ type: 'friendAnswer', to: code, accept: yes });
    if (yes) this.hello();
    this.hooks.changed();
  }

  remove(code: string): void {
    this.set(unfriend(this.book, code));
    this.online.delete(code);
    this.hello();
    this.hooks.changed();
  }

  invite(code: string, room: string, summary: string): void {
    const f = this.book.friends.find((x) => x.code === code);
    if (!f) return;
    this.send({ type: 'invite', to: code, room, summary, push: f.push });
  }

  decline(inv: Invite): void {
    this.send({ type: 'inviteNo', to: inv.from, room: inv.room });
  }

  /** This phone's push subscription changed (notifications turned on or off). */
  setPush(push: PushSub | null): void {
    this.set({ ...this.book, push });
    this.hello();
  }

  private send(msg: ClientMessage): void {
    const s = this.signal;
    if (s?.status === 'open') s.send(msg);
  }

  private set(b: FriendBook): void {
    if (b === this.book) return;
    this.book = b;
    this.save();
  }

  private save(): void {
    try {
      localStorage.setItem(STORE, JSON.stringify(this.book));
    } catch {
      // private mode
    }
  }
}
