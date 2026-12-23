import { grown, type Area } from './area';
import { Batch, SIDES, type Brush, type Many, type Run } from './batch';
import { bind, bindArray, colorTarget, drop, type Program, type Target, texture } from './gl';
import type { Vec3 } from './math';
import { Coats } from './coats';
import { FINE, PAD, RIMS, SQUARE } from './painter';
import { castMatrix } from './shaders';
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
  /** The columns of a square with some of its neighbours' about it, four bytes each: what its top
   * is; how light it is with how high what grows on it is; how high it is; and, of the first of
   * them, how high the highest of what grows there is, of the second what its stalks are made of.
   * Null while nobody knows. */
  soil(a: number, b: number): Uint8Array | null;
  /** How high level ground is, and how high the tallest thing stands that throws a shadow. */
  readonly level: number;
  readonly high: number;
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
  u_lit: 10,
  u_tops: 11,
  u_coats: 12,
} as const;

const UNITS = { things: UNIT.u_things, quads: UNIT.u_quads, faces: UNIT.u_faces } as const;

/** The programs it works with. */
export type Tools = Readonly<
  Record<'sun' | 'above' | 'floor' | 'round' | 'light' | 'paint' | 'coat', Program>
>;

/** What it does for a frame, over and above what that frame cannot do without. */
const SPARE = { sun: 5, round: 4, paint: 2 } as const;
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
/** How long a square that is painted stays as it is, in frames, however much happens on it. */
const REST = 5;

interface Spot {
  readonly a: number;
  readonly b: number;
}

const mod = (v: number, n: number): number => ((v % n) + n) % n;
const square = (v: number): number => Math.floor(v / SQUARE);
const keyOf = (a: number, b: number): number => (a + 2048) * 4096 + b + 2048;

/** Which square of the world is where in a map that goes round and round, and whether it is still
 * as it was drawn. */
class Rounds {
  private readonly owner: Float64Array;
  private readonly old: Uint8Array;
  private readonly asked: Int32Array;

  constructor(
    readonly cols: number,
    readonly rows: number,
  ) {
    this.owner = new Float64Array(cols * rows).fill(NaN);
    this.old = new Uint8Array(cols * rows);
    this.asked = new Int32Array(cols * rows);
  }

  private at(a: number, b: number): number {
    return mod(a, this.cols) + mod(b, this.rows) * this.cols;
  }

  has(a: number, b: number): boolean {
    return this.owner[this.at(a, b)] === keyOf(a, b);
  }

  fresh(a: number, b: number): boolean {
    const i = this.at(a, b);
    return this.owner[i] === keyOf(a, b) && !this.old[i];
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
    this.old[i] = 0;
  }

  spoil(a: number, b: number): void {
    if (this.has(a, b)) this.old[this.at(a, b)] = 1;
  }

  clear(): void {
    this.owner.fill(NaN);
  }
}

/** Every square a stretch touches. */
function each({ x0, y0, x1, y1 }: Area, f: (a: number, b: number) => void): void {
  for (let b = square(y0); b <= square(y1); b++)
    for (let a = square(x0); a <= square(x1); a++) f(a, b);
}

/** Squares side by side that lie side by side in a map as well, so that one go does for all. */
interface Strip extends Spot {
  n: number;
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
  /** When it was last seen and last painted, and whether it looks another way by now. */
  used: number;
  since: number;
  old: boolean;
}

/** A square of ground as it is told to the picture: whether it is in there. */
export type Within = (a: number, b: number) => boolean;

export class Kept {
  /** How many squares were drawn anew last time, of each map. */
  readonly drawn = { sun: 0, over: 0, round: 0, paint: 0 };
  /** One over the size of the sun's map, and of the two from above, in blocks. */
  readonly stillAt = new Float32Array(2);
  /** Which way and how far a shadow falls for each block of height. */
  readonly slope = new Float32Array(2);

  /** What stands still, painted. */
  readonly coats: Coats;

  private readonly batch: Batch;
  private frame = 0;
  private maps: {
    readonly sun: Rounds;
    readonly over: Rounds;
    readonly round: Rounds;
    /** Points of the sun's map to a square. */
    readonly sharp: number;
    readonly sunTex: WebGLTexture;
    readonly sunFbo: WebGLFramebuffer;
    readonly overTex: WebGLTexture;
    readonly overFbos: readonly WebGLFramebuffer[];
    readonly depth: WebGLRenderbuffer;
    readonly roundMap: Target;
  } | null = null;
  private sheet: {
    /** Points of it to a block, points a side, how many squares there is room for. */
    readonly k: number;
    readonly size: number;
    readonly layers: number;
    readonly tex: WebGLTexture;
  } | null = null;
  private readonly painted = new Map<number, Painted>();
  private readonly free: number[] = [];
  private readonly soilTex: WebGLTexture;
  private readonly light: Target;
  private readonly fbo: WebGLFramebuffer;
  private readonly empty: WebGLVertexArrayObject;
  private readonly matrix = new Float32Array(16);

  constructor(
    private readonly gl: WebGL2RenderingContext,
    store: Store,
    many: Many | null,
    private readonly tools: Tools,
  ) {
    this.batch = new Batch(gl, store, many, 1);
    this.coats = new Coats(gl, store, many);
    this.empty = gl.createVertexArray();
    this.soilTex = texture(gl, gl.NEAREST);
    const n = SQUARE + PAD * 2;
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8UI, n, n);
    const l = (SQUARE + RIMS.light * 2) * FINE;
    this.light = colorTarget(gl, l, l);
    this.fbo = gl.createFramebuffer();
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
    for (const p of this.painted.values()) this.free.push(p.layer);
    this.painted.clear();
    this.coats.clear();
  }

  /**
   * Something that reaches up to `high` over a stretch of the ground has changed: its shadow, how
   * high all is there, and what the ground about it looks like are to be drawn again.
   */
  spoil(area: Area, high: number): void {
    if (!this.maps) return;
    const { sun, over, round } = this.maps;
    const shade = this.falls(area, high);
    each(shade, (a, b) => {
      sun.spoil(a, b);
    });
    each(area, (a, b) => {
      over.spoil(a, b);
    });
    each(grown(area, 28), (a, b) => {
      round.spoil(a, b);
    });
    const spoilt = (a: number, b: number): void => {
      const p = this.painted.get(keyOf(a, b));
      if (p) p.old = true;
    };
    each(grown(area, 10), spoilt);
    each(grown(shade, 5), spoilt);
    this.coats.spoil(grown(shade, 2));
  }

  /** A square of the ground is there now that was not yet. */
  came(a: number, b: number): void {
    this.maps?.over.spoil(a, b);
    this.maps?.round.spoil(a, b);
  }

  /** Where the shadows of what stands on a stretch fall, that and all it stands on. */
  private falls({ x0, y0, x1, y1 }: Area, high: number): Area {
    const [x, y] = [-this.slope[0]! * high, -this.slope[1]! * high];
    return {
      x0: x0 + Math.min(0, x),
      y0: y0 + Math.min(0, y),
      x1: x1 + Math.max(0, x),
      y1: y1 + Math.max(0, y),
    };
  }

  /** Which picture is a square's own, or -1. */
  layer(a: number, b: number): number {
    return this.painted.get(keyOf(a, b))?.layer ?? -1;
  }

  /**
   * Have all that a frame needs, and a little of what the next ones will. `view` is the stretch of
   * ground it shows and `within` whether a square is really in there; `cast` where on level ground
   * the shadows lie of all it shows; `fine` how many points of the screen a block is broad. `all`:
   * whatever changed is drawn at once and not by and by.
   */
  step(
    still: Still,
    view: Area,
    within: Within,
    cast: Area,
    fine: number,
    day: Float32Array,
    sun: Vec3,
    all: boolean,
  ): void {
    this.frame++;
    this.fit(view, cast, fine);
    const { maps, frame } = this;
    const { sun: suns, over: overs, round: rounds } = maps!;
    const paint = this.choose(still, view, within, all);
    const lists = { sun: [] as Spot[], over: [] as Spot[], round: [] as Spot[] };

    /** Have a square of one of the maps: `now`, or when there is time for it. */
    const have = (r: Rounds, l: Spot[], a: number, b: number, now: boolean, most: number): void => {
      if (r.fresh(a, b)) return;
      if (!now && !all && r.has(a, b) && l.length >= most) return;
      if (r.ask(a, b, frame)) l.push({ a, b });
    };
    const { x0, y0, x1, y1 } = view;
    for (const { a, b } of paint) {
      const own = { x0: a * SQUARE, y0: b * SQUARE, x1: (a + 1) * SQUARE, y1: (b + 1) * SQUARE };
      each(grown(this.falls(own, SWELL), 8), (i, j) => {
        have(suns, lists.sun, i, j, true, 0);
      });
      have(rounds, lists.round, a, b, true, 0);
      for (let j = b - 1; j <= b + 1; j++)
        for (let i = a - 1; i <= a + 1; i++)
          if (!rounds.has(i, j)) have(rounds, lists.round, i, j, true, 0);
    }
    each(cast, (a, b) => {
      have(suns, lists.sun, a, b, false, SPARE.sun);
    });
    each(grown(view, 4), (a, b) => {
      have(rounds, lists.round, a, b, false, SPARE.round);
    });
    // what comes into the picture next, a square all round, so that it need not come all at once
    const ahead = (r: Rounds, l: Spot[], area: Area, most: number): void => {
      each(grown(area, SQUARE), (a, b) => {
        if (l.length < most && !r.has(a, b)) have(r, l, a, b, true, most);
      });
    };
    ahead(suns, lists.sun, cast, SPARE.sun);
    ahead(rounds, lists.round, view, SPARE.round);
    for (const { a, b } of lists.round)
      for (let j = b - 1; j <= b + 1; j++)
        for (let i = a - 1; i <= a + 1; i++) have(overs, lists.over, i, j, true, 0);
    // what looks to the side sees the ground some way off
    each({ x0: x0 - 20, y0: y0 - 20, x1: x1 + 20, y1: y1 + 20 }, (a, b) => {
      if (!overs.has(a, b)) have(overs, lists.over, a, b, true, 0);
    });

    this.drawn.sun = lists.sun.length;
    this.drawn.over = lists.over.length;
    this.drawn.round = lists.round.length;
    this.drawn.paint = paint.length;
    if (!lists.sun.length && !lists.over.length && !paint.length) return;
    const { gl } = this;
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    this.shade(still, lists.sun, sun);
    this.rise(still, lists.over, day, sun);
    this.about(lists.round);
    for (const { a, b } of paint) this.paint(still, a, b, day, sun);
  }

  /** The maps and the pictures of the ground, for others to look up. */
  offer(): void {
    const { gl, maps, sheet } = this;
    bind(gl, UNIT.u_still, maps!.sunTex);
    bind(gl, UNIT.u_over, maps!.overTex);
    bind(gl, UNIT.u_round, maps!.roundMap.tex);
    bindArray(gl, UNIT.u_paint, sheet!.tex);
    bind(gl, UNIT.u_coats, this.coats.tex);
  }

  /** Paint what was handed over since the last frame of all that stands still, as far as it needs
   * it. */
  dress(day: Float32Array, sun: Vec3, all: boolean): void {
    const { gl, tools, slope, stillAt, maps } = this;
    bind(gl, UNIT.u_still, maps!.sunTex);
    bind(gl, UNIT.u_over, maps!.overTex);
    bind(gl, UNIT.u_round, maps!.roundMap.tex);
    const p = tools.coat.use();
    gl.uniform3fv(p.u('u_light'), day);
    gl.uniform3f(p.u('u_sun'), sun[0], sun[1], sun[2]);
    gl.uniform2fv(p.u('u_slope'), slope);
    gl.uniform2fv(p.u('u_stillAt'), stillAt);
    this.coats.paint(p, this.known, all, UNITS);
  }

  /** Whether the sun's map is as it should be all over a stretch. */
  private readonly known = (area: Area): boolean => {
    const { sun } = this.maps!;
    let all = true;
    each(area, (a, b) => {
      if (all && !sun.fresh(a, b)) all = false;
    });
    return all;
  };

  /** One over the size of the maps from above, in blocks. */
  get overAt(): Float32Array {
    return this.stillAt;
  }

  // ---- how big all this is

  private fit(view: Area, cast: Area, fine: number): void {
    const cols = Math.ceil((cast.x1 - cast.x0) / SQUARE) + 4;
    const rows = Math.ceil((cast.y1 - cast.y0) / SQUARE) + 4;
    const { maps, gl } = this;
    if (
      !maps ||
      cols > maps.sun.cols ||
      rows > maps.sun.rows ||
      cols * rows * 2 < maps.sun.cols * maps.sun.rows
    )
      this.lay(cols + 1, rows + 1);
    // a square takes in no more points than it has on the screen, or near enough
    const k = fine > 2.15 ? 4 : fine > 1.5 ? 3 : 2;
    const most =
      Math.ceil((view.x1 - view.x0) / SQUARE + 2.5) * Math.ceil((view.y1 - view.y0) / SQUARE + 2.5);
    const s = this.sheet;
    if (s?.k === k && s.layers >= Math.min(most, 256) * 0.86) return;
    if (s) gl.deleteTexture(s.tex);
    this.painted.clear();
    this.free.length = 0;
    const size = (SQUARE + RIMS.paint * 2) * k;
    const layers = Math.min(256, Math.ceil(most / 8) * 8);
    const tex = gl.createTexture();
    bindArray(gl, UNIT.u_paint, tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, size, size, layers);
    const set = (what: number, to: number): void => {
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, what, to);
    };
    set(gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    set(gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    set(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    set(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    for (let i = layers - 1; i >= 0; i--) this.free.push(i);
    this.sheet = { k, size, layers, tex };
  }

  private lay(cols: number, rows: number): void {
    const { gl, maps } = this;
    if (maps) {
      gl.deleteTexture(maps.sunTex);
      gl.deleteFramebuffer(maps.sunFbo);
      gl.deleteTexture(maps.overTex);
      gl.deleteRenderbuffer(maps.depth);
      maps.overFbos.forEach((f) => {
        gl.deleteFramebuffer(f);
      });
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
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    const overFbos = Array.from({ length: HALVES }, (_, l) => {
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, overTex, l);
      if (!l)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      return f;
    });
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
      overFbos,
      depth,
      roundMap,
    };
  }

  // ---- the maps

  /** The shadows of all that stands still, in squares of the world they fall on. */
  private shade(still: Still, l: readonly Spot[], sun: Vec3): void {
    if (!l.length) return;
    const { gl, batch, slope, matrix: m } = this;
    const { sun: rounds, sharp: n, sunFbo } = this.maps!;
    const [sx, sy] = [slope[0]!, slope[1]!];
    let todo: { strip: Strip; runs: Run[] }[] = [];
    const flush = (): void => {
      batch.send(UNIT.u_things);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sunFbo);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.SCISSOR_TEST);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 2);
      const p = this.tools.sun.use();
      for (const { strip, runs } of todo) {
        const [x, y] = [mod(strip.a, rounds.cols) * n, mod(strip.b, rounds.rows) * n];
        gl.viewport(x, y, n * strip.n, n);
        gl.scissor(x, y, n * strip.n, n);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        castMatrix(m, slope, strip.a * SQUARE, strip.b * SQUARE, SQUARE * strip.n, SQUARE);
        gl.uniformMatrix4fv(p.u('u_vp'), false, m);
        batch.run(p, runs, UNIT.u_quads, UNIT.u_faces);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.disable(gl.SCISSOR_TEST);
      todo = [];
    };
    for (const strip of strips(l, rounds.cols)) {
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
      todo.push({ strip, runs: batch.pick(PASS.sun, { at: sun, far: true }) });
      batch.clear();
      for (let i = 0; i < strip.n; i++) rounds.done(strip.a + i, strip.b);
      if (batch.full) flush();
    }
    flush();
  }

  private stretch({ a, b, n }: Strip): Area {
    return { x0: a * SQUARE, y0: b * SQUARE, x1: (a + n) * SQUARE, y1: (b + 1) * SQUARE };
  }

  /** How high all is and what colour, from straight above, with coarser copies. */
  private rise(still: Still, l: readonly Spot[], day: Float32Array, sun: Vec3): void {
    if (!l.length) return;
    const { gl, batch, tools, matrix: m } = this;
    const { over: rounds, overFbos } = this.maps!;
    let todo: { strip: Strip; runs: Run[] }[] = [];
    const flush = (): void => {
      batch.send(UNIT.u_things);
      for (const { strip, runs } of todo) {
        const [x, y] = [mod(strip.a, rounds.cols) * OVER, mod(strip.b, rounds.rows) * OVER];
        gl.bindFramebuffer(gl.FRAMEBUFFER, overFbos[0]!);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(x, y, OVER * strip.n, OVER);
        gl.clearColor(0.1, 0.12, 0.04, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST);
        const f = tools.floor.use();
        gl.uniform3f(f.u('u_dirt'), PAD, still.level, 0.55 + 1.15 * sun[2]);
        for (let i = 0; i < strip.n; i++) {
          const soil = still.soil(strip.a + i, strip.b);
          if (!soil) continue;
          this.tell(soil);
          gl.viewport(x + i * OVER, y, OVER, OVER);
          this.whole();
        }
        gl.enable(gl.DEPTH_TEST);
        gl.viewport(x, y, OVER * strip.n, OVER);
        const wide = SQUARE * strip.n;
        m.fill(0);
        m[0] = 2 / wide;
        m[5] = 2 / SQUARE;
        m[10] = -1 / 512;
        m[12] = (-2 * strip.a * SQUARE) / wide - 1;
        m[13] = -2 * strip.b - 1;
        m[15] = 1;
        const p = tools.above.use();
        gl.uniform3fv(p.u('u_light'), day);
        gl.uniform3f(p.u('u_sun'), sun[0], sun[1], sun[2]);
        gl.uniformMatrix4fv(p.u('u_vp'), false, m);
        batch.run(p, runs, UNIT.u_quads, UNIT.u_faces);
        gl.disable(gl.SCISSOR_TEST);
        for (let h = 1; h < HALVES; h++) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, overFbos[h - 1]!);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, overFbos[h]!);
          const [u, v] = [x >> (h - 1), y >> (h - 1)];
          const [w, d] = [(OVER * strip.n) >> (h - 1), OVER >> (h - 1)];
          gl.blitFramebuffer(
            u,
            v,
            u + w,
            v + d,
            u >> 1,
            v >> 1,
            (u + w) >> 1,
            (v + d) >> 1,
            gl.COLOR_BUFFER_BIT,
            gl.LINEAR,
          );
        }
      }
      todo = [];
    };
    for (const strip of strips(l, rounds.cols)) {
      const area = this.stretch(strip);
      still.stands(area, batch);
      batch.group();
      batch.over(PASS.above, area, 0, 0);
      todo.push({
        strip,
        runs: batch.pick(PASS.above, { at: UP, far: true }, { sides: SIDES.top }),
      });
      batch.clear();
      for (let i = 0; i < strip.n; i++) rounds.done(strip.a + i, strip.b);
      if (batch.full) flush();
    }
    flush();
  }

  /** How high things stand on the whole about each place. */
  private about(l: readonly Spot[]): void {
    if (!l.length) return;
    const { gl, tools } = this;
    const { round: rounds, roundMap, overTex } = this.maps!;
    const { cols, rows } = rounds;
    gl.bindFramebuffer(gl.FRAMEBUFFER, roundMap.fbo);
    gl.disable(gl.DEPTH_TEST);
    bind(gl, UNIT.u_over, overTex);
    const p = tools.round.use();
    for (const { a, b, n } of strips(l, cols)) {
      const [x, y] = [mod(a, cols), mod(b, rows)];
      gl.viewport(x * ROUND, y * ROUND, ROUND * n, ROUND);
      gl.uniform4f(p.u('u_at'), x / cols, y / rows, n / cols, 1 / rows);
      this.whole();
      for (let i = 0; i < n; i++) rounds.done(a + i, b);
    }
  }

  // ---- the ground

  /** The squares to paint now: those in the picture that never were, then those that look another
   * way by now, then what lies about it. */
  private choose(still: Still, view: Area, within: Within, all: boolean): Spot[] {
    const { frame, painted } = this;
    const now: Spot[] = [];
    const old: Painted[] = [];
    each(view, (a, b) => {
      if (!within(a, b) || !still.soil(a, b)) return;
      const p = painted.get(keyOf(a, b));
      if (!p) now.push({ a, b });
      else {
        p.used = frame;
        if (p.old && (all || frame - p.since >= REST)) old.push(p);
      }
    });
    const most = all ? Infinity : SPARE.paint;
    old.sort((p, q) => p.since - q.since);
    for (const p of old) if (now.length < most) now.push(p);
    if (!all)
      each(grown(view, SQUARE * 0.8), (a, b) => {
        if (now.length < most && still.soil(a, b) && !painted.has(keyOf(a, b))) now.push({ a, b });
      });
    return now.filter(({ a, b }) => this.room(a, b));
  }

  /** Have a place for the picture of a square, whoever has not been seen for longest giving up
   * theirs. */
  private room(a: number, b: number): boolean {
    const { painted, free, frame } = this;
    const key = keyOf(a, b);
    if (painted.has(key)) return true;
    let layer = free.pop() ?? -1;
    if (layer < 0) {
      let last: Painted | null = null;
      for (const p of painted.values())
        if (p.used < frame && (!last || p.used < last.used)) last = p;
      if (!last) return false;
      painted.delete(keyOf(last.a, last.b));
      ({ layer } = last);
    }
    painted.set(key, { a, b, layer, used: frame, since: frame, old: false });
    return true;
  }

  private paint(still: Still, a: number, b: number, day: Float32Array, sun: Vec3): void {
    const { gl, tools, slope, stillAt, maps } = this;
    const { size, tex } = this.sheet!;
    const soil = still.soil(a, b)!;
    const own = this.painted.get(keyOf(a, b))!;
    own.old = false;
    own.since = this.frame;
    this.tell(soil);
    gl.disable(gl.DEPTH_TEST);
    bind(gl, UNIT.u_still, maps!.sunTex);
    bind(gl, UNIT.u_round, maps!.roundMap.tex);
    const about = (p: Program): Program => {
      gl.uniform3fv(p.u('u_light'), day);
      gl.uniform3f(p.u('u_sun'), sun[0], sun[1], sun[2]);
      gl.uniform2f(p.u('u_at'), a * SQUARE, b * SQUARE);
      gl.uniform1f(p.u('u_level'), still.level);
      return p;
    };
    // its light
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.light.fbo);
    gl.viewport(0, 0, this.light.w, this.light.h);
    let p = about(tools.light.use());
    gl.uniform2fv(p.u('u_slope'), slope);
    gl.uniform2fv(p.u('u_stillAt'), stillAt);
    gl.uniform2fv(p.u('u_overAt'), stillAt);
    this.whole();
    // its colours
    bind(gl, UNIT.u_lit, this.light.tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, own.layer);
    gl.viewport(0, 0, size, size);
    p = about(tools.paint.use());
    gl.uniform1i(p.u('u_stem'), soil[7]!);
    gl.uniform1i(p.u('u_tall'), soil[3]!);
    this.whole();
  }

  /** The columns of a square to the chip. */
  private tell(soil: Uint8Array): void {
    const { gl } = this;
    const n = SQUARE + PAD * 2;
    bind(gl, UNIT.u_soil, this.soilTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, soil);
  }

  /** The whole of what is drawn into. */
  private whole(): void {
    const { gl } = this;
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}

const UP: Vec3 = [0, 0, 1];
