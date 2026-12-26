import { pow, sq } from '../engine/exact';
import type { Solid } from '../world/solid';
import { turn } from '../world/course';
import type { Arm } from '../models/pickups';
import type { Bout } from './bout';
import { ANYBODY, CHARACTERS, type Character, type Doing } from './characters';
import { Ducks } from './ducks';
import { Flings } from './flings';
import type { Game } from './game';
import { Leaps, type Aim } from './leaps';
import type { Mind } from './minds';
import { Planet } from './planet';
import type { Sight } from './rival';
import { Shuns } from './shuns';
import { idle, type Controls, type Prey, type Vehicle } from './vehicle';
import { Way } from './way';

/** What one is about to do: bring home what it has, gather what lies there, drive through something,
 * go for somebody, for the planet of the others, for a crate, for something for the tank, or set off
 * the great thing in the middle. */
type Goal =
  | {
      readonly kind: 'home' | 'lot' | 'planet' | 'crate' | 'pad' | 'wonder' | 'bone';
      readonly x: number;
      readonly y: number;
    }
  | { readonly kind: 'thing'; readonly s: Solid }
  | { readonly kind: 'foe'; readonly v: Vehicle }
  | Wing;
/** Or keep by somebody of its side who is driven (wings.ts). */
interface Wing {
  readonly kind: 'wing';
  readonly x: number;
  readonly y: number;
}

/** How often it makes up its mind, in seconds, and how much rather it stays with what it is at. */
const THINKS = { every: 0.4, keeps: 1.3 } as const;
/** Seconds each of them takes once one is there, and what part of what there is one gets of it. */
const WORK = {
  home: { takes: 1, gets: 0.42 },
  lot: { takes: 0.5, gets: 0.8 },
  thing: { takes: 0.5, gets: 0.6 },
  foe: { takes: 1.4, gets: 0.6 },
  planet: { takes: 1.6, gets: 0.2 },
  crate: { takes: 0.4, gets: 1 },
  pad: { takes: 0.4, gets: 1 },
  wonder: { takes: 0.5, gets: 0.6 },
  bone: { takes: 0.3, gets: 1 },
} as const;
/** What another one is on its way to already is worth so much of it: only one gets it. */
const TAKEN = 0.4;
/** What somebody who drives, on its own side, is nearer to, and that near to, one leaves to them if
 * there is a lot in it: so much of it is left to go for. */
const LEAVES = { near: 700, least: 70, much: 0.25 } as const;
/** How much more one goes for whoever is after somebody who drives and is on its side, and where rounds
 * are easy to follow: that is what a mate is seen for there; and for the planet of the others if such a
 * one is on the way there, so near to it already. Only one of them comes along. */
const HELPS = { foe: 1.4, planet: 1.5, near: 1300, calm: 4 } as const;
/** The golden bone is where all are to meet: what it is worth to a second one of a side that is on its way there;
 * how much more one goes for somebody who is about to get it, and for whoever is after the one of its side that has
 * it; and how many of a side are after whoever has it at a time, each next one so much less than the one before. */
const BONE = { goes: 0.8, stops: 1.8, helps: 2.2, share: 0.6 } as const;
/** How near to its own dome somebody has to be for those who guard that. */
const GUARDS = 950;
/** By how much one that has no idea is wrong about how long it takes to get to somebody. */
const WRONG = 0.75;
/** Two that lean on one another for so many seconds, that near and hardly going anywhere, have had
 * enough of it, for so long. */
const LOCKED = { near: 90, slow: 70, after: 1.6, rests: 5 } as const;
/** Who likes to jump does so on the way, that fast, with so much of it left to go. */
const HOPS = { fast: 260, far: 330 } as const;
/** What there is to be had of a foe besides its pile, the most a planet gives at one go, and what
 * crates and plates are worth, in cubes; and a crate while its own trick is there. */
const WORTH = { foe: 45, planet: 1100, arms: 110, more: 28, pad: 40 } as const;
/** How far off it still thinks of somebody, of things, and of crates and plates; and how fast it
 * gets anywhere, about, in blocks a second. */
const SEES = { foe: 1500, thing: 1100, crate: 1300, fast: 380 } as const;
/** From how near one drives straight at what it is after, whatever it is. */
const STRAIGHT = 230;
/** Right at the middle of something that stands there, or of a planet, one drives on: straight through
 * and out at the other side for so many seconds, and comes again. It would go round and round in there
 * otherwise. */
const RUNS = { near: 46, on: 0.75, least: 40 } as const;
/** Whoever is at something for so many seconds, that near to it, and has got no more than a few cubes
 * in those, leaves it alone for a while, and what is right beside it. */
const TIRES = { near: 80, after: 2.6, few: 12, rests: 13, wide: 60 } as const;
/** To blow somebody up one has to be flat out: with so much in the tank, and not much on it, one goes
 * for that, from so far off. */
const FLAT = { tank: 0.42, load: 420, from: 760 } as const;
/** The more it has on, the more it has to lose: with so many it is twice as keen on having them at home.
 * Without that there was always something else worth more, and a side drove about for a minute and
 * more with a thousand on each and brought nothing home. */
const LOSES = 600;
/** When it is time to be off home before the end: with so many seconds to spare, if one has so many on.
 * Whoever has less stays, and sees to it that the others do not get home. */
const LATE = { spare: 4.5, worth: 90 } as const;
/** How much less one goes for somebody for each of the others that is after them already; how much more
 * with something out of a crate, and how much less if one cannot even ram them flat out. One's own trick
 * makes no difference: it is there most of the time, and goes off anyway at whoever comes by. With that as
 * good as a weapon all of them were off hunting, those whose tricks were back soonest most of all, and
 * brought less home: on the lake 37 rounds in a hundred were won by whoever drives, and 77 without tricks. */
const HUNTS = { share: 0.4, armed: 1.7, bare: 0.5 } as const;
/** Where everyone is against everyone one goes for others that much less: there are so many of them. */
const ALONE = 0.3;
/** When it lets go what it has out of a crate. Of what is for one alone: how near somebody has to be,
 * and how far off at the least, how far beside its nose, and with how many cubes on; how near a
 * planet; and how many seconds, or up to `more`, it waits with the next. */
interface Shot {
  readonly far: number;
  readonly least?: number;
  readonly off: number;
  readonly has: number;
  readonly planet: number;
}
const SHOOTS: Readonly<Partial<Record<Arm, Shot>>> = {
  missile: { far: 1300, least: 130, off: 0.32, has: 60, planet: 700 },
  hook: { far: 540, off: 0.24, has: 70, planet: 330 },
  laser: { far: 640, off: 0.16, has: 110, planet: 420 },
  glove: { far: 215, off: 0.32, has: 0, planet: 0 },
  salvo: { far: 620, off: 0.55, has: 25, planet: 430 },
  twister: { far: 800, off: 0.55, has: 25, planet: 560 },
  strike: { far: 560, off: 0.55, has: 25, planet: 390 },
};
const WAITS = { least: 0.9, more: 2.2 } as const;
/** And of what goes out all about it: how near they have to be, and what they have to have on. */
const ABOUT = { wave: { far: 280, has: 70 }, ball: { far: 260, has: 60 }, planet: 330 } as const;
/** When there is somebody for its own trick it lets that go, but for a moment until it has seen it: how many
 * times a second it would, all in all. */
const SEIZES = 5;
/** How soon a missile is there that it sets off with a wave of its own. */
const SAVES = 0.5;

/** Who brings something home drives right under what hangs there, about so fast from so near on. Who
 * wants some of what the others have there comes flat out, and jumps so far off, right into it. */
const HOME = { fast: 330, from: 420 } as const;
const JUMPS = { from: 190, to: 330 } as const;
/** How much one dares go there, with something out of a crate and without; and what is left of that
 * for each of its side that is on its way there already. Whoever has been in there has something else
 * to do for so many seconds: one that likes it did nothing else all round. */
const RAIDS = { armed: 1.1, bare: 0.9, share: 0.25, rests: 9 } as const;

/** What it makes of a twist (twists.ts): how much more it goes for others while all have boost without
 * end, and for the planet of the others while there is no dome about it, with more of its side at once;
 * and what part of the usual wait there is while everybody has the same thing over and over. */
const TWISTED = { foe: 2.2, planet: 1.8, share: 0.6, waits: 0.5 } as const;

/** What only one of them can have. */
const SHARED: ReadonlySet<Doing> = new Set<Doing>(['lot', 'thing', 'crate', 'pad']);

/** Whether somebody is on the way to a place. */
const heads = (v: Vehicle, { x, y }: { readonly x: number; readonly y: number }): boolean =>
  v.speed > 120 && Math.abs(turn(Math.atan2(v.vy, v.vx), Math.atan2(y - v.y, x - v.x))) < 0.35;

/** Whatever stands there gives way to whoever comes fast enough: that is hardly in the way. */
const bars = ({ model }: Solid, v: Vehicle): number =>
  model.kind.tough ? 1 : v.ahead > 110 ? 0.1 : 0.5;

/** How fast one may go at the most to get round to a place that near and that far to the side of its
 * nose, and never slower than `least`: any faster, and it would drive round and round it. */
const BENDS = { least: 130, part: 0.8 } as const;
function round(v: Vehicle, x: number, y: number): number {
  const [dx, dy] = [x - v.x, y - v.y];
  const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
  const off = Math.hypot(dx, dy);
  const side = Math.abs(dy * c - dx * s);
  const r = dx * c + dy * s < 0 ? off / 2 : sq(off) / (2 * side + 1);
  return Math.max(BENDS.least, r * v.spec.turn * BENDS.part);
}

/**
 * Plays in an arena by itself. A few times a second it weighs what it could do by what there is in
 * it and how far that is, and each of them has a taste of its own, so they do not all do the same.
 */
export class Fetcher implements Mind {
  private readonly way: Way;
  private goal: Goal | null = null;
  private next = 0;
  private readonly taste: Readonly<Record<Doing, number>>;
  private readonly is: Character;
  /** How wrong it is about where the one it is after will be. */
  private wrong = 1;
  /** Whom it has had enough of, and until when; and for how long it has been leaning on somebody. */
  private bored: { readonly v: Vehicle; readonly until: number } | null = null;
  private leans = 0;
  /** When it lets the next of what it has go at the soonest. */
  private ready = 0;
  /** How it leaps, where there is hardly anything to pull it down; and how it keeps out of the way of
   * what rolls about, and of what is let go at it. */
  private readonly leaps: Leaps;
  private readonly shuns: Shuns;
  private readonly ducks: Ducks;
  private readonly flings: Flings;
  /** Which way it drives on through something, and until when. */
  private out = 0;
  private until = 0;
  /** For how long it has been at something, how many cubes it had on then, and what it leaves alone. */
  private at = 0;
  private had = 0;
  private dull: { readonly x: number; readonly y: number; readonly until: number }[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    private readonly own: number,
  ) {
    this.way = new Way(game, bars);
    this.leaps = new Leaps(game, bout);
    this.shuns = new Shuns(game, bout);
    this.ducks = new Ducks(game);
    const make = game.race.entries[own]?.make;
    this.is = (make && CHARACTERS[make]) ?? ANYBODY;
    // as it is, and a little as it feels today
    const likes = (what: Doing): number => (this.is.likes[what] ?? 1) * (0.8 + game.roll() * 0.4);
    this.flings = new Flings(game, bout, this.is.aims);
    this.taste = {
      home: likes('home'),
      lot: likes('lot'),
      thing: likes('thing'),
      foe: likes('foe'),
      planet: likes('planet'),
      crate: likes('crate'),
      pad: likes('pad'),
      wonder: likes('wonder'),
      // all of them are after that
      bone: this.is.likes.bone ?? 1,
    };
    this.next = own * 0.05;
  }

  reset(): void {
    this.way.reset();
    this.goal = null;
    this.next = this.ready = this.until = this.at = this.leans = 0;
    // what it has had enough of it still has: that may be why it had to be put somewhere else
    this.ducks.reset();
    this.flings.reset();
    this.bout.thieves.goes(this.own, null);
  }

  drive(v: Vehicle, on: Sight): Controls {
    const { game, bout } = this;
    if (bout.over) return { ...idle(), brake: v.ahead > 20 };
    this.tires(v, on.dt);
    this.locks(v, on.dt);
    if (game.time >= this.next || this.done(v)) {
      this.next = game.time + THINKS.every;
      const was = this.goal;
      this.goal = this.thinks(v);
      const { goal } = this;
      if (goal?.kind === 'foe' && !(was?.kind === 'foe' && was.v === goal.v))
        this.wrong = 1 + (game.roll() * 2 - 1) * WRONG * (1 - this.is.aims);
      const to = goal?.kind === 'thing' ? goal.s : goal?.kind === 'foe' ? null : goal;
      this.bout.thieves.goes(this.own, this.after(v), to);
    }
    // whoever keeps by somebody has nothing else to do
    const by = this.goal?.kind === 'wing' ? bout.wings.hands(v, this.own, this.way, on.dt) : null;
    if (by) {
      this.ducks.hands(v, by);
      return by;
    }
    const c = this.goes(v, on);
    if (this.hops(v, c, on.dt)) c.jump = true;
    const own = !v.special || this.bout.tricks.first(v);
    c.big = own ? this.tries(v, on) : this.works(v, v.special!, on);
    if (this.game.world.air.slams) this.leaps.hands(v, c, this.aims());
    this.shuns.hands(v, c);
    this.ducks.hands(v, c);
    this.flings.hands(v, c, on.dt);
    return c;
  }

  /** Where it is going. */
  private aims(): Aim | null {
    const { goal } = this;
    if (goal?.kind === 'thing') return goal.s;
    return goal?.kind === 'foe' ? { x: goal.v.x, y: goal.v.y, who: goal.v } : goal;
  }

  /** Whom it is after, or whose planet. */
  private after(v: Vehicle): Prey | null {
    const { goal, bout } = this;
    if (goal?.kind === 'foe') return goal.v;
    return goal?.kind === 'planet' ? bout.planets[1 - v.team]! : null;
  }

  /** It has been at the same place for long, and there is nothing in that. */
  private tires(v: Vehicle, dt: number): void {
    const { goal } = this;
    const n = v.load!.n;
    if (n > this.had + TIRES.few || n < this.had) [this.had, this.at] = [n, 0];
    if (!goal || goal.kind === 'home' || goal.kind === 'foe' || goal.kind === 'wonder') return;
    if (goal.kind === 'bone' || goal.kind === 'wing') return;
    const { x, y } = goal.kind === 'thing' ? goal.s : goal;
    const near = TIRES.near + (goal.kind === 'thing' ? goal.s.reach : 0);
    const by = Math.hypot(x - v.x, y - v.y) < near;
    this.at = by ? this.at + dt : Math.max(0, this.at - dt);
    if (this.at < TIRES.after) return;
    this.rests(x, y, TIRES.rests);
    this.at = this.next = 0;
  }

  /** For so many seconds it leaves a place alone. */
  private rests(x: number, y: number, seconds: number): void {
    const { time } = this.game;
    this.dull = this.dull.filter((d) => d.until > time);
    this.dull.push({ x, y, until: time + seconds });
  }

  /** Nose to nose with somebody, and neither gives way: it looks for something else. */
  private locks(v: Vehicle, dt: number): void {
    const { game, goal } = this;
    const o = goal?.kind === 'foe' ? goal.v : null;
    const on = o && v.speed < LOCKED.slow && Math.hypot(o.x - v.x, o.y - v.y) < LOCKED.near;
    this.leans = on ? this.leans + dt : 0;
    if (!o || this.leans < LOCKED.after) return;
    this.bored = { v: o, until: game.time + LOCKED.rests };
    this.leans = this.next = 0;
  }

  /** Whether it jumps now, for no other reason than that it likes to. */
  private hops(v: Vehicle, c: Controls, dt: number): boolean {
    const { hops = 0 } = this.is;
    const to = this.aims();
    if (!hops || !to || v.flying || c.brake || v.ahead < HOPS.fast) return false;
    // where it leaps anyway there is no more to it
    if (this.game.world.air.slams || Math.hypot(to.x - v.x, to.y - v.y) < HOPS.far) return false;
    return this.game.roll() < (hops / 60) * dt;
  }

  /** Whether there is nothing more to what it is at. */
  private done(v: Vehicle): boolean {
    const { goal } = this;
    if (!goal) return true;
    if (goal.kind === 'thing') return goal.s.gone;
    if (goal.kind === 'foe') return !goal.v.alive;
    if (goal.kind === 'home') return !v.load?.n && this.bout.bone?.holder !== v;
    // somebody has it, or it lies elsewhere
    if (goal.kind === 'bone') return !this.bout.bone?.free;
    if (goal.kind === 'wing') return !this.bout.wings.of(this.own);
    if (goal.kind === 'wonder') return !this.bout.great?.still(goal.x, goal.y);
    if (goal.kind === 'crate' && v.special) return true;
    return Math.hypot(goal.x - v.x, goal.y - v.y) < (goal.kind === 'lot' ? 20 : 30);
  }

  private same(a: Goal): boolean {
    const b = this.goal;
    if (!b || a.kind !== b.kind) return false;
    if (a.kind === 'thing') return b.kind === 'thing' && a.s === b.s;
    if (a.kind === 'foe') return b.kind === 'foe' && a.v === b.v;
    return b.kind === a.kind && 'x' in b && a.x === b.x && a.y === b.y;
  }

  private thinks(v: Vehicle): Goal | null {
    const { game, bout, taste } = this;
    const { scrap } = bout;
    const by = bout.wings.of(this.own);
    if (by) return { kind: 'wing', x: by.x, y: by.y };
    const n = v.load?.n ?? 0;
    let best: Goal | null = null;
    let most = 0;
    const mates = game.people.filter((p) => p !== v && p.alive && !bout.foes(v, p));
    const ours = (k: number): boolean => !bout.teams || game.vehicles[k]!.team === v.team;
    /** What is left of what there is for this one, with others about who want it too. */
    const left = (x: number, y: number, cubes: number): number => {
      let k = bout.thieves.taken(this.own, x, y, ours) ? TAKEN : 1;
      if (cubes < LEAVES.least) return k;
      const mine = Math.hypot(x - v.x, y - v.y);
      for (const p of mates) {
        const far = Math.hypot(x - p.x, y - p.y);
        if (far < LEAVES.near && far < mine) k *= LEAVES.much;
      }
      return k;
    };
    // so many cubes for each second it takes to get them
    const weigh = (
      goal: Exclude<Goal, Wing>,
      x: number,
      y: number,
      cubes: number,
      more = 0,
    ): void => {
      const { takes, gets } = WORK[goal.kind];
      const fair =
        ((cubes * gets) / (takes + more + Math.hypot(x - v.x, y - v.y) / SEES.fast)) *
        taste[goal.kind] *
        bout.jobs.likes(this.own, goal.kind, x, y);
      // whatever is about it, that is not going to be it
      if (fair * bout.evens.most * THINKS.keeps <= most || this.leaves(goal, x, y)) return;
      const draws =
        goal.kind === 'home'
          ? 1
          : goal.kind === 'foe' && goal.v.driven
            ? bout.evens.wants(v, goal.v)
            : bout.evens.draws(v, x, y);
      const much =
        fair *
        draws *
        (SHARED.has(goal.kind) ? left(x, y, cubes) : 1) *
        (goal.kind === 'bone' && bout.thieves.taken(this.own, x, y, ours) ? BONE.goes : 1) *
        (this.same(goal) ? THINKS.keeps : 1);
      if (much > most) [best, most] = [goal, much];
    };
    const far = (x: number, y: number): number => Math.hypot(x - v.x, y - v.y);
    const room = v.load?.room ?? 0;

    const home = bout.home(v);
    const { bone } = bout;
    const gold = bone?.offers(v);
    if (gold) weigh({ kind: 'bone', x: gold.x, y: gold.y }, gold.x, gold.y, gold.cubes);
    // whoever has that has nothing else to do
    if (home && bone?.holder === v) return { kind: 'home', x: home.x, y: home.y };
    if (home && n > 6) {
      const off = far(home.x, home.y);
      // time to be off if it is to count at all
      const spare = LATE.spare + bout.finish.early(v);
      const late = bout.left < off / SEES.fast + spare && n >= LATE.worth;
      weigh(
        { kind: 'home', x: home.x, y: home.y },
        home.x,
        home.y,
        late ? 1e5 : (n + bout.stakes.pays(n)) * (1 + n / LOSES),
      );
    }
    const lot = room > 20 ? scrap.best(v.x, v.y, SEES.fast * WORK.lot.takes) : null;
    if (lot) weigh({ kind: 'lot', x: lot.x, y: lot.y }, lot.x, lot.y, Math.min(room, lot.n));
    const hot = bout.twists.is('boost');
    const flat = v.boost > FLAT.tank && n < FLAT.load;
    const armed = v.special !== null;
    const { robs = 0, guards = 0 } = this.is;
    const richest = robs
      ? Math.max(...game.vehicles.map((o) => (bout.foes(v, o) && o.alive ? o.load!.n : 0)))
      : 0;
    for (const o of game.vehicles) {
      if (!bout.foes(v, o) || !o.alive || o.safe > 0.5) continue;
      if (far(o.x, o.y) > SEES.foe || bout.housed(o, o.x, o.y, -20)) continue;
      if (this.bored?.v === o && game.time < this.bored.until) continue;
      const has = o.load?.n ?? 0;
      const holds = bone?.holder === o;
      // (one that nobody drives is slower with the bone on, so whoever goes for it gets there as they are)
      const by = armed ? HUNTS.armed : flat || (holds && !o.driven) ? 1 : HUNTS.bare;
      const alone = pow(holds ? BONE.share : HUNTS.share, bout.thieves.after(this.own, o));
      const much =
        (Math.min(room, has) + WORTH.foe + bout.stakes.draws(game.who(o))) *
          bout.thieves.worth(o, game.time, bout.teams) +
        (bone?.draws(o) ?? 0);
      const wants =
        bout.evens.hunts(o) *
        bout.finish.hunts *
        (bout.teams ? 1 : ALONE) *
        (hot ? TWISTED.foe : 1);
      // whoever is after one of ours that somebody drives
      const on = o.driven ? null : bout.thieves.of(game.vehicles.indexOf(o));
      const helps = on !== null && mates.some((p) => p === on);
      let more = game.feud?.wants(v, o) ?? 1;
      if (helps && game.calms) more *= HELPS.calm;
      // (whoever has the bone is gone for wherever that is)
      else more *= (holds ? 1 : bout.evens.shows(o)) * (helps ? HELPS.foe : 1);
      if (on && on === bone?.holder && !bout.foes(v, bone.holder)) more *= BONE.helps;
      if (bone?.seeks(o)) more *= BONE.stops;
      if (robs && has === richest) more *= 1 + robs;
      if (guards && home && Math.hypot(o.x - home.x, o.y - home.y) < GUARDS) more *= 1 + guards;
      more *= bout.jobs.wants(this.own, o, holds);
      weigh({ kind: 'foe', v: o }, o.x, o.y, much * by * alone * wants * more);
    }
    if (!v.special) {
      const much = bout.tricks.ready(v) ? WORTH.more : WORTH.arms;
      for (const c of game.crates.all)
        if (far(c.x, c.y) < SEES.crate && game.crates.there(c))
          weigh({ kind: 'crate', x: c.x, y: c.y }, c.x, c.y, much);
    }
    if (v.boost < 0.4)
      for (const p of bout.pads.all)
        if (far(p.x, p.y) < SEES.crate && bout.pads.there(p))
          weigh({ kind: 'pad', x: p.x, y: p.y }, p.x, p.y, WORTH.pad * (p.big ? 2 : 1));
    game.world.near(v.x, v.y, SEES.thing, (s) => {
      const { hold, launches } = s.model.kind;
      if (hold === 'none' || launches === 'row' || bout.rim(s)) return;
      // what those are worth they say themselves
      if (launches === 'shot' || launches === 'helm' || launches === 'herd') return;
      // and what does not give way to them now is a rock
      if (launches === 'one' && !bout.stage.yields(v, launches)) return;
      const h = bout.home(v);
      if (h && Math.hypot(s.x - h.x, s.y - h.y) < h.r) return;
      weigh({ kind: 'thing', s }, s.x, s.y, Math.min(room, scrap.worth(s)));
    });
    const offer = bout.stage.offers(v);
    if (offer) {
      const { x, y, cubes, lit } = offer;
      weigh({ kind: lit ? 'lot' : 'wonder', x, y }, x, y, Math.min(room, cubes));
    }
    const { rain } = bout.twists;
    if (rain)
      weigh({ kind: 'lot', x: rain.x, y: rain.y }, rain.x, rain.y, Math.min(room, rain.cubes));
    const { prize } = bout.drops;
    if (prize) weigh({ kind: 'thing', s: prize }, prize.x, prize.y, scrap.worth(prize));
    if (!best && !home) best = { kind: 'lot', x: 0, y: 0 };
    for (const p of bout.planets) {
      if (p.k === v.team || !p.alive) continue;
      const ahead = p.n > bout.planets[v.team]!.n ? 1.3 : 1;
      // not all of a side at once
      const bare = bout.twists.is('raid');
      const share = bare ? TWISTED.share : RAIDS.share;
      const others = bout.thieves.after(this.own, p);
      const along =
        !others && mates.some((m) => Math.hypot(m.x - p.x, m.y - p.y) < HELPS.near && heads(m, p));
      const alone = (along ? HELPS.planet : pow(share, others)) * (bare ? TWISTED.planet : 1);
      const dares = bout.evens.raids(v) * bout.finish.dares;
      const goes = (armed ? RAIDS.armed : RAIDS.bare) * dares * alone;
      weigh(
        { kind: 'planet', x: p.x, y: p.y },
        p.x,
        p.y,
        Math.min(room / WORK.planet.gets, WORTH.planet, p.n) * ahead * goes,
        // it is a long way home with it
        Math.hypot(p.x - home!.x, p.y - home!.y) / SEES.fast / 2,
      );
    }
    return best;
  }

  /** Whether it has had enough of what is there. */
  private leaves({ kind }: Goal, x: number, y: number): boolean {
    if (kind === 'home' || kind === 'foe') return false;
    const { time } = this.game;
    return this.dull.some((d) => d.until > time && Math.hypot(x - d.x, y - d.y) < TIRES.wide);
  }

  /** Whether it is on its way out of something at the other side. */
  private runs(v: Vehicle, goal: Goal, off: number): boolean {
    const { time } = this.game;
    if (time < this.until) return v.speed > RUNS.least;
    const stands = goal.kind === 'thing' && goal.s.model.kind.hold === 'fixed';
    if (off > RUNS.near || !(stands || goal.kind === 'planet')) return false;
    this.out = v.speed > RUNS.least ? Math.atan2(v.vy, v.vx) : v.a;
    this.until = time + RUNS.on;
    if (goal.kind === 'planet' && !this.bout.twists.is('raid'))
      this.rests(goal.x, goal.y, this.bout.jobs.rests(this.own) ?? RAIDS.rests);
    return true;
  }

  private goes(v: Vehicle, on: Sight): Controls {
    const { goal } = this;
    const top = v.spec.top * (v.tuned?.zip ?? 1);
    if (!goal) return this.way.go(v, 0, 0, top * 0.7, on.dt);
    if (goal.kind === 'home') {
      const { x, y } = goal;
      const off = Math.hypot(v.x - x, v.y - y);
      const fast = off < HOME.from ? HOME.fast : top * 1.5;
      const c = this.way.go(v, x, y, Math.min(fast, round(v, x, y)), on.dt);
      c.boost = off > 520 && v.boost > 0.2;
      c.jump = this.way.held;
      return c;
    }
    let { x, y } = goal.kind === 'thing' ? goal.s : goal.kind === 'foe' ? goal.v : goal;
    if (goal.kind === 'foe') {
      const { v: o } = goal;
      const t = Math.min(1.1, (Math.hypot(o.x - v.x, o.y - v.y) / 520) * this.wrong);
      const { bone } = this.bout;
      const cuts = bone?.holder === o ? bone.cuts(v) : null;
      [x, y] = cuts ? [cuts.x, cuts.y] : [o.x + o.vx * t, o.y + o.vy * t];
    }
    const off = Math.hypot(x - v.x, y - v.y);
    if (this.runs(v, goal, off))
      return { ...idle(), gas: 1, want: this.out, boost: v.boost > 0.03 };
    const c = this.way.go(v, x, y, Math.min(top * 1.5, round(v, x, y)), on.dt);
    c.jump = this.way.held;
    const a = Math.atan2(y - v.y, x - v.x);
    const { kind } = goal;
    const straight = kind === 'foe' ? 300 : kind === 'thing' || kind === 'wonder' ? STRAIGHT : 0;
    if (off < straight && !c.brake && Math.abs(turn(v.a, a)) < 1) c.want = a;
    c.boost =
      v.boost > (v.boosting ? 0.03 : 0.55) &&
      off > (goal.kind === 'planet' ? 60 : 420) &&
      Math.abs(turn(v.a, a)) < 0.3;
    if (goal.kind === 'planet' && Math.abs(turn(v.a, a)) < 0.4) {
      if (off < 900 && v.boost > 0.03) c.boost = true;
      if (off > JUMPS.from && off < JUMPS.to && v.ahead > 200) c.jump = true;
    }
    // flat out, or it only knocks
    if (goal.kind === 'foe' && off < FLAT.from && Math.abs(turn(v.a, a)) < 0.45)
      c.boost = v.boost > 0.02;
    return c;
  }

  /** Whether now is the time for the trick of its own: there is somebody it would strike, and it has
   * seen that. */
  private tries(v: Vehicle, on: Sight): boolean {
    const { tricks } = this.bout;
    if (!tricks.ready(v) || this.bout.housed(v, v.x, v.y) || !tricks.apt(v, 1)) return false;
    return this.game.roll() < on.dt * SEIZES && this.lets(v);
  }

  /** Whether it is its turn to let something go before the eyes of whoever drives: then it does. */
  private lets(v: Vehicle): boolean {
    const { stage } = this.bout;
    if (!stage.may(v, v.prey) || !this.bout.jobs.dares(v, v.prey)) return false;
    stage.lets(v, v.prey);
    return true;
  }

  /** Whether now is the time for what it has out of a black crate. */
  private works(
    v: Vehicle,
    { kind, on: goes }: NonNullable<Vehicle['special']>,
    on: Sight,
  ): boolean {
    const { game, bout } = this;
    if (goes || game.time < this.ready) return false;
    // nobody keeps one for ever
    if (!this.time(v, kind) && game.roll() > on.dt * 0.03) return false;
    if (!this.lets(v)) return false;
    const waits = bout.twists.armed ? TWISTED.waits : bout.evens.waits(v);
    this.ready = game.time + (WAITS.least + game.roll() * WAITS.more) * waits;
    return !bout.housed(v, v.x, v.y);
  }

  private time(v: Vehicle, kind: Arm): boolean {
    const { game, bout } = this;
    const { prey } = v;
    const planet = Math.min(
      ...bout.planets.map((p) =>
        p.k === v.team || !p.alive ? Infinity : Math.hypot(p.x - v.x, p.y - v.y),
      ),
    );
    /** Those who are to be had: so near, and no further beside its nose than that. */
    const about = (far: number, off: number, has: number): Vehicle[] =>
      game.vehicles.filter(
        (o) =>
          o.alive &&
          o.safe <= 0 &&
          bout.foes(v, o) &&
          o.load!.n >= has &&
          !bout.housed(o, o.x, o.y) &&
          Math.hypot(o.x - v.x, o.y - v.y) < far &&
          Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x))) < off,
      );
    if (kind === 'wave' || kind === 'ball') {
      const { far, has } = ABOUT[kind];
      if (kind === 'wave' && (game.arms.missiles.comes(v)?.in ?? 9) < SAVES) return true;
      const near = about(far, 9, 0).filter((o) => o.up < 20);
      const all = near.reduce((n, o) => n + o.load!.n, 0);
      return all > has || (kind === 'ball' && planet < ABOUT.planet);
    }
    const how = SHOOTS[kind];
    if (!how) return false;
    if (prey instanceof Planet) {
      const off = Math.abs(turn(v.a, Math.atan2(prey.y - v.y, prey.x - v.x)));
      return planet < how.planet && off < how.off;
    }
    const all = about(how.far, how.off, how.has);
    if (kind !== 'missile' && kind !== 'hook' && kind !== 'laser') return all.length > 0;
    // these go for the one it aims at
    const o = all.find((one) => one === prey);
    if (!o || Math.hypot(o.x - v.x, o.y - v.y) < (how.least ?? 0)) return false;
    return kind !== 'missile' || game.arms.missiles.may(o);
  }
}
