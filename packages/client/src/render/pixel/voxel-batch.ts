import type { Strip } from '../stack';
import { QUAD_FS, QUAD_VS } from './shaders';
import { compile, texture, uniforms, type Sources } from './gl';
import type { Lights } from './lighting';
import type { StackAtlas } from './stack-atlas';
import type { ReliefLayer } from './relief-layer';
import type { LightBlock } from './light-block';
import type { SunShadow } from './sun-shadow';
import type { TracedLight } from './traced-light';
import { bindTurn, TURN, turned } from '../turn';
import { FAR_DARK, FAR_SHADE } from '../relief-map';
import { nearestFirstOrder } from './order';
import {
  COUNT_FS,
  ACROSS,
  LIT_FS,
  MASS_FS,
  MASS_VS,
  MIRROR_FS,
  ROWS,
  SCREEN_VS,
  SUNCAST_FS,
  SUNCAST_VS,
  VIS_FS,
  VIS_VS,
  WET_FS,
} from './voxel-shaders';

/** Floats an instance takes in the data texture (see `INSTANCE_GLSL`). */
const STRIDE = ROWS * 4;
/** The most instances a frame holds (their number fits the first word of what a pixel sees). */
const MOST = 60000;
/** How far off a straight run a slice may lie and still belong to it (art px). */
const EPS = 0.02;

/** The sky's light for a frame (see Atmosphere). */
export interface VoxelSky {
  /** False: flat light, as before there was a sky. */
  lit: boolean;
  amb: Float32Array;
  sun: Float32Array;
  dir: Float32Array;
  glow: number;
  snow: number;
  wet: number;
  time: number;
  /** A race rising out of the ground: focus x, y and how far the rise has got; z < 0 for none. */
  grow?: readonly [number, number, number] | undefined;
  /** The sun's shadow map for the frame and how strong its shadows are (left out or 0: none). */
  cast?: SunShadow | undefined;
  shade?: number | undefined;
  /** What stands in the lights' way this frame (left out: lights throw no shadows). */
  block?: LightBlock | undefined;
  /** The frame's traced light, over the same ground as `block` (left out: none). */
  traced?: TracedLight | undefined;
  /** False: glass and metallic paint drawn plain, without streaks, sparkles or sweeps (the lowest quality). */
  shine?: boolean | undefined;
}

/** How a thing lies tilted: see `VoxelBatch.tilt`. */
export interface Lie {
  tx: number;
  ty: number;
  ax: number;
  ay: number;
  px: number;
  py: number;
  pz: number;
  lift: number;
  /** How far the whole thing is off the ground, in a jump: to a light it still stands there. */
  air?: number;
}

/** The view a frame is drawn with. */
export interface StackView {
  /** Viewport, device px. */
  w: number;
  h: number;
  /** Device px of the world origin on the ground, whole pixels. */
  ox: number;
  oy: number;
  /** Device px per art px, and the ground squash (sin of the pitch). */
  scale: number;
  ys: number;
  /** Device px a unit of height lifts (scale times cos of the pitch). */
  zk: number;
  /** The world's height (and width), for the depth range. */
  worldH: number;
  worldW?: number;
  /** The highest the ground stands (0 or left out: flat). */
  top?: number;
}

/** The depth range of a view along its line of sight (as the vertex shader's): [lo, hi]. */
export function depthRange(v: StackView): [number, number] {
  const dir0 = v.zk / v.scale;
  // (turned, the world's far corners can lie anywhere round the point the view turns on)
  let y0 = 0;
  let y1 = v.worldH;
  if (turned()) {
    const D = Math.hypot(v.worldW ?? v.worldH, v.worldH);
    y0 = TURN.cy - D;
    y1 = TURN.cy + D;
  }
  return [(y0 - 64) * dir0, (y1 + 64) * dir0 + (96 + (v.top ?? 0)) * v.ys];
}

const VIS_NAMES = [
  'u_view',
  'u_origin',
  'u_scale',
  'u_ys',
  'u_mirror',
  'u_grow',
  'u_dir',
  'u_drange',
  'u_inst',
  'u_atlas',
  'u_aux',
  'u_amb',
  'u_sun',
  'u_glow',
] as const;
const COUNT_NAMES = [...VIS_NAMES, 'u_count'] as const;
const LIT_NAMES = [
  'u_vis',
  'u_mir',
  'u_rim',
  'u_inst',
  'u_atlas',
  'u_aux',
  'u_view',
  'u_origin',
  'u_scale',
  'u_ys',
  'u_dir',
  'u_lpos',
  'u_lcol',
  'u_lcount',
  'u_lit',
  'u_amb',
  'u_sun',
  'u_sdir',
  'u_glow',
  'u_snow',
  'u_wet',
  'u_time',
  'u_cone',
  'u_ccount',
  'u_coneh',
  'u_lgz',
  'u_lm',
  'u_lmbox',
  'u_lmk',
  'u_shk',
  'u_sh',
  'u_shbox',
  'u_shear',
  'u_cloud',
  'u_gi',
  'u_gik',
  'u_shine',
  'u_lc',
] as const;
const CAST_NAMES = ['u_atlas', 'u_inst', 'u_shbox', 'u_shear'] as const;
const MASS_NAMES = ['u_atlas', 'u_inst', 'u_aux', 'u_lamps', 'u_lmbox'] as const;

type Prog<K extends string> = {
  prog: WebGLProgram;
  u: Record<K, WebGLUniformLocation | null>;
};

/**
 * Everything that stands up in a frame, as solid blocks of pixels (see voxel-shaders.ts). The
 * calls are those of the canvas `StackRenderer` (a slice, a stack, a limb), but a run of slices
 * that lie straight over one another is one instance however many there are, and what each pixel of
 * the screen sees of them is found by walking a ray through it.
 */
export class VoxelBatch {
  private data = new Float32Array(ACROSS * 16 * STRIDE);
  private n = 0;
  private keys = new Float32Array(0);
  private idx = new Uint32Array(0);
  private idxTmp = new Uint32Array(0);
  private q = new Uint32Array(0);
  private readonly counts = new Uint32Array(2049);
  private readonly inst: WebGLTexture;
  private instRows = 0;
  private readonly vao: WebGLVertexArrayObject;
  private readonly none: WebGLVertexArrayObject;
  private readonly buf: WebGLBuffer;
  private bufSize = 0;
  private v: StackView = { w: 1, h: 1, ox: 0, oy: 0, scale: 1, ys: 1, zk: 1, worldH: 1 };
  /** What is queued while this is set is of something warm and moving: snow hardly lies on it. */
  warm = false;
  /** Which lamps of the warm thing being queued are dark (bits; see `lampsOut` in stacks.ts). */
  lampsOut = 0;
  /** The ground the things stand on (set by the scene before it draws). */
  relief: ReliefLayer | null = null;
  private rims = false;
  /** Slices queued this frame, however few instances they made (for the readouts). */
  slices = 0;

  // the run being laid down: the strip of the last instance, the slice that would carry it on
  // and where that slice would lie
  private runOf: Strip | null = null;
  private runTo = 0;
  private runRot = 0;
  private runAlpha = 1;
  private runTint = 0;
  private runThick = 1;
  private runLie: Lie | null = null;
  private runLen = 0;

  // which instance and cell each pixel sees, and the reflections
  private vis: WebGLTexture | null = null;
  private visFbo: WebGLFramebuffer | null = null;
  private vw = 0;
  private vh = 0;
  private visDepth: WebGLRenderbuffer | null = null;
  private mir: { tex: WebGLTexture; fbo: WebGLFramebuffer; depth: WebGLRenderbuffer } | null = null;
  private mw = 0;
  private mh = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly atlas: StackAtlas,
  ) {
    // (with this the depth test can turn away what is hidden before its ray is walked)
    gl.getExtension('EXT_conservative_depth');
    this.inst = texture(gl);
    this.vao = gl.createVertexArray();
    this.none = gl.createVertexArray();
    this.buf = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 4, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
  }

  /** Instances queued this frame. */
  get count(): number {
    return this.n;
  }

  begin(view: StackView): void {
    this.v = view;
    this.n = 0;
    this.slices = 0;
    this.zm = 1;
    this.rims = false;
    this.runOf = null;
  }

  // ---- queueing

  private lie: Lie | null = null;

  /**
   * What follows lies tilted, as one thing, about (px, py, pz): its slices slope by (tx, ty)
   * (height gained per art px east and south), and everything queued is carried round with
   * them. (ax, ay) is how its parts are carried up and down with where they are on it (the
   * whole of it stands on the ground under its middle), and `lift` raises the whole thing.
   * Null puts it back.
   */
  tilt(lie: Lie | null): void {
    this.lie = lie;
    this.runOf = null;
  }

  private zm = 1;

  /** Draw what follows `k` times its size, with pixels that much bigger (1 puts it back). */
  zoom(k: number): void {
    this.zm = k;
    this.runOf = null;
  }

  /** Where a slice's middle lies once the thing it is part of is tilted, in `at` (scratch). */
  private readonly at = new Float64Array(3);
  private lay(x: number, y: number, z: number): void {
    const T = this.lie;
    const at = this.at;
    if (!T) {
      at[0] = x;
      at[1] = y;
      at[2] = z;
      return;
    }
    // lying over: carried up or down with where it is on the thing, and off to the side with
    // how high up it is
    const h = z - T.pz;
    at[2] = z + T.lift + T.ax * (x - T.px) + T.ay * (y - T.py);
    at[0] = x - h * T.tx;
    at[1] = y - h * T.ty;
  }

  /** One instance: slices `from` to `to`, the first at (x, y, z), each (ex, ey, ez) on from the last. */
  private put(
    s: Strip | null,
    from: number,
    to: number,
    x: number,
    y: number,
    z: number,
    ex: number,
    ey: number,
    ez: number,
    rot: number,
    res: number,
    alpha: number,
    tint: number,
    rgb = 0,
  ): void {
    if (this.n >= MOST) return;
    let u = rgb;
    let v = -1;
    if (s) {
      const a = this.atlas.slot(s);
      // (a race being got ready: the strip is noted for the atlas, and nothing is queued)
      if (this.atlas.gathering) return;
      u = a.x;
      v = a.y;
    }
    if ((this.n + 1) * STRIDE > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    const T = this.lie;
    const R = this.relief;
    // the whole of a thing that lies as one stands on the ground under its middle
    const gx = T ? T.px : x;
    const gy = T ? T.py : y;
    const gz = R ? R.at(gx, gy) : 0;
    const tx = T ? T.tx : 0;
    const ty = T ? T.ty : 0;
    const c = Math.cos(rot) / res;
    const n = Math.sin(rot) / res;
    const d = this.data;
    const o = this.n * STRIDE;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = gz;
    d[o + 4] = c;
    d[o + 5] = n;
    d[o + 6] = c * tx + n * ty;
    d[o + 7] = alpha;
    d[o + 8] = -n;
    d[o + 9] = c;
    d[o + 10] = c * ty - n * tx;
    d[o + 11] = tint;
    d[o + 12] = ex;
    d[o + 13] = ey;
    d[o + 14] = ez;
    d[o + 15] = R && R.top > 0 ? this.shadeAt(gx, gy, gz) : 1;
    d[o + 16] = u;
    d[o + 17] = v;
    d[o + 18] = s ? s.cw : 1;
    d[o + 19] = s ? s.ch : 1;
    const box = s ? boxOf(s) : null;
    d[o + 20] = box ? box[0] : 0;
    d[o + 21] = box ? box[1] : 0;
    d[o + 22] = box ? box[2] : 1;
    d[o + 23] = box ? box[3] : 1;
    d[o + 24] = from;
    d[o + 25] = to;
    d[o + 26] = s ? s.cols : 1;
    d[o + 27] = T?.air ?? 0;
    this.n++;
  }

  /**
   * What stands in the shade of higher ground is in it too, the way the ground itself is painted
   * (relief-map.ts): under a cliff to its upper left, and in the dark beyond the far edge of a drop.
   */
  private shadeAt(x: number, y: number, g: number): number {
    const R = this.relief!;
    if (
      R.at(x - 5, y - 5) - g > 4 ||
      R.at(x - 12, y - 12) - g > 10 ||
      R.at(x - 20, y - 20) - g > 17
    )
      return 0.64;
    const rise = this.v.zk / this.v.scale / this.v.ys;
    let sunk = 0;
    for (let i = 0; i < 4; i++) {
      const d = 4 + i * 12;
      const dh = R.at(x + d * TURN.s, y + d * TURN.c) - g;
      if (dh < 5) continue;
      sunk = Math.max(
        sunk,
        Math.min(1, (dh * rise + FAR_SHADE - d) / FAR_SHADE) * Math.min(1, dh / 14),
      );
    }
    return 1 - FAR_DARK * sunk;
  }

  /** Slice i of a strip, axis at (x, y), underside at height z, turned by rot; thick in layers. */
  slice(
    s: Strip,
    i: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    thick = 1,
    alpha = 1,
    tint = 0,
  ): void {
    const M = s.trim;
    this.slices++;
    if (!tint && this.warm) tint = -1 - this.lampsOut;
    this.lay(x, y, z);
    const at = this.at;
    const px = at[0]!;
    const py = at[1]!;
    const pz = at[2]!;
    // carrying on the run of the last one: the instance there is, one slice taller
    if (
      this.runOf === s &&
      this.runTo === i &&
      this.runRot === rot &&
      this.runAlpha === alpha &&
      this.runTint === tint &&
      this.runThick === thick &&
      this.runLie === this.lie &&
      this.n > 0
    ) {
      const d = this.data;
      const o = (this.n - 1) * STRIDE;
      const k = this.runLen;
      const dx = px - d[o]!;
      const dy = py - d[o + 1]!;
      const dz = pz - d[o + 2]!;
      if (k === 1) {
        // (the second slice says which way the run goes, if it lies near enough over the first)
        const step = 1 / (s.res / this.zm);
        if (
          Math.hypot(dx - d[o + 12]!, dy - d[o + 13]!) < step * 1.2 &&
          dz > 0 &&
          dz < step * 1.6
        ) {
          d[o + 12] = dx;
          d[o + 13] = dy;
          d[o + 14] = dz;
          d[o + 25] = i + 1;
          this.runLen = 2;
          this.runTo = i + 1;
          return;
        }
      } else if (
        Math.abs(dx - d[o + 12]! * k) < EPS &&
        Math.abs(dy - d[o + 13]! * k) < EPS &&
        Math.abs(dz - d[o + 14]! * k) < EPS
      ) {
        d[o + 25] = i + 1;
        this.runLen = k + 1;
        this.runTo = i + 1;
        return;
      }
    }
    // (a slice with nothing in it begins no run)
    if (M && M[i * 4 + 2]! <= M[i * 4]!) return;
    const res = s.res / this.zm;
    const T = this.lie;
    const dz = thick / res;
    const had = this.n;
    this.put(
      s,
      i,
      i + 1,
      px,
      py,
      pz,
      T ? -dz * T.tx : 0,
      T ? -dz * T.ty : 0,
      dz,
      rot,
      res,
      alpha,
      tint,
    );
    // (no room for it: what follows must not be laid on as more of some other thing)
    this.runOf = this.n > had ? s : null;
    this.runTo = i + 1;
    this.runRot = rot;
    this.runAlpha = alpha;
    this.runTint = tint;
    this.runThick = thick;
    this.runLie = this.lie;
    this.runLen = 1;
  }

  /** Slices `from` to `to`, the first with its underside at z, leaning by (wx, wy) in all. */
  private run(
    s: Strip,
    from: number,
    to: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    alpha: number,
    wx = 0,
    wy = 0,
  ): void {
    if (to <= from) return;
    this.runOf = null;
    this.slices += to - from;
    const res = s.res / this.zm;
    const k = Math.max(1, to - from);
    this.lay(x, y, z);
    const at = this.at;
    const px = at[0]!;
    const py = at[1]!;
    const pz = at[2]!;
    this.lay(x + wx, y + wy, z + k / res);
    this.put(
      s,
      from,
      to,
      px,
      py,
      pz,
      (at[0]! - px) / k,
      (at[1]! - py) / k,
      (at[2]! - pz) / k,
      rot,
      res,
      alpha,
      this.warm ? -1 - this.lampsOut : 0,
    );
  }

  /**
   * A whole strip from slice `from` up, its foot at height z, pushed off by (wx, wy) the more the
   * higher up it is (`lean` 1: a tree in the wind, by the square of its height; 2: a thing held
   * up, half of it at the foot). A block leans as one: a tree is a few of them, one over another.
   */
  swayed(
    s: Strip,
    from: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    wx: number,
    wy: number,
    lean: 1 | 2,
    alpha = 1,
  ): void {
    const by = (i: number) => {
      const k = i / s.n;
      return lean === 1 ? k * k * 1.8 : (0.5 + 0.5 * k) * 1.6;
    };
    const parts = lean === 1 && Math.hypot(wx, wy) > 0.3 ? 3 : 1;
    const res = s.res / this.zm;
    for (let p = 0; p < parts; p++) {
      const a = from + Math.round(((s.n - from) * p) / parts);
      const b = from + Math.round(((s.n - from) * (p + 1)) / parts);
      const o = by(a);
      const e = by(b) - o;
      this.run(s, a, b, x + wx * o, y + wy * o, z + (a - from) / res, rot, alpha, wx * e, wy * e);
    }
  }

  stack(s: Strip, x: number, y: number, z: number, rot: number, alpha = 1): void {
    this.run(s, 0, s.n, x, y, z, rot, alpha);
  }

  limb(s: Strip, a: readonly number[], b: readonly number[], n: number): void {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      this.stack(
        s,
        a[0]! + (b[0]! - a[0]!) * t,
        a[1]! + (b[1]! - a[1]!) * t,
        a[2]! + (b[2]! - a[2]!) * t - 0.5,
        0,
      );
    }
  }

  /** One loose block: a cube `size` art pixels across in a flat colour (0xRRGGBB). */
  voxel(rgb: number, x: number, y: number, z: number, rot: number, size = 1): void {
    this.runOf = null;
    this.put(null, 0, 1, x, y, z, 0, 0, size, rot, 1 / size, 1, 0, rgb);
  }

  /** The same block burning: it shows its own colour whatever the light, and throws no shadow. */
  fire(rgb: number, x: number, y: number, z: number, rot: number, size = 1): void {
    this.runOf = null;
    this.put(null, 0, 1, x, y, z, 0, 0, size, rot, 1 / size, 1, 1, rgb);
  }

  /** A line in one colour (0xRRGGBB) round everything queued since instance `from` (see `count`). */
  outline(from: number, rgb: number): void {
    const c = (((rgb >> 20) & 15) << 8) | (((rgb >> 12) & 15) << 4) | ((rgb >> 4) & 15);
    for (let i = from; i < this.n; i++) this.data[i * STRIDE + 27]! += (c + 1) * 1000;
    if (this.n > from) this.rims = true;
    this.runOf = null;
  }

  /** Sort what is queued, nearest the camera first, and send it; call once before anything draws. */
  ready(): void {
    this.runOf = null;
    const n = this.n;
    if (n === 0) return;
    if (this.keys.length < n) {
      const m = Math.max(n, this.keys.length * 2, 1024);
      this.keys = new Float32Array(m);
      this.idx = new Uint32Array(m);
      this.idxTmp = new Uint32Array(m);
      this.q = new Uint32Array(m);
    }
    const d = this.data;
    const dx = this.v.zk / this.v.scale;
    const s = TURN.s;
    const c = TURN.c;
    const key = this.keys;
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE;
      // (down the view, as it is turned; the point it turns about makes no odds to the order)
      const y = (d[o]! - TURN.cx) * s + (d[o + 1]! - TURN.cy) * c + TURN.cy;
      key[i] = y * dx + (d[o + 2]! + d[o + 3]!) * this.v.ys;
    }
    const [lo, hi] = depthRange(this.v);
    const order = nearestFirstOrder(key, n, lo, hi, this.idx, this.idxTmp, this.q, this.counts);
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    if (this.bufSize < n) {
      this.bufSize = Math.max(n, this.bufSize * 2, 2048);
      gl.bufferData(gl.ARRAY_BUFFER, this.bufSize * 4, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, order, 0, n);
    const rows = Math.ceil(n / ACROSS);
    gl.bindTexture(gl.TEXTURE_2D, this.inst);
    if (rows > this.instRows) {
      this.instRows = Math.max(rows, this.instRows * 2, 16);
      const room = this.instRows * ACROSS * STRIDE;
      if (this.data.length < room) {
        const bigger = new Float32Array(room);
        bigger.set(this.data);
        this.data = bigger;
      }
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA32F,
        ACROSS * ROWS,
        this.instRows,
        0,
        gl.RGBA,
        gl.FLOAT,
        this.data.subarray(0, room),
      );
    } else
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        ACROSS * ROWS,
        rows,
        gl.RGBA,
        gl.FLOAT,
        this.data.subarray(0, rows * ACROSS * STRIDE),
      );
  }

  // ---- drawing

  private bindTex(unit: number, tex: WebGLTexture | null, to: WebGLUniformLocation | null): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(to, unit);
  }

  private boxes(): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, this.n);
    gl.bindVertexArray(null);
  }

  /** The programs, each with its uniforms, found the first time it is wanted. */
  private readonly progs = new Map<string, Prog<string>>();
  private prog<K extends string>(vs: string, fs: string, names: readonly K[]): Prog<K> {
    let p = this.progs.get(fs);
    if (!p) {
      const prog = compile(this.gl, vs, fs);
      p = { prog, u: uniforms(this.gl, prog, names) };
      this.progs.set(fs, p);
    }
    this.gl.useProgram(p.prog);
    return p as Prog<K>;
  }

  /** Everything queued, drawn into the sun's shadow map (which the caller has begun). */
  cast(sun: SunShadow): void {
    if (this.n === 0) return;
    const gl = this.gl;
    const { u } = this.prog(SUNCAST_VS, SUNCAST_FS, CAST_NAMES);
    gl.uniform4fv(u.u_shbox, sun.box);
    gl.uniform3fv(u.u_shear, sun.shear);
    this.bindTex(1, this.inst, u.u_inst);
    this.bindTex(0, this.atlas.tex, u.u_atlas);
    this.boxes();
  }

  /** Everything queued into the map of what stands in the lights' way (between its begin and end). */
  block(map: LightBlock): void {
    if (this.n === 0) return;
    const gl = this.gl;
    const { u } = this.prog(MASS_VS, MASS_FS, MASS_NAMES);
    gl.uniform4fv(u.u_lmbox, map.box);
    gl.uniform1f(u.u_lamps, this.atlas.auxTex ? 1 : 0);
    this.bindTex(1, this.inst, u.u_inst);
    this.bindTex(2, this.atlas.auxTex ?? this.atlas.tex, u.u_aux);
    this.bindTex(0, this.atlas.tex, u.u_atlas);
    this.boxes();
  }

  /** The uniforms of a pass that sees the boxes as the eye does. */
  private eye(
    u: Record<(typeof VIS_NAMES)[number], WebGLUniformLocation | null>,
    prog: WebGLProgram,
    mirror: boolean,
    sky: VoxelSky,
  ): void {
    const gl = this.gl;
    const v = this.v;
    bindTurn(gl, prog);
    gl.uniform2f(u.u_view, v.w, v.h);
    gl.uniform2f(u.u_origin, v.ox, v.oy);
    gl.uniform1f(u.u_scale, v.scale);
    gl.uniform1f(u.u_ys, v.ys);
    gl.uniform1f(u.u_mirror, mirror ? 1 : 0);
    const g = sky.grow;
    gl.uniform3f(u.u_grow, g?.[0] ?? 0, g?.[1] ?? 0, g?.[2] ?? -1);
    gl.uniform2f(u.u_dir, v.zk / v.scale, v.ys);
    const [lo, hi] = depthRange(v);
    gl.uniform2f(u.u_drange, lo, 1 / (hi - lo));
    this.bindTex(1, this.inst, u.u_inst);
    this.bindTex(2, this.atlas.auxTex ?? this.atlas.tex, u.u_aux);
    this.bindTex(0, this.atlas.tex, u.u_atlas);
  }

  /** Room for what each pixel sees, `depth` shared with the frame it is laid into. */
  private room(depth: WebGLRenderbuffer): void {
    const gl = this.gl;
    const { w, h } = this.v;
    if (!this.vis) {
      this.vis = texture(gl);
      this.visFbo = gl.createFramebuffer();
    }
    if (this.vw !== w || this.vh !== h || this.visDepth !== depth) {
      gl.bindTexture(gl.TEXTURE_2D, this.vis);
      if (this.vw !== w || this.vh !== h)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32UI, w, h, 0, gl.RG_INTEGER, gl.UNSIGNED_INT, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.visFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.vis, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      this.vw = w;
      this.vh = h;
      this.visDepth = depth;
    }
  }

  /**
   * What each pixel of the frame sees (which cell of which thing), sorted against the depth the
   * ground has already written. `depth` is the frame's own depth buffer. Bound after: its own target.
   */
  see(depth: WebGLRenderbuffer, sky: VoxelSky): void {
    const gl = this.gl;
    this.room(depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.visFbo);
    gl.viewport(0, 0, this.v.w, this.v.h);
    gl.clearBufferuiv(gl.COLOR, 0, ZEROS);
    if (this.n === 0) return;
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    const { prog, u } = this.prog(VIS_VS, VIS_FS, VIS_NAMES);
    this.eye(u, prog, false, sky);
    this.boxes();
    gl.disable(gl.DEPTH_TEST);
  }

  /** What `see` did, counted into the target that is bound (additive), `step` for each one. */
  tally(step: number, sky: VoxelSky): void {
    if (this.n === 0) return;
    const { prog, u } = this.prog(VIS_VS, COUNT_FS, COUNT_NAMES);
    this.eye(u, prog, false, sky);
    this.gl.uniform1f(u.u_count, step);
    this.boxes();
  }

  /**
   * The reflections in wet ground, at half size: everything low again, upside down under its
   * foot. Laid over the ground by `wet`. Leaves its own target bound.
   */
  mirror(sky: VoxelSky): void {
    const gl = this.gl;
    const w = Math.max(1, Math.ceil(this.v.w / 2));
    const h = Math.max(1, Math.ceil(this.v.h / 2));
    const m = (this.mir ??= {
      tex: texture(gl, gl.LINEAR),
      fbo: gl.createFramebuffer(),
      depth: gl.createRenderbuffer(),
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo);
    if (this.mw !== w || this.mh !== h) {
      gl.bindTexture(gl.TEXTURE_2D, m.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, m.tex, 0);
      gl.bindRenderbuffer(gl.RENDERBUFFER, m.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, m.depth);
      this.mw = w;
      this.mh = h;
    }
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (this.n > 0) {
      const { prog, u } = this.prog(VIS_VS, MIRROR_FS, VIS_NAMES);
      this.eye(u, prog, true, sky);
      gl.uniform3fv(u.u_amb, sky.amb);
      gl.uniform3fv(u.u_sun, sky.sun);
      gl.uniform1f(u.u_glow, sky.glow);
      this.boxes();
    }
    gl.disable(gl.DEPTH_TEST);
  }

  /** Lay the reflections over the ground (blending on, premultiplied; the frame's target bound). */
  wet(lights: Lights, sky: VoxelSky): void {
    if (!this.mir) return;
    const { prog, u } = this.prog(SCREEN_VS, WET_FS, LIT_NAMES);
    this.light(u, prog, lights, sky);
    this.bindTex(8, this.mir.tex, u.u_mir);
    this.screen();
  }

  /** Light what `see` found, each pixel once, into the target that is bound. */
  shade(lights: Lights, sky: VoxelSky): void {
    if (this.n === 0) return;
    const gl = this.gl;
    const { prog, u } = this.prog(SCREEN_VS, LIT_FS, LIT_NAMES);
    this.light(u, prog, lights, sky);
    gl.uniform1f(u.u_rim, this.rims ? 1 : 0);
    this.bindTex(8, this.vis, u.u_vis);
    this.bindTex(9, this.inst, u.u_inst);
    this.screen();
  }

  private screen(): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this.none);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private light(
    u: Record<(typeof LIT_NAMES)[number], WebGLUniformLocation | null>,
    prog: WebGLProgram,
    lights: Lights,
    sky: VoxelSky,
  ): void {
    const gl = this.gl;
    const v = this.v;
    const tex = this.atlas.tex;
    bindTurn(gl, prog);
    const lit = sky.lit && !!this.atlas.auxTex;
    gl.uniform1f(u.u_lit, lit ? 1 : 0);
    gl.uniform3fv(u.u_amb, sky.amb);
    gl.uniform3fv(u.u_sun, sky.sun);
    gl.uniform3fv(u.u_sdir, sky.dir);
    gl.uniform1f(u.u_glow, sky.glow);
    gl.uniform1f(u.u_snow, sky.snow);
    gl.uniform1f(u.u_wet, sky.wet);
    gl.uniform1f(u.u_time, sky.time);
    gl.uniform4fv(u.u_cone, lights.cones);
    gl.uniform1i(u.u_ccount, lights.coneCount);
    gl.uniform4fv(u.u_coneh, lights.coneh);
    gl.uniform1fv(u.u_lgz, lights.gz);
    gl.uniform4fv(u.u_lpos, lights.pos);
    gl.uniform3fv(u.u_lcol, lights.col);
    gl.uniform1i(u.u_lcount, lights.count);
    gl.uniform2f(u.u_view, v.w, v.h);
    gl.uniform2f(u.u_origin, v.ox, v.oy);
    gl.uniform1f(u.u_scale, v.scale);
    gl.uniform1f(u.u_ys, v.ys);
    gl.uniform2f(u.u_dir, v.zk / v.scale, v.ys);
    this.bindTex(1, lit ? this.atlas.auxTex : tex, u.u_aux);
    // the sun's shadows: read only where there is a sun to throw them
    const shade = lit && sky.cast ? (sky.shade ?? 0) : 0;
    gl.uniform1f(u.u_shk, shade);
    if (sky.cast && shade > 0) sky.cast.bind(3, u.u_sh, u.u_shbox, u.u_shear, u.u_cloud);
    else {
      gl.uniform4f(u.u_cloud, 0, 0, 0, 0);
      // (a sampler must still have a texture of its own kind behind it)
      this.bindTex(3, tex, u.u_sh);
    }
    gl.uniform1f(u.u_lmk, sky.block ? 1 : 0);
    if (sky.block) sky.block.bind(4, u.u_lm, u.u_lmbox);
    else this.bindTex(4, tex, u.u_lm);
    const traced = sky.block ? sky.traced : undefined;
    gl.uniform1f(u.u_gik, traced ? 1 : 0);
    gl.uniform1f(u.u_shine, sky.shine === false ? 0 : 1);
    if (traced) traced.bind(6, u.u_gi);
    else this.bindTex(6, tex, u.u_gi);
    // (the colours of what stands round about, for what is polished enough to show them)
    if (traced && sky.block) sky.block.bindColour(7, u.u_lc);
    else this.bindTex(7, tex, u.u_lc);
    this.bindTex(0, tex, u.u_atlas);
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteBuffer(this.buf);
    gl.deleteVertexArray(this.vao);
    gl.deleteVertexArray(this.none);
    gl.deleteTexture(this.inst);
    if (this.vis) gl.deleteTexture(this.vis);
    if (this.visFbo) gl.deleteFramebuffer(this.visFbo);
    if (this.mir) {
      gl.deleteTexture(this.mir.tex);
      gl.deleteFramebuffer(this.mir.fbo);
      gl.deleteRenderbuffer(this.mir.depth);
    }
  }
}

const ZEROS = new Uint32Array(4);

/** The part of a strip's slices that has anything in it, over all of them: x0, y0, x1, y1. */
const boxes = new WeakMap<Uint16Array, readonly [number, number, number, number]>();
function boxOf(s: Strip): readonly [number, number, number, number] {
  const T = s.trim;
  if (!T) return [0, 0, s.cw, s.ch];
  let b = boxes.get(T);
  if (b) return b;
  let x0 = s.cw;
  let y0 = s.ch;
  let x1 = 0;
  let y1 = 0;
  for (let i = 0; i < T.length; i += 4) {
    if (T[i + 2]! <= T[i]!) continue;
    x0 = Math.min(x0, T[i]!);
    y0 = Math.min(y0, T[i + 1]!);
    x1 = Math.max(x1, T[i + 2]!);
    y1 = Math.max(y1, T[i + 3]!);
  }
  b = x1 > x0 ? [x0, y0, x1, y1] : [0, 0, 0, 0];
  boxes.set(T, b);
  return b;
}

/** Every program this file draws with, to start building before any is needed (`prelink`). */
export const VOXEL_PROGRAMS: readonly Sources[] = [
  [VIS_VS, VIS_FS],
  [VIS_VS, MIRROR_FS],
  [SUNCAST_VS, SUNCAST_FS],
  [MASS_VS, MASS_FS],
  [SCREEN_VS, LIT_FS],
  [SCREEN_VS, WET_FS],
  [QUAD_VS, QUAD_FS],
];
