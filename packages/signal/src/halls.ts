/** What is spoken in here: one more with every change an older page would not understand. */
export const HALL_VERSION = 1;
/** The most who can be in one hall, and the most halls there can be. */
const MOST = { guests: 8, halls: 2000 } as const;
/** The most messages a second from one phone (it tells of itself 30 times), and how long one can be. */
const LIMIT = { messages: 200, length: 20_000 } as const;
/** Milliseconds without a word (a phone asks every second) until a connection is taken for dead. */
const SILENT = 90_000;

/** Without look-alikes (0/O, 1/I/L), as the room codes of the live game. */
const NAME = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/;
const ID = /^[\w-]{8,40}$/;

interface Guest {
  readonly id: string;
  /** Known to that phone alone: with it, it gets its place back on another connection. */
  readonly key: string;
  readonly hall: string;
  readonly send: (text: string) => void;
  readonly close: () => void;
  heardAt: number;
}

/** One connection, as the server hands it what comes in. */
export interface Door {
  message(text: string): void;
  close(): void;
}

const some = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const is = (v: unknown, like: RegExp): v is string => typeof v === 'string' && like.test(v);

/**
 * Where those who play V3 meet (packages/v3, src/net/hall.ts). A hall is there for whoever knows its
 * name for as long as anybody is in it: whoever comes first opens it and nobody owns it, so a link
 * to one is always good. What is said in it is handed on to those it is meant for and never looked
 * at. It has nothing to do with the rooms of the live game (lobby.ts).
 *
 * A phone says `{ v, hall, me, key }` first, then `{ to: [ids], what }` as often as it likes, and
 * `{ ping }` to hear whether its connection is still good. It hears `{ here: [ids] }`, all the others,
 * when it comes in and whenever anybody comes or goes; `{ from, what }`; its `{ ping }`; and
 * `{ no }`, why, if it is not let in.
 */
export class Halls {
  /** By name, everyone in it by who they are. */
  private readonly halls = new Map<string, Map<string, Guest>>();
  private handed = 0;
  private bytes = 0;

  constructor(private readonly now: () => number = Date.now) {}

  /** What there is to see from outside: how much is handed on is what the straight ways between
   * phones save. */
  get stats(): { halls: number; guests: number; handed: number; bytes: number } {
    const guests = [...this.halls.values()].reduce((n, hall) => n + hall.size, 0);
    return { halls: this.halls.size, guests, handed: this.handed, bytes: this.bytes };
  }

  /** A new connection. */
  connect(send: (text: string) => void, close: () => void): Door {
    let guest: Guest | null = null;
    let second = 0;
    let many = 0;
    return {
      message: (text) => {
        const now = this.now();
        if (now - second >= 1000) [second, many] = [now, 0];
        if (++many > LIMIT.messages || text.length > LIMIT.length) return;
        const said = read(text);
        if (!said) return;
        if (guest) this.hears(guest, said, now);
        else guest = this.enters(said, send, close, now);
      },
      close: () => {
        if (guest) this.leaves(guest);
      },
    };
  }

  /** Connections nothing is heard of any more are given up. The server calls this every few seconds. */
  sweep(): void {
    const now = this.now();
    for (const hall of [...this.halls.values()])
      for (const guest of [...hall.values()])
        if (now - guest.heardAt > SILENT) {
          guest.close();
          this.leaves(guest);
        }
  }

  private enters(
    { v, hall: name, me: id, key }: Record<string, unknown>,
    send: Guest['send'],
    close: Guest['close'],
    now: number,
  ): Guest | null {
    const refuse = (no: string): null => {
      send(JSON.stringify({ no }));
      close();
      return null;
    };
    if (v !== HALL_VERSION) return refuse('old');
    if (!is(name, NAME) || !is(id, ID) || !is(key, ID)) return refuse('bad');
    const hall = this.halls.get(name) ?? new Map<string, Guest>();
    const before = hall.get(id);
    if (before && before.key !== key) return refuse('taken');
    if (!before && hall.size >= MOST.guests) return refuse('full');
    if (!hall.size && this.halls.size >= MOST.halls) return refuse('full');
    const guest: Guest = { id, key, hall: name, send, close, heardAt: now };
    this.halls.set(name, hall.set(id, guest));
    if (before) {
      // the old connection may not know yet that it is dead; to the others nothing has changed
      before.close();
      this.shows(hall, guest);
    } else for (const g of hall.values()) this.shows(hall, g);
    return guest;
  }

  private hears(guest: Guest, said: Record<string, unknown>, now: number): void {
    guest.heardAt = now;
    if ('ping' in said) guest.send(JSON.stringify({ ping: said.ping }));
    if (!Array.isArray(said.to)) return;
    const hall = this.halls.get(guest.hall);
    if (hall?.get(guest.id) !== guest) return;
    const text = JSON.stringify({ from: guest.id, what: said.what });
    for (const id of new Set(said.to)) {
      const to = id === guest.id ? undefined : hall.get(id as string);
      if (!to) continue;
      this.handed++;
      this.bytes += text.length;
      to.send(text);
    }
  }

  private leaves(guest: Guest): void {
    const hall = this.halls.get(guest.hall);
    // somebody who came back on another connection is still there
    if (hall?.get(guest.id) !== guest) return;
    hall.delete(guest.id);
    if (!hall.size) this.halls.delete(guest.hall);
    for (const g of hall.values()) this.shows(hall, g);
  }

  private shows(hall: ReadonlyMap<string, Guest>, to: Guest): void {
    to.send(JSON.stringify({ here: [...hall.keys()].filter((id) => id !== to.id) }));
  }
}

function read(text: string): Record<string, unknown> | null {
  try {
    const said: unknown = JSON.parse(text);
    return some(said) ? said : null;
  } catch {
    return null;
  }
}
