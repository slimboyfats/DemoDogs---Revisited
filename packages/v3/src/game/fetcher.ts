import { sq } from '../engine/exact';
import type { Solid } from '../world/solid';
import { turn } from '../world/course';
import { Heap, RIM, type Bout } from './bout';
import type { Game } from './game';
import { FULL } from './load';
import type { Mind } from './minds';
import type { Sight } from './rival';
import { idle, type Controls, type Vehicle } from './vehicle';
import { Way } from './way';

/** What one is about to do: bring home what it has, gather what lies there, drive through something,
 * go for somebody, for a heap that is not theirs, for a crate, or for something for the tank. */
type Goal =
  | {
      readonly kind: 'home' | 'lot' | 'heap' | 'crate' | 'pad';
      readonly x: number;
      readonly y: number;
    }
  | { readonly kind: 'thing'; readonly s: Solid }
  | { readonly kind: 'foe'; readonly v: Vehicle };

/** How often it makes up its mind, in seconds, and how much rather it stays with what it is at. */
const THINKS = { every: 0.4, keeps: 1.3 } as const;
/** Seconds each of them takes once one is there, and what part of what there is one gets of it. */
const WORK = {
  home: { takes: 1.4, gets: 0.42 },
  lot: { takes: 0.5, gets: 0.8 },
  thing: { takes: 0.5, gets: 0.6 },
  foe: { takes: 2, gets: 0.5 },
  heap: { takes: 2.6, gets: 0.16 },
  crate: { takes: 0.4, gets: 1 },
  pad: { takes: 0.4, gets: 1 },
} as const;
/** What there is to be had of a foe besides its pile, the most a heap gives at one go, and what
 * crates and plates are worth, in cubes. */
const WORTH = { foe: 40, heap: 620, arms: 60, pad: 20 } as const;
/** How far off it still thinks of somebody, of things, and of crates and plates; and how fast it
 * gets anywhere, about, in blocks a second. */
const SEES = { foe: 1500, thing: 1100, crate: 1300, fast: 380 } as const;
/** From how near one drives straight at what it is after, whatever it is. */
const STRAIGHT = 230;
/** To blow somebody up one has to be flat out: with so much in the tank, and not much on it, one goes
 * for that, from so far off. What it is worth to go for one who has a driver, who is to have a good
 * time of it. */
const FLAT = { tank: 0.42, load: 270, from: 760, driver: 0.9 } as const;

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
  private round = 1;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    own: number,
  ) {
    this.way = new Way(game, bars);
    const roll = (): number => 0.6 + game.roll() * 0.8;
    this.taste = {
      home: 0.8 + game.roll() * 0.5,
      lot: roll(),
      thing: roll(),
      foe: roll(),
      heap: roll(),
      crate: roll(),
      pad: 1,
    };
    this.next = own * 0.05;
    this.round = own % 2 ? 1 : -1;
  }

  reset(): void {
    this.way.reset();
    this.goal = null;
    this.next = 0;
  }

  drive(v: Vehicle, on: Sight): Controls {
    const { game } = this;
    if (this.bout.over) return { ...idle(), brake: v.ahead > 20 };
    if (game.time >= this.next || this.done(v)) {
      this.next = game.time + THINKS.every;
      this.goal = this.thinks(v);
    }
    const c = this.goes(v, on);
    if (v.special) c.big = this.works(v, on);
    return c;
  }

  /** Whether there is nothing more to what it is at. */
  private done(v: Vehicle): boolean {
    const { goal } = this;
    if (!goal) return true;
    if (goal.kind === 'thing') return goal.s.gone;
    if (goal.kind === 'foe') return !goal.v.alive;
    if (goal.kind === 'home') return !v.load?.n;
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
      const much =
        ((cubes * gets) / (takes + more + Math.hypot(x - v.x, y - v.y) / SEES.fast)) *
        taste[goal.kind] *
        (this.same(goal) ? THINKS.keeps : 1);
      if (much > most) [best, most] = [goal, much];
    };
    const far = (x: number, y: number): number => Math.hypot(x - v.x, y - v.y);
    const room = FULL - n;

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
      if (far(o.x, o.y) > SEES.foe) continue;
      const has = (o.load?.n ?? 0) + WORTH.foe;
      const by = (flat ? 1.1 : v.special ? 0.8 : 0.3) * (o.driven ? FLAT.driver : 1);
      weigh({ kind: 'foe', v: o }, o.x, o.y, has * by);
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
      if (RIM.test(s.model.name) || s.model.kind.hold === 'none') return;
      const h = bout.home(v);
      if (h && Math.hypot(s.x - h.x, s.y - h.y) < h.r) return;
      weigh({ kind: 'thing', s }, s.x, s.y, Math.min(room, scrap.worth(s)));
    });
    const { prize } = bout.drops;
    if (prize) weigh({ kind: 'thing', s: prize }, prize.x, prize.y, scrap.worth(prize));
    if (!best && !home) best = { kind: 'lot', x: 0, y: 0 };
    for (const h of bout.teams ? bout.heaps : []) {
      if (h.k === v.team || !h.alive) continue;
      const lies = scrap.held[h.k]!;
      const ahead = lies > scrap.held[v.team]! ? 1.3 : 1;
      const armed = v.special ? 1.2 : 0.6;
      const back = far(h.x, h.y) + Math.hypot(h.x - home!.x, h.y - home!.y);
      weigh(
        { kind: 'heap', x: h.x, y: h.y },
        h.x,
        h.y,
        Math.min(room / WORK.heap.gets, WORTH.heap, lies) * ahead * armed,
        // it is a long way home with it
        (back - far(h.x, h.y)) / SEES.fast / 2,
      );
    }
    return best;
  }

  private goes(v: Vehicle, on: Sight): Controls {
    const { goal, bout } = this;
    const top = v.spec.top * (v.tuned?.zip ?? 1);
    if (!goal) return this.way.go(v, 0, 0, top * 0.7, on.dt);
    if (goal.kind === 'home') {
      // round the heap, not through it
      const off = Math.hypot(v.x - goal.x, v.y - goal.y) || 1;
      const keeps = 62;
      if (off < keeps + 34) {
        const a = Math.atan2(v.y - goal.y, v.x - goal.x) + this.round * 0.9;
        return this.way.go(
          v,
          goal.x + Math.cos(a) * keeps,
          goal.y + Math.sin(a) * keeps,
          130,
          on.dt,
        );
      }
      const k = keeps / off;
      const [x, y] = [goal.x + (v.x - goal.x) * k, goal.y + (v.y - goal.y) * k];
      const c = this.way.go(v, x, y, off < 330 ? 210 : Math.min(top * 1.5, round(v, x, y)), on.dt);
      c.boost = off > 520 && v.boost > 0.2;
      c.jump = this.way.held;
      return c;
    }
    let { x, y } = goal.kind === 'thing' ? goal.s : goal.kind === 'foe' ? goal.v : goal;
    if (goal.kind === 'foe') {
      const { v: o } = goal;
      const t = Math.min(1.1, Math.hypot(o.x - v.x, o.y - v.y) / 520);
      [x, y] = [o.x + o.vx * t, o.y + o.vy * t];
    }
    const off = Math.hypot(x - v.x, y - v.y);
    const c = this.way.go(v, x, y, Math.min(top * 1.5, round(v, x, y)), on.dt);
    c.jump = this.way.held;
    const a = Math.atan2(y - v.y, x - v.x);
    const straight = goal.kind === 'foe' ? 300 : goal.kind === 'thing' ? STRAIGHT : 0;
    if (off < straight && !c.brake && Math.abs(turn(v.a, a)) < 1) c.want = a;
    c.boost =
      v.boost > (v.boosting ? 0.03 : 0.55) &&
      off > (goal.kind === 'heap' ? 60 : 420) &&
      Math.abs(turn(v.a, a)) < 0.3;
    if (goal.kind === 'heap' && off < bout.arena.homes[0]!.r + 80 && v.boost > 0.1) c.boost = true;
    // flat out, or it only knocks
    if (goal.kind === 'foe' && off < FLAT.from && Math.abs(turn(v.a, a)) < 0.45)
      c.boost = v.boost > 0.02;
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
    const heap = v.prey instanceof Heap ? Math.hypot(v.prey.x - v.x, v.prey.y - v.y) : Infinity;
    // nobody keeps one for ever
    const tired = game.roll() < on.dt * 0.03;
    if (kind === 'magnet') {
      const theirs = about(230, 9).reduce((n, o) => n + (o.load?.n ?? 0), 0);
      const lies = bout.scrap.best(v.x, v.y, 30);
      const near = lies && Math.hypot(lies.x - v.x, lies.y - v.y) < 200 ? lies.n : 0;
      return tired || theirs > 60 || near > 40 || heap < 260;
    }
    if (kind === 'glove')
      return about(200, 0.32).some(
        (o) => Math.hypot(o.x - v.x, o.y - v.y) < 175 + o.spec.hull.long,
      );
    const far = kind === 'twister' ? 800 : kind === 'salvo' ? 620 : 560;
    return tired || heap < far * 0.7 || about(far, 0.55).some((o) => o.load!.n > 25);
  }
}
