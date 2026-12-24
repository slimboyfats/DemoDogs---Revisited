import { M } from '../engine/materials';
import { paw } from '../models/camp';
import { dice, waves } from '../models/kit';
import type { Box } from './box';
import { LEVEL, type Patch } from './ground';
import type { Country } from './track';

/**
 * The floors the cats have poured wherever they settle: concrete in slabs, their colours round its
 * edge, their paw painted on it. A floor is worked out from the road alone, so that the builders
 * of the ground and whoever lays out what stands on it have the same one.
 */
export interface Floor {
  readonly box: Box;
  /** A paw painted on it: how far along it and across it, which way its toes point, how big. */
  readonly paws?: readonly (readonly [u: number, v: number, a: number, size: number])[];
}

/** How long a slab is, how wide the stripes along the edge of a floor, and how far from it the land
 * has been made even. */
const SLAB = 38;
const EDGE = 7;
const EVEN = 90;

/** A country with floors laid out in it. */
export class Poured implements Country {
  private near: readonly Floor[] = [];
  private p!: Patch;

  constructor(
    private readonly wild: Country,
    private readonly floors: readonly Floor[],
  ) {}

  begin(p: Patch, x0: number, y0: number, s: Float32Array, d: Float32Array): void {
    this.p = p;
    this.wild.begin(p, x0, y0, s, d);
    const half = p.n / 2;
    this.near = this.floors.filter(({ box }) => box.off(x0 + half, y0 + half) < half * 1.5 + EVEN);
  }

  column(k: number, x: number, y: number, off: number, near: boolean): void {
    let least = EVEN;
    for (const f of this.near) {
      const o = f.box.off(x, y);
      if (o < 0) {
        this.floor(f, k, x, y, -o);
        return;
      }
      least = Math.min(least, o);
    }
    this.wild.column(k, x, y, off, near);
    // the land comes down to a floor, it does not end at it
    if (least < EVEN) {
      const { height } = this.p;
      height[k] = LEVEL + Math.round(((height[k]! - LEVEL) * least) / EVEN);
    }
  }

  /** Concrete, `inside` blocks from its edge. */
  private floor({ box, paws }: Floor, k: number, x: number, y: number, inside: number): void {
    const { p } = this;
    const [u, v] = [box.along(x, y) + box.long, box.across(x, y) + box.wide];
    const roll = dice(x, y, 7);
    p.height[k] = LEVEL;
    p.under[k] = M.stoneDark;
    p.crust[k] = 3;
    p.deep[k] = M.rust1;
    if (inside < EDGE) {
      const striped = Math.floor((u + v) / 11) % 2;
      p.top[k] = inside < 1 ? M.stoneDark : striped ? M.cat : M.line;
      p.shade[k] = 6 + roll * 5;
      return;
    }
    for (const [pu, pv, a, size] of paws ?? []) {
      const [du, dv] = [u - box.long - pu, v - box.wide - pv];
      const [c, s] = [Math.cos(a), Math.sin(a)];
      if (paw(du * c + dv * s, dv * c - du * s, size)) {
        // paint wheels have been over
        p.top[k] = waves(x / 9, y / 5, 3) + roll * 0.3 > 1.02 ? M.stoneLight : M.cat;
        p.shade[k] = 5 + roll * 6;
        return;
      }
    }
    const seam = Math.min(u % SLAB, v % SLAB) < 1.2;
    const own = dice(Math.floor(u / SLAB), Math.floor(v / SLAB), 5);
    const stain = waves(x / 27, y / 27, 11);
    p.top[k] = seam ? M.pavingDark : own + roll * 0.12 > 0.62 ? M.stoneLight : M.paving;
    p.shade[k] = seam ? 3 : Math.max(0, Math.min(15, 6 + own * 4 + roll * 3 - stain * 5));
  }

  end(): void {
    this.wild.end();
  }
}
