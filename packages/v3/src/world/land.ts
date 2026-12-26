import { about, clip } from '../engine/area';
import type { Brush } from '../engine/batch';
import { sq } from '../engine/exact';
import type { Mesh } from '../engine/mesher';
import { translation, type Mat4 } from '../engine/math';
import { PASS, type Area, type Camera, type Handle, type Renderer } from '../engine/renderer';
import { evened, isThin, topOf, type Soil } from '../engine/soil';
import { sent, spent } from '../engine/spent';
import type { Pool } from '../work/pool';
import { isNear, lotsOf } from './lots';
import type { WorldName } from './worlds';
import {
  DEEP,
  LEVEL,
  Patch,
  reachOf,
  sheetAt,
  SQUARE,
  takeOut,
  type Dig,
  type Ground,
  type Lies,
  type SquareMade,
} from './ground';

/** One square of country: what is known of it, and its picture once that is built. */
interface Square {
  readonly a: number;
  readonly b: number;
  readonly key: number;
  /** How high each of its columns stands, holes and all. Those that are as level as a table share one
   * (`evenly`): whoever writes in it asks for one of its own first (`Land.own`). */
  heights: Uint8Array;
  /** What was on top before any was dug: what is told of the whole square as it was then, or, as long
   * as there is none of that, column by column as somebody asked. */
  clean: Soil | null;
  tops: Uint8Array | null;
  /** How high it is, if it is known by now to be as level as a table with nothing dug, or else 0: then
   * no builder has to look at it ever again. */
  level: number;
  readonly digs: Dig[];
  h: Handle | null;
  /** What it is painted from. */
  soil: Soil | null;
  /** When it was last wanted, in frames. */
  used: number;
  /** How often it was dug or filled in, which digs the picture of it shows, and whether a new one is on
   * its way. */
  turns: number;
  shown: readonly Dig[];
  busy: boolean;
  readonly at: Mat4;
}

/** The most squares kept ready that have a picture of their own: a whole lap of them, or in a big world,
 * where only those do that are not level, what is about whoever drives a few times over. Those longest
 * out of sight make room. More of them take more room, fewer have the builders make them again and
 * again. */
const MOST = { lap: 1500, big: 400 } as const;
/** How near to the middle of the picture there must be ground, in blocks: a square that is still
 * missing there comes before everything else, as one would look through the world. */
const SEEN = 480;
/** Columns a side of the bits a square is looked over in where no picture of it is built yet. */
const BIT = 8;
const BITS = SQUARE / BIT;
const UNKNOWN = 255;
/** The heights of a square that is everywhere as high, by how high that is: one for all of those. */
const levels: (Uint8Array | undefined)[] = [];
const evenly = (high: number): Uint8Array =>
  (levels[high] ??= new Uint8Array(SQUARE * SQUARE).fill(high));
/** So far one goes in a big world before it is looked over again for squares that are wanted. */
const STEP = 16;
/** And every so many pictures while any of them is missing: less than half as many as one that nobody
 * asks for any more is still built for. */
const ASKS = 4;
/** How much of it one takes in to either side, for each block further off: a little more than there is
 * room for on any screen. */
const TAKES_IN = 1.45;
/** When what is only to be fetched is: before any square that has to be built (`build`). */
const BROUGHT = -8;
/** How far a square reaches from its middle, with all that swells or grows on it. */
const REACH = SQUARE * 0.71 + 30;

/** So many squares to a side are found by their place in a table. */
const TABLE = 128;
/** So many to a side are looked at together, whether any of them is in the picture. */
const LOT = 4;

const keyOf = (a: number, b: number): number => (a + 2048) * 4096 + b + 2048;
const square = (v: number): number => Math.floor(v / SQUARE);

/** From where one looks at it, and which way. */
export type Looks = Pick<Camera, 'at' | 'away' | 'heading'>;

/**
 * The ground as the game has it: how high it stands anywhere, holes and all, and squares of it
 * built ahead of where the picture goes.
 */
export class Land {
  private readonly squares = new Map<number, Square>();
  /** The same by where they are, for those about the middle of the world: that is nearly all. */
  private readonly table = new Array<Square | undefined>(TABLE * TABLE).fill(undefined);
  private readonly bit = new Patch(BIT);
  private frame = 0;
  private readonly middle = { x: 0, y: 0 };
  /** Where the eye is in a big world, and which way it looks. */
  private readonly eye = { x: 0, y: 0, dx: 0, dy: 1 };
  /** Squares by the last bits of where they are: most questions are about one of a few. */
  private readonly recent: (Square | undefined)[] = new Array<undefined>(1024).fill(undefined);
  private built = 0;
  /** Which lots of them (`LOT`) are in the picture, for the rows that are drawn just now. */
  private readonly lots: boolean[] = [];
  /** Squares nobody has seen yet, built while the builders have nothing else to do. */
  private later: readonly (readonly [number, number])[] = [];
  private sooner = 0;

  constructor(
    private readonly world: WorldName,
    private readonly ground: Ground,
    private readonly r: Renderer,
    private readonly pool: Pool,
    /** How far off the place one looks at any of it is ever drawn. */
    private readonly sees = Infinity,
    /** How high it is anywhere, but for its holes, where that is known. */
    private readonly lies?: Lies,
    /** Whether it is ice. */
    private readonly cold = false,
  ) {}

  /** Whether a square is so near to a place that it is ever drawn. */
  private within(a: number, b: number, x: number, y: number): boolean {
    return isNear(a, b, x, y, this.sees);
  }

  /** Whether a square is in the picture, or as good as. */
  private shows(a: number, b: number): boolean {
    if (this.sees === Infinity) return true;
    const { x, y, dx, dy } = this.eye;
    const u = (a + 0.5) * SQUARE - x;
    const v = (b + 0.5) * SQUARE - y;
    const off = u * dx + v * dy;
    return off > -REACH && Math.abs(u * dy - v * dx) < Math.max(0, off) * TAKES_IN + REACH;
  }

  private square(a: number, b: number): Square {
    const u = a + TABLE / 2;
    const v = b + TABLE / 2;
    // (one that is less than nothing is more than all of them that way)
    if (u >>> 0 >= TABLE || v >>> 0 >= TABLE) return this.other(a, b);
    return (this.table[v * TABLE + u] ??= this.other(a, b));
  }

  /** The same if it was ever asked for. */
  private known(a: number, b: number): Square | undefined {
    const u = a + TABLE / 2;
    const v = b + TABLE / 2;
    if (u >>> 0 >= TABLE || v >>> 0 >= TABLE) return this.squares.get(keyOf(a, b));
    return this.table[v * TABLE + u];
  }

  private other(a: number, b: number): Square {
    const key = keyOf(a, b);
    let s = this.squares.get(key);
    if (!s) {
      s = {
        a,
        b,
        key,
        heights: evenly(UNKNOWN),
        clean: null,
        tops: null,
        level: 0,
        digs: [],
        turns: 0,
        h: null,
        soil: null,
        used: 0,
        shown: [],
        busy: false,
        at: translation(a * SQUARE, b * SQUARE, -LEVEL),
      };
      this.squares.set(key, s);
    }
    return s;
  }

  /** The square a column is in, how high that part of it is known, and `i` set to where the column
   * is. */
  private find(x: number, y: number): Square {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const a = cx >> 6;
    const b = cy >> 6;
    const at = (a & 31) | ((b & 31) << 5);
    let s = this.recent[at];
    if (s?.a !== a || s.b !== b) this.recent[at] = s = this.square(a, b);
    this.i = (cx & 63) + (cy & 63) * SQUARE;
    if (s.heights[this.i] === UNKNOWN) this.survey(s);
    return s;
  }

  private i = 0;

  /** The height of the ground at a place, the road's own level being 0. */
  height(x: number, y: number): number {
    return this.find(x, y).heights[this.i]! - LEVEL;
  }

  /** What the top block at a place is made of, as it was before anything was dug. */
  top(x: number, y: number): number {
    const s = this.find(x, y);
    const { i, one } = this;
    if (s.clean) return topOf(s.clean, i);
    const tops = (s.tops ??= new Uint8Array(SQUARE * SQUARE));
    if (!tops[i]) {
      this.ground(s.a * SQUARE + (i % SQUARE), s.b * SQUARE + Math.floor(i / SQUARE), one);
      tops[i] = one.tall[0] ? one.root : one.top[0]!;
    }
    return tops[i]!;
  }

  /** The heights of a square, to write in them. */
  private own(s: Square): Uint8Array {
    if (this.even(s)) s.heights = s.heights.slice();
    return s.heights;
  }

  /** Whether they are those that all have that are as level as it is. */
  private even({ heights }: Square): boolean {
    return heights === levels[heights[0]!];
  }

  private readonly one = new Patch(1);

  /** Look over the bit of a square that `i` is in, as no builder has done that yet. In an arena that
   * is only how high it is: cubes fly all over it and ask for no more, and what it is made of takes
   * a hundred times as long. Whoever does want that asks for it column by column. */
  private survey(s: Square): void {
    const { bit: p, lies } = this;
    if (lies && !s.digs.length) {
      // all of it at once, as nearly every one is level there, and then it takes no room
      this.high(lies, s.a * SQUARE, s.b * SQUARE, this.whole);
      const heights = evened(this.whole);
      s.heights = heights.length > 1 ? heights : evenly(heights[0]!);
      return;
    }
    const u = (this.i % SQUARE) >> 3;
    const v = Math.floor(this.i / SQUARE) >> 3;
    const x0 = s.a * SQUARE + u * BIT;
    const y0 = s.b * SQUARE + v * BIT;
    if (lies) {
      this.high(lies, x0, y0, p.height);
      p.tall.fill(0);
    } else {
      this.ground(x0, y0, p);
      this.note(s, p, u * BIT, v * BIT);
      if (!s.digs.length) return;
    }
    p.whole.set(p.height);
    takeOut(p, x0, y0, s.digs);
    const heights = this.own(s);
    for (let j = 0, k = 0; j < BIT; j++)
      for (let i = 0, at = u * BIT + (v * BIT + j) * SQUARE; i < BIT; i++)
        heights[at++] = p.height[k++]!;
  }

  private readonly whole = new Uint8Array(SQUARE * SQUARE);

  /** How high each column of a stretch is, row after row, as an arena itself says it. */
  private high(lies: Lies, x0: number, y0: number, into: Uint8Array): void {
    const side = Math.sqrt(into.length);
    for (let j = 0, k = 0; j < side; j++)
      for (let i = 0; i < side; i++, k++) into[k] = lies(x0 + i, y0 + j);
  }

  private note(s: Square, p: Patch, i: number, j: number): void {
    const { n } = p;
    const heights = this.own(s);
    const tops = (s.tops ??= new Uint8Array(SQUARE * SQUARE));
    for (let r = 0, k = 0; r < n; r++)
      for (let c = 0, at = i + (j + r) * SQUARE; c < n; c++, k++, at++) {
        heights[at] = p.height[k]!;
        // never mind the flowers
        tops[at] = p.tall[k] ? p.root : p.top[k]!;
      }
  }

  /** Take a ball out of the ground, for good or until `swap` or `fill` say otherwise. */
  dig(ball: Dig): Dig {
    const { cold } = this;
    const d = cold ? { ...ball, cold } : ball;
    const far = reachOf(d) + 4;
    if (cold || !d.pressed) this.r.plain.burn(d.x, d.y, reachOf(d), cold);
    for (let b = square(d.y - far); b <= square(d.y + far); b++)
      for (let a = square(d.x - far); a <= square(d.x + far); a++) {
        const s = this.square(a, b);
        s.digs.push(d);
        s.turns++;
        // the wheels drop into it at once: what the hole touches is looked over anew when asked
        const [x0, y0] = [a * SQUARE, b * SQUARE];
        const heights = this.own(s);
        for (let v = 0; v < BITS; v++)
          for (let u = 0; u < BITS; u++) {
            const dx = Math.max(x0 + u * BIT - d.x, 0, d.x - x0 - (u + 1) * BIT);
            const dy = Math.max(y0 + v * BIT - d.y, 0, d.y - y0 - (v + 1) * BIT);
            if (dx * dx + dy * dy > sq(d.r + 2)) continue;
            for (let j = v * BIT; j < (v + 1) * BIT; j++)
              heights.fill(UNKNOWN, u * BIT + j * SQUARE, (u + 1) * BIT + j * SQUARE);
          }
        if (s.h) this.build(s, 'hit');
      }
    return d;
  }

  /** Fill in what was dug out about a place, as something is to stand there again. */
  fill(x: number, y: number, r: number): void {
    const goes = (d: Dig): boolean => sq(d.x - x) + sq(d.y - y) < sq(r + d.r * 0.6);
    this.fills(x, y, r + DEEP * 4, goes);
  }

  /** One hole, as `dig` gave it back, is no more; or it is a smaller one from now on. */
  swap(d: Dig, by: Dig | null): Dig | null {
    this.fills(d.x, d.y, reachOf(d) + 4, (o) => o === d);
    return by && this.dig(by);
  }

  private fills(x: number, y: number, far: number, goes: (d: Dig) => boolean): void {
    for (let b = square(y - far); b <= square(y + far); b++)
      for (let a = square(x - far); a <= square(x + far); a++) {
        const s = this.square(a, b);
        const stays = s.digs.filter((d) => !goes(d));
        if (stays.length === s.digs.length) continue;
        for (const d of s.digs) if (goes(d)) this.r.plain.mend(d.x, d.y, reachOf(d));
        s.digs.splice(0, s.digs.length, ...stays);
        s.turns++;
        s.heights = evenly(UNKNOWN);
        if (s.h) this.build(s, 'hit');
      }
  }

  /** Mend everything. */
  heal(): void {
    for (const s of this.squares.values()) {
      if (!s.digs.length) continue;
      s.digs.length = 0;
      s.turns++;
      s.heights = evenly(UNKNOWN);
      if (s.shown.length) this.build(s, 'hit');
    }
  }

  /** Give every square back: nobody looks at it again. */
  leave(): void {
    this.left = true;
    for (const s of this.squares.values()) {
      if (s.h) this.gives(s.h);
      if (!this.even(s)) spent(s.heights);
      for (const l of [s.clean, s.soil, s.tops]) if (l) spent(l);
    }
    for (const h of this.sheets.values()) this.r.release(h);
    this.sheets.clear();
    this.squares.clear();
    this.table.fill(undefined);
    this.recent.fill(undefined);
  }

  private left = false;

  /** What a square looks like that is as level as a table, one for all of those that are as high: in
   * an arena those are nearly all there are. */
  private readonly sheets = new Map<number, Handle>();

  private sheet(high: number): Handle {
    let h = this.sheets.get(high);
    if (!h) this.sheets.set(high, (h = this.r.upload(sheetAt(high), PASS.back | PASS.bare)));
    return h;
  }

  /** Put the picture of a square on the graphics chip. In a big world only a hole throws a shadow
   * worth the while. */
  private laid(mesh: Mesh, dug: boolean): Handle {
    this.built++;
    return this.r.upload(mesh, PASS.back | PASS.bare | (dug ? PASS.sun : 0));
  }

  private gives(h: Handle): void {
    if (this.shared(h)) return;
    this.built--;
    this.r.release(h);
  }

  private shared(h: Handle): boolean {
    for (const sheet of this.sheets.values()) if (sheet === h) return true;
    return false;
  }

  /** What a square looks like from now on, with those digs. */
  private looks(s: Square, h: Handle, soil: Soil, digs: readonly Dig[]): void {
    const { kept } = this.r;
    const { h: was, shown } = s;
    if (was) this.gives(was);
    Object.assign(s, { h, soil, shown: digs });
    const all = about((s.a + 0.5) * SQUARE, (s.b + 0.5) * SQUARE, 31);
    if (!shown.length && !digs.length) kept.came(s.a, s.b);
    else if (!was) kept.spoil(all, DEEP);
    else {
      // only where there is a hole now that was not there, or where one was
      const other = [
        ...digs.filter((d) => !shown.includes(d)),
        ...shown.filter((d) => !digs.includes(d)),
      ];
      for (const d of other) kept.spoil(clip(about(d.x, d.y, reachOf(d) + 2), all), DEEP, true);
    }
  }

  /** `hit`: it looks another way now; `seen`: for as long as it is in the picture, or soon will be;
   * `spare`: for some day. */
  private build(s: Square, why: 'hit' | 'seen' | 'spare'): void {
    if (s.busy) return;
    if (s.level && !s.digs.length) {
      this.looks(s, this.sheet(s.level), s.clean!, []);
      s.heights = evenly(s.level);
      return;
    }
    s.busy = true;
    const digs = s.digs.slice();
    const { turns } = s;
    this.pool.do(
      { kind: 'square', world: this.world, a: s.a, b: s.b, digs },
      (done) => this.takes(s, done, digs, turns),
      () => {
        if (this.left) return Infinity;
        if (why === 'hit' || s.h) return 1;
        const far = Math.hypot(
          (s.a + 0.5) * SQUARE - this.middle.x,
          (s.b + 0.5) * SQUARE - this.middle.y,
        );
        if (this.sees < Infinity && this.shows(s.a, s.b)) return far / SEEN - 2.5;
        if (far < SEEN) return far / SEEN - 1;
        if (s.used >= this.frame - 8) return 10 + far;
        // what has gone out of the picture again is not built any more
        if (why !== 'spare') return Infinity;
        const { next, sees } = this;
        if (sees === Infinity) return 1e5 + far;
        // where one is to be soon comes before the finer look at what lies far off
        const off = Math.hypot((s.a + 0.5) * SQUARE - next.x, (s.b + 0.5) * SQUARE - next.y);
        return off < sees + SQUARE ? 5e4 + off : Infinity;
      },
      () => {
        s.busy = false;
      },
    );
  }

  /** What a builder made of a square: with those digs in it, and when that was asked for. */
  private takes(s: Square, done: SquareMade, digs: readonly Dig[], turns: number): void {
    if (this.left) return;
    s.busy = false;
    const { mesh, soil, heights } = done;
    const h = mesh ? this.laid(mesh, digs.length > 0) : this.sheet(heights[0]!);
    sent(mesh);
    this.looks(s, h, soil, digs);
    if (done.tops) s.tops = s.clean ? null : done.tops;
    else if (isThin(soil)) [s.clean, s.tops] = [soil, null];
    if (!mesh) s.level = heights[0]!;
    // it was hit again while this was being built, or everything was mended
    if (s.turns !== turns) this.build(s, 'hit');
    else s.heights = heights.length > 1 ? heights : evenly(heights[0]!);
  }

  /** What one sees first of it is brought a lot of squares at a time where the phone has kept that:
   * then it is there at once, and nobody has to build any. */
  brings(): void {
    const { world, pool } = this;
    if (!pool.laid.has(world)) return;
    for (const [n, lot] of lotsOf(world).entries()) {
      const all = lot.map(([a, b]) => this.square(a, b));
      for (const s of all) s.busy = true;
      pool.do(
        { kind: 'lot', world, n },
        ({ squares }) => all.forEach((s, i) => this.takes(s, squares[i]!, [], 0)),
        () => (this.left ? Infinity : BROUGHT),
      );
    }
  }

  /** Have these squares built too: the first of them at once, from `x`, `y` out, the others some
   * day. */
  plan(squares: readonly (readonly [number, number])[], first: number, x: number, y: number): void {
    this.later = squares;
    this.sooner = 0;
    Object.assign(this.middle, { x, y });
    const soon = Math.min(first, squares.length);
    while (this.pool.many && this.sooner < soon) this.after();
  }

  private after(): void {
    const s = this.square(...this.later[this.sooner++]!);
    if (!s.h) this.build(s, 'spare');
  }

  /** In a big world one is to be at that place all of a sudden, sooner or later: have the ground about
   * it ready by then. */
  expects(x: number, y: number, { x0, y0, x1, y1 }: Area): void {
    const { next, sees } = this;
    if (!this.pool.many || (next.x === x && next.y === y)) return;
    Object.assign(next, { x, y });
    const area = clip(about(x, y, sees), { x0, y0, x1: x1 - 1, y1: y1 - 1 });
    for (let b = square(area.y0); b <= square(area.y1); b++)
      for (let a = square(area.x0); a <= square(area.x1); a++) {
        if (!this.within(a, b, x, y)) continue;
        const s = this.square(a, b);
        if (!s.h) this.build(s, 'spare');
      }
  }

  private readonly next = { x: NaN, y: NaN };

  /** Have the squares of a stretch ready soon, those nearest to a place first; in a big world those
   * in the picture before all the others. */
  want(area: Area, x: number, y: number, { at, away, heading = 0 }: Looks): void {
    this.frame++;
    const { middle, eye } = this;
    middle.x = x;
    middle.y = y;
    eye.dx = Math.sin(heading);
    eye.dy = Math.cos(heading);
    eye.x = at[0] - eye.dx * away;
    eye.y = at[1] - eye.dy * away;
    // of a big world it is the same ones as long as all are there and one is about where one was; and
    // the builders take some pictures for whatever is not
    const { last } = this;
    const asks = last.missing && this.frame % ASKS === 0;
    if (this.sees === Infinity || asks || sq(x - last.x) + sq(y - last.y) > STEP * STEP) {
      last.missing = this.asks(area, x, y);
      last.x = x;
      last.y = y;
      this.tidy();
    }
    // nothing to do: one that nobody has asked for yet
    while (this.pool.many && this.pool.load < 2 && this.sooner < this.later.length) this.after();
  }

  /** Where that was last seen to, and whether any was missing then. */
  private readonly last = { x: Infinity, y: 0, missing: true };

  /** Ask for those squares of a stretch that are not there yet. Whether there are any. */
  private asks({ x0, y0, x1, y1 }: Area, x: number, y: number): boolean {
    let missing = false;
    for (let b = square(y0); b <= square(y1); b++)
      for (let a = square(x0); a <= square(x1); a++) {
        if (!this.within(a, b, x, y)) continue;
        const s = this.square(a, b);
        s.used = this.frame;
        if (s.h) continue;
        missing = true;
        this.build(s, 'seen');
      }
    return missing;
  }

  private tidy(): void {
    const most = this.sees === Infinity ? MOST.lap : MOST.big;
    if (this.built <= most) return;
    const old = [...this.squares.values()]
      .filter((s) => s.used < this.frame && s.h && !this.shared(s.h) && !s.busy)
      .sort((p, q) => p.used - q.used);
    for (const s of old.slice(0, this.built - most + 50)) {
      this.gives(s.h!);
      s.h = s.soil = null;
      s.shown = [];
    }
  }

  /** How much of what one sees of a stretch about a place is ready to be drawn, 0 to 1. */
  ready({ x0, y0, x1, y1 }: Area, x: number, y: number): number {
    let all = 0;
    let done = 0;
    for (let b = square(y0); b <= square(y1); b++)
      for (let a = square(x0); a <= square(x1); a++) {
        if (!this.within(a, b, x, y) || !this.shows(a, b)) continue;
        all++;
        if (this.square(a, b).h) done++;
      }
    return done / all;
  }

  /** What a square is painted from, or null while it is not built yet. */
  soil(a: number, b: number): Soil | null {
    return this.known(a, b)?.soil ?? null;
  }

  /** Hand over the squares about a stretch that have holes in them: those throw shadows. */
  holes({ x0, y0, x1, y1 }: Area, to: Brush): void {
    for (let b = square(y0); b <= square(y1); b++)
      for (let a = square(x0); a <= square(x1); a++) {
        const s = this.known(a, b);
        if (s?.h && s.shown.length) to.draw(s.h, s.at);
      }
  }

  /** Draw the squares that a stretch of the world touches, as far as they are in the picture. */
  draw({ x0, y0, x1, y1 }: Area): void {
    const { r, lots } = this;
    const a0 = square(x0);
    const b0 = square(y0);
    const a1 = square(x1);
    const b1 = square(y1);
    const wide = SQUARE * LOT;
    const reach = REACH + (wide - SQUARE) * Math.SQRT1_2;
    for (let b = b0; b <= b1; b++) {
      // a few of them at a time first: most of a big world lies behind the eye
      if ((b - b0) % LOT === 0)
        for (let a = a0, k = 0; a <= a1; a += LOT, k++)
          lots[k] = r.sees(a * SQUARE + wide / 2, b * SQUARE + wide / 2, 0, reach);
      for (let a = a0; a <= a1; a++) {
        if (!lots[((a - a0) / LOT) | 0]) {
          a += LOT - 1;
          continue;
        }
        if (!r.sees((a + 0.5) * SQUARE, (b + 0.5) * SQUARE, 0, REACH)) continue;
        const s = this.known(a, b);
        if (s?.h) r.ground(s.h, s.at, a, b);
      }
    }
  }
}
