import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { beam, cuts, warns } from '../fx/arsenal';
import { turn } from '../world/course';
import type { Hit } from './bout';
import type { Game, Met } from './game';
import { HOLDS } from './arms';
import type { Prey, Vehicle } from './vehicle';
import type { Coming } from './wonder';

/** Seconds a thin line shows where one will burn; how far it burns, how fast its beam comes round
 * after whoever it is for, in radians a second (quicker for hands, which have the driving to do), and
 * how far to the side of the nose at the most; how far up or down for each block of its way; and how
 * far beside it one still is in it. */
const BURNS = {
  waits: 0.5,
  reach: 920,
  turns: 0.6,
  hands: 2.6,
  side: 1.15,
  slopes: 0.22,
  wide: 18,
} as const;
/** What part of what one carries it cuts off in a second, and how many cubes more; how hard they fly,
 * and what part of them is for whoever burns it. */
const HIT: Hit = { part: 0.48, least: 85, hard: 190, spoils: 0.8 };
/** What it does to a frame in a second, and how hard it pushes. */
const BLOWS = { harm: 0.42, on: 150 } as const;
/** Seconds between two bites out of what stands in it, how big those are, and how many cubes one of
 * them has out of what others have brought home. */
const BITES = { every: 0.075, r: 9, planet: 14, most: 12 } as const;

/** One that burns, or is about to. */
interface Ray {
  readonly by: Vehicle;
  /** Whom it is held on. */
  on: Vehicle | null;
  /** Which way it points, from the nose of whoever burns it; and where it ends. */
  off: number;
  to: Vec3;
  /** Seconds until its next bite, and whether it burns yet. */
  bite: number;
  hot: boolean;
}

/**
 * Lasers over a vehicle's nose: for a moment there is a thin line where one is going to burn, and then
 * a beam as thick as an arm that comes round with the vehicle. It goes through everybody in its way,
 * and cuts into what stands behind them.
 */
export class Lasers {
  private readonly all: Ray[] = [];

  constructor(
    private readonly game: Game,
    /** Where it comes out: a place over a vehicle's nose, as it is now or as it is shown. */
    private readonly mouth: (v: Vehicle, shown: boolean) => Vec3,
  ) {}

  clear(): void {
    this.all.length = 0;
  }

  /** One is set off: it goes on for as long as there is something in it. */
  starts(by: Vehicle): void {
    const { game } = this;
    const to = this.mouth(by, false);
    this.all.push({ by, on: null, off: this.points(by), to, bite: 0, hot: false });
    game.noise('charge', by.x, by.y, by === game.me ? 1 : 0.8);
  }

  /** The one that is held on a vehicle: from where, and in how many seconds it burns. There is no jumping
   * over it. */
  comes(v: Vehicle): Coming | null {
    const ray = this.all.find((r) => r.on === v && this.game.foes(r.by, v));
    if (!ray) return null;
    const { x, y, special } = ray.by;
    const left = ray.hot ? 0 : BURNS.waits - (HOLDS.laser - (special?.left ?? 0));
    return { x, y, in: Math.max(0, left), stays: true };
  }

  /** Which way it points over a vehicle's nose, from there. */
  points(v: Vehicle): number {
    const at = (a: number): number => Math.max(-BURNS.side, Math.min(BURNS.side, a));
    return this.all.find((r) => r.by === v)?.off ?? at(v.aim);
  }

  /** Whom one is held on: whoever it was for at first for as long as it gets at them, however one
   * drives meanwhile, and then whoever is ahead. */
  private after(ray: Ray): Prey | null {
    const { by, on } = ray;
    const { bout, vehicles } = this.game;
    if (
      on?.alive &&
      on.safe <= 0 &&
      Math.hypot(on.x - by.x, on.y - by.y) < BURNS.reach &&
      Math.abs(turn(by.a, Math.atan2(on.y - by.y, on.x - by.x))) < BURNS.side &&
      !bout!.housed(on, on.x, on.y)
    )
      return on;
    ray.on = vehicles.find((v) => v === by.prey) ?? null;
    return by.prey;
  }

  step(dt: number): void {
    const { game } = this;
    for (const ray of [...this.all]) {
      const { by } = ray;
      const s = by.special;
      if (!by.alive || s?.kind !== 'laser' || !s.on) {
        this.all.splice(this.all.indexOf(ray), 1);
        continue;
      }
      const o = this.after(ray);
      const [x, y] = this.mouth(by, false);
      const want = o ? turn(by.a, Math.atan2(o.y - y, o.x - x)) : 0;
      const most = (by.driven ? BURNS.hands : BURNS.turns) * dt;
      ray.off += Math.max(-most, Math.min(most, turn(ray.off, want)));
      ray.off = Math.max(-BURNS.side, Math.min(BURNS.side, ray.off));
      const was = ray.hot;
      ray.hot = HOLDS.laser - s.left > BURNS.waits;
      if (ray.hot && !was) {
        game.noise('laser', by.x, by.y, by === game.me ? 1 : 0.85);
        game.fx.jolt(by.x, by.y, 5);
      }
      this.reaches(ray, o, dt);
    }
  }

  /** How far it gets, and what it does there. */
  private reaches(ray: Ray, o: Prey | null, dt: number): void {
    const { game } = this;
    const { by } = ray;
    const from = this.mouth(by, false);
    const a = by.a + ray.off;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const far = o ? Math.max(60, Math.hypot(o.x - from[0], o.y - from[1])) : BURNS.reach;
    const rise = o ? (o.z + o.spec.mid - from[2]) / far : -0.015;
    const up = Math.max(-BURNS.slopes, Math.min(BURNS.slopes, rise));
    const [x, y, z] = from;
    const end = (k: number): Vec3 => [x + c * k, y + s * k, z + up * k];
    const met = game.meet(...from, ...end(BURNS.reach), by, true);
    const long = BURNS.reach * (met?.t ?? 1);
    ray.to = end(long);
    if (!ray.hot) return;
    // whoever is a little beside it is in it too
    for (const v of game.vehicles) {
      if (!v.alive || v.safe > 0 || !game.foes(by, v)) continue;
      const [dx, dy] = [v.x - x, v.y - y];
      const on = dx * c + dy * s;
      const { hull } = v.spec;
      const [, , side, high] = v.load!.box;
      if (on < 0 || on > long || Math.abs(dy * c - dx * s) > Math.max(hull.wide, side) + BURNS.wide)
        continue;
      const at = z + up * on;
      if (at < v.z - BURNS.wide || at > v.z + Math.max(hull.high, high) + BURNS.wide) continue;
      this.cuts(ray, v, end(on), c, s, dt);
    }
    game.world.scare(ray.to[0], ray.to[1], 60);
    game.arms.missiles.shaken(...ray.to, 26);
    ray.bite -= dt;
    if (ray.bite <= 0) {
      ray.bite = BITES.every;
      if (met) this.bites(ray, met, c, s);
    }
    if (met && game.fx.seen(ray.to[0], ray.to[1]))
      cuts(game.fx, ray.to, c, s, game.bout!.colour(by));
  }

  /** Whoever is in it loses a slice of what they carry, and then another. */
  private cuts({ by, bite }: Ray, v: Vehicle, at: Vec3, c: number, s: number, dt: number): void {
    const { game } = this;
    game.bout!.hits(v, by, HIT, ...at, dt);
    v.knock(v.x, v.y, c * BLOWS.on * dt, s * BLOWS.on * dt);
    if (v === game.me) game.felt = Math.max(game.felt, 0.45);
    game.harm(v, BLOWS.harm * dt, by);
    if (!game.fx.seen(at[0], at[1])) return;
    cuts(game.fx, at, c, s, game.bout!.colour(by));
    if (bite <= dt) game.fx.glow(...at, 80, 0.5, 0.14, M.fireGold);
  }

  /** What stands there has a hole burnt into it. */
  private bites({ by, to }: Ray, met: Met, c: number, s: number): void {
    const { game } = this;
    const { ruins, mender } = game;
    const { scrap } = game.bout!;
    const [x, y, z] = to;
    if (met.kind === 'crate') {
      game.spoil(met.crate, by);
      return;
    }
    if (met.kind === 'heap') {
      if (!scrap.grabs(x, y, z, BITES.planet, BITES.most, by)) scrap.blast(x, y, z, 6, by);
      return;
    }
    if (met.kind !== 'thing' && met.kind !== 'piece') return;
    const { s: is } = met;
    const { hold, bursts, launches, tough } = is.model.kind;
    is.by = game.who(by);
    if (launches) return;
    if (bursts) {
      game.goUp(is, 0, by);
      return;
    }
    const told = scrap.from(is, x + c * 12, y + s * 12, z, 170);
    if (tough) {
      ruins.batter(is, tough / 60, by);
      return;
    }
    const lost = is.bite(x + c * 3, y + s * 3, z, BITES.r, told);
    if (hold === 'loose' && is.left < is.model.count * 0.5) ruins.crumble(is);
    else if (lost) mender.mend(is, met.kind === 'piece' ? 'most' : 'floor');
  }

  draw(r: Renderer): void {
    const { game } = this;
    const { time } = game;
    for (const { by, to, hot } of this.all) {
      // out of the mouth where that is seen
      const shown = this.mouth(by, true);
      const m = game.bout!.colour(by);
      const s = by.special!;
      if (hot) beam(r, shown, to, m, time, Math.min(1, s.left * 7));
      else warns(r, shown, to, (HOLDS.laser - s.left) / BURNS.waits, M.signalRed, time);
    }
  }

  *print(): Generator<number> {
    for (const { off, to } of this.all) for (const n of [off, ...to]) yield n;
  }
}
