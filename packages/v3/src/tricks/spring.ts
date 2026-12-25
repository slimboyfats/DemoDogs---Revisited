import type { Renderer } from '../engine/renderer';
import { boings } from '../fx/tricks';
import { ring } from '../game/lobs';
import type { Bout } from '../game/bout';
import type { Game } from '../game/game';
import type { Controls, Vehicle } from '../game/vehicle';
import { turn } from '../world/course';
import { open } from './blow';
import type { Gear } from './gear';
import { Lasting, type Run } from './trick';

/** How fast it goes up, as strong as it pulls down on earth and on the moon; and for how long it is up
 * there before it comes down by itself. */
const UP = { earth: 300, moon: 185, hangs: 0.86, moonHangs: 1.25 } as const;
/** Whom it goes for: no further off and no further beside its nose than that; how fast it gets there at
 * the most, and how hard it can still turn on its way, a second. */
const AIMS = { far: 520, off: 1, fast: 560, turns: 760 } as const;
/** For how long it can take in all: something is wrong if it is not down by then. */
const MOST = 4;
/** How big the ring is about whoever it goes for. */
const RING = 2.1;

interface Bounces extends Run {
  readonly on: { x: number; y: number; vx: number; vy: number; alive: boolean } | null;
  /** From when on it comes down. */
  readonly down: number;
  fell: boolean;
}

/** A spring as strong as four: up it goes, over to somebody, and straight down on them. They see a red ring
 * about them, and have a second to be elsewhere. */
export class Spring extends Lasting<Bounces> {
  constructor(
    game: Game,
    private readonly bout: Bout,
    private readonly gear: Gear,
  ) {
    super(game);
  }

  lets(v: Vehicle, c: Controls): void {
    const { game } = this;
    const { slams } = game.world.air;
    const { time } = game;
    v.vz = slams ? UP.moon : UP.earth;
    v.z += 2;
    v.springs = true;
    v.leapt = true;
    const hangs = slams ? UP.moonHangs : UP.hangs;
    this.all.push({
      v,
      at: time,
      till: time + MOST,
      down: time + hangs,
      on: this.after(v, c.want ?? v.a),
      fell: false,
    });
    game.noise('spring', v.x, v.y, v === game.me ? 1 : 0.8);
    game.fx.jolt(v.x, v.y, 4);
    boings(game.fx, v.x, v.y, v.z, game.world.land.top(v.x, v.y));
  }

  /** Whom it goes for, or what the others have at home. */
  private after(v: Vehicle, way: number): Bounces['on'] {
    let least = Infinity;
    let is: Bounces['on'] = null;
    const weigh = (o: NonNullable<Bounces['on']>, more: number): void => {
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const a = Math.atan2(o.y - v.y, o.x - v.x);
      const off = Math.min(Math.abs(turn(v.a, a)), Math.abs(turn(way, a)));
      if (far > AIMS.far || off > AIMS.off) return;
      const much = far * (1 + off) * more;
      if (much < least) [least, is] = [much, o];
    };
    for (const o of this.game.vehicles) if (open(this.game, v, o)) weigh(o, 1);
    for (const p of this.bout.planets) if (p.k !== v.team && p.alive) weigh(p, 1.3);
    return is;
  }

  protected goes(r: Bounces, dt: number): void {
    const { game } = this;
    const { v, on } = r;
    const up = this.age(r) > 0.15;
    if (up && !v.flying && !v.slams) {
      // it is down, or never got off the ground
      r.till = game.time;
      return;
    }
    if (r.fell || v.slams) {
      r.fell = true;
      return;
    }
    const left = r.down - game.time;
    if (on?.alive) {
      const t = Math.max(0.12, left + 0.2);
      const [dx, dy] = [on.x + on.vx * t - v.x, on.y + on.vy * t - v.y];
      const far = Math.hypot(dx, dy) || 1;
      const fast = Math.min(AIMS.fast, far / t);
      const [ax, ay] = [(dx / far) * fast - v.vx, (dy / far) * fast - v.vy];
      const much = Math.hypot(ax, ay);
      const k = Math.min(1, (AIMS.turns * dt) / (much || 1));
      [v.vx, v.vy] = [v.vx + ax * k, v.vy + ay * k];
    }
    if (left <= 0 && v.up > 12) {
      v.slams = v.up;
      v.dives = true;
      r.fell = true;
    }
  }

  protected override ends(r: Bounces): void {
    super.ends(r);
    r.v.springs = false;
  }

  /** The same button once more, or JUMP, has it come down at once. */
  hands(v: Vehicle, c: Controls): Controls {
    const r = this.of(v);
    return r && c.big && this.age(r) > 0.3 ? { ...c, jump: true } : c;
  }

  /** The spring hangs under it, and whoever it goes for has a ring about them that draws in: who it is
   * for sees it, and whose it is. */
  draw(r: Renderer): void {
    const { game, gear } = this;
    const { me, time, world } = game;
    for (const b of this.all) {
      const age = this.age(b);
      gear.coil(r, game.shown(b.v), b.fell ? 0.1 : this.long(age));
      const { on, v } = b;
      if (!on?.alive || (v !== me && on !== me)) continue;
      const { x, y } = on === me ? game.shown() : on;
      const k = Math.min(1, age / (b.down - b.at));
      ring(r, gear.target, [x, y, world.height(x, y)], k, time, RING);
    }
  }

  /** How far the coil is out, 0 to 1: it is long as it leaves the ground, and swings after. */
  private long(age: number): number {
    return age < 0.12 ? age / 0.12 : 0.35 + 0.3 * Math.exp(-age * 3) * Math.cos(age * 22);
  }
}
