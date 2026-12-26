import type { Bout } from './bout';
import { ANYBODY, CHARACTERS, type Character, type Doing } from './characters';
import type { Game } from './game';
import type { Make } from './garage';
import type { Sign } from '../models/signs';
import type { Prey, Vehicle } from './vehicle';

/** What each of those against people is there for in a round: the hunter comes after whoever drives, the thief is
 * after what they have at home and wants nothing of them, and the guard stays about its own dome. */
export const JOBS = ['hunter', 'thief', 'guard'] as const;
export type Job = (typeof JOBS)[number];

/** How much more all there is to do is worth to one with that job than to others. More of the thief's `planet` or of
 * the guard's `foe`: there is less to be done about it. */
const LIKES: Readonly<Record<Job, Readonly<Partial<Record<Doing, number>>>>> = {
  hunter: { foe: 1.15, planet: 0.12 },
  thief: { planet: 3.4, foe: 0.4, home: 1.25, wonder: 0.6 },
  guard: { planet: 0.1, home: 1.2 },
};
/** And how much more somebody who drives is, than to one without a job: it is nearly always the same one who comes at
 * them. */
const PEOPLE: Readonly<Record<Job, number>> = { hunter: 2, thief: 0.05, guard: 0.05 };
/** A guard has nothing to do further than `far` from the middle of its dome: that is worth only so much of it. Whoever
 * of the others is no further off than `near` is what it is there for, so many times as much. */
const STAYS = { far: 1500, much: 0.12, near: 1050, keen: 3.2 } as const;
/** Once it has been in there a thief has something else to do, for so many seconds where both sides have as much: for up
 * to `most` where its own is far ahead, and for less where that is behind (`Evens.raids`). Less: it robs one all the
 * time. With no more of a rest than the others have it came every 27 seconds, and that lost a new driver their round.
 * And as long as something great is on for all of them (`Stage.on`) it goes there only `while` as gladly: somebody who has
 * the golden bone to look after has no eyes for a thief as well. */
const STEALS = { rests: 20, most: 60, while: 0.1 } as const;

/** What one of the others has knocked out of what people have at home is not its own until it is home with that: whoever
 * drives and strikes it on its way has all of it back at that one blow, as has the mate on their leash for them, if it is
 * no fewer than so many. The guard at home gets out of it what any blow does, and leaves the rest of it to them. */
const LOOT = 30;

/** What each of them wears for that. */
const WEARS: Readonly<Record<Job, Sign>> = { hunter: 'horns', thief: 'cap', guard: 'shield' };

/** How well a job suits somebody, by what they are like. */
const SUITS: Readonly<Record<Job, (is: Character) => number>> = {
  hunter: ({ likes, robs = 0, aims }) => (likes.foe ?? 1) + robs * 0.5 + aims * 0.4,
  thief: ({ likes }) => (likes.planet ?? 1) + (likes.pad ?? 1) * 0.3 - (likes.foe ?? 1) * 0.2,
  guard: ({ likes, guards = 0 }) => guards + (likes.home ?? 1) * 0.4 + (likes.thing ?? 1) * 0.2,
};

/** Who has which job, by their makes: whoever has it in for somebody is the hunter, and of all ways to share out the
 * rest it is the one that suits them best. A fourth one is another hunter. */
export function shares(makes: readonly Make[], foe: Make | null): Map<Make, Job> {
  const suits = (m: Make, job: Job): number => SUITS[job](CHARACTERS[m] ?? ANYBODY);
  const all = new Map<Make, Job>();
  const left = [...makes];
  if (foe && left.includes(foe)) {
    all.set(foe, 'hunter');
    left.splice(left.indexOf(foe), 1);
  }
  const jobs = JOBS.filter((j) => j !== 'hunter' || !all.size).slice(0, left.length);
  while (left.length && jobs.length) {
    let [who, what, most] = [left[0]!, jobs[0]!, -Infinity];
    for (const m of left)
      for (const j of jobs) {
        // by how much it suits them better than it does the others
        const others = left.filter((o) => o !== m).map((o) => suits(o, j));
        const much = suits(m, j) - (others.length ? Math.max(...others) : 0);
        if (much > most) [who, what, most] = [m, j, much];
      }
    all.set(who, what);
    left.splice(left.indexOf(who), 1);
    jobs.splice(jobs.indexOf(what), 1);
  }
  for (const m of left) all.set(m, 'hunter');
  return all;
}

/**
 * Three rivals, three jobs: so whoever plays knows after a round or two who it is that comes there, and what is to be
 * done about them. They have it for the whole round, and it is to be seen on them (`wears`). There is none where
 * everyone is for themselves, nor where people are on both sides. Of two mates one keeps by whoever drives, and the
 * other one stays at home as the guard of the others does; that is not told of, one sees it there.
 */
export class Jobs {
  /** By their makes. */
  private all: ReadonlyMap<string, Job> = new Map();
  private dealt = false;
  /** How much of what people had at home each of them is on its way with. */
  private readonly loot: number[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  private deals(): void {
    const { game, bout } = this;
    this.dealt = true;
    const { vehicles } = game;
    const sides = new Set(game.people.map((v) => v.team));
    if (!game.jobbed || !bout.teams || sides.size !== 1) return;
    const foes = vehicles.filter((v) => !v.driven && !sides.has(v.team));
    this.all = shares(
      foes.map((v) => v.name as Make),
      (game.feud?.foe.name as Make | undefined) ?? null,
    );
  }

  /** What somebody is there for. */
  of({ name }: Pick<Vehicle, 'name'>): Job | null {
    if (!this.dealt) this.deals();
    return this.all.get(name) ?? null;
  }

  /** And what one goes by: of two mates one keeps by whoever drives (wings.ts), and the other one is there for what
   * they have at home, as the guard of the others is. */
  private at(who: number): Job | null {
    const { game, bout } = this;
    const v = game.vehicles[who]!;
    const job = this.of(v);
    if (job || !this.all.size || !bout.leashes || v.driven) return job;
    return bout.wings.of(who) ? null : 'guard';
  }

  /** And what they have on their heads for it. */
  wears(v: Pick<Vehicle, 'name'>): Sign | null {
    const job = this.of(v);
    return job && WEARS[job];
  }

  /** Whether something else is on that is for everybody; without their domes all of them rob one another. */
  private get busy(): boolean {
    const { stage, twists } = this.bout;
    return this.game.calms && stage.on !== null && !twists.is('raid');
  }

  /** How many times as much something is worth to one because of that, and there. */
  likes(who: number, what: Doing, x: number, y: number): number {
    const job = this.at(who);
    if (!job) return 1;
    const much = LIKES[job][what] ?? 1;
    if (job === 'thief' && what === 'planet') return this.busy ? much * STEALS.while : much;
    if (job !== 'guard' || what === 'home' || what === 'bone') return much;
    const home = this.bout.home(this.game.vehicles[who]!)!;
    return Math.hypot(x - home.x, y - home.y) > STAYS.far ? much * STAYS.much : much;
  }

  /** For how many seconds one stays away once it has been in what the others have at home; null: as anybody does. */
  rests(who: number): number | null {
    if (this.at(who) !== 'thief') return null;
    const { bout, game } = this;
    return Math.min(
      STEALS.most,
      STEALS.rests / Math.max(0.05, bout.evens.raids(game.vehicles[who]!)),
    );
  }

  /** And somebody of the others: `holds`: they have the golden bone, and that is everybody's business. */
  wants(who: number, o: Vehicle, holds: boolean): number {
    const job = this.at(who);
    if (!job || holds) return 1;
    if (job === 'guard') {
      const home = this.bout.home(this.game.vehicles[who]!)!;
      if (Math.hypot(o.x - home.x, o.y - home.y) < STAYS.near) return STAYS.keen;
    }
    return o.driven ? PEOPLE[job] : 1;
  }

  /** Whether one lets go what it has at somebody: at whoever drives only the hunter does, or whoever has them at its
   * own dome or on its heels. */
  dares(v: Vehicle, at: Prey | null): boolean {
    const job = this.of(v);
    if (!job || job === 'hunter' || !at || !('driven' in at) || !at.driven) return true;
    return this.bout.thieves.of(this.game.who(v)) === at;
  }

  // ---- what is on its way out of what people have at home

  /** One has knocked so many out of that. */
  took(who: number, n: number): void {
    if (this.of(this.game.vehicles[who]!)) this.loot[who] = (this.loot[who] ?? 0) + n;
  }

  /** It is home with them. */
  keeps(who: number): void {
    this.loot[who] = 0;
  }

  /** How many of them it has on it. */
  has(who: number): number {
    return Math.min(this.loot[who] ?? 0, this.game.vehicles[who]!.load?.n ?? 0);
  }

  /** Whoever is on its way with the most of them, if those are so many. */
  thief(least: number): Vehicle | null {
    let [most, by]: [number, Vehicle | null] = [least - 1, null];
    for (const [k, v] of this.game.vehicles.entries())
      if (v.alive && this.has(k) > most) [most, by] = [this.has(k), v];
    return by;
  }

  /** Somebody strikes one: how many come off it for that at the least. */
  caught(v: Vehicle, by: Vehicle | null): number {
    const { game, bout } = this;
    const who = game.who(v);
    if (!v.alive) this.keeps(who);
    const n = this.has(who);
    if (!by || n < LOOT || !bout.foes(v, by)) return 0;
    if (!by.driven && !bout.wings.of(game.who(by))) return 0;
    this.keeps(who);
    bout.debts.returns(by, v);
    return n;
  }

  *print(): Generator<number> {
    for (const [k, v] of this.game.vehicles.entries()) {
      const job = this.of(v);
      yield job ? JOBS.indexOf(job) : -1;
      yield this.loot[k] ?? 0;
    }
  }
}
