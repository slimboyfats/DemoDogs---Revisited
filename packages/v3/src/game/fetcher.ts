import { pow, sq } from '../engine/exact';
import type { Solid } from '../world/solid';
import { turn } from '../world/course';
import type { Bout } from './bout';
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
      readonly kind: 'home' | 'lot' | 'planet' | 'crate' | 'pad' | 'wonder';
      readonly x: number;
      readonly y: number;
    }
  | { readonly kind: 'thing'; readonly s: Solid }
  | { readonly kind: 'foe'; readonly v: Vehicle };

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
} as const;
/** What there is to be had of a foe besides its pile, the most a planet gives at one go, and what
 * crates and plates are worth, in cubes. */
const WORTH = { foe: 45, planet: 1100, arms: 110, pad: 40 } as const;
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
/** Whoever has as many on is robbed: one keeps that far behind them and pulls it off, from further
 * off than `from` as fast as it can. How much less one goes for somebody for each of the others that
 * is after them already. */
const TAILS = { least: 40, back: 74, from: 240, share: 0.4 } as const;
/** Where everyone is against everyone one goes for others that much less: there are so many of them. */
const ALONE = 0.45;
/** And one that is robbed itself, of as many, has had enough after some time: it shoots off with what
 * is in the tank, and hops about so many times a second. */
const FLEES = { least: 40, minds: 0.7, more: 1.1, hops: 0.8 } as const;
/** What part of that where a jump takes one out of everybody's reach. */
const SOARS = 0.25;

/** Who brings something home drives right under what hangs there, about so fast from so near on. Who
 * wants some of what the others have there comes flat out, and jumps so far off, right into it. */
const HOME = { fast: 330, from: 420 } as const;
const JUMPS = { from: 190, to: 330 } as const;
/** How much one dares go there, with something out of a crate and without; and what is left of that
 * for each of its side that is on its way there already. */
const RAIDS = { armed: 1.1, bare: 0.9, share: 0.25 } as const;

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
  private readonly taste: Readonly<Record<Goal['kind'], number>>;
  /** For how many seconds somebody has had hold of it, and how many of those it puts up with. */
  private robbed = 0;
  private readonly bears: number;
  /** How it leaps, where there is hardly anything to pull it down; and how it keeps out of the way of
   * what rolls about. */
  private readonly leaps: Leaps | null;
  private readonly shuns: Shuns;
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
    this.leaps = game.world.air.slams ? new Leaps(game, bout) : null;
    this.shuns = new Shuns(game, bout);
    const roll = (): number => 0.6 + game.roll() * 0.8;
    this.taste = {
      home: 0.8 + game.roll() * 0.5,
      lot: roll(),
      thing: roll(),
      foe: roll(),
      planet: roll(),
      crate: roll(),
      pad: 1,
      wonder: roll(),
    };
    this.bears = FLEES.minds + game.roll() * FLEES.more;
    this.next = own * 0.05;
  }

  reset(): void {
    this.way.reset();
    this.goal = null;
    this.next = this.robbed = this.until = this.at = 0;
    this.dull.length = 0;
    this.bout.thieves.goes(this.own, null);
  }

  drive(v: Vehicle, on: Sight): Controls {
    const { game } = this;
    if (this.bout.over) return { ...idle(), brake: v.ahead > 20 };
    this.tires(v, on.dt);
    if (game.time >= this.next || this.done(v)) {
      this.next = game.time + THINKS.every;
      this.goal = this.thinks(v);
      this.bout.thieves.goes(this.own, this.after(v));
    }
    const c = this.goes(v, on);
    if (v.special) c.big = this.works(v, on);
    this.flees(v, c, on.dt);
    this.leaps?.hands(v, c, this.aims());
    this.shuns.hands(v, c);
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

  /** One that has somebody on its tail gets away from them, once it has noticed. */
  private flees(v: Vehicle, c: Controls, dt: number): void {
    const { game, bout } = this;
    const held = v.load!.n > FLEES.least && bout.thieves.robber(v) !== null;
    this.robbed = held ? this.robbed + dt : Math.max(0, this.robbed - dt * 0.5);
    if (this.robbed < this.bears) return;
    if (v.boost > 0.03 && !c.brake) c.boost = true;
    if (held && game.roll() < dt * FLEES.hops * (this.leaps ? SOARS : 1)) c.jump = true;
  }

  /** It has been at the same place for long, and there is nothing in that. */
  private tires(v: Vehicle, dt: number): void {
    const { game, goal } = this;
    const n = v.load!.n;
    if (n > this.had + TIRES.few || n < this.had) [this.had, this.at] = [n, 0];
    if (!goal || goal.kind === 'home' || goal.kind === 'foe' || goal.kind === 'wonder') return;
    const { x, y } = goal.kind === 'thing' ? goal.s : goal;
    const near = TIRES.near + (goal.kind === 'thing' ? goal.s.reach : 0);
    const by = Math.hypot(x - v.x, y - v.y) < near;
    this.at = by ? this.at + dt : Math.max(0, this.at - dt);
    if (this.at < TIRES.after) return;
    this.dull = this.dull.filter((d) => d.until > game.time);
    this.dull.push({ x, y, until: game.time + TIRES.rests });
    this.at = this.next = 0;
  }

  /** Whether there is nothing more to what it is at. */
  private done(v: Vehicle): boolean {
    const { goal } = this;
    if (!goal) return true;
    if (goal.kind === 'thing') return goal.s.gone;
    if (goal.kind === 'foe') return !goal.v.alive;
    if (goal.kind === 'home') return !v.load?.n;
    if (goal.kind === 'wonder') return !this.bout.wonder?.still(goal.x, goal.y);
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
    const n = v.load?.n ?? 0;
    let best: Goal | null = null;
    let most = 0;
    // so many cubes for each second it takes to get them
    const weigh = (goal: Goal, x: number, y: number, cubes: number, more = 0): void => {
      const { takes, gets } = WORK[goal.kind];
      if (this.leaves(goal, x, y)) return;
      const much =
        ((cubes * gets) / (takes + more + Math.hypot(x - v.x, y - v.y) / SEES.fast)) *
        taste[goal.kind] *
        (this.same(goal) ? THINKS.keeps : 1);
      if (much > most) [best, most] = [goal, much];
    };
    const far = (x: number, y: number): number => Math.hypot(x - v.x, y - v.y);
    const room = v.load?.room ?? 0;

    const home = bout.home(v);
    if (home && n > 6) {
      const off = far(home.x, home.y);
      // time to be off if it is to count at all
      const late = bout.left < off / SEES.fast + 7;
      weigh({ kind: 'home', x: home.x, y: home.y }, home.x, home.y, late ? 1e5 : n);
    }
    const lot = room > 20 ? scrap.best(v.x, v.y, SEES.fast * WORK.lot.takes) : null;
    if (lot) weigh({ kind: 'lot', x: lot.x, y: lot.y }, lot.x, lot.y, Math.min(room, lot.n));
    const flat = v.boost > FLAT.tank && n < FLAT.load;
    for (const o of game.vehicles) {
      if (!bout.foes(v, o) || !o.alive || o.safe > 0.5) continue;
      if (far(o.x, o.y) > SEES.foe || bout.housed(o, o.x, o.y, -20)) continue;
      const has = o.load?.n ?? 0;
      const by = flat || v.special ? 1 : has < TAILS.least ? 0.3 : 0.8;
      const alone = pow(TAILS.share, bout.thieves.after(this.own, o));
      const much = Math.min(room, has) + WORTH.foe;
      const wants = bout.evens.hunts(o) * (bout.teams ? 1 : ALONE);
      weigh({ kind: 'foe', v: o }, o.x, o.y, much * by * alone * wants);
    }
    if (!v.special)
      for (const c of game.crates.all)
        if (far(c.x, c.y) < SEES.crate && game.crates.there(c))
          weigh({ kind: 'crate', x: c.x, y: c.y }, c.x, c.y, WORTH.arms);
    if (v.boost < 0.4)
      for (const p of bout.pads.all)
        if (far(p.x, p.y) < SEES.crate && bout.pads.there(p))
          weigh({ kind: 'pad', x: p.x, y: p.y }, p.x, p.y, WORTH.pad * (p.big ? 2 : 1));
    game.world.near(v.x, v.y, SEES.thing, (s) => {
      const { hold, launches } = s.model.kind;
      if (hold === 'none' || launches === 'row' || bout.rim(s)) return;
      const h = bout.home(v);
      if (h && Math.hypot(s.x - h.x, s.y - h.y) < h.r) return;
      weigh({ kind: 'thing', s }, s.x, s.y, Math.min(room, scrap.worth(s)));
    });
    const offer = bout.wonder?.offers(v);
    if (offer) {
      const { x, y, cubes, lit } = offer;
      weigh({ kind: lit ? 'lot' : 'wonder', x, y }, x, y, Math.min(room, cubes));
    }
    const { prize } = bout.drops;
    if (prize) weigh({ kind: 'thing', s: prize }, prize.x, prize.y, scrap.worth(prize));
    if (!best && !home) best = { kind: 'lot', x: 0, y: 0 };
    for (const p of bout.planets) {
      if (p.k === v.team || !p.alive) continue;
      const ahead = p.n > bout.planets[v.team]!.n ? 1.3 : 1;
      // not all of a side at once
      const alone = pow(RAIDS.share, bout.thieves.after(this.own, p));
      const armed = (v.special ? RAIDS.armed : RAIDS.bare) * bout.evens.raids(v) * alone;
      weigh(
        { kind: 'planet', x: p.x, y: p.y },
        p.x,
        p.y,
        Math.min(room / WORK.planet.gets, WORTH.planet, p.n) * ahead * armed,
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
    if (goal.kind === 'foe' && this.tails(v, goal.v)) return this.trails(v, goal.v, on.dt);
    let { x, y } = goal.kind === 'thing' ? goal.s : goal.kind === 'foe' ? goal.v : goal;
    if (goal.kind === 'foe') {
      const { v: o } = goal;
      const t = Math.min(1.1, Math.hypot(o.x - v.x, o.y - v.y) / 520);
      [x, y] = [o.x + o.vx * t, o.y + o.vy * t];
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

  /** Whether one robs somebody, and does not blow them up. */
  private tails(v: Vehicle, o: Vehicle): boolean {
    if ((o.load?.n ?? 0) < TAILS.least || v.load!.full) return false;
    return v.boost < FLAT.tank || this.taste.foe < 1 || this.bout.thieves.robs(this.own) === o;
  }

  /** Close behind somebody, for as long as they have something on. */
  private trails(v: Vehicle, o: Vehicle, dt: number): Controls {
    const top = v.spec.top * (v.tuned?.zip ?? 1);
    const off = Math.hypot(o.x - v.x, o.y - v.y);
    const t = Math.min(0.9, off / 700);
    const [x, y] = [o.x + o.vx * t, o.y + o.vy * t];
    const near = off < TAILS.from;
    const fast = near ? Math.max(120, o.speed + (off - TAILS.back) * 2.4) : top * 1.5;
    const c = this.way.go(v, x, y, Math.min(fast, near ? top * 1.5 : round(v, x, y)), dt);
    const a = Math.atan2(y - v.y, x - v.x);
    const beside = Math.abs(turn(v.a, a));
    if (near && !c.brake && beside < 1) c.want = a;
    c.jump = this.way.held;
    c.boost = off > TAILS.from && beside < 0.35 && v.boost > (v.boosting ? 0.03 : 0.3);
    return c;
  }

  /** Whether now is the time for what it has out of a black crate. */
  private works(v: Vehicle, on: Sight): boolean {
    const { game, bout } = this;
    const { kind } = v.special!;
    const about = (far: number, side: number): Vehicle[] =>
      game.vehicles.filter(
        (o) =>
          o.alive &&
          o.safe <= 0 &&
          bout.foes(v, o) &&
          Math.hypot(o.x - v.x, o.y - v.y) < far &&
          Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x))) < side,
      );
    const planet = v.prey instanceof Planet ? Math.hypot(v.prey.x - v.x, v.prey.y - v.y) : Infinity;
    // nobody keeps one for ever
    const tired = game.roll() < on.dt * 0.03;
    if (kind === 'magnet') {
      const theirs = about(230, 9).reduce((n, o) => n + (o.load?.n ?? 0), 0);
      const lies = bout.scrap.best(v.x, v.y, 30);
      const near = lies && Math.hypot(lies.x - v.x, lies.y - v.y) < 200 ? lies.n : 0;
      return tired || theirs > 60 || near > 40 || planet < 260;
    }
    if (kind === 'glove')
      return about(200, 0.32).some(
        (o) => Math.hypot(o.x - v.x, o.y - v.y) < 175 + o.spec.hull.long,
      );
    const far = kind === 'twister' ? 800 : kind === 'salvo' ? 620 : 560;
    return tired || planet < far * 0.7 || about(far, 0.55).some((o) => o.load!.n > 25);
  }
}
