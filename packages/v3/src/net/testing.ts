import { STEP, type Game } from '../game/game';
import { MAKES } from '../game/garage';
import { blankGame, thumb } from '../game/testing';
import { idle, type Controls } from '../game/vehicle';
import type { WorldName } from '../world/worlds';
import { Gathering } from './gathering';
import { pack } from './log';
import type { Match, Played } from './match';
import { onward } from './onward';
import type { Peer, Wire } from './wire';

/** Dice for a test: the same each time. */
export const dicing = (seed: number) => (): number =>
  (seed = (seed * 16807) % 2147483647) / 2147483647;

/** How good a connection is: milliseconds a word takes and how many more it may take, and how many
 * of all words never come. */
export interface Link {
  readonly delay: number;
  readonly jitter: number;
  readonly loses: number;
}
export const GOOD: Link = { delay: 40, jitter: 20, loses: 0 };
export const BAD: Link = { delay: 140, jitter: 160, loses: 0.15 };

interface Radio extends Wire {
  up: boolean;
  peers: Peer[];
}
/** What was told, by its number: of two words the later counts, whichever comes last. One who has no game
 * yet says none. */
const nth = (told: unknown): number => (told as { n?: number }).n ?? -1;

/** What goes between the phones of a test, by a clock of its own. */
export class Air {
  now = 0;
  private readonly coming: { at: number; does: () => void }[] = [];
  private readonly radios = new Map<string, Radio>();
  /** Those who are out of reach, though nobody has noticed. */
  readonly deaf = new Set<string>();
  /** How many letters went through it, and in the longest word of all. */
  letters = 0;
  longest = 0;

  constructor(
    public link: Link,
    private readonly roll = dicing(99),
  ) {}

  /** A way for one to hear and be heard. */
  wire(id: string): Wire {
    const radio: Radio = {
      up: true,
      peers: [],
      every: 50,
      how: '',
      hears: null,
      tell: (what) => {
        for (const to of this.radios.keys())
          this.send(id, to, what, (r, told) => {
            const i = r.peers.findIndex((p) => p.id === id);
            if (i < 0) r.peers.push({ id, told });
            else if (nth(told) > nth(r.peers[i]!.told)) r.peers[i] = { id, told };
          });
      },
      say: (to, what) => {
        this.send(id, to, what, (r, said) => r.hears?.(id, said));
      },
      leave: () => {
        this.radios.delete(id);
        for (const r of this.radios.values()) r.peers = r.peers.filter((p) => p.id !== id);
      },
    };
    this.radios.set(id, radio);
    return radio;
  }

  private send(id: string, to: string, what: object, does: (r: Radio, what: unknown) => void) {
    if (id === to) return;
    const { delay, jitter, loses } = this.link;
    const text = JSON.stringify(what);
    this.letters += text.length;
    this.longest = Math.max(this.longest, text.length);
    if (this.roll() < loses || this.deaf.has(id) || this.deaf.has(to)) return;
    this.coming.push({
      at: this.now + delay + this.roll() * jitter,
      does: () => {
        const r = this.radios.get(to);
        if (r && this.radios.has(id)) does(r, JSON.parse(text));
      },
    });
  }

  /** So many milliseconds on. */
  pass(ms: number): void {
    this.now += ms;
    this.coming.sort((a, b) => a.at - b.at);
    while (this.coming.length && this.coming[0]!.at <= this.now) this.coming.shift()!.does();
  }
}

/** A game that is nothing but a sum of all that anybody did in it. */
class Sums implements Played {
  print = 0;
  private there: boolean[] = [];

  lineUp(who: Parameters<Game['lineUp']>[0]): void {
    this.print = typeof who === 'object' ? who.seed : 0;
    this.there = [];
  }

  begin(laps: number): void {
    this.print += laps;
  }

  seat(k: number, there: boolean): void {
    this.there[k] = there;
  }

  step(hands: Parameters<Game['step']>[0]): void {
    for (const [k, h] of (hands as readonly Controls[]).entries())
      this.print = (Math.imul(this.print, 31) + pack(h) + Number(this.there[k])) >>> 0;
  }
}

/** A phone of a test: somebody who is there, and their game once there is a race. */
export class Phone {
  readonly room: Gathering;
  game: Played | null = null;
  match: Match | null = null;
  /** Whether anybody looks at its page: if not, nothing goes on in it. */
  awake = true;
  /** Milliseconds it takes to build a world. */
  builds = 0;
  /** What the hands of whoever has it do. */
  hands: Controls = idle();
  private built = 0;

  constructor(
    /** Its last letter says when they came. */
    readonly name: string,
    private readonly air: Air,
    /** Whether the race is a real one, in which world. */
    private readonly world?: WorldName,
    id = name,
    /** Which build of the game its page has. */
    build = '',
  ) {
    const i = Number(name.at(-1));
    this.room = new Gathering(
      air.wire(id),
      { key: `key-${name}`, name, make: MAKES[i]!, since: 1000 + i },
      { world: world ?? 'forest', laps: 1 },
      dicing(5 + i),
      build,
    );
  }

  /** What the race here had come to, each time that was looked at. */
  get prints(): readonly (readonly [turn: number, print: number])[] {
    return this.match ? [...this.match.prints] : [];
  }

  /** One picture on: `n` steps of the clock. */
  frame(n: number): void {
    if (!this.awake) return;
    const { now } = this.air;
    this.room.step(now);
    const { match } = this.room;
    if (match !== this.match) {
      this.match = match;
      this.built = now + this.builds;
      this.game = this.real = null;
    }
    if (!match) return;
    if (!this.game && now >= this.built) {
      const real = this.world && blankGame('wasp', undefined, this.world).game;
      this.game = real ?? new Sums();
      match.play(this.game);
      this.real = real ?? null;
    }
    const { real } = this;
    if (!real) {
      match.run(n, this.hands);
      return;
    }
    onward(match, real, n, thumb(real, match.mine, Math.round(now / 1000 / STEP)));
    real.news.length = real.noises.length = 0;
  }

  /** The race, if it is a real one. */
  private real: Game | null = null;
}

/** So many seconds for all of these, sixty pictures a second. */
export function pass(air: Air, phones: readonly Phone[], seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    air.pass(1000 / 60);
    for (const p of phones) p.frame(2);
    each?.();
  }
}
