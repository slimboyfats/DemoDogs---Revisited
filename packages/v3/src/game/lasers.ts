import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { beam, cuts, warns } from '../fx/arsenal';
import { turn } from '../world/course';
import type { Hit } from './bout';
import type { Game, Met } from './game';
import { HOLDS } from './arms';
import type { Vehicle } from './vehicle';

/** Seconds a thin line shows where one will burn; how far it burns, how fast its beam comes round
 * after whoever it is for, in radians a second, and how far to the side of the nose at the most; how
 * far up or down for each block of its way; and how far beside it one still is in it. */
const BURNS = { waits: 0.5, reach: 920, turns: 1.15, side: 0.5, slopes: 0.22, wide: 9 } as const;
/** What part of what one carries it cuts off in a second, and how many cubes more; how hard they fly,
 * and what part of them is for whoever burns it. */
const HIT: Hit = { part: 0.62, least: 70, hard: 190, spoils: 0.8 };
/** What it does to a frame in a second, and how hard it pushes. */
const BLOWS = { harm: 0.42, on: 150 } as const;
/** Seconds between two bites out of what stands in it, how big those are, and how many cubes one of
 * them has out of what others have brought home. */
const BITES = { every: 0.075, r: 9, planet: 14, most: 12 } as const;

/** One that burns, or is about to. */
interface Ray {
  readonly by: Vehicle;
  /** Which way it points, from the nose of whoever burns it; and where it ends. */
  off: number;
  to: Vec3;
  /** Seconds until its next bite, and whether it burns yet. */
  bite: number;
  hot: boolean;
}

/**
 * Lasers over a vehicle's nose: for a moment there is a thin line where one is going to burn, and then
 * a beam as thick as an arm that comes round with the vehicle and cuts through what it is held on.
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
    this.all.push({ by, off: this.aims(by), to: this.mouth(by, false), bite: 0, hot: false });
    game.noise('charge', by.x, by.y, by === game.me ? 1 : 0.8);
  }

  /** Which way it points over a vehicle's nose, from there. */
  points(v: Vehicle): number {
    return this.all.find((r) => r.by === v)?.off ?? this.aims(v);
  }

  /** Which way whoever burns it is after somebody, from its nose. */
  private aims(v: Vehicle): number {
    return Math.max(-BURNS.side, Math.min(BURNS.side, v.aim));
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
      const most = BURNS.turns * dt;
      ray.off += Math.max(-most, Math.min(most, turn(ray.off, this.aims(by))));
      const was = ray.hot;
      ray.hot = HOLDS.laser - s.left > BURNS.waits;
      if (ray.hot && !was) {
        game.noise('laser', by.x, by.y, by === game.me ? 1 : 0.85);
        game.fx.jolt(by.x, by.y, 5);
      }
      this.reaches(ray, dt);
    }
  }

  /** How far it gets, and what it does there. */
  private reaches(ray: Ray, dt: number): void {
    const { game } = this;
    const { by } = ray;
    const from = this.mouth(by, false);
    const a = by.a + ray.off;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const o = by.prey;
    const far = o ? Math.max(60, Math.hypot(o.x - from[0], o.y - from[1])) : BURNS.reach;
    const rise = o ? (o.z + o.spec.mid - from[2]) / far : -0.015;
    const up = Math.max(-BURNS.slopes, Math.min(BURNS.slopes, rise));
    const [x, y, z] = from;
    const end = (k: number): Vec3 => [x + c * k, y + s * k, z + up * k];
    const met = game.meet(...from, ...end(BURNS.reach), by);
    let long = BURNS.reach * (met?.t ?? 1);
    // whoever is a little beside it is in it too
    let hit: Vehicle | null = met && (met.kind === 'load' || met.kind === 'part') ? met.v : null;
    for (const v of game.vehicles) {
      if (!v.alive || v.safe > 0 || !game.foes(by, v)) continue;
      const [dx, dy] = [v.x - x, v.y - y];
      const on = dx * c + dy * s;
      const { wide, high } = v.spec.hull;
      if (on < 0 || on > long || Math.abs(dy * c - dx * s) > wide + BURNS.wide) continue;
      const at = z + up * on;
      if (at < v.z - BURNS.wide || at > v.z + Math.max(high, v.load!.box[3]) + BURNS.wide) continue;
      [hit, long] = [v, on];
    }
    ray.to = end(long);
    if (!ray.hot) return;
    game.world.scare(ray.to[0], ray.to[1], 60);
    game.arms.missiles.shaken(...ray.to, 26);
    ray.bite -= dt;
    if (hit) this.cuts(ray, hit, c, s, dt);
    else if (met && ray.bite <= 0) this.bites(ray, met, c, s);
    if (ray.bite <= 0) ray.bite = BITES.every;
    if (long < BURNS.reach && game.fx.seen(ray.to[0], ray.to[1]))
      cuts(game.fx, ray.to, c, s, game.bout!.colour(by));
  }

  /** Whoever it is held on loses a slice of what they carry, and then another. */
  private cuts({ by, to }: Ray, v: Vehicle, c: number, s: number, dt: number): void {
    const { game } = this;
    game.bout!.hits(v, by, HIT, ...to, dt);
    v.knock(v.x, v.y, c * BLOWS.on * dt, s * BLOWS.on * dt);
    if (v === game.me) game.felt = Math.max(game.felt, 0.45);
    game.harm(v, BLOWS.harm * dt, by);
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
