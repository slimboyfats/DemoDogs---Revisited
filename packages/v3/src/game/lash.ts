import { turn } from '../world/course';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** How near behind it one must be, how long the tail is held up first, how long it swings, how far
 * it reaches and how long it is left alone after. */
const TAIL = { near: 150, warns: 0.45, swings: 0.28, reach: 168, rests: 2.6 } as const;

/** A tail with a ball of spikes at its end: whoever sneaks up from behind has that to deal with. */
export class Lash {
  private rests: number = TAIL.rests;
  /** Seconds since it was lifted; below 0 while it hangs. */
  private up = -1;

  constructor(private readonly game: Game) {}

  /** Whether it is about to swing, or does. */
  get busy(): boolean {
    return this.up >= 0;
  }

  step(v: Vehicle, dt: number): void {
    if (!this.busy) {
      v.lash *= Math.exp(-6 * dt);
      this.rests -= dt;
      if (this.rests > 0 || !v.has('tail')) return;
      if (this.game.vehicles.some((o) => this.behind(v, o, TAIL.near))) this.up = 0;
      return;
    }
    const was = this.up;
    this.up += dt;
    if (this.up < TAIL.warns) {
      v.lash += (-1 - v.lash) * Math.min(1, dt * 12);
      return;
    }
    if (was < TAIL.warns) this.game.noise('jump', v.x, v.y);
    const k = (this.up - TAIL.warns) / TAIL.swings;
    v.lash = -1 + 2 * Math.min(1, k);
    if (k < 1) return;
    this.up = -1;
    this.rests = TAIL.rests;
    for (const o of this.game.vehicles) if (this.behind(v, o, TAIL.reach)) this.hits(v, o);
  }

  private behind(v: Vehicle, o: Vehicle, reach: number): boolean {
    if (!o.alive || o.cat || Math.hypot(o.x - v.x, o.y - v.y) > reach) return false;
    return Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x))) > 1.9;
  }

  private hits(v: Vehicle, o: Vehicle): void {
    const { game } = this;
    const [dx, dy] = [o.x - v.x, o.y - v.y];
    const far = Math.hypot(dx, dy) || 1;
    o.knock(o.x + dy * 0.1, o.y - dx * 0.1, (dx / far) * 250, (dy / far) * 250);
    o.toss(110 / o.spec.mass, 0, 2.5);
    game.scrape(o, o.x - dx * 0.2, o.y - dy * 0.2, o.z + 12, 6, dx, dy, v);
    game.fx.jolt(o.x, o.y, 6);
    game.noise('crash', o.x, o.y);
  }
}
