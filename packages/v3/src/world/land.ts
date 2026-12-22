import { spread, translation, type Mat4 } from '../engine/math';
import { PASS, type Area, type Handle, type Renderer } from '../engine/renderer';
import type { Pool } from '../work/pool';
import { LEVEL, left, ROUGH, SCORCH, SQUARE, type Column, type Dig, type Ground } from './ground';

interface Square {
  readonly a: number;
  readonly b: number;
  fine: Handle | null;
  rough: Handle | null;
  /** When it was last wanted, in frames. */
  used: number;
  /** How many of its digs the picture of it shows, and whether a new one is on its way. */
  shown: number;
  busy: boolean;
  readonly at: Mat4;
  readonly wide: Mat4;
}

/** The most squares kept ready; those longest out of sight make room. */
const MOST = 460;

/**
 * The ground as the game has it: how high it stands anywhere, holes and all, and squares of it
 * built ahead of where the picture goes.
 */
export class Land {
  private readonly squares = new Map<number, Square>();
  private readonly digs = new Map<number, Dig[]>();
  private frame = 0;
  private middle = { x: 0, y: 0 };
  private readonly column: Column = { height: 0, top: 0, under: 0, deep: 0, crust: 0 };

  constructor(
    private readonly ground: Ground,
    private readonly r: Renderer,
    private readonly pool: Pool,
  ) {}

  /** The height of the ground at a place, the road's own level being 0. */
  height(x: number, y: number): number {
    // the middle of the block it is on, as the picture has it
    const cx = Math.floor(x) + 0.5;
    const cy = Math.floor(y) + 0.5;
    this.ground(cx, cy, this.column);
    const h = Math.round(this.column.height);
    const digs = this.digs.get(key(Math.floor(x / SQUARE), Math.floor(y / SQUARE)));
    return (digs ? left(digs, cx, cy, h) : h) - LEVEL;
  }

  /** What the top block at a place is made of, as it was before anything was dug. */
  top(x: number, y: number): number {
    this.ground(Math.floor(x) + 0.5, Math.floor(y) + 0.5, this.column);
    return this.column.top;
  }

  /** Take a ball out of the ground, for good. */
  dig(d: Dig): void {
    const far = d.r * SCORCH + 4;
    for (let b = square(d.y - far); b <= square(d.y + far); b++)
      for (let a = square(d.x - far); a <= square(d.x + far); a++) {
        const k = key(a, b);
        const l = this.digs.get(k);
        if (l) l.push(d);
        else this.digs.set(k, [d]);
        const s = this.squares.get(k);
        if (s && s.fine) this.build(s, true);
      }
  }

  /** Mend everything. */
  heal(): void {
    this.digs.clear();
    for (const s of this.squares.values()) if (s.shown) this.build(s, true);
  }

  private build(s: Square, pressing: boolean): void {
    if (s.busy) return;
    s.busy = true;
    const digs = [...(this.digs.get(key(s.a, s.b)) ?? [])];
    this.pool.do(
      { kind: 'square', a: s.a, b: s.b, digs },
      ({ fine, rough }) => {
        s.busy = false;
        const old = [s.fine, s.rough];
        s.fine = this.r.upload(fine, PASS.picture);
        s.rough = this.r.upload(rough, PASS.above);
        for (const h of old) if (h) this.r.release(h);
        s.shown = digs.length;
        // it was hit again while this was being built
        if ((this.digs.get(key(s.a, s.b))?.length ?? 0) !== s.shown) this.build(s, true);
      },
      () => {
        if (pressing || s.fine) return 1;
        // out of the way by now: never mind it
        if (s.used < this.frame - 30) {
          s.busy = false;
          this.squares.delete(key(s.a, s.b));
          return Infinity;
        }
        return (
          10 +
          Math.hypot((s.a + 0.5) * SQUARE - this.middle.x, (s.b + 0.5) * SQUARE - this.middle.y)
        );
      },
    );
  }

  /** Have the squares of a stretch ready soon, those nearest to a place first. */
  want({ x0, y0, x1, y1 }: Area, x: number, y: number): void {
    this.frame++;
    this.middle = { x, y };
    for (let b = square(y0); b <= square(y1); b++)
      for (let a = square(x0); a <= square(x1); a++) {
        const k = key(a, b);
        let s = this.squares.get(k);
        if (!s) {
          const at = translation(a * SQUARE, b * SQUARE, -LEVEL);
          s = {
            a,
            b,
            fine: null,
            rough: null,
            used: this.frame,
            shown: 0,
            busy: false,
            at,
            wide: spread(at, ROUGH),
          };
          this.squares.set(k, s);
        }
        s.used = this.frame;
        if (!s.fine) this.build(s, false);
      }
    this.tidy();
  }

  private tidy(): void {
    if (this.squares.size <= MOST) return;
    const old = [...this.squares.entries()]
      .filter(([, s]) => s.used < this.frame && s.fine && !s.busy)
      .sort((p, q) => p[1].used - q[1].used);
    for (const [k, s] of old.slice(0, this.squares.size - MOST)) {
      this.r.release(s.fine!);
      this.r.release(s.rough!);
      this.squares.delete(k);
    }
  }

  /** How much of what was asked for last is ready, 0 to 1. */
  get ready(): number {
    let all = 0;
    let done = 0;
    for (const s of this.squares.values()) {
      if (s.used !== this.frame) continue;
      all++;
      if (s.fine) done++;
    }
    return all ? done / all : 1;
  }

  /** Draw the squares that a stretch of the world touches. */
  draw({ x0, y0, x1, y1 }: Area): void {
    for (let b = square(y0); b <= square(y1); b++)
      for (let a = square(x0); a <= square(x1); a++) {
        const s = this.squares.get(key(a, b));
        if (!s?.fine || !s.rough) continue;
        this.r.draw(s.fine, s.at);
        this.r.draw(s.rough, s.wide);
      }
  }
}

const square = (v: number): number => Math.floor(v / SQUARE);
const key = (a: number, b: number): number => (a + 2048) * 4096 + (b + 2048);
