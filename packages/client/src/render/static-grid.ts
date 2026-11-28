import type { StaticProp, World } from '@demodogs/sim';
import type { Art } from './art';
import { rigTall } from './bones';
import { tall } from './stack';

/** The side of a cell, art px: a phone shows about 420 by 240 of the ground. */
const CELL = 96;
/** Room round a thing for what is drawn or tested wider than its own shape (a shadow thrown off it). */
const SLACK = 44;

interface Cell {
  x: number;
  y: number;
  /** As far from the cell's middle as anything of it reaches, and as high as anything in it stands. */
  rad: number;
  top: number;
  list: number[];
}

/**
 * The standing scenery of a world sorted into squares of ground, so a frame asks which squares
 * are in view and looks only at what stands in those: a race venue has a few thousand standing
 * things and a phone shows a few hundred of them. A square is in view by the sink's own test
 * (`visible`), given the widest and the tallest thing in it, so nothing the old walk over every
 * thing would have drawn is left out. Standing things do not move; the grid is made again when
 * their number changes, and a sandbox world (the range, the track creator) is walked whole.
 */
export class StaticGrid {
  private readonly cells: Cell[] = [];
  private out = new Int32Array(256);
  readonly count: number;

  constructor(w: World, art: Art) {
    this.count = w.statics.length;
    const by = new Map<number, Cell>();
    w.statics.forEach((s, i) => {
      const cx = Math.floor(s.x / CELL);
      const cy = Math.floor(s.y / CELL);
      const key = cx * 65536 + cy;
      let c = by.get(key);
      if (!c) {
        c = { x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, rad: 0, top: 0, list: [] };
        by.set(key, c);
        this.cells.push(c);
      }
      const [r, h] = reach(s, art);
      c.rad = Math.max(c.rad, Math.hypot(s.x - c.x, s.y - c.y) + r);
      c.top = Math.max(c.top, h);
      c.list.push(i);
    });
  }

  /**
   * The standing things that may be in view, by their place in `w.statics`, lowest first (the
   * order they are queued in): `n` of them in the array handed back, which is used again by the
   * next call.
   */
  seen(visible: (x: number, y: number, rad: number, ht?: number) => boolean): {
    list: Int32Array;
    n: number;
  } {
    let n = 0;
    for (const c of this.cells) {
      if (!visible(c.x, c.y, c.rad, c.top)) continue;
      if (n + c.list.length > this.out.length) {
        const more = new Int32Array(Math.max(this.out.length * 2, n + c.list.length));
        more.set(this.out);
        this.out = more;
      }
      for (const i of c.list) this.out[n++] = i;
    }
    this.out.subarray(0, n).sort();
    return { list: this.out, n };
  }
}

/** As far from its spot as anything of `s` is drawn or throws a shadow, and as high as it stands. */
function reach(s: StaticProp, art: Art): [number, number] {
  const strip = art.prop(s.def.id);
  const rig = art.rig(s.def.id);
  const lift = Math.max(0, s.lift ?? 0);
  const drift = s.def.float ? 40 : 0;
  const r =
    Math.max(s.def.radius + 12, Math.hypot(strip.cw, strip.ch) / strip.res / 2 + 2) +
    SLACK +
    lift * 0.5 +
    drift;
  const h = Math.max(tall(strip), rig ? rigTall(rig) : 0) + lift + drift + 16;
  return [r, h];
}

const grids = new WeakMap<World, StaticGrid>();

/** The grid of `w`'s standing things, or null where they are walked whole (a sandbox world). */
export function staticGrid(w: World, art: Art): StaticGrid | null {
  if (w.sandbox) return null;
  let g = grids.get(w);
  if (!g || g.count !== w.statics.length) grids.set(w, (g = new StaticGrid(w, art)));
  return g;
}
