import type { Solid } from '../world/solid';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** One smash after another, each no later than so many seconds after the last, is a chain: the second
 * is worth twice as much, the third and all that come after it three times. What is smashed within
 * `one` seconds counts as one. A thing with fewer cubes than `least` in it neither makes one longer
 * nor is worth more, and no smash brings more than `more` cubes on top. */
export const CHAINS = { lasts: 3, most: 3, one: 0.35, least: 12, more: 90 } as const;

interface Chain {
  /** How many smashes it is by now. */
  n: number;
  /** When the last of them began, and until when it lasts. */
  at: number;
  till: number;
}

/**
 * Who smashes how much one after another. Part of the rules, and the same for everyone, whether
 * somebody drives them or not.
 */
export class Chains {
  private readonly all: Chain[] = [];
  /** What has counted: a house is driven into many times on the way through it. */
  private readonly counted = new WeakSet<Solid>();

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** One of them is a new vehicle, and begins anew. */
  joins(who: number): void {
    this.all[who] = { n: 0, at: -9, till: -9 };
  }

  /** How many times as much what one of them smashes is worth now: 1 if there is no chain. */
  now(who: number): number {
    const c = this.all[who];
    return c && this.game.time < c.till ? Math.min(CHAINS.most, c.n) : 1;
  }

  /** How many smashes one after another it is by now. */
  length(who: number): number {
    return this.all[who]?.n ?? 0;
  }

  /** How much of the time there is for the next one is left, from 1 down to 0. */
  left(who: number): number {
    const c = this.all[who];
    return c ? Math.max(0, (c.till - this.game.time) / CHAINS.lasts) : 0;
  }

  /** One more: gives back how many times as much it is worth. */
  private goes(who: number): number {
    const { time } = this.game;
    const c = this.all[who]!;
    if (time > c.till) c.n = 0;
    if (!c.n || time > c.at + CHAINS.one) {
      c.n++;
      c.at = time;
      const x = this.now(who);
      const v = this.game.vehicles[who]!;
      if (v === this.game.me && c.n > 1) this.game.noise('snatch', v.x, v.y, 1, x / CHAINS.most);
    }
    c.till = time + CHAINS.lasts;
    return Math.min(CHAINS.most, c.n);
  }

  /** Somebody drives into a thing that gives way: there may be more in it for that. Gives back how
   * many cubes there were in it, or 0 if it has counted or does not count. */
  thing(v: Vehicle, s: Solid): number {
    // what flies about already came off something that counted
    if ('fuse' in s || this.counted.has(s) || s.model.kind.tough) return 0;
    const { scrap } = this.bout;
    const worth = scrap.worth(s);
    if (worth < CHAINS.least) return 0;
    this.counted.add(s);
    const x = Math.min(this.goes(this.game.who(v)), 1 + CHAINS.more / worth);
    const times = x * this.bout.evens.finds(v);
    if (times !== 1) scrap.enriches(s, times);
    return worth;
  }

  /** What the leash of somebody sweeps up (leash.ts) is worth as much as the next smash of theirs would be and keeps a
   * chain from tearing, but is no smash of its own: a row of them would be one long chain that nobody had to do anything
   * for. There are `much` times as many cubes in it besides; gives back how many there were. */
  swept(v: Vehicle, s: Solid, much = 1): number {
    if ('fuse' in s || this.counted.has(s) || s.model.kind.tough) return 0;
    const { scrap } = this.bout;
    const worth = scrap.worth(s);
    if (worth < CHAINS.least) return 0;
    this.counted.add(s);
    const who = this.game.who(v);
    const x = this.now(who);
    const times = much * Math.min(x, 1 + CHAINS.more / worth);
    if (times > 1) scrap.enriches(s, times);
    if (x > 1) this.all[who]!.till = this.game.time + CHAINS.lasts;
    return worth;
  }

  /** Somebody smashed another, and had `n` cubes off them: how many more there are for that. */
  foe(v: Vehicle, n: number): number {
    const x = this.goes(this.game.who(v));
    return Math.floor(Math.min(CHAINS.more, n * (x - 1)));
  }

  *print(): Generator<number> {
    for (const { n, till } of this.all) {
      yield n;
      yield till;
    }
  }
}
