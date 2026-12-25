import type { Hills } from '../engine/afar';
import type { Area } from '../engine/area';
import { POINT, pointsOf, type Rows } from '../engine/plain';
import type { Renderer } from '../engine/renderer';
import type { Pool } from '../work/pool';
import type { Arena } from './pitch';
import type { WorldName } from './worlds';

/** In how many strips the ground is looked over: few enough that none is a trifle, and more than there
 * are builders. */
const STRIPS = 12;
/** When the builders do it: the land beyond before all else, as it is the longest job of all, the
 * ground once all that stands there is made, and the finer look at it after everything one waits
 * for. */
const RANKS = { hills: -2e6, quick: -9, fine: 9e4 } as const;

/**
 * What a big world looks like from afar, as the builders work it out: its ground, a point as broad
 * as a few blocks, and the land that lies beyond. The ground is looked over twice: quickly at first,
 * as nobody is to wait for it, and once more when there is nothing else to do.
 */
export class Vista {
  /** The ground as well as it is known, until the renderer has it; and how many strips there were. */
  private readonly strips = new Map<number, Rows>();
  private came = 0;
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
    pool.do(
      { kind: 'beyond', world },
      (hills) => {
        this.hills = hills;
        if (this.on) r.beyond(arena.beyond, hills);
      },
      this.rank(RANKS.hills),
    );
    this.look(true);
  }

  /** Have the ground looked over. */
  private look(quick: boolean): void {
    const [, high] = pointsOf(this.arena.whole);
    const most = Math.ceil(high / STRIPS);
    for (let from = 0; from < high; from += most) {
      const rows = Math.min(most, high - from);
      this.pool.do(
        { kind: 'plain', world: this.world, from, rows, quick },
        (strip) => this.takes(strip, quick),
        this.rank(quick ? RANKS.quick : RANKS.fine),
      );
    }
  }

  private rank(usual: number): () => number {
    return () => (this.left ? Infinity : usual);
  }

  private takes(strip: Rows, quick: boolean): void {
    if (this.left) return;
    if (!this.on) this.strips.set(strip.from, strip);
    else if (quick) this.spread(strip);
    else this.r.plain.refine(strip);
    if (quick && ++this.came === STRIPS) this.look(false);
  }

  /** Some rows of the ground, with the shadows on them. */
  private spread(strip: Rows): void {
    const { x0, x1, y0 } = this.arena.whole;
    this.r.plain.put(strip);
    const from = y0 + strip.from * POINT;
    const [wide] = pointsOf(this.arena.whole);
    this.shade({ x0, x1, y0: from, y1: from + (strip.colours.length / 4 / wide) * POINT });
  }

  /** Whether there is a picture of all of it. */
  get there(): boolean {
    return this.hills !== null && this.came === STRIPS;
  }

  /** This is what one looks at from now on, and nothing ever happened to it: once all that throws a
   * shadow on it stands there. */
  shows(): void {
    const { r, arena, strips } = this;
    r.beyond(arena.beyond, this.hills);
    if (this.on) {
      r.plain.anew();
      this.shade(arena.whole);
      return;
    }
    this.on = true;
    r.plain.lay(arena.whole);
    for (const strip of strips.values()) this.spread(strip);
    strips.clear();
  }

  leave(): void {
    this.left = true;
    this.on = false;
  }
}
