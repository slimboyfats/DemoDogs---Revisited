import { SURFACE } from '../engine/water';
import { DT, type Game } from './game';
import type { Vehicle } from './vehicle';

/** From so fast on one goes in with a splash, in blocks a second, and the fastest it gets bigger by. */
const SPLASH = { least: 70, most: 300 } as const;
/** Blocks from one ring that a vehicle leaves on the water to the next. */
const RINGS = 21;
/** Seconds one drips once it is out again. */
const DRIPS = 1.3;

/** How it is with a vehicle and the water. */
interface Wet {
  in: boolean;
  /** Seconds it will drip for yet; how far it had run when it left its last ring. */
  drips: number;
  ring: number;
}

/**
 * Whoever drives through water throws it up: wings of it to both sides of the front wheels, a tail
 * behind, foam that is left there and rings that go out over it. It puts out what burns; how much
 * it holds one back is the vehicle's own business (vehicle.ts).
 */
export class Wading {
  private readonly all = new WeakMap<Vehicle, Wet>();

  constructor(private readonly game: Game) {}

  /** The rules of it: after every step of a vehicle. */
  step(v: Vehicle): void {
    const { game } = this;
    v.wet = v.road ? 0 : game.world.wet(v.x, v.y);
    if (!v.wet || v.ablaze <= 0 || v.flying || v.spec.kind === 'hover') return;
    v.ablaze = 0;
    const { x, y, z } = v;
    if (game.fx.seen(x, y)) game.fx.steam(x, y, z + v.spec.mid, v.vx, v.vy);
    game.noise('hiss', x, y);
  }

  /** The looks of it, `is` being the vehicle and `v` what the picture has of it: whether it is in
   * the water now, and stirs up no dust. */
  shows(is: Vehicle, v: Vehicle): boolean {
    let w = this.all.get(is);
    if (!w) this.all.set(is, (w = { in: false, drips: 0, ring: 0 }));
    const { game } = this;
    const { fx, world } = game;
    const { spec, speed, x, y } = v;
    const floats = spec.kind === 'hover';
    const wet = v.wet > 0 && !v.flying;
    const was = w.in;
    w.in = wet;
    if (!wet) {
      if (was && !floats) w.drips = DRIPS;
      if (w.drips > 0) this.drip(v, (w.drips -= DT));
      return false;
    }
    const much = Math.min(1, speed / SPLASH.most);
    if (floats) return false;
    if (!was && speed > SPLASH.least) {
      fx.plunge(x, y, SURFACE, v.vx, v.vy, much, spec.hull.wide);
      world.ripple(x, y, 30 + 60 * much, 1, game.time);
      game.noise('wade', x, y, 0.5 + 0.7 * much);
    }
    if (is.ran - w.ring > RINGS || is.ran < w.ring) {
      w.ring = is.ran;
      const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
      const on = spec.hull.long * 0.7;
      world.ripple(x + c * on, y + s * on, 26 + 34 * much, 0.75, game.time);
      if (speed > 40) game.noise('wade', x, y, 0.16 + 0.34 * much);
    }
    this.wheels(is, v, much);
    return true;
  }

  /** What each wheel, track or foot does to it. */
  private wheels(is: Vehicle, v: Vehicle, much: number): void {
    const { game } = this;
    const { fx } = game;
    const { spec, speed } = v;
    if (speed < 18) return;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const mech = spec.kind === 'mech';
    for (const f of spec.feet) {
      if (f.part && !v.has(f.part)) continue;
      const side = Math.sign(f.y) || 1;
      const front = f.x > 0;
      if (mech && !front) continue;
      const [x, y] = [v.x + c * f.x - s * f.y, v.y + s * f.x + c * f.y];
      // the way out from under it, to its own side and a little on
      const [ox, oy] = [-s * side, c * side];
      if (front) fx.wing(x, y, SURFACE, ox, oy, v.vx, v.vy, much);
      else fx.tail(x, y, SURFACE, v.vx, v.vy, much);
      if (is.tick % 6 === 0) fx.foam(x, y, SURFACE, ox, oy, v.vx, v.vy);
    }
  }

  /** It runs off one that came out of it. */
  private drip(v: Vehicle, left: number): void {
    const { game } = this;
    if (game.chance() > (left / DRIPS) * 0.6) return;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const { long, wide } = v.spec.hull;
    const [a, b] = [(game.chance() * 2 - 1) * long, (game.chance() < 0.5 ? -1 : 1) * wide];
    game.fx.drop(v.x + a * c - b * s, v.y + a * s + b * c, v.z + 7, v.vx, v.vy);
  }
}
