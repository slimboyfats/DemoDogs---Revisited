import { grown, within, type Area } from '../engine/area';
import { M } from '../engine/materials';
import { chain, rotation, translation } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { thing } from '../work/shelf';
import type { Spot } from '../world/pitch';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** How much of a tank a small one and a great one is worth, how many seconds until there is another,
 * how near one must come and how high up it still is reached, and how far up it floats. */
const SMALL = { gives: 0.3, back: 5, near: 34, high: 60, up: 11, wide: 15 } as const;
const GREAT = { gives: 1, back: 10, near: 52, high: 95, up: 16, wide: 30 } as const;

interface Pad extends Spot {
  /** When it is there again: below the time it is now it is there. */
  back: number;
}

/**
 * Plates on the ground of an arena with something for the tank over them: that is what one drives
 * the long ways by, and flies.
 */
export class Pads {
  readonly all: Pad[];
  private readonly looks: readonly [small: Handle, great: Handle];

  constructor(
    r: Renderer,
    private readonly game: Game,
    spots: readonly Spot[],
  ) {
    this.all = spots.map((s) => ({ ...s, back: 0 }));
    const look = (name: string): Handle => r.upload(thing(name).mesh, PASS.picture | PASS.sun);
    this.looks = [look('cell-small'), look('cell-big')];
  }

  there(p: Pad): boolean {
    return p.back <= this.game.time;
  }

  /** Whether a vehicle drives over one that is there: it has it then, unless its tank is full. */
  meets(v: Vehicle): void {
    if (v.boost > 0.985) return;
    const { game } = this;
    for (const p of this.all) {
      const { gives, back, near, high } = p.big ? GREAT : SMALL;
      const dx = p.x - v.x;
      const dy = p.y - v.y;
      if (Math.abs(dx) > near || Math.abs(dy) > near || v.z > high || !this.there(p)) continue;
      p.back = game.time + back;
      v.boost = Math.min(1, v.boost + gives);
      game.noise('cell', p.x, p.y, v === game.me ? 1 : 0.5, p.big ? 1 : 0);
      if (!game.fx.seen(p.x, p.y)) continue;
      game.fx.open(
        p.x,
        p.y,
        p.big ? 34 : 20,
        [M.petalYellow, M.fireGold, M.white, M.navy],
        v.vx,
        v.vy,
      );
    }
  }

  draw(r: Renderer, area: Area): void {
    const { time } = this.game;
    const near = grown(area, 40);
    for (const p of this.all) {
      const since = time - p.back;
      if (since < 0 || !within(near, p.x, p.y)) continue;
      const { up, wide } = p.big ? GREAT : SMALL;
      // it grows into its place when it comes back
      const k = Math.min(1, p.back ? 0.05 + since * 3 : 1);
      const own = p.x * 0.01 + p.y * 0.013;
      const m = chain(
        translation(p.x, p.y, up + Math.sin(time * 2.6 + own) * 2.4),
        rotation(2, time * 1.9 + own),
        translation((-wide / 2) * k, (-wide / 2) * k, 0),
      );
      if (k < 1) for (let i = 0; i < 12; i++) m[i]! *= k;
      r.draw(this.looks[p.big ? 1 : 0], m);
    }
  }
}
