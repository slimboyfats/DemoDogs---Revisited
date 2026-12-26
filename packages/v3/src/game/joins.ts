import { sq } from '../engine/exact';
import { hung, identity, moved, mul } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { STEP, DT, type Game } from './game';
import type { Cut } from './magnets';
import type { RigPart, Stock } from './rig';
import type { Vehicle } from './vehicle';

/** Seconds one block takes to turn over, and by how much later the last of them begins than the first. More:
 * there is more to see of it, and longer to wait for the round. */
const TIMES = { turns: 0.2, over: 0.24 } as const;
/** On its edge a block is smaller by such a part, or it would go through those beside it. */
const GIVES = 0.34;
/** One after so many of them is heard. */
const HEARD = 5;

/** One block on its way: what it was, what it is to be, and when it begins. */
interface Turns {
  readonly part: RigPart;
  readonly was: Cut;
  readonly is: Cut;
  readonly at: number;
}

const WORLD = identity();

/**
 * What is too like the colours of a side drives in those of its own one (`Sides.coat`). So that one knows it for
 * the same one it changes before one's eyes as one presses PLAY: block after block turns over, from the
 * nose to the tail, and there it is in blue. Only to be looked at, and nothing at all where everyone is for
 * themselves.
 */
export class Joins {
  private v: Vehicle | null = null;
  private to: Stock | null = null;
  private all: Turns[] = [];
  private began = 0;
  private heard = 0;
  private readonly rests = identity();
  private readonly back = identity();
  private readonly turned = identity();
  private readonly turns = identity();
  private readonly puts = identity();

  constructor(private readonly game: Game) {}

  /** For how many seconds it has gone on: a picture may show it between two steps. */
  private get t(): number {
    return ((this.game.time - this.began) * STEP) / DT;
  }

  /** Whoever drives here joins their side. How many seconds that takes: none if they wear its colours, or if
   * what they drive is not cut up yet. */
  begins(): number {
    const { game } = this;
    const { me, magnets } = game;
    const all = TIMES.over + TIMES.turns;
    if (this.v === me) return Math.max(0, all - this.t);
    const to = game.painted(me);
    const [was, is] = [magnets.cut(me.stock), magnets.cut(to)];
    if (to === me.stock || !was || !is || magnets.holds(me)) return 0;
    me.settle();
    const [c, s] = [Math.cos(me.a), Math.sin(me.a)];
    const half = me.spec.hull.long;
    this.all = me.rig.parts.flatMap((part, i): Turns[] => {
      if (part.gone) return [];
      const [old, new_] = [was.get(me.stock.models[i]!.vol)!, is.get(to.models[i]!.vol)!];
      return old.map((cut, k) => {
        const { at, mid } = cut;
        const m = moved(part.m, at[0] + mid[0], at[1] + mid[1], at[2] + mid[2], this.rests);
        // from the nose, 0, to the tail, 1
        const along = (1 - ((m[12]! - me.x) * c + (m[13]! - me.y) * s) / half) / 2;
        return {
          ...{ part, was: cut, is: new_[k] ?? cut },
          at: Math.max(0, Math.min(1, along)) * TIMES.over,
        };
      });
    });
    [this.v, this.to, this.began, this.heard] = [me, to, game.time, 0];
    return all;
  }

  step(): void {
    const { game, v, t } = this;
    if (!v) return;
    // (another one was picked meanwhile, or it is off)
    if (v !== game.me || !game.waiting) this.v = null;
    else if (t < TIMES.over + TIMES.turns) {
      const n = this.all.filter((b) => b.at + TIMES.turns / 2 < t).length;
      if (n < this.heard + HEARD) return;
      this.heard = n;
      game.noise('snap', v.x, v.y, 0.9, n / this.all.length);
    } else {
      this.v = null;
      v.wears(this.to!);
      game.noise('land', v.x, v.y, 0.4);
    }
    if (!this.v) this.all.length = 0;
  }

  /** What there is to be seen of one that is at it: it is not to be drawn by itself then. */
  draws(r: Renderer, v: Vehicle): boolean {
    if (v !== this.v) return false;
    v.settle();
    const { t, rests, back, turned, turns, puts } = this;
    hung(WORLD, 0, 0, 0, 0, 0, -v.a, back);
    for (const { part, was, is, at } of this.all) {
      // whoever drives it only looks on
      const u = part.part.name === 'dog' ? 0 : Math.max(0, Math.min(1, (t - at) / TIMES.turns));
      const k = u * u * (3 - 2 * u);
      const { h, at: from, mid } = k < 0.5 ? was : is;
      const o = moved(part.m, from[0] + mid[0], from[1] + mid[1], from[2] + mid[2], rests);
      const [x, y, z] = [o[12]!, o[13]!, o[14]!];
      o[12] = o[13] = o[14] = 0;
      moved(o, -mid[0], -mid[1], -mid[2], o);
      // about an axis from its left to its right, half round: what was its back is its front by then
      hung(WORLD, x, y, z, 0, (k < 0.5 ? k : k - 1) * Math.PI, v.a, turns);
      const big = 1 - GIVES * (1 - sq(2 * k - 1));
      for (let i = 0; i < 12; i++) turns[i]! *= big;
      r.draw(h, mul(turns, mul(back, o, turned), puts));
    }
    return true;
  }
}
