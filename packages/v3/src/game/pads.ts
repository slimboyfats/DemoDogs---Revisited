import { grown, within, type Area } from '../engine/area';
import { M } from '../engine/materials';
import { chain, rotation, translation } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import type { Spot } from '../world/pitch';
import type { Game } from './game';
import { lookOf } from './looks';
import type { Vehicle } from './vehicle';

/** Each of them fills the tank: how many seconds until there is another, how near one must come and how
 * high up it still is reached, how far up it floats and how broad it is. */
const GREAT = { back: 10, near: 52, high: 95, up: 16, wide: 30 } as const;

interface Pad extends Spot {
  /** When it is there again: below the time it is now it is there. */
  back: number;
}

/**
 * Plates on the ground of an arena with a full tank over each: few of them, and out at the edge. What one
 * drives by most of the time is the cans in rows (cans.ts).
 */
export class Pads {
  readonly all: Pad[];
  private readonly look: Handle;

  constructor(
    r: Renderer,
    private readonly game: Game,
    spots: readonly Spot[],
  ) {
    this.all = spots.map((s) => ({ ...s, back: 0 }));
    this.look = lookOf(r, 'cell-big', PASS.picture | PASS.sun);
  }

  there(p: Pad): boolean {
    return p.back <= this.game.time;
  }

  /** Whether a vehicle drives over one that is there: it has it then, unless its tank is full. */
  meets(v: Vehicle): void {
    if (v.boost > 0.985) return;
    const { game } = this;
    const { back, near, high } = GREAT;
    for (const p of this.all) {
      const dx = p.x - v.x;
      const dy = p.y - v.y;
      if (Math.abs(dx) > near || Math.abs(dy) > near || v.z > high || !this.there(p)) continue;
      p.back = game.time + back;
      v.boost = 1;
      game.noise('cell', p.x, p.y, v === game.me ? 1 : 0.5, 1);
      if (!game.fx.seen(p.x, p.y)) continue;
      game.fx.open(p.x, p.y, 34, [M.petalYellow, M.fireGold, M.white, M.navy], v.vx, v.vy);
    }
  }

  draw(r: Renderer, area: Area): void {
    const { time } = this.game;
    const near = grown(area, 40);
    const { up, wide } = GREAT;
    for (const p of this.all) {
      const since = time - p.back;
      if (since < 0 || !within(near, p.x, p.y)) continue;
      // it grows into its place when it comes back
      const k = Math.min(1, p.back ? 0.05 + since * 3 : 1);
      const own = p.x * 0.01 + p.y * 0.013;
      const m = chain(
        translation(p.x, p.y, up + Math.sin(time * 2.6 + own) * 2.4),
        rotation(2, time * 1.9 + own),
        translation((-wide / 2) * k, (-wide / 2) * k, 0),
      );
      if (k < 1) for (let i = 0; i < 12; i++) m[i]! *= k;
      r.draw(this.look, m);
    }
  }
}
