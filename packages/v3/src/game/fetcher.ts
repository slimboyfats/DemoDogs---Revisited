import type { Solid } from '../world/solid';
import { turn } from '../world/course';
import { Heap, Mark, RIM, type Bout } from './bout';
import type { Game } from './game';
import { FULL } from './load';
import type { Mind } from './minds';
import type { Sight } from './rival';
import { idle, type Controls, type Vehicle } from './vehicle';
import { Way } from './way';

/** What one is about to do: bring home what it has, gather what lies there, blow something up, go for
 * somebody, for a heap that is not theirs, for a crate, or for something for the tank. */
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
/** How much each of them is to one's liking, before each one's own taste. */
const LIKES = {
  home: 2.1,
  lot: 1,
  thing: 0.62,
  foe: 0.6,
  heap: 0.75,
  crate: 0.8,
  pad: 0.7,
} as const;
/** How far off it still thinks of somebody, of things, and of crates and plates; and how fast it
 * gets anywhere, about, in blocks a second. */
const SEES = { foe: 1300, thing: 620, crate: 1100, fast: 360 } as const;
/** From how near one drives straight at what it is after, whatever it is. */
const STRAIGHT = 230;

/** Trees and houses give way to whoever comes fast enough, and there are cubes in them: they are
 * hardly in the way then. */
const bars = ({ model }: Solid, v: Vehicle): number => {
  const { snaps, hollow } = model.kind;
  const hard = v.ahead * v.spec.ram;
  if (snaps) return hard > 320 ? 0.15 : hard > 220 ? 0.5 : 1;
  return hollow && hard > 260 ? 0.3 : 1;
};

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
    this.fights(v, c, on);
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
    const weigh = (goal: Goal, worth: number): void => {
      const much =
        worth * LIKES[goal.kind] * taste[goal.kind] * (this.same(goal) ? THINKS.keeps : 1);
      if (much > most) [best, most] = [goal, much];
    };
    const far = (x: number, y: number): number => Math.hypot(x - v.x, y - v.y);
    const room = 1 - n / FULL;

    const home = bout.home(v);
    if (home && n > 10) {
      const off = far(home.x, home.y);
      // time to be off if it is to count at all
      const late = bout.left < off / SEES.fast + 7;
      const near = off < home.r + 90 ? 0.4 : 0;
      weigh({ kind: 'home', x: home.x, y: home.y }, (n / FULL) * 1.6 + near + (late ? 9 : 0));
    }
    const lot = room > 0.04 ? scrap.best(v.x, v.y) : null;
    if (lot) weigh({ kind: 'lot', x: lot.x, y: lot.y }, lot.worth * 1.2 * Math.min(1, room * 3));
    for (const o of game.vehicles) {
      if (!bout.foes(v, o) || !o.alive || o.safe > 0.5) continue;
      const off = far(o.x, o.y);
      if (off > SEES.foe) continue;
      weigh({ kind: 'foe', v: o }, (50 + (o.load?.n ?? 0) * 1.5) / (300 + off));
    }
    if (!v.special)
      for (const c of game.crates.all) {
        const off = far(c.x, c.y);
        if (off > SEES.crate || !game.crates.there(c)) continue;
        const good = c.what === 'repair' ? (v.hurt ? 260 : 0) : c.what === 'rockets' ? 40 : 110;
        weigh({ kind: 'crate', x: c.x, y: c.y }, good / (220 + off));
      }
    if (v.boost < 0.4)
      for (const p of bout.pads.all) {
        const off = far(p.x, p.y);
        if (off < SEES.crate && bout.pads.there(p))
          weigh({ kind: 'pad', x: p.x, y: p.y }, (p.big ? 150 : 60) / (220 + off));
      }
    game.world.near(v.x, v.y, SEES.thing, (s) => {
      if (RIM.test(s.model.name) || s.model.kind.hold === 'none') return;
      const h = bout.home(v);
      if (h && Math.hypot(s.x - h.x, s.y - h.y) < h.r) return;
      weigh({ kind: 'thing', s }, (Math.min(140, scrap.worth(s)) / (260 + far(s.x, s.y))) * room);
    });
    if (!best && !home) weigh({ kind: 'lot', x: 0, y: 0 }, 0.01);
    for (const h of bout.teams ? bout.heaps : []) {
      if (h.k === v.team || !h.alive) continue;
      const lies = scrap.held[h.k]!;
      const ahead = lies > scrap.held[v.team]! ? 1.35 : 1;
      weigh(
        { kind: 'heap', x: h.x, y: h.y },
        ((Math.min(1, lies / 500) * ahead * 900) / (900 + far(h.x, h.y))) *
          (v.rockets ? 1 : 0.55) *
          room,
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
      const c = this.way.go(v, x, y, off < 330 ? 210 : top * 1.5, on.dt);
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
    const c = this.way.go(v, x, y, top * 1.5, on.dt);
    c.jump = this.way.held;
    const a = Math.atan2(y - v.y, x - v.x);
    const straight = goal.kind === 'foe' ? 130 : goal.kind === 'thing' ? STRAIGHT : 0;
    if (off < straight && !c.brake && Math.abs(turn(v.a, a)) < 1) c.want = a;
    // it is no use to go round and round something that is too near to be turned to
    if (off < 190 && Math.abs(turn(v.a, a)) > 1) c.gas = v.ahead > 170 ? 0 : 1;
    c.boost =
      v.boost > (v.boosting ? 0.03 : 0.55) &&
      off > (goal.kind === 'heap' ? 60 : 420) &&
      Math.abs(turn(v.a, a)) < 0.3;
    if (goal.kind === 'heap' && off < bout.arena.homes[0]!.r + 80 && v.boost > 0.1) c.boost = true;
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
      const lies = bout.scrap.best(v.x, v.y, 3);
      const near = lies && Math.hypot(lies.x - v.x, lies.y - v.y) < 200 ? lies.n : 0;
      return tired || theirs > 60 || near > 40 || heap < 260;
    }
    if (kind === 'glove')
      return about(200, 0.32).some(
        (o) => Math.hypot(o.x - v.x, o.y - v.y) < 175 + o.spec.hull.long,
      );
    if (kind === 'flame') return heap < 150 || about(150, 0.4).length > 0;
    const far = kind === 'twister' ? 800 : kind === 'salvo' ? 620 : 560;
    return tired || heap < far * 0.7 || about(far, 0.55).some((o) => o.load!.n > 25);
  }

  /** It shoots at whatever its gun points at, if that is of any use. */
  private fights(v: Vehicle, c: Controls, on: Sight): void {
    const { game, goal } = this;
    if (v.special) c.big = this.works(v, on);
    const o = v.prey;
    if (!o?.alive) return;
    const a = Math.atan2(o.y - v.y, o.x - v.x);
    const far = Math.hypot(o.x - v.x, o.y - v.y);
    const off = Math.abs(Math.sin((a - v.a - v.aim) / 2)) * 2;
    if (off > 0.14 + 14 / far) return;
    if (o instanceof Mark) {
      // things go by themselves when one drives into them: only what it is after is shot at
      c.fire = goal?.kind === 'thing' && goal.s === o.s;
      if (v.special) return;
      if (c.fire && far > 80 && far < 330 && v.rockets > 1 && game.roll() < on.dt * 0.9)
        c.big = true;
      return;
    }
    if (o instanceof Heap) {
      c.fire = far < 330;
      if (!v.special && far < 330 && v.rockets > 0 && game.roll() < on.dt * 1.6) c.big = true;
      return;
    }
    if (!on.fair(o as Vehicle)) return;
    c.fire = far < 330;
    const load = (o as Vehicle).load?.n ?? 0;
    if (v.special) return;
    if (far > 80 && v.rockets > 0 && game.roll() < on.dt * (0.5 + load / 200)) c.big = true;
  }
}
