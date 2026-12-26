import { about, clip, grown, type Area } from './area';
import { Batch, SIDES, type Brush, type Call } from './batch';
import { Facts, type Tints } from './facts';
import {
  bind,
  colorTarget,
  corners,
  drop,
  onto,
  type Program,
  sets,
  shows,
  showsArray,
  type Target,
  texture,
} from './gl';
import { Halves, pages, type Part, type Way } from './halves';
import { sq } from './exact';
import { greens } from './materials';
import type { Vec3 } from './math';
import { AGAIN, Coats } from './coats';
import { FINE, RIMS, SQUARE } from './painter';
import { castMatrix } from './shaders';
import { COLUMNS, grownTo, quarters, stemOf, type Soil } from './soil';
import { Soils } from './soils';
import { PASS, type Store } from './store';

/**
 * What of the picture stays as it is from one frame to the next. The sun does not move, nor the
 * way the eye looks, nor most of what there is: so the shadows of all that stands still, how high
 * it stands about a place, and the ground itself with its light are each worked out once, a square
 * of the world at a time, and kept until something there changes.
 */
export interface Still {
  /** Hand over all that stands still over a stretch of the ground. */
  stands(area: Area, to: Brush): void;
  /** The columns of a square with some of its neighbours' about it, in full (engine/soil.ts) four
   * bytes each: what its top is; how light it is with how high what grows on it is; how high it is;
   * and, of the first of them, how high the highest of what grows there is, of the second what its
   * stalks are made of. Null while nobody knows. */
  soil(a: number, b: number): Soil | null;
  /** How high level ground is, and how high the tallest thing stands that throws a shadow. */
  readonly level: number;
  readonly high: number;
  /** All there is of a small world that is looked at from every side: the whole of it is kept, and
   * nothing is made anew as the eye turns round. */
  readonly whole?: Area;
  /** Where that is too much: how far off the place the picture is about anything is kept. What is
   * further off is seen from afar (engine/plain.ts, `Renderer.far`). */
  readonly sees?: number;
  /** Its ground is ice, wherever that is blue: so much of what stands on it is seen in it upside
   * down, and of what is under it through it, for whoever looks straight down on it and for whoever
   * looks along it. */
  readonly ice?: Ice;
  /** What grows on ground that is not green: engine/blades.ts. */
  readonly tufts?: Tufts;
  /** Whether those in the crowd hold with the home at their end: one to the west, one to the east. */
  readonly sides?: boolean;
}
export type Ice = readonly [down: number, along: number];
/** Tufts here and there on ground made of two materials: which two they are of themselves, and how
 * many there are, 0 to 1. */
export interface Tufts {
  readonly on: readonly [number, number];
  readonly of: readonly [number, number];
  readonly many: number;
}

/** Which unit each texture is on, the same in every program. */
export const UNIT = {
  u_quads: 0,
  u_faces: 1,
  u_mats: 2,
  u_things: 3,
  u_shadow: 4,
  u_still: 5,
  u_over: 6,
  u_round: 7,
  u_paint: 8,
  u_soil: 9,
  // (that one is only read while the ground is painted, this one only in the sky)
  u_banks: 9,
  u_lit: 10,
  u_tops: 11,
  u_coats: 12,
  u_near: 13,
  u_plain: 14,
  u_from: 15,
  // (the same: what is copied, what the ground is of about a block)
  u_even: 15,
  u_clouds: 16,
  u_mirror: 17,
  // each blade of grass that stands, as that was worked out for this picture
  u_sown: 18,
  // what `u_from` is, read point by point and never between them
  u_own: 20,
  u_sites: 21,
  u_trodden: 22,
  // what is on the big screens, and what is written over a picture
  u_sheet: 23,
  u_signs: 24,
} as const;
/** The first of those that are left for the pages of meshes (engine/store.ts): of a chip that has only as many as any
 * has, three of them have units of their own. */
export const FREE = 25;

/** The programs it works with. */
export type Tools = Readonly<
  Record<
    | ('sun' | 'above' | 'floor' | 'round' | 'light' | 'even' | 'paint' | 'coat')
    | ('half' | 'row' | 'tryFlat' | 'tryBook'),
    Program
  >
>;

/** What it does for a frame, over and above what that frame cannot do without, where there are sixty
 * of them a second. `some`: squares of a world that comes into sight as one goes, `behind` if many of
 * those in the picture are missing; `again`: such as look another way by now. */
const SPARE = { sun: 5, round: 4, paint: 2, near: 1, some: 4, behind: 8, again: 2 } as const;
/** Squares of shadows a frame at the most for the sake of those: where the sun is low one of them may
 * take a dozen. */
const SHADES = 20;
/** So many that are missing are many. */
const MANY = 8;
/** Milliseconds to a frame there; and one that comes after so many times that long does no more. In an arena a late one
 * does no more than any: what is not there yet is seen from afar until then, and more to do makes the next one late too. */
const USUAL = 1000 / 60;
const LONGEST = { race: 3, arena: 1 } as const;
/** There what lies nearer than this is painted at once. */
const AT_ONCE = 230;
/** What the picture is about is somewhere else altogether once it goes so far from one frame to the
 * next: then all there is to be seen there is painted at once, as no picture before that one tells how
 * long it takes, and any that is not finished looks like a mistake. */
const ELSEWHERE = 160;
/** Points to a square of the sun's map at the most, and how broad the whole of it may be. */
const SHARP = 192;
const BROAD = 4096;
/** Points to a square of the map of how high all is, and how often that is halved. */
const OVER = SQUARE;
const HALVES = 6;
/** Points to a square of the map of what stands about. */
const ROUND = SQUARE / 2;
/** How far the ground's own swells and what lies on it reach up. */
export const SWELL = 22;
/** How far from the eye the ground of a whole world is painted a second time, as fine as it goes: no
 * further than this, and only where a block is more than so many points of the screen broad, as the coarse
 * one has two; and how many squares there is room for. */
const CLOSE = 340;
const BROADER = 2.8;
const CLOSEST = 104;
/** Whoever goes faster than so many blocks a second gets none of those: at full speed they were a third of
 * all squares and two thirds of the points that are painted, and one point in two thousand of the picture tells
 * them from the others. */
const FLIES = 330;
/** What the number of a square's fine picture is told by, over that of its coarse one. */
export const NEARER = 4096;
/** So many squares are painted at one go, each beside the next on the sheets they are worked out on; and how broad the
 * sheet for their pictures is, in points: there is room on it for all of them, or for half as many fine ones. */
const LOT = 8;
const BESIDE = LOT * (SQUARE + RIMS.paint * 2) * 2;
/** How long a square that is painted stays as it is, in milliseconds, however much happens on it; and how
 * much longer if that is only somewhere about it, where it takes a little light and throws some back. */
const REST = 120;
const FAINT = 900;
/** How far that goes, in blocks. */
const ABOUT = 28;

interface Spot {
  readonly a: number;
  readonly b: number;
}

const mod = (v: number, n: number): number => ((v % n) + n) % n;
const square = (v: number): number => Math.floor(v / SQUARE);
const keyOf = (a: number, b: number): number => (a + 2048) * 4096 + b + 2048;

/** What is asked of every square in every picture is asked of a table, for so many of them to a side of the middle
 * of the world: that is all of an arena. */
const TABLE = 128;

/** Where a square is in such a table, or -1 for one that is too far out. */
function tableOf(a: number, b: number): number {
  const u = a + TABLE / 2;
  const v = b + TABLE / 2;
  // (one that is less than nothing is more than all of them that way)
  return u >>> 0 < TABLE && v >>> 0 < TABLE ? v * TABLE + u : -1;
}

/** How far the middle of a square is from a place, times itself. */
const away = (a: number, b: number, x: number, y: number): number =>
  sq((a + 0.5) * SQUARE - x) + sq((b + 0.5) * SQUARE - y);

/** Which square of the world is where in a map that goes round and round, and whether it is still
 * as it was drawn. */
class Rounds {
  /** Those that look another way by now, by their place in the map, and whether by much. */
  readonly stale = new Map<number, Spot & { much: boolean }>();
  private readonly owner: Int32Array;
  private readonly asked: Int32Array;
  /** Where in the map each square is, by its place in that table. */
  private readonly table = new Uint16Array(TABLE * TABLE);

  constructor(
    readonly cols: number,
    readonly rows: number,
  ) {
    this.owner = new Int32Array(cols * rows).fill(-1);
    this.asked = new Int32Array(cols * rows);
    for (let v = 0, i = 0; v < TABLE; v++)
      for (let u = 0; u < TABLE; u++) this.table[i++] = this.goes(u - TABLE / 2, v - TABLE / 2);
  }

  private goes(a: number, b: number): number {
    return mod(a, this.cols) + mod(b, this.rows) * this.cols;
  }

  private at(a: number, b: number): number {
    const i = tableOf(a, b);
    return i < 0 ? this.goes(a, b) : this.table[i]!;
  }

  has(a: number, b: number): boolean {
    return this.owner[this.at(a, b)] === keyOf(a, b);
  }

  /** Whether it has every square a stretch touches. */
  all(x0: number, y0: number, x1: number, y1: number): boolean {
    const a0 = square(x0);
    const a1 = square(x1);
    const b1 = square(y1);
    for (let b = square(y0); b <= b1; b++)
      for (let a = a0; a <= a1; a++) if (!this.has(a, b)) return false;
    return true;
  }

  fresh(a: number, b: number): boolean {
    const i = this.at(a, b);
    return this.owner[i] === keyOf(a, b) && !this.stale.has(i);
  }

  /** Whether a square looks quite another way by now than what there is of it. */
  off(a: number, b: number): boolean {
    return this.stale.get(this.at(a, b))?.much ?? false;
  }

  /** Whether this is the first time in a frame that it is asked for. */
  ask(a: number, b: number, frame: number): boolean {
    const i = this.at(a, b);
    if (this.asked[i] === frame) return false;
    this.asked[i] = frame;
    return true;
  }

  done(a: number, b: number): void {
    const i = this.at(a, b);
    this.owner[i] = keyOf(a, b);
    this.stale.delete(i);
  }

  spoil(a: number, b: number, much = false): void {
    const i = this.at(a, b);
    if (this.owner[i] !== keyOf(a, b)) return;
    const was = this.stale.get(i);
    if (!was) this.stale.set(i, { a, b, much });
    else if (much) was.much = true;
  }

  clear(): void {
    this.owner.fill(-1);
    this.stale.clear();
  }
}

/** Every square a stretch touches. */
function each({ x0, y0, x1, y1 }: Area, f: (a: number, b: number) => void): void {
  for (let b = square(y0); b <= square(y1); b++)
    for (let a = square(x0); a <= square(x1); a++) f(a, b);
}

/** The stretch a square is. */
const ownOf = (a: number, b: number): Area => ({
  x0: a * SQUARE,
  y0: b * SQUARE,
  x1: (a + 1) * SQUARE,
  y1: (b + 1) * SQUARE,
});

/** Squares side by side that lie side by side in a map as well, so that one go does for all. */
interface Strip extends Spot {
  n: number;
}
/** One of those, and what stands on it, or has its shadow fall there. */
interface Stood {
  readonly strip: Strip;
  readonly calls: readonly Call[];
}
function strips(l: readonly Spot[], cols: number): Strip[] {
  const out: Strip[] = [];
  const all = [...l].sort((p, q) => p.b - q.b || p.a - q.a);
  for (const { a, b } of all) {
    const last = out.at(-1);
    if (last?.b === b && last.a + last.n === a && mod(a, cols)) last.n++;
    else out.push({ a, b, n: 1 });
  }
  return out;
}

interface Painted extends Spot {
  readonly layer: number;
  /** When it was painted. */
  since: number;
  /** When it is to be painted again: never, as long as nothing about it looks another way. */
  due: number;
}

/** A square that is to be painted, how far off it is, and what there is of it already. */
interface Wanted extends Spot {
  far: number;
  readonly p: Painted | null;
}
const byFar = (p: Wanted, q: Wanted): number => p.far - q.far;

/** One that is painted now: on which sheet, what its ground is, and which of those it is worked out beside it is. */
interface Now {
  readonly sheet: Sheet;
  readonly own: Painted;
  readonly soil: Soil;
  readonly cell: number;
}
const NONE: readonly never[] = [];

/** A place is looked about again for squares that are to be painted once it is so far from where
 * that was last done. */
const STEP = 12;

/** Pictures of squares of the ground, a layer of one texture each. */
class Sheet {
  /** What there is of the picture each layer holds. */
  private readonly all: (Painted | null)[];
  /** When each was last seen, in frames. */
  private readonly used: Int32Array;
  /** Which layer a square has, one more than that, or 0: by its place in the table, and of others by their key. */
  private readonly table = new Uint16Array(TABLE * TABLE);
  private readonly others = new Map<number, number>();
  /** Of those about a place in a big world: which are not painted yet, and which look another way by
   * now; and where and when that was found out. */
  private readonly missing: Spot[] = [];
  readonly stale = new Set<Painted>();
  private x = NaN;
  private y = NaN;
  private out = 0;
  private when = 0;
  /** In which quarters of what each layer is a picture of grass may grow (`quarters`). */
  readonly grows: Uint8Array;
  /** Points a side. */
  readonly size: number;
  readonly tex: WebGLTexture;
  private readonly free: number[] = [];

  /** `k`: points of it to a block; `halves`: how many copies of each picture there are, every one
   * half as fine as the one before: what is seen from afar or at a slant is read out of those. */
  constructor(
    private readonly gl: WebGL2RenderingContext,
    readonly unit: number,
    readonly k: number,
    readonly layers: number,
    readonly halves: number,
  ) {
    this.size = (SQUARE + RIMS.paint * 2) * k;
    this.tex = pages(gl, unit, this.size, layers, halves);
    this.grows = new Uint8Array(layers);
    this.used = new Int32Array(layers);
    this.all = new Array<Painted | null>(layers).fill(null);
    for (let i = layers - 1; i >= 0; i--) this.free.push(i);
  }

  /** Forget what is in it. */
  clear(): void {
    for (const p of this.all) if (p) this.gives(p);
    this.x = NaN;
  }

  gives(p: Painted): void {
    this.all[p.layer] = null;
    this.free.push(p.layer);
    this.notes(p.a, p.b, -1);
    this.stale.delete(p);
  }

  /** What there is of the picture of a square, if there is any. */
  of(a: number, b: number): Painted | null {
    const layer = this.layer(a, b);
    return layer < 0 ? null : this.all[layer]!;
  }

  /** A square looks another way now: it is painted again so long after it was last. */
  spoil(a: number, b: number, now: number, wait: number): void {
    const p = this.of(a, b);
    if (!p) return;
    p.due = Math.min(p.due, Math.max(now, p.since + REST) + wait);
    this.stale.add(p);
  }

  /**
   * The squares of a big world whose middles are no further than `far` from a place and that are to be
   * painted, or painted again by now, as long as `still` knows what they are of. What is there is looked over only
   * once one has come some way.
   */
  wanted(x: number, y: number, far: number, still: Still, now: number, frame: number): Wanted[] {
    if (!(Math.hypot(x - this.x, y - this.y) + far < this.out))
      this.seeks(x, y, far, still.whole!, frame);
    const { missing, stale } = this;
    const l: Wanted[] = [];
    const adds = (s: Spot, p: Painted | null): void => {
      const off = away(s.a, s.b, x, y);
      if (off <= far * far && still.soil(s.a, s.b))
        l.push({ a: s.a, b: s.b, far: Math.sqrt(off), p });
    };
    for (const s of missing) if (this.layer(s.a, s.b) < 0) adds(s, null);
    for (const p of stale) if (p.due <= now) adds(p, p);
    return l;
  }

  /** Look about a place for what is missing there, and a little further. */
  private seeks(x: number, y: number, far: number, whole: Area, frame: number): void {
    this.x = x;
    this.y = y;
    this.when = frame;
    const { missing, used } = this;
    missing.length = 0;
    const out = (this.out = far + STEP);
    const { x0, y0, x1, y1 } = clip(about(x, y, out), whole);
    const [a0, a1, b1] = [square(x0), square(x1), square(y1)];
    for (let b = square(y0); b <= b1; b++)
      for (let a = a0; a <= a1; a++) {
        if (away(a, b, x, y) > out * out) continue;
        const layer = this.layer(a, b);
        if (layer < 0) missing.push({ a, b });
        else used[layer] = frame;
      }
  }

  drop(): void {
    this.gl.deleteTexture(this.tex);
  }

  /** Which picture is a square's own, or -1. */
  layer(a: number, b: number): number {
    const at = tableOf(a, b);
    return (at < 0 ? (this.others.get(keyOf(a, b)) ?? 0) : this.table[at]!) - 1;
  }

  /** Its layer is that one from now on, or none. */
  private notes(a: number, b: number, layer: number): void {
    const at = tableOf(a, b);
    if (at >= 0) this.table[at] = layer + 1;
    else if (layer < 0) this.others.delete(keyOf(a, b));
    else this.others.set(keyOf(a, b), layer + 1);
  }

  /** It is seen in this frame. */
  sees(p: Painted, frame: number): void {
    this.used[p.layer] = frame;
  }

  /** The same in a big world, where what is seen is looked over now and then. */
  place({ a, b }: Spot): boolean {
    return this.room(a, b, this.when);
  }

  /** Have a place for the picture of a square, whoever has not been seen for longest giving up
   * theirs. */
  room(a: number, b: number, frame: number): boolean {
    if (this.layer(a, b) >= 0) return true;
    const { all, free, used } = this;
    if (!free.length) {
      let last = -1;
      let least = frame;
      for (let i = 0; i < used.length; i++)
        if (used[i]! < least) {
          least = used[i]!;
          last = i;
        }
      if (last < 0) return false;
      this.gives(all[last]!);
    }
    const layer = free.pop()!;
    all[layer] = { a, b, layer, since: 0, due: Infinity };
    used[layer] = frame;
    this.notes(a, b, layer);
    return true;
  }
}

/** What a frame is of. */
export interface Look {
  /** The stretch of ground it shows, and whether a square is really in there. */
  readonly view: Area;
  readonly within: (a: number, b: number) => boolean;
  /** Where on level ground the shadows lie of all it shows. */
  readonly cast: Area;
  /** How many points of the screen a block is broad. */
  readonly fine: number;
  /** Where the eye is, and the place on the ground the picture is about. */
  readonly eye: Vec3;
  readonly at: Vec3;
}

/** How far about the eye, over the ground, that is worth a picture as fine as it goes. */
export const finely = ({ eye, at, fine }: Pick<Look, 'eye' | 'at' | 'fine'>): number => {
  // so far off a block is still that broad
  const off = (fine * Math.hypot(...eye.map((v, i) => v - at[i]!))) / BROADER;
  return Math.min(CLOSE, Math.sqrt(Math.max(0, sq(off) - sq(eye[2]))));
};

export class Kept {
  /** How many squares were drawn anew last time, of each map. */
  readonly drawn = { sun: 0, over: 0, round: 0, paint: 0 };
  /** One over the size of the sun's map, and of the two from above, in blocks. */
  readonly stillAt = new Float32Array(2);
  /** Which way and how far a shadow falls for each block of height. */
  readonly slope = new Float32Array(2);

  /** What stands still, painted. */
  readonly coats: Coats;
  /** How far off the place the picture is about anything is kept. */
  reach = Infinity;
  /** How much of what is to be done by and by there is time for, 1 being all of it (`Pace.spare`). */
  spare = 1;

  private readonly batch: Batch;
  private frame = 0;
  /** When the last frame was, and how much of what is to be done by and by is this one's: whoever
   * draws half as many does twice as much in each, or all comes twice as late. */
  private when = 0;
  private share = 1;
  /** How many pages one texture may have on this chip. */
  private pages = 0;
  /** What the picture was about then, and how fast that goes, in blocks a second. */
  private readonly was = { x: NaN, y: NaN };
  private speed = 0;
  private maps: {
    readonly sun: Rounds;
    readonly over: Rounds;
    readonly round: Rounds;
    /** Points of the sun's map to a square. */
    readonly sharp: number;
    readonly sunTex: WebGLTexture;
    readonly sunFbo: WebGLFramebuffer;
    readonly overTex: WebGLTexture;
    /** Where a row of its squares is drawn first, which is as much as there has to be a depth for. */
    readonly row: Target;
    readonly depth: WebGLRenderbuffer;
    readonly roundMap: Target;
  } | null = null;
  /** The ground: all that is in the picture, and in a whole world what is near once more, finer. */
  private sheet: Sheet | null = null;
  private near: Sheet | null = null;
  private readonly soils: Soils;
  private readonly light: Target;
  private readonly even: Target;
  private readonly fbo: WebGLFramebuffer;
  private readonly halves: Halves;
  private readonly empty: WebGLVertexArrayObject;
  private readonly matrix = new Float32Array(16);
  /** What whoever draws a map is told, and whoever paints the ground and what stands on it. */
  private readonly facts = { maps: new Facts(), paints: new Facts() } as const;
  /** Which squares of each map this picture has drawn anew, and what the ground is of all it works on. */
  private readonly lists = {
    sun: [] as Spot[],
    over: [] as Spot[],
    round: [] as Spot[],
    soils: [] as Soil[],
  } as const;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    store: Store,
    private readonly tools: Tools,
    /** By what light all of it lies. */
    private readonly tints: Tints,
  ) {
    this.batch = new Batch(gl, store, 1);
    this.coats = new Coats(gl, store);
    this.empty = gl.createVertexArray();
    this.soils = new Soils(gl, UNIT.u_soil);
    const l = (SQUARE + RIMS.light * 2) * FINE;
    this.light = colorTarget(gl, l * LOT, l);
    this.even = colorTarget(gl, COLUMNS * LOT, COLUMNS);
    this.fbo = gl.createFramebuffer();
    const { u_from: from, u_paint: book } = UNIT;
    this.halves = new Halves(gl, tools, { from, book }, this.empty);
    // the sun's map once more, not asked whether a place lies behind it but how high things are
    const raw = gl.createSampler();
    gl.samplerParameteri(raw, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.samplerParameteri(raw, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.samplerParameteri(raw, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.samplerParameteri(raw, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.bindSampler(UNIT.u_tops, raw);
  }

  /** The sun stands somewhere else, or all the world is another: nothing of it holds any more. */
  clear(sun: Vec3): void {
    this.slope[0] = sun[0] / sun[2];
    this.slope[1] = sun[1] / sun[2];
    for (const r of this.maps ? [this.maps.sun, this.maps.over, this.maps.round] : []) r.clear();
    this.sheet?.clear();
    this.near?.clear();
    this.coats.clear();
    this.was.x = NaN;
  }

  /**
   * Something that reaches up to `high` over a stretch of the ground has changed: its shadow, how
   * high all is there, and what the ground about it looks like are to be drawn again. `bit`: it is only
   * some blocks out of something, without which what lies further off gets no more light to speak of.
   */
  spoil(area: Area, high: number, bit = false): void {
    if (!this.maps) return;
    const { sun, over, round } = this.maps;
    const shade = this.falls(area, high);
    each(shade, (a, b) => {
      sun.spoil(a, b);
    });
    each(area, (a, b) => {
      over.spoil(a, b);
    });
    const wide = grown(area, ABOUT);
    each(wide, (a, b) => {
      round.spoil(a, b, !bit);
    });
    this.again(grown(area, 10), 0);
    this.again(grown(shade, 5), 0);
    this.coats.spoil(grown(shade, 2), this.when);
    if (!bit) this.faintly(wide);
  }

  /** A square of the ground is there now that was not yet. In a big world some of what lies about it may
   * be painted by then, with nothing there to throw light back. */
  came(a: number, b: number): void {
    if (!this.maps?.over.has(a, b)) return;
    const { over, round } = this.maps;
    over.spoil(a, b);
    if (!this.near) {
      round.spoil(a, b);
      return;
    }
    const wide = grown(ownOf(a, b), ABOUT);
    each(wide, (i, j) => {
      round.spoil(i, j, true);
    });
    this.faintly(wide);
  }

  /** What is painted of a stretch is to be painted again, so long after it was last. Where there is a
   * fine picture nobody looks at the other one, which has more time then. */
  private again(on: Area, wait: number): void {
    const { sheet, near, when } = this;
    each(on, (a, b) => {
      const fine = near !== null && near.layer(a, b) >= 0;
      if (fine) near.spoil(a, b, when, wait);
      sheet?.spoil(a, b, when, fine ? FAINT : wait);
    });
  }

  /** The same for all on it that only gets a little more light by now, or less. */
  private faintly(on: Area): void {
    this.again(on, FAINT);
    this.coats.spoil(on, this.when + FAINT);
  }

  /** Where the shadows of what stands on a stretch fall, that and all it stands on. */
  falls({ x0, y0, x1, y1 }: Area, high: number): Area {
    const [x, y] = [-this.slope[0]! * high, -this.slope[1]! * high];
    return {
      x0: x0 + Math.min(0, x),
      y0: y0 + Math.min(0, y),
      x1: x1 + Math.max(0, x),
      y1: y1 + Math.max(0, y),
    };
  }

  /** Which picture is a square's own, that and the fine one (`NEARER`), or -1. */
  layer(a: number, b: number): number {
    const layer = this.sheet?.layer(a, b) ?? -1;
    return layer < 0 ? -1 : layer + NEARER * ((this.near?.layer(a, b) ?? -1) + 1);
  }

  /** In which quarters of the square that has that picture grass may grow, a bit each. */
  grows(layer: number): number {
    return this.sheet!.grows[layer % NEARER]!;
  }

  /**
   * Have all that a frame needs, and a little of what the next ones will. `all`: whatever changed
   * is drawn at once and not by and by.
   */
  step(still: Still, look: Look, sun: Vec3, all: boolean): void {
    this.frame++;
    const { view, cast } = look;
    const whole = still.whole !== undefined;
    // of a big world only what lies about a place: that comes square by square, with all it takes
    const some = still.sees !== undefined;
    const now = performance.now();
    const longest = some ? LONGEST.arena : LONGEST.race;
    const since = now - this.when;
    this.share = Math.min(longest, Math.max(0.5, since / USUAL)) * this.spare;
    this.speed = (Math.hypot(look.at[0] - this.was.x, look.at[1] - this.was.y) * 1000) / since;
    this.when = now;
    this.coats.round = whole;
    this.fit(look, still);
    const { maps } = this;
    const { sun: suns, over: overs, round: rounds } = maps!;
    const paint = some
      ? this.nearest(this.sheet!, still, look, all)
      : this.choose(this.sheet!, still, look, view, all ? Infinity : this.much(SPARE.paint), !all);
    const close = this.near ? this.closest(this.near, still, look, all) : NONE;
    const { lists } = this;
    lists.sun.length = lists.over.length = lists.round.length = 0;
    const { x0, y0, x1, y1 } = view;
    for (const l of [paint, close])
      for (const { a, b } of l) {
        each(grown(this.falls(ownOf(a, b), some ? still.high : SWELL), 8), (i, j) => {
          this.asks(suns, lists.sun, i, j);
        });
        this.asksAbout(rounds, lists.round, a, b);
      }
    const most = { sun: this.much(SPARE.sun), round: this.much(SPARE.round) };
    if (some) {
      this.renews(suns, lists.sun, cast, all ? Infinity : most.sun);
      this.renews(rounds, lists.round, grown(view, 4), all ? Infinity : most.round);
    } else {
      // what is there and only looks another way by now waits until there is time for it
      const have = (r: Rounds, l: Spot[], area: Area, many: number): void => {
        each(area, (a, b) => {
          if (all || !r.has(a, b) || l.length < many) this.asks(r, l, a, b);
        });
      };
      have(suns, lists.sun, cast, SPARE.sun);
      have(rounds, lists.round, grown(view, 4), SPARE.round);
    }
    // what comes into the picture next, a square all round, so that it need not come all at once
    const ahead = (r: Rounds, l: Spot[], area: Area, many: number): void => {
      each(grown(area, SQUARE), (a, b) => {
        if (l.length < many && !r.has(a, b)) this.asks(r, l, a, b);
      });
    };
    if (!whole) {
      ahead(suns, lists.sun, cast, SPARE.sun);
      ahead(rounds, lists.round, view, SPARE.round);
    }
    for (const { a, b } of lists.round) this.asksAbout(overs, lists.over, a, b);
    // what looks to the side sees the ground some way off
    if (!some)
      each({ x0: x0 - 20, y0: y0 - 20, x1: x1 + 20, y1: y1 + 20 }, (a, b) => {
        if (!overs.has(a, b)) this.asks(overs, lists.over, a, b);
      });

    this.drawn.sun = lists.sun.length;
    this.drawn.over = lists.over.length;
    this.drawn.round = lists.round.length;
    this.drawn.paint = paint.length;
    if (!lists.sun.length && !lists.over.length && !paint.length && !close.length) return;
    const { gl } = this;
    sets(gl, gl.BLEND, false);
    sets(gl, gl.CULL_FACE, true);
    gl.depthMask(true);
    this.told(still, sun);
    this.sends(still, lists.over, paint, close);
    this.stands(still, lists.sun, lists.over, sun);
    this.rounds(lists.round);
    if (paint.length || close.length) this.paint(still, paint, close);
  }

  /** Have a square of one of the maps drawn in this picture, if it is not as it should be. */
  private asks(r: Rounds, l: Spot[], a: number, b: number): void {
    if (!r.fresh(a, b) && r.ask(a, b, this.frame)) l.push({ a, b });
  }

  /** The same for one and all about it. */
  private asksAbout(r: Rounds, l: Spot[], a: number, b: number): void {
    for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) this.asks(r, l, i, j);
  }

  /** Of those that look another way by now so many on a stretch, as long as there is time for more. */
  private renews(r: Rounds, l: Spot[], { x0, y0, x1, y1 }: Area, most: number): void {
    if (!r.stale.size) return;
    const [a0, a1] = [square(x0), square(x1)];
    const [b0, b1] = [square(y0), square(y1)];
    for (const { a, b } of r.stale.values()) {
      if (l.length >= most) return;
      if (a >= a0 && a <= a1 && b >= b0 && b <= b1) this.asks(r, l, a, b);
    }
  }

  /** What all the squares are like that are worked on now goes to the chip before any of them is drawn. */
  private sends(still: Still, ...lists: readonly (readonly Spot[])[]): void {
    const { soils } = this.lists;
    soils.length = 0;
    for (const l of lists)
      for (const { a, b } of l) {
        const soil = still.soil(a, b);
        if (soil) soils.push(soil);
      }
    this.soils.send(soils);
  }

  /** What there is to know for whoever draws any of it. */
  private told(still: Still, sun: Vec3): void {
    const { maps, paints } = this.facts;
    maps.lay('u_sun', sun);
    maps.put('u_level', still.level);
    paints.lay('u_sun', sun);
    paints.put('u_level', still.level);
    paints.lay('u_slope', this.slope);
    paints.lay('u_stillAt', this.stillAt);
  }

  /** The maps and the pictures of the ground, for others to look up. */
  offer(): void {
    const { gl, maps, sheet } = this;
    shows(gl, UNIT.u_still, maps!.sunTex);
    shows(gl, UNIT.u_over, maps!.overTex);
    shows(gl, UNIT.u_round, maps!.roundMap.tex);
    for (const s of [sheet, this.near]) if (s) showsArray(gl, s.unit, s.tex);
    shows(gl, UNIT.u_coats, this.coats.tex);
  }

  /** Paint what was handed over since the last frame of all that stands still, as far as it needs
   * it. */
  dress(still: Still, sun: Vec3, walls: Float32Array, all: boolean): void {
    const { coats } = this;
    if (!coats.pick(this.known, all ? null : { now: this.when, most: this.much(AGAIN) })) return;
    const { gl, tools, tints, maps } = this;
    const { paints } = this.facts;
    this.told(still, sun);
    paints.lay('u_walls', walls);
    shows(gl, UNIT.u_still, maps!.sunTex);
    shows(gl, UNIT.u_over, maps!.overTex);
    shows(gl, UNIT.u_round, maps!.roundMap.tex);
    const p = tools.coat.use();
    paints.tell(gl, p);
    tints.tell(gl, p);
    p.many('u_about', Number(coats.round));
    coats.paint(p, UNIT.u_things);
  }

  /** Whether the sun's map is as it should be all over a stretch, and what is told of all that stands
   * about there. */
  private readonly known = (area: Area): boolean => {
    const { sun, round } = this.maps!;
    let all = true;
    each(area, (a, b) => {
      if (all && (!sun.fresh(a, b) || round.off(a, b))) all = false;
    });
    return all;
  };

  /** How coarser copies of pictures are made on this chip, those of the ground and those of maps. */
  get ways(): readonly [Way, Way] {
    return [this.halves.way(true), this.halves.way(false)];
  }

  /** Whether all is known about what stands on a stretch and is so high: where its shadow falls and
   * what stands about it. Only in a big world there are places of which it is not. */
  knows({ x0, y0, x1, y1 }: Area, high: number): boolean {
    return this.sure(x0, y0, x1, y1, high);
  }

  sure(x0: number, y0: number, x1: number, y1: number, high: number): boolean {
    if (this.reach === Infinity) return true;
    const { sun, round } = this.maps!;
    if (!round.all(x0, y0, x1, y1)) return false;
    const x = -this.slope[0]! * high;
    const y = -this.slope[1]! * high;
    return sun.all(
      x0 + Math.min(0, x),
      y0 + Math.min(0, y),
      x1 + Math.max(0, x),
      y1 + Math.max(0, y),
    );
  }

  /** Find out how a picture is copied on this chip, once the programs for that are there: that takes
   * a moment, for which one had better not wait later on. */
  tries(): void {
    this.halves.way(true);
    this.halves.way(false);
  }

  /** Have there in time what the first hole of a round has need of. */
  readies(): void {
    this.soils.readies();
  }

  // ---- how big all this is

  private fit({ view, cast, fine }: Look, { whole: all, sees, high }: Still): void {
    const whole = all !== undefined;
    // of a whole world as many as it has, with those about them that they are worked out from; of a
    // big one always as many, as far as one sees and the shadows of what stands there fall
    const many = (a0: number, a1: number, b0: number, b1: number, i: 0 | 1): number =>
      sees !== undefined
        ? Math.ceil((sees * 2) / SQUARE) + Math.ceil(Math.abs(this.slope[i]! * high) / SQUARE) + 4
        : whole
          ? Math.max(square(a1) - square(a0) + 5, square(b1) - square(b0) + 3)
          : Math.ceil((b1 - b0) / SQUARE) + 4;
    const cols = many(view.x0, view.x1, cast.x0, cast.x1, 0);
    const rows = many(view.y0, view.y1, cast.y0, cast.y1, 1);
    const { maps, gl } = this;
    if (
      !maps ||
      cols > maps.sun.cols ||
      rows > maps.sun.rows ||
      cols * rows * 2 < maps.sun.cols * maps.sun.rows
    )
      this.lay(cols + 1, rows + 1);
    // a square takes in no more points than it has on the screen, or near enough
    const k = whole ? 2 : fine > 2.15 ? 4 : fine > 1.5 ? 3 : 2;
    const rim = whole ? 0 : 2.5;
    const most =
      sees !== undefined
        ? Math.ceil(Math.PI * sq(sees / SQUARE + 1))
        : Math.ceil((view.x1 - view.x0) / SQUARE + rim) *
          Math.ceil((view.y1 - view.y0) / SQUARE + rim);
    // asked once: whoever asks a chip something each picture waits for it each picture
    const top = whole
      ? (this.pages ||= gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) as number)
      : 256;
    const halves = whole && this.halves.way(true) !== 'none' ? 5 : 1;
    const s = this.sheet;
    if (s?.k === k && s.halves === halves && s.layers >= Math.min(most, top) * 0.86) return;
    s?.drop();
    this.near?.drop();
    this.sheet = new Sheet(gl, UNIT.u_paint, k, Math.min(top, Math.ceil(most / 8) * 8), halves);
    this.near = whole ? new Sheet(gl, UNIT.u_near, 4, CLOSEST, halves) : null;
    // as far as there is room for on this chip
    this.reach =
      sees === undefined
        ? Infinity
        : Math.min(sees, (Math.sqrt(this.sheet.layers / Math.PI) - 1) * SQUARE);
  }

  private lay(cols: number, rows: number): void {
    const { gl, maps } = this;
    if (maps) {
      gl.deleteTexture(maps.sunTex);
      gl.deleteFramebuffer(maps.sunFbo);
      gl.deleteTexture(maps.overTex);
      gl.deleteRenderbuffer(maps.depth);
      drop(gl, maps.row);
      drop(gl, maps.roundMap);
    }
    const sharp = Math.min(SHARP, Math.floor(BROAD / Math.max(cols, rows) / 16) * 16);
    const sunTex = texture(gl, gl.LINEAR, gl.LINEAR, gl.REPEAT);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, cols * sharp, rows * sharp);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    bind(gl, UNIT.u_tops, sunTex);
    const sunFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, sunFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sunTex, 0);

    const [w, h] = [cols * OVER, rows * OVER];
    const overTex = texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
    gl.texStorage2D(gl.TEXTURE_2D, HALVES, gl.RGBA8, w, h);
    const row = colorTarget(gl, w, OVER);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, OVER);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const roundMap = colorTarget(gl, cols * ROUND, rows * ROUND, { wrap: gl.REPEAT });
    this.stillAt[0] = 1 / (cols * SQUARE);
    this.stillAt[1] = 1 / (rows * SQUARE);
    this.maps = {
      sun: new Rounds(cols, rows),
      over: new Rounds(cols, rows),
      round: new Rounds(cols, rows),
      sharp,
      sunTex,
      sunFbo,
      overTex,
      row,
      depth,
      roundMap,
    };
  }

  // ---- the maps

  /** What stands still, in the two maps of it: where its shadows fall, and how high it is from straight above. What
   * there is to draw of either goes to the chip in one table, before any of it is drawn. */
  private stands(still: Still, suns: readonly Spot[], overs: readonly Spot[], sun: Vec3): void {
    if (!suns.length && !overs.length) return;
    const { batch, slope } = this;
    const { sun: low, over: high } = this.maps!;
    const [sx, sy] = [slope[0]!, slope[1]!];
    let shades: Stood[] = [];
    let tops: Stood[] = [];
    const flush = (): void => {
      batch.send(UNIT.u_things);
      this.shade(shades);
      this.rise(still, tops);
      shades = [];
      tops = [];
    };
    for (const strip of strips(suns, low.cols)) {
      const area = this.stretch(strip);
      // whatever stands so far towards the sun, and as high as anything is
      still.stands(
        {
          x0: area.x0 + Math.min(0, sx * still.high) - 4,
          y0: area.y0 + Math.min(0, sy * still.high) - 4,
          x1: area.x1 + Math.max(0, sx * still.high) + 4,
          y1: area.y1 + Math.max(0, sy * still.high) + 4,
        },
        batch,
      );
      batch.group();
      batch.over(PASS.sun, grown(area, 1), sx, sy);
      shades.push({ strip, calls: batch.pick(PASS.sun, { at: sun, far: true }) });
      batch.clear();
      for (let i = 0; i < strip.n; i++) low.done(strip.a + i, strip.b);
      if (batch.full) flush();
    }
    for (const strip of strips(overs, high.cols)) {
      const area = this.stretch(strip);
      still.stands(area, batch);
      batch.group();
      batch.over(PASS.above, area, 0, 0);
      const calls = batch.pick(PASS.above, { at: UP, far: true }, { sides: SIDES.top });
      tops.push({ strip, calls });
      batch.clear();
      for (let i = 0; i < strip.n; i++) high.done(strip.a + i, strip.b);
      if (batch.full) flush();
    }
    flush();
  }

  private stretch({ a, b, n }: Strip): Area {
    return { x0: a * SQUARE, y0: b * SQUARE, x1: (a + n) * SQUARE, y1: (b + 1) * SQUARE };
  }

  /** The shadows of all that stands still, in squares of the world they fall on. */
  private shade(l: readonly Stood[]): void {
    if (!l.length) return;
    const { gl, batch, slope, matrix: m } = this;
    const { maps: facts } = this.facts;
    const { sun: rounds, sharp: n, sunFbo } = this.maps!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sunFbo);
    sets(gl, gl.DEPTH_TEST, true);
    sets(gl, gl.SCISSOR_TEST, true);
    sets(gl, gl.POLYGON_OFFSET_FILL, true);
    gl.polygonOffset(1.5, 2);
    const p = this.tools.sun.use();
    for (const { strip, calls } of l) {
      const [x, y] = [mod(strip.a, rounds.cols) * n, mod(strip.b, rounds.rows) * n];
      gl.viewport(x, y, n * strip.n, n);
      gl.scissor(x, y, n * strip.n, n);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      castMatrix(m, slope, strip.a * SQUARE, strip.b * SQUARE, SQUARE * strip.n, SQUARE);
      facts.lay('u_vp', m);
      facts.tell(gl, p);
      batch.show(p, calls);
    }
    sets(gl, gl.POLYGON_OFFSET_FILL, false);
    sets(gl, gl.SCISSOR_TEST, false);
  }

  /** How high all is and what colour, from straight above, with coarser copies: drawn on a sheet first, as many beside
   * one another as there is room for. */
  private rise(still: Still, l: readonly Stood[]): void {
    if (!l.length) return;
    const { gl, batch, tools, soils, matrix: m } = this;
    const { maps: facts, paints } = this.facts;
    const { over: rounds, row, overTex } = this.maps!;
    const into = { tex: overTex, unit: UNIT.u_over, book: false };
    for (let from = 0; from < l.length;) {
      const parts: (Part & Stood)[] = [];
      for (let x = 0; from < l.length; from++) {
        const one = l[from]!;
        const { a, b, n } = one.strip;
        const w = OVER * n;
        if (x + w > row.w) break;
        const to = { x: mod(a, rounds.cols) * OVER, y: mod(b, rounds.rows) * OVER, page: 0 };
        parts.push({ ...one, x, y: 0, w, h: OVER, to });
        x += w;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, row.fbo);
      gl.clearColor(0.1, 0.12, 0.04, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // the ground
      sets(gl, gl.DEPTH_TEST, false);
      corners(gl, this.empty);
      const f = tools.floor.use();
      paints.tell(gl, f);
      for (const { x, strip } of parts)
        for (let i = 0; i < strip.n; i++) {
          const soil = still.soil(strip.a + i, strip.b);
          if (!soil) continue;
          soils.tells(f, soil);
          gl.viewport(x + i * OVER, 0, OVER, OVER);
          this.whole();
        }
      // and what stands there
      sets(gl, gl.DEPTH_TEST, true);
      const p = tools.above.use();
      this.tints.tell(gl, p);
      for (const { x, w, strip, calls } of parts) {
        if (!calls.length) continue;
        gl.viewport(x, 0, w, OVER);
        const wide = SQUARE * strip.n;
        m.fill(0);
        m[0] = 2 / wide;
        m[5] = 2 / SQUARE;
        m[10] = -1 / 512;
        m[12] = (-2 * strip.a * SQUARE) / wide - 1;
        m[13] = -2 * strip.b - 1;
        m[15] = 1;
        facts.lay('u_vp', m);
        facts.tell(gl, p);
        batch.show(p, calls);
      }
      sets(gl, gl.DEPTH_TEST, false);
      corners(gl, this.empty);
      this.halves.lays(row, parts, into, HALVES);
    }
    sets(gl, gl.DEPTH_TEST, true);
  }

  /** How high things stand on the whole about each place. */
  private rounds(l: readonly Spot[]): void {
    if (!l.length) return;
    const { gl, tools } = this;
    const { round: rounds, roundMap, overTex } = this.maps!;
    const { cols, rows } = rounds;
    gl.bindFramebuffer(gl.FRAMEBUFFER, roundMap.fbo);
    sets(gl, gl.DEPTH_TEST, false);
    shows(gl, UNIT.u_over, overTex);
    const p = tools.round.use();
    corners(gl, this.empty);
    for (const { a, b, n } of strips(l, cols)) {
      const [x, y] = [mod(a, cols), mod(b, rows)];
      gl.viewport(x * ROUND, y * ROUND, ROUND * n, ROUND);
      p.four('u_at', x / cols, y / rows, n / cols, 1 / rows);
      this.whole();
      for (let i = 0; i < n; i++) rounds.done(a + i, b);
    }
  }

  // ---- the ground

  /** The squares to paint now: those in the picture that never were, then those that look another
   * way by now, then what lies about it. */
  private choose(
    sheet: Sheet,
    still: Still,
    { within }: Look,
    view: Area,
    most: number,
    ahead: boolean,
  ): Spot[] {
    const { frame } = this;
    const now: Spot[] = [];
    const old: Painted[] = [];
    each(view, (a, b) => {
      if (!within(a, b) || !still.soil(a, b)) return;
      const p = sheet.of(a, b);
      if (!p) now.push({ a, b });
      else {
        sheet.sees(p, frame);
        if (ahead ? p.due <= this.when : p.due < Infinity) old.push(p);
      }
    });
    old.sort((p, q) => p.since - q.since);
    for (const p of old) if (now.length < most) now.push(p);
    if (ahead)
      each(still.whole ?? grown(view, SQUARE * 0.8), (a, b) => {
        if (now.length < most && still.soil(a, b) && sheet.layer(a, b) < 0) now.push({ a, b });
      });
    return now.filter(({ a, b }) => sheet.room(a, b, frame));
  }

  /** The squares of a big world to paint now: those near the place the picture is about at once, of
   * the others some, those in the picture first and the nearest of them before all. Those that only
   * look another way by now wait for none that is missing, nor any of these for them: where a lot is
   * blown up there is no end of them. Where one is all of a sudden, all in the picture is there. */
  private nearest(sheet: Sheet, still: Still, look: Look, all: boolean): readonly Spot[] {
    const { frame, reach, was } = this;
    const { within, at } = look;
    const [x, y] = at;
    const hops = !(sq(x - was.x) + sq(y - was.y) < sq(ELSEWHERE));
    was.x = x;
    was.y = y;
    const wanted = sheet.wanted(x, y, reach, still, all ? Infinity : this.when, frame);
    if (!wanted.length) return NONE;
    const now: Spot[] = [];
    const missing: Wanted[] = [];
    const old: Wanted[] = [];
    let seen = 0;
    for (const w of wanted) {
      const { p } = w;
      const shows = within(w.a, w.b);
      if (all || (!p && (w.far < AT_ONCE || (hops && shows)))) {
        now.push(w);
        continue;
      }
      if (!shows) w.far += reach;
      else if (!p) seen++;
      (p ? old : missing).push(w);
    }
    for (const [l, most] of [
      [missing, seen > MANY ? SPARE.behind : SPARE.some],
      [old, SPARE.again],
    ] as const) {
      l.sort(byFar);
      const shades = new Set<number>();
      let n = this.much(most);
      for (const s of l) {
        if (!n--) break;
        // the first of them comes whatever it takes
        this.shades(s, still, (i, j) => shades.add(keyOf(i, j)));
        if (shades.size > this.much(SHADES) && n < this.much(most) - 1) break;
        now.push(s);
      }
    }
    return now.filter((s) => sheet.place(s));
  }

  /** The squares of shadows that are to be drawn before one of a big world is painted. */
  private shades({ a, b }: Spot, { high }: Still, f: (a: number, b: number) => void): void {
    const { sun } = this.maps!;
    each(grown(this.falls(ownOf(a, b), high), 8), (i, j) => {
      if (!sun.fresh(i, j)) f(i, j);
    });
  }

  /** So many of something a frame, as long as this one is. */
  private much(n: number): number {
    return Math.max(1, Math.round(n * this.share));
  }

  /** The squares near the eye to paint finely now, those nearest to it first: they look well enough
   * until it is their turn. */
  private closest(sheet: Sheet, still: Still, look: Look, all: boolean): readonly Spot[] {
    const { within, eye } = look;
    const [x, y] = eye;
    const now = all ? Infinity : this.when;
    const far = finely(look);
    const coarse = this.sheet!;
    // one further off that looks another way by now has had its time: the coarse one does there
    for (const p of sheet.stale)
      if (p.due <= now && away(p.a, p.b, x, y) > far * far) {
        sheet.gives(p);
        coarse.spoil(p.a, p.b, this.when, 0);
      }
    const wanted = sheet.wanted(x, y, far, still, now, this.frame);
    if (!wanted.length) return NONE;
    const flies = !all && this.speed > FLIES;
    const l = wanted.filter((s) => (s.p !== null || !flies) && coarse.layer(s.a, s.b) >= 0);
    for (const s of l) if (!within(s.a, s.b)) s.far += CLOSE;
    l.sort(byFar);
    return l.slice(0, all ? undefined : this.much(SPARE.near)).filter((s) => sheet.place(s));
  }

  /** Paint squares of the one sheet and of the fine one, so many at a time. */
  private paint(still: Still, all: readonly Spot[], close: readonly Spot[]): void {
    const { gl, tools, tints, maps, sheet, near } = this;
    const { paints } = this.facts;
    sets(gl, gl.DEPTH_TEST, false);
    corners(gl, this.empty);
    shows(gl, UNIT.u_still, maps!.sunTex);
    shows(gl, UNIT.u_round, maps!.roundMap.tex);
    for (const p of [tools.light, tools.paint]) {
      p.use();
      paints.tell(gl, p);
      tints.tell(gl, p);
    }
    let l: Now[] = [];
    for (const [s, spots] of [
      [sheet!, all],
      [near!, close],
    ] as const) {
      let n = 0;
      for (const { a, b } of spots) {
        if (l.length === LOT || n === beside(s)) {
          this.lot(l);
          l = [];
          n = 0;
        }
        const own = s.of(a, b)!;
        own.due = Infinity;
        s.stale.delete(own);
        own.since = this.when;
        const soil = still.soil(a, b)!;
        s.grows[own.layer] = quarters(soil, greens);
        l.push({ sheet: s, own, soil, cell: l.length });
        n++;
      }
    }
    if (l.length) this.lot(l);
  }

  /**
   * Paint some squares, no more than there is room for beside one another. What is worked out on one sheet and looked
   * up for the next is done for all of them before that: a phone puts each sheet together by itself, tile by tile, and
   * to begin with another one costs it more than what is drawn there.
   */
  private lot(l: readonly Now[]): void {
    const { gl, tools, soils, light, even, sheet, near } = this;
    // their light
    const p = tools.light.use();
    onto(gl, light);
    for (const { own, soil, cell } of l) {
      gl.viewport(cell * light.h, 0, light.h, light.h);
      p.two('u_at', own.a * SQUARE, own.b * SQUARE);
      soils.tells(p, soil);
      this.whole();
    }
    // what each is of about each block, smoothly from one to the next
    const e = tools.even.use();
    onto(gl, even);
    for (const { soil, cell } of l) {
      gl.viewport(cell * even.h, 0, even.h, even.h);
      soils.tells(e, soil);
      this.whole();
    }
    // their colours: where they belong, or on a sheet first that copies are made from
    const c = tools.paint;
    for (const s of [sheet!, near]) {
      const its = l.filter((q) => q.sheet === s);
      if (!s || !its.length) continue;
      const { size, k, halves, tex, unit } = s;
      const on = halves > 1 ? this.halves.sheet(beside(s) * size, size) : null;
      if (on) onto(gl, on);
      else gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      c.use();
      shows(gl, UNIT.u_even, even.tex);
      shows(gl, UNIT.u_lit, light.tex);
      const parts: Part[] = [];
      for (const { own, soil, cell } of its) {
        const x = parts.length * size;
        const page = own.layer;
        if (on) parts.push({ x, y: 0, w: size, h: size, to: { x: 0, y: 0, page } });
        else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, page);
        gl.viewport(x, 0, size, size);
        c.two('u_at', own.a * SQUARE, own.b * SQUARE);
        c.three('u_grows', k, stemOf(soil), grownTo(soil));
        c.two('u_cell', cell, 1 / LOT);
        soils.tells(c, soil);
        this.whole();
      }
      if (on) this.halves.lays(on, parts, { tex, unit, book: true }, halves);
    }
  }

  /** The whole of what is drawn into (with `empty` bound, as nothing has corners here). */
  private whole(): void {
    const { gl } = this;
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

const UP: Vec3 = [0, 0, 1];
/** How many pictures of a sheet there is room for beside one another. */
const beside = ({ size }: Sheet): number => Math.floor(BESIDE / size);
