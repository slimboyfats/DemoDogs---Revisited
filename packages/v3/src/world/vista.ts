import type { Hills } from '../engine/afar';
import type { Area } from '../engine/area';
import { POINT, pointsOf, type Rows } from '../engine/plain';
import type { Renderer } from '../engine/renderer';
import { spent } from '../engine/spent';
import type { Pool } from '../work/pool';
import { stripsOf, type Strip } from './lots';
import type { Arena } from './pitch';
import type { WorldName } from './worlds';

/** When the builders do it: the land beyond before all else, as it is the longest job of all, the
 * ground once all that stands there is made, and the finer look at it after everything one waits
 * for. */
const RANKS = { hills: -2e6, quick: -9, fine: 9e4 } as const;

/**
 * What a big world looks like from afar, as the builders work it out: its ground, a point as broad
 * as a few blocks, and the land that lies beyond. The ground is looked over twice: quickly at first,
 * as nobody is to wait for it, and once more when there is nothing else to do; but what a phone has kept
 * of the finer look is there as soon (work/cellar.ts), and that will do.
 */
export class Vista {
  /** The ground as well as it is known, until the renderer has it. */
  private readonly strips = new Map<number, Rows>();
  /** What it is looked over in, how much of that there was, and of what there is only a quick look. */
  private readonly all: readonly Strip[];
  private came = 0;
  private readonly rough: Strip[] = [];
  private hills: Hills | null = null;
  /** Whether it is what one looks at, and whether nobody ever does any more. */
  private on = false;
  private left = false;

  constructor(
    private readonly r: Renderer,
    private readonly pool: Pool,
    private readonly world: WorldName,
    private readonly arena: Arena,
    /** Has the shadows on a stretch of the ground worked out. */
    private readonly shade: (area: Area) => void,
  ) {
    this.all = stripsOf(arena.whole);
    pool.do(
      { kind: 'beyond', world },
      (hills) => {
        this.hills = hills;
        if (this.on) this.lays(hills);
      },
      this.rank(RANKS.hills),
    );
    this.look(this.all, true);
  }

  /** Have some of the ground looked over. */
  private look(some: readonly Strip[], quick: boolean): void {
    for (const s of some)
      this.pool.do(
        { kind: 'plain', world: this.world, ...s, quick },
        (rows) => this.takes(s, rows, quick),
        this.rank(quick ? RANKS.quick : RANKS.fine),
      );
  }

  private rank(usual: number): () => number {
    return () => (this.left ? Infinity : usual);
  }

  private takes(s: Strip, rows: Rows, first: boolean): void {
    if (this.left) return;
    const { strips } = this;
    if (!this.on) {
      const rough = strips.get(rows.from);
      if (rough) spent(rough.colours);
      strips.set(rows.from, rows);
    } else if (first) this.spread(rows);
    else {
      this.r.plain.refine(rows);
      spent(rows.colours);
    }
    if (!first) return;
    if (rows.quick) this.rough.push(s);
    if (++this.came === this.all.length) this.look(this.rough, false);
  }

  /** Some rows of the ground, with the shadows on them. */
  private spread(strip: Rows): void {
    const { x0, x1, y0 } = this.arena.whole;
    const from = y0 + strip.from * POINT;
    const [wide] = pointsOf(this.arena.whole);
    const y1 = from + (strip.colours.length / 4 / wide) * POINT;
    this.r.plain.put(strip);
    spent(strip.colours);
    this.shade({ x0, x1, y0: from, y1 });
  }

  /** Whether there is a picture of all of it. */
  get there(): boolean {
    return this.hills !== null && this.came === this.all.length;
  }

  /** The land beyond: once that lies on the graphics chip the page has no more use for it. */
  private lays(hills: Hills): void {
    this.r.beyond(this.arena.beyond, hills);
    spent(hills.corners, hills.order);
  }

  /** This is what one looks at from now on, and nothing ever happened to it: once all that throws a
   * shadow on it stands there. */
  shows(): void {
    const { r, arena, strips, hills } = this;
    if (this.on) {
      r.mirror.clear();
      r.plain.anew();
      this.shade(arena.whole);
      return;
    }
    this.on = true;
    if (hills) this.lays(hills);
    else r.beyond(null, null);
    r.plain.lay(arena.whole);
    for (const strip of strips.values()) this.spread(strip);
    strips.clear();
  }

  leave(): void {
    const { hills, strips } = this;
    if (hills) spent(hills.corners, hills.order);
    for (const rows of strips.values()) spent(rows.colours);
    this.left = true;
    this.on = false;
  }
}
