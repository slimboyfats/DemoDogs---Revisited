import { Line, type Ends, type Signal } from './line';
import type { Peer, Wire } from './wire';

/** What is spoken with the server: HALL_VERSION there (packages/signal, src/halls.ts). */
const SPEAKS = 1;
/** Milliseconds until it tries to get through to the server once more: at first, and at the most. */
const TRIES = { first: 500, most: 5000 } as const;
/** How often it asks the server whether it is still there, and after how many milliseconds: without a
 * word from anybody one is cut off; without an answer, or while it is still not through, another
 * connection is tried; the page was put away meanwhile; and a server that never answered yet must be
 * asleep. */
const ASKS = {
  every: 1000,
  cut: 2500,
  gives: 4000,
  opens: 20_000,
  slept: 4000,
  asleep: 3500,
} as const;
/** Milliseconds without a word from somebody until they are taken for gone, and if the server does not
 * know of them any more either; until the straight way to them is not relied on alone; and until one
 * wonders where they are. */
const SILENT = { gone: 5000, left: 800, straight: 1200, odd: 2000 } as const;
/** Milliseconds a straight way is still there for once one has left. */
const LAST = 300;
/** Milliseconds until a straight way is looked for once more: at first, and at the most. */
const AGAIN = { first: 3000, most: 60_000 } as const;

const HOW = {
  looks: 'Looking for the way to the others',
  asleep: 'The server has to wake up first. That can take a minute.',
  alone: 'Nobody else yet. All who open the link to this room meet here. Tap INVITE to send it.',
  quiet: 'Somebody is here, but looks at something else just now.',
  lost: 'No connection. Trying again.',
} as const;
/** Why one is not let in. */
const NO: Readonly<Record<string, string>> = {
  full: 'Eight are in this room, and no more fit in. Trying again.',
  old: 'There is a newer game than this. Load the page anew.',
};

/** What one phone says to another: of itself, by its number; something for that one alone; or how
 * the two find a straight way. */
type Post =
  | { readonly n: number; readonly told: object }
  | { readonly said: object }
  | { readonly signal: Signal };
/** What the server says. */
interface Heard {
  /** Everyone else who is in the room. */
  readonly here?: readonly string[];
  /** Somebody said something. */
  readonly from?: string;
  readonly what?: unknown;
  /** One is not let in. */
  readonly no?: string;
}

/** How this phone gets through: to the server, and straight to others if it can. */
export interface Ways {
  socket(url: string): WebSocket;
  line: ((no: number, ends: Ends) => Pick<Line, keyof Line>) | null;
}
const WAYS: Ways = {
  socket: (url) => new WebSocket(url),
  line: 'RTCPeerConnection' in globalThis ? (no, ends) => new Line(no, ends) : null,
};

/** Somebody else who is in the room. */
class Phone {
  /** What they last told, by its number, and when. */
  told: unknown = undefined;
  n = 0;
  at = -Infinity;
  /** Whether the server knows of them, and the straight way to them, if there is one or one is being
   * looked for: when anything last came by it, and how often it came to nothing. */
  here = true;
  line: ReturnType<NonNullable<Ways['line']>> | null = null;
  straight = -Infinity;
  fails = 0;
  readonly since = performance.now();

  constructor(readonly id: string) {}
}

const some = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
/** A name nobody else has. */
const made = (): string =>
  Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 8).padEnd(6, '0')).join('');

/**
 * A room on the web that all come to who open its link. A small server tells them who is there and
 * hands on what they say, until two phones have found a straight way between them: from then on they
 * need it no more, and the race goes on whatever becomes of it. Nobody owns the room: whoever comes
 * first opens it, and the same link is good again tomorrow.
 */
export class Hall implements Wire {
  readonly every = 33;
  hears: Wire['hears'] = null;
  /** Which page this is, and what only it knows, so that nobody takes its place. */
  private readonly me = made();
  private readonly key = made();
  private readonly phones = new Map<string, Phone>();
  private socket: WebSocket | null = null;
  /** Whether it is let in now; whether it ever was; and why not. */
  private inside = false;
  private been = false;
  private no = '';
  private left = false;
  /** How often it tried in vain, and since when it tries at all. */
  private tries = 0;
  private readonly since = performance.now();
  /** When it last heard anything, since when the server owes it an answer and how long it may take,
   * and when it last looked. */
  private heardAt = -Infinity;
  private askedAt: number | null = null;
  private patience: number = ASKS.opens;
  private lookedAt = this.since;
  /** How much was told, and how many straight ways were looked for. */
  private n = 0;
  private lines = 0;
  private again: ReturnType<typeof setTimeout> | undefined;
  private readonly clock: ReturnType<typeof setInterval>;

  constructor(
    private readonly url: string,
    private readonly room: string,
    /** What others have to open to come along. */
    readonly link: string,
    private readonly ways: Ways = WAYS,
  ) {
    this.clock = setInterval(() => {
      this.looks();
    }, ASKS.every);
    this.dials();
  }

  // ---- the server

  /** Another connection: to the server it is the same phone. */
  private dials(): void {
    clearTimeout(this.again);
    const old = this.socket;
    const s = (this.socket = this.ways.socket(this.url));
    old?.close();
    this.inside = false;
    this.owes(ASKS.opens);
    s.onopen = () => {
      this.asks({ v: SPEAKS, hall: this.room, me: this.me, key: this.key });
      this.owes(ASKS.gives);
    };
    s.onmessage = ({ data }) => {
      if (this.socket === s) this.reads(data);
    };
    s.onclose = () => {
      if (this.socket !== s) return;
      this.socket = null;
      this.inside = false;
      if (this.left) return;
      const wait = Math.min(TRIES.most, TRIES.first << Math.min(this.tries++, 9));
      this.again = setTimeout(() => {
        this.dials();
      }, wait);
    };
  }

  private asks(what: object): void {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(what));
  }

  /** The server has something to answer, and so many milliseconds to do it. */
  private owes(patience: number): void {
    this.askedAt = performance.now();
    this.patience = patience;
  }

  /** Again and again: whether the connection is still good. */
  private looks(): void {
    const now = performance.now();
    const slept = now - this.lookedAt > ASKS.slept;
    this.lookedAt = now;
    if (!this.socket) return;
    const waits = this.askedAt === null ? 0 : now - this.askedAt;
    // whoever had the page put away for long finds the old connection dead, though nothing says so
    if (slept || waits > this.patience) this.dials();
    else if (this.inside) {
      if (this.askedAt === null) this.owes(ASKS.gives);
      this.asks({ ping: 1 });
    }
  }

  private reads(data: unknown): void {
    const m = read(data) as Heard | null;
    if (!m) return;
    this.askedAt = null;
    this.heardAt = performance.now();
    if (m.no !== undefined) {
      this.no = m.no;
      this.tries = 9;
      // to try again is of no use for a page that is too old
      if (m.no === 'old') this.leave();
    }
    if (m.here) {
      this.no = '';
      this.tries = 0;
      this.inside = this.been = true;
      this.meets(m.here);
    }
    const from = this.phones.get(m.from ?? '');
    if (from) this.takes(from, m.what);
  }

  // ---- the others

  private meets(here: readonly string[]): void {
    for (const p of this.phones.values()) {
      p.here = here.includes(p.id);
      // one who is cut off from the server alone is still there
      if (!p.here && !p.line?.open) this.drops(p);
    }
    for (const id of here) {
      const p = this.phones.get(id) ?? new Phone(id);
      this.phones.set(id, p);
      if (!p.line) this.calls(p);
    }
  }

  private drops(p: Phone): void {
    this.phones.delete(p.id);
    p.line?.close();
    p.line = null;
  }

  /** Of two phones one calls the other, always the same one. */
  private calls(p: Phone): void {
    if (this.me < p.id) this.lays(p, ++this.lines)?.calls();
  }

  private lays(p: Phone, no: number): Phone['line'] {
    if (!this.ways.line) return null;
    p.line?.close();
    const line = this.ways.line(no, {
      signals: (signal) => {
        this.asks({ to: [p.id], what: { signal } });
      },
      hears: (text) => {
        p.straight = this.heardAt = performance.now();
        p.fails = 0;
        this.takes(p, read(text));
      },
      ended: () => {
        if (p.line !== line) return;
        p.line = null;
        if (!p.here) this.drops(p);
        const wait = Math.min(AGAIN.most, AGAIN.first << Math.min(p.fails++, 9));
        setTimeout(() => {
          if (!this.left && !p.line && this.phones.get(p.id) === p) this.calls(p);
        }, wait);
      },
    });
    return (p.line = line);
  }

  /** Something came from somebody, whichever way. */
  private takes(p: Phone, what: unknown): void {
    if (!some(what)) return;
    if (some(what.signal)) this.finds(p, what.signal as unknown as Signal);
    else if (some(what.said)) this.hears?.(p.id, what.said);
    else if (typeof what.n === 'number' && what.n > p.n) {
      p.n = what.n;
      p.told = what.told;
      p.at = performance.now();
    }
  }

  private finds(p: Phone, signal: Signal): void {
    if (signal.sdp?.type === 'offer') this.lays(p, signal.line);
    if (p.line?.no === signal.line) p.line.takes(signal);
  }

  /** Straight to those there is a way to, and by the server to the rest. */
  private sends(to: Iterable<Phone>, what: Post): void {
    const text = JSON.stringify(what);
    const now = performance.now();
    const rest: string[] = [];
    for (const p of to) {
      const out = p.line?.send(text);
      // for as long as nothing comes back that way it may lead nowhere
      if (!out || now - p.straight > SILENT.straight) rest.push(p.id);
    }
    if (rest.length) this.asks({ to: rest, what });
  }

  // ---- a wire

  /** What there is to say to one who sees nobody else. */
  get how(): string {
    if (this.no) return NO[this.no] ?? HOW.lost;
    const now = performance.now();
    if (!this.inside) {
      if (this.been) return HOW.lost;
      return now - this.since < ASKS.asleep ? HOW.looks : HOW.asleep;
    }
    const odd = [...this.phones.values()].some((p) => now - Math.max(p.at, p.since) > SILENT.odd);
    return odd ? HOW.quiet : HOW.alone;
  }

  get up(): boolean {
    return performance.now() - this.heardAt < ASKS.cut;
  }

  get peers(): readonly Peer[] {
    const now = performance.now();
    return [...this.phones.values()]
      .filter((p) => p.n > 0 && now - p.at < (p.here ? SILENT.gone : SILENT.left))
      .map(({ id, told }) => ({ id, told }));
  }

  tell(what: object): void {
    this.sends(this.phones.values(), { n: ++this.n, told: what });
  }

  say(to: string, what: object): void {
    const p = this.phones.get(to);
    if (p) this.sends([p], { said: what });
  }

  leave(): void {
    this.left = true;
    this.hears = null;
    clearInterval(this.clock);
    clearTimeout(this.again);
    this.socket?.close();
    // the last word has to get out
    setTimeout(() => {
      for (const p of this.phones.values()) this.drops(p);
    }, LAST);
  }
}

function read(data: unknown): Record<string, unknown> | null {
  try {
    const said: unknown = JSON.parse(String(data));
    return some(said) ? said : null;
  } catch {
    return null;
  }
}
