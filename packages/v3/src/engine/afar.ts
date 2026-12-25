import type { Area } from './area';
import { ROUGHLY } from './digits';
import { EDGED } from './edges';
import { bind, Program, texture } from './gl';
import { linear, materialOf } from './materials';
import { normalize, sides, type Mat4, type Vec3 } from './math';
import { HAZE, HEAD, LIGHTS, SHOWN } from './shaders';
import {
  BANKS,
  banks,
  CLEAR,
  CLOUD,
  LOW,
  LOWLY,
  SKY_FS,
  SKY_VS,
  tellsSky,
  type Sky,
} from './skies';
import type { Motes } from './motes';
import { GLOBE, globe, MILK, milk, SPACE_FS } from './space';
import { spent } from './spent';

/**
 * What lies beyond a world that is looked at from all round: the sky with its clouds, and the land
 * out to where the two meet. The land is made of blocks as everything is, but of big ones, or none
 * would be seen of them from there; nobody ever gets to it, so its shadows are worked out once and
 * nothing of it changes.
 */
/** What lies in the air: from how far off there is any, and how far it takes to hide what is behind. */
export interface Haze {
  readonly from: number;
  readonly over: number;
  /** What colour it has, that of a blue sky low down unless this says so. */
  readonly air?: Vec3;
}

/** An hour of the day, as it is out there. */
export interface Hour {
  readonly sky: Sky;
  /** Where the sun stands, and which of those that is the land was made for (`landOf`). */
  readonly sun: Vec3;
  readonly which: number;
  /** The air, where it is not as the land has it; and the light on that, where it has one of its own. */
  readonly haze?: Haze | undefined;
  readonly own?: Float32Array | null;
  /** What floats in it. */
  readonly motes?: Motes | undefined;
}

export interface Beyond {
  /** The stretch the world itself takes up: there is none of it there. */
  readonly inner: Area;
  /** How high an eye ever gets in there. No more is made of the land than can be seen from there:
   * of a mountain that is what looks this way. */
  readonly eyes: number;
  /** How far out it goes on every side. */
  readonly out: number;
  /** How big its blocks are. */
  readonly size: number;
  /** How many of them high it is at a place, and what of. */
  readonly land: (x: number, y: number) => readonly [high: number, m: number];
  /** How far off the haze begins, and over how far it hides about two thirds of what there is: the
   * bigger the world, the clearer its air. */
  readonly haze: Haze;
  /** What sky there is over it: a blue one with clouds, or the black of space. */
  readonly sky?: 'space';
  /** What its walls are of so many blocks up, where they lie in layers: else as their tops. */
  readonly layers?: (z: number) => number;
  /** What stands on it. */
  readonly boxes: () => readonly Boxed[];
}

/** A box out there: its corner, `z` from the ground up, and its size in the blocks of the land. */
export type Boxed = readonly [
  x: number,
  y: number,
  z: number,
  long: number,
  wide: number,
  high: number,
  m: number,
];

/** Bytes a corner takes: its place and which way its side looks, then its colour and its sun. */
const CORNER = 12;
/** It is cut like a cake into so many slices: only what the picture shows of them is drawn. */
const CAKE = 24;
/** The clouds repeat after so many of their blocks. */
const CLOUDS = CLOUD.round;
/** The air where nothing is said of it. */
const AIR: Haze = { from: 700, over: 2600 };
/** The hour where nothing is said of it. */
const DAY: Hour = { sky: CLEAR, sun: normalize([-0.62, -0.5, 0.88]), which: 0 };
/** How the sun falls on the land is told in so many steps, by so many bits for each place it may stand
 * in; and those begin after so many others. */
const STEPS = { n: 4, bits: 3, from: 3 } as const;
/** So many places of the sun one land has room for. */
export const SUNS = 4;
/** So many blocks long is the longest shadow out there. */
const SHADE = 24;
/** From so many places across a world, and so many up it, one looks out to find what of the land is
 * hidden behind the rest of it; so many blocks more than one sees from there are left, for what is seen
 * from in between. */
const LOOKS = { x: 4, y: 2, more: 1.5 } as const;

const LAND_VS = `${HEAD}
layout(location=0) in vec4 a_at;       // its place; which way it looks, and how much of each sun gets there
layout(location=1) in vec4 a_paint;    // the root of its colour
uniform mat4 u_vp;
uniform vec3 u_eye;
uniform vec3 u_sun;
uniform int u_which;           // which of the suns there is
const vec3 N[6] = vec3[6](vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0), vec3(0,0,1), vec3(0,0,-1));
const vec3 U[5] = vec3[5](vec3(0,1,0), vec3(0,0,1), vec3(0,0,1), vec3(1,0,0), vec3(1,0,0));
const vec3 V[5] = vec3[5](vec3(0,0,1), vec3(0,1,0), vec3(1,0,0), vec3(0,0,1), vec3(0,1,0));
${LIGHTS}
flat out mediump vec3 v_lit;
flat out mediump vec3 v_n;
out vec3 v_p;
out vec3 v_way;
// how much wider a side is drawn that way: by a tenth of a point of the screen, which is the more of
// the land the more one looks along it
float hair(vec3 way) {
  float far = length(v_way), k = dot(way, v_way) / far;
  return 1e-4 * far * inversesqrt(max(1.0 - k * k, 1e-4));
}
void main() {
  int more = int(a_at.w);
  vec3 n = N[more & 7];
  vec3 color = a_paint.rgb * a_paint.rgb;
  float sun = max(dot(n, u_sun), 0.0) * float((more >> (${STEPS.from} + ${STEPS.bits} * u_which)) & ${(1 << STEPS.bits) - 1}) / ${STEPS.n.toFixed(1)};
  v_lit = (color + 0.022) * SUN * sun + (color + 0.035) * SKY * (0.74 + 0.26 * n.z);
  v_n = n;
  v_p = a_at.xyz;
  v_way = a_at.xyz - u_eye;
  // a hair wider than it is, or the sky twinkles between them; and a little lower than it says, so
  // that it stays under the world's own ground where both are
  int c = gl_VertexID & 3, dir = min(more & 7, 4);
  vec3 u = U[dir], v = V[dir];
  vec3 wide = u * hair(u) * (c == 1 || c == 2 ? 1.0 : -1.0) + v * hair(v) * (c >= 2 ? 1.0 : -1.0);
  gl_Position = u_vp * vec4(a_at.xyz + wide - vec3(0.0, 0.0, 2.0), 1.0);
}`;
const LAND_FS = `${HEAD}
${SHOWN}
${EDGED}
uniform float u_size;          // how big its blocks are
flat in mediump vec3 v_lit;
flat in mediump vec3 v_n;
in vec3 v_p;
in vec3 v_way;
out vec4 o_color;
${HAZE}
${LOWLY}
${ROUGHLY}
void main() {
  // each block is a little lighter or darker than the next, and made of smaller ones that are so too,
  // for as long as one can be told from the next: from high up it is a land and not a tiled floor
  highp vec3 wide = fwidth(v_p) * FINER;
  highp float most = max(wide.x, max(wide.y, wide.z)), size = u_size;
  bool top = v_n.z > 0.5;
  float tone = 1.0;
  for (int i = 0; i < 4; i++) {
    float much = min(1.6 - most * 2.0 / size, 1.0);
    if (much <= 0.0) break;
    float roll = fract(sin(dot(floor(v_p / size - v_n * 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.547) - 0.5;
    tone += roll * (i > 0 ? 0.1 : top ? 0.08 : 0.12) * much;
    size *= 0.25;
  }
  // a wall has a groove about each of the big ones
  float line = 0.0;
  if (!top) {
    highp vec3 at = v_p / u_size;
    vec3 px = max(wide / u_size, 1e-4);
    vec3 f = smoothstep(0.5 - max(vec3(0.05), px), vec3(0.5), abs(fract(at) - 0.5)) * (1.0 - abs(v_n)) * min(vec3(1.0), 0.12 / px);
    line = max(f.x, max(f.y, f.z));
  }
  vec3 c = shown(v_lit * tone * (1.0 - 0.12 * line));
  // the air has the colour of the sky behind it, that way
  highp float far = length(v_way);
  vec3 air = lowly(v_way / far);
  vec3 tint = air / max(air.r, max(air.g, air.b));
  float edge = 0.0;
  if (edgy()) {
    // each of its blocks ends where it does, or goes on in another colour
    highp vec2 on = (top ? v_p.xy : abs(v_n.x) > 0.5 ? v_p.yz : v_p.xz) / u_size;
    edge = edged(0x55u, fract(on), dFdx(on) * FINER, dFdy(on) * FINER);
  }
  o_color = vec4(mix(c, air, haze(far) * tint * tint), says(0.0, edge, gl_FragCoord.xy));
}`;

export class Afar {
  private readonly sky: Program;
  private readonly space: Program;
  private readonly land: Program;
  /** Where there are clouds, and where their shade is: how far that has come, one over how far on it
   * begins anew, and whether there is any. */
  readonly clouds: WebGLTexture;
  readonly drift = new Float32Array(4);
  private readonly earth: WebGLTexture;
  /** Whether it is the black one now. */
  private black = false;
  /** What hour it is out there, its sky as the shaders are told that, and how many clouds there are. */
  private now: Hour = DAY;
  private told = tellsSky(CLEAR, [0, 0, 1]);
  private many = -1;
  /** What sky the clouds far off are painted for, and where its sun stands. */
  private painted: readonly [Sky?, Vec3?] = [];
  private readonly banks: WebGLTexture;
  private readonly empty: WebGLVertexArrayObject;
  private vao: WebGLVertexArrayObject | null = null;
  private buffers: WebGLBuffer[] = [];
  private cake: readonly Slice[] = [];
  private size = 16;
  private air: Haze = AIR;
  /** How much finer the screen is than what is drawn into, as `HEAD` in shaders.ts has it. */
  finer: Vec3 = [0, 0, 0];

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: Readonly<Record<string, number>>,
  ) {
    this.sky = new Program(gl, 'sky', SKY_VS, SKY_FS, units);
    this.space = new Program(gl, 'space', SKY_VS, SPACE_FS, units);
    this.land = new Program(gl, 'land', LAND_VS, LAND_FS, units);
    this.empty = gl.createVertexArray();
    // (one sees its cells as they are, but their shade has soft edges)
    this.clouds = texture(gl, gl.LINEAR, gl.LINEAR, gl.REPEAT);
    this.banks = texture(gl, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    this.earth = texture(gl, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
    const { round, high } = GLOBE;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, round, high, 0, gl.RG, gl.UNSIGNED_BYTE, globe());
  }

  get done(): boolean {
    return this.sky.done && this.space.done && this.land.done;
  }

  /** What lies in the air at that hour. */
  get haze(): Required<Haze> {
    return { air: LOW, ...(this.now.haze ?? this.air) };
  }

  /** Have the land there is from now on. */
  lay(b: Beyond, { corners, order, cake }: Hills): void {
    const { gl } = this;
    this.clear();
    this.cake = cake;
    this.size = b.size;
    this.air = b.haze;
    this.black = b.sky === 'space';
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const [v, e] = [gl.createBuffer(), gl.createBuffer()];
    this.buffers = [v, e];
    gl.bindBuffer(gl.ARRAY_BUFFER, v);
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, CORNER, 0);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, CORNER, 8);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  /** This is what hour it is from now on. */
  hour(now = DAY): void {
    const { gl } = this;
    const { sky, sun } = now;
    const { many } = sky.clouds;
    const [old, stood] = this.painted;
    this.now = now;
    this.told = tellsSky(sky, sun);
    const paints = (tex: WebGLTexture, w: number, h: number, dots: Uint8Array): void => {
      const [as, of] = w === h ? [gl.R8, gl.RED] : [gl.RGBA8, gl.RGBA];
      bind(gl, 0, tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, as, w, h, 0, of, gl.UNSIGNED_BYTE, dots);
    };
    if (sky !== old || sun !== stood) {
      if (sky.milk) paints(this.banks, MILK.round, MILK.high, milk(sky));
      else paints(this.banks, BANKS.round, BANKS.high, banks(sky, sun));
      this.painted = [sky, sun];
    }
    // how many there are over one: seldom others than before
    if (many !== this.many) paints(this.clouds, CLOUDS, CLOUDS, cloudy((this.many = many)));
  }

  /** There is none. */
  clear(): void {
    const { gl } = this;
    if (this.vao) gl.deleteVertexArray(this.vao);
    for (const b of this.buffers) gl.deleteBuffer(b);
    this.vao = null;
    this.buffers = [];
    this.cake = [];
    this.black = false;
  }

  /** Where the clouds throw their shade by that sun. */
  drifts([x, y, z]: Vec3, time: number): void {
    // (a world says what hour it is there before its first picture: only a stand does not)
    if (!this.painted[0]) this.hour();
    const round = CLOUD.size * CLOUDS;
    const [a, b] = CLOUD.goes;
    const on = (sun: number, goes: number): number =>
      (((sun / z) * CLOUD.high + goes * time) / round) % 1;
    this.drift.set([on(x, a), on(y, b), 1 / round, this.vao && !this.black ? 1 : 0]);
  }

  /** Tell a program of the sky (`LOWLY` in skies.ts). */
  private skies(p: Program): void {
    this.gl.uniform3fv(p.u('u_sky'), this.told);
  }

  /** Tell a program of the air (`HAZE` in shaders.ts). */
  airs(p: Program): void {
    const { from, over, air } = this.haze;
    this.gl.uniform3f(p.u('u_haze'), from, 1 / over, 1 / Math.max(...air));
    this.gl.uniform3fv(p.u('u_air'), air);
  }

  /** Draw the land, after all that may stand before it. */
  draw(vp: Mat4, eye: Vec3, day: Float32Array, sun: Vec3): void {
    const { gl } = this;
    if (!this.vao) return;
    const p = this.land.use();
    const { own, which } = this.now;
    gl.uniformMatrix4fv(p.u('u_vp'), false, vp);
    gl.uniform3fv(p.u('u_light'), own ?? day);
    gl.uniform3fv(p.u('u_sun'), sun);
    gl.uniform3fv(p.u('u_eye'), eye);
    gl.uniform1f(p.u('u_size'), this.size);
    gl.uniform1i(p.u('u_which'), which);
    gl.uniform3f(p.u('u_finer'), ...this.finer);
    this.airs(p);
    this.skies(p);
    gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(this.vao);
    const planes = sides(vp);
    for (let i = 0; i < this.cake.length; i++) {
      if (!shows(planes, this.cake[i]!.box)) continue;
      // those side by side go in one call
      const { from } = this.cake[i]!;
      let n = this.cake[i]!.n;
      while (i + 1 < this.cake.length && shows(planes, this.cake[i + 1]!.box))
        n += this.cake[++i]!.n;
      gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, from * 4);
    }
    gl.bindVertexArray(null);
  }

  /** Draw the sky wherever nothing is yet, by the light of that `day`. `ways`: to the right, up and
   * ahead, as far as the edges of the picture are; `whole`: where the ground is (engine/plain.ts),
   * nowhere if it is not to be seen. */
  heaven(
    eye: Vec3,
    ways: Float32Array,
    { day, sun, whole }: { day: Float32Array; sun: Vec3; whole: Float32Array },
    time: number,
    unit: number,
  ): void {
    const { gl } = this;
    const p = (this.black ? this.space : this.sky).use();
    gl.uniformMatrix3fv(p.u('u_ways'), false, ways);
    gl.uniform3fv(p.u('u_eye'), eye);
    gl.uniform3fv(p.u('u_light'), day);
    gl.uniform4fv(p.u('u_whole'), whole);
    this.airs(p);
    this.skies(p);
    gl.uniform3fv(p.u('u_sun'), sun);
    gl.uniform1f(p.u('u_time'), time);
    gl.uniform3f(p.u('u_finer'), ...this.finer);
    bind(gl, unit, this.black ? this.earth : this.banks);
    // (nobody asks for clouds' shade where there is no air)
    if (this.black) bind(gl, this.units['u_clouds']!, this.banks);
    gl.disable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.depthFunc(gl.LESS);
    if (this.black) bind(gl, this.units['u_clouds']!, this.clouds);
  }
}

/** One slice of the land: which of the numbers that say what belongs together are its own, and the
 * box it lies in, its lowest corner first. */
export interface Slice {
  readonly from: number;
  readonly n: number;
  readonly box: Readonly<Box>;
}
type Box = [number, number, number, number, number, number];

/** All that is to be drawn of the land: its corners, and which of them belong together, slice after
 * slice. */
export interface Hills {
  readonly corners: ArrayBuffer;
  readonly order: Uint32Array;
  readonly cake: readonly Slice[];
}

/** Whether any of a box may be in the picture. */
function shows(planes: Float64Array, box: Slice['box']): boolean {
  for (let p = 0; p < planes.length; p += 4) {
    const [a, b, c, d] = [planes[p]!, planes[p + 1]!, planes[p + 2]!, planes[p + 3]!];
    const x = a * box[a > 0 ? 3 : 0]!;
    if (x + b * box[b > 0 ? 4 : 1]! + c * box[c > 0 ? 5 : 2]! + d < 0) return false;
  }
  return true;
}

/** A number that belongs to a place, 0 to 1. */
function roll(x: number, y: number, z = 0): number {
  let n =
    Math.imul(x + 71, 374761393) ^ Math.imul(y + 13, 668265263) ^ Math.imul(z + 5, 2147483629);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Where there are clouds, with `many` of them from 0 to 1: hills of dice that go on at the edges, all
 * that stands out of them. */
function cloudy(many: number): Uint8Array {
  const out = new Uint8Array(CLOUDS * CLOUDS);
  const hills = (x: number, y: number, size: number, z: number): number => {
    const n = CLOUDS / size;
    const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
    const s = (t: number): number => t * t * (3 - 2 * t);
    const [u, v] = [s(x / size - i), s(y / size - j)];
    const at = (a: number, b: number): number => roll((i + a) % n, (j + b) % n, z);
    const low = at(0, 0) + (at(1, 0) - at(0, 0)) * u;
    return low + (at(0, 1) + (at(1, 1) - at(0, 1)) * u - low) * v;
  };
  for (let y = 0; y < CLOUDS; y++)
    for (let x = 0; x < CLOUDS; x++) {
      const high =
        hills(x, y, 8, 1) * 0.66 + hills(x, y, 4, 2) * 0.34 + (roll(x, y, 3) - 0.5) * 0.1;
      out[x + y * CLOUDS] = high > 0.76 - many * 0.4 ? 255 : 0;
    }
  return out;
}

/** The four corners of a side of a block, in the order that turns them outwards: along and up (`U` and
 * `V` in the shader). */
const SIDES = [
  { n: [1, 0, 0], u: 1, v: 2 },
  { n: [-1, 0, 0], u: 2, v: 1 },
  { n: [0, 1, 0], u: 2, v: 0 },
  { n: [0, -1, 0], u: 0, v: 2 },
  { n: [0, 0, 1], u: 0, v: 1 },
] as const;

/** How high up at a place of the land one begins to see it, in its blocks, wherever in the world one is
 * and however high up: what lies lower there is hidden behind what stands before it. `x0` to `y1` is
 * where the world lies in it. */
function seenFrom(
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  eye: number,
  { high, w, d }: { high: Int16Array; w: number; d: number },
): Float32Array {
  const least = new Float32Array(w * d).fill(Infinity);
  /** Look along the straight line from an eye to a place at the edge. */
  const looks = (ex: number, ey: number, tx: number, ty: number): void => {
    const [dx, dy] = [tx + 0.5 - ex, ty + 0.5 - ey];
    const n = Math.max(Math.abs(dx), Math.abs(dy));
    const [sx, sy] = [dx / n, dy / n];
    // (it goes on by one place each time, and beside that lies the other one it goes over)
    const beside = Math.abs(dx) >= Math.abs(dy) ? w : 1;
    // how steep it goes up to what stands highest so far
    let most = -Infinity;
    for (let t = 1; t <= n; t++) {
      const k = ((ex + sx * t) | 0) + ((ey + sy * t) | 0) * w;
      const h = high[k]!;
      if (h < 0) continue;
      const line = eye + most * t - LOOKS.more;
      if (line < least[k]!) least[k] = line;
      if (line < least[k + beside]!) least[k + beside] = line;
      if (line < least[k - beside]!) least[k - beside] = line;
      const steep = (h - eye) / t;
      if (steep > most) most = steep;
    }
  };
  for (let a = 0; a < LOOKS.x; a++)
    for (let b = 0; b < LOOKS.y; b++) {
      const ex = x0 + ((x1 - x0) * (a + 0.5)) / LOOKS.x;
      const ey = y0 + ((y1 - y0) * (b + 0.5)) / LOOKS.y;
      for (let i = b & 1; i < w; i += 2) {
        looks(ex, ey, i, 0);
        looks(ex, ey, i, d - 1);
      }
      for (let j = b & 1; j < d; j += 2) {
        looks(ex, ey, 0, j);
        looks(ex, ey, w - 1, j);
      }
    }
  return least;
}

/** What there is to be drawn of the land, by the light of each of those suns, no more than `SUNS` of
 * them: one land does for all the hours of a world. */
export function landOf(
  { inner, eyes, out, size, land, layers, boxes }: Beyond,
  suns: readonly Vec3[],
): Hills {
  // it begins a little under the world's own ground: where that ends no gap is left to look through
  const [ax, ay] = [Math.ceil(inner.x0 / size), Math.ceil(inner.y0 / size)];
  const [bx, by] = [Math.floor(inner.x1 / size), Math.floor(inner.y1 / size)];
  const more = Math.round(out / size);
  const [w, d] = [bx - ax + more * 2, by - ay + more * 2];
  const [x0, y0] = [ax - more, ay - more];
  /** How high each of its columns is, -1 where there is none, and what of. */
  const high = new Int16Array(w * d).fill(-1);
  const of = new Uint8Array(w * d);
  for (let j = 0, k = 0; j < d; j++)
    for (let i = 0; i < w; i++, k++) {
      const x = x0 + i;
      const y = y0 + j;
      if (x >= ax && x < bx && y >= ay && y < by) continue;
      const l = land((x + 0.5) * size, (y + 0.5) * size);
      high[k] = l[0];
      of[k] = l[1];
    }
  // what stands on it is higher than it, for the shadows
  const tops = new Float32Array(high);
  const placed = boxes().map(([x, y, z, long, wide, up, m]) => {
    const [i, j] = [Math.floor(x / size) - x0, Math.floor(y / size) - y0];
    const mid = high[Math.min(w - 1, i + (long >> 1)) + Math.min(d - 1, j + (wide >> 1)) * w]!;
    const top = mid + z + up;
    for (let b = j; b < j + wide; b++)
      for (let a = i; a < i + long; a++)
        if (a >= 0 && b >= 0 && a < w && b < d) tops[a + b * w] = Math.max(tops[a + b * w]!, top);
    return { i, j, z: mid + z, long, wide, up, m };
  });
  let most = 0;
  for (const h of tops) if (h > most) most = h;
  const least = seenFrom([ax - x0, ay - y0, bx - x0, by - y0], eyes / size, { high, w, d });
  const ways = suns.map(([x, y, z]) => {
    const far = Math.hypot(x, y);
    return [x / far, y / far, z / far] as const;
  });
  /** Whether a sun gets to a place. */
  const sees = ([gx, gy, gz]: Vec3, x: number, y: number, z: number): boolean => {
    for (let t = 0.8; t < SHADE; t += 0.8) {
      const ray = z + gz * t + 0.05;
      if (ray > most) return true;
      const i = Math.floor(x + gx * t);
      const j = Math.floor(y + gy * t);
      if (i < 0 || j < 0 || i >= w || j >= d) return true;
      if (tops[i + j * w]! > ray) return false;
    }
    return true;
  };
  /** How much of each sun gets somewhere, as the shader reads it. */
  const told = (much: (way: Vec3) => number): number => {
    let all = 0;
    for (let i = 0; i < ways.length; i++)
      all += Math.round(much(ways[i]!) * STEPS.n) << (STEPS.from + STEPS.bits * i);
    return all;
  };
  const full = told(() => 1);
  // the highest there is about each stretch as long as a shadow: on what is as high there lies none
  const [tw, td] = [Math.ceil(w / SHADE), Math.ceil(d / SHADE)];
  const about = new Float32Array(tw * td);
  for (let j = 0, k = 0; j < d; j++)
    for (let i = 0; i < w; i++, k++) {
      const h = tops[k]!;
      if (h <= 0) continue;
      const [a, b] = [Math.floor(i / SHADE), Math.floor(j / SHADE)];
      for (let v = Math.max(0, b - 1); v < Math.min(td, b + 2); v++)
        for (let u = Math.max(0, a - 1); u < Math.min(tw, a + 2); u++)
          if (h > about[u + v * tw]!) about[u + v * tw] = h;
    }
  const sunny = (x: number, y: number, z: number): number =>
    z >= (about[Math.floor(x / SHADE) + Math.floor(y / SHADE) * tw] ?? 0)
      ? full
      : told((way) => (sees(way, x, y, z) ? 1 : 0));

  /** Whether a side that looks that way looks away from the whole world. */
  const away = (dir: number, i: number, j: number): boolean =>
    dir === 0
      ? i >= bx - x0
      : dir === 1
        ? i <= ax - x0
        : dir === 2
          ? j >= by - y0
          : dir === 3 && j <= ay - y0;

  let n = 0;
  let room = 1 << 14;
  let bytes = new Uint8Array(room * 4 * CORNER);
  let data = new Int16Array(bytes.buffer);
  const colours = new Map<number, readonly number[]>();
  const side = (
    dir: number,
    i: number,
    j: number,
    z: number,
    long: number,
    up: number,
    m: number,
    lit: number,
  ): void => {
    // nobody ever sees the back of a hill, nor what is on top of what is higher than all eyes
    if (away(dir, i, j)) return;
    if (dir === 4 && z * size >= eyes) return;
    if (n === room) {
      room *= 2;
      const bigger = new Uint8Array(room * 4 * CORNER);
      bigger.set(bytes);
      spent(bytes);
      bytes = bigger;
      data = new Int16Array(bytes.buffer);
    }
    let c = colours.get(m);
    if (!c)
      colours.set(m, (c = linear(materialOf(m).color).map((v) => Math.round(Math.sqrt(v) * 255))));
    const { u, v } = SIDES[dir]!;
    for (let k = 0; k < 4; k++) {
      const [a, b] = [k === 1 || k === 2 ? long : 0, k >= 2 ? up : 0];
      const o = ((n * 4 + k) * CORNER) / 2;
      data[o] = (i + (u === 0 ? a : 0) + (v === 0 ? b : 0) + x0) * size;
      data[o + 1] = (j + (u === 1 ? a : 0) + (v === 1 ? b : 0) + y0) * size;
      data[o + 2] = (z + (u === 2 ? a : 0) + (v === 2 ? b : 0)) * size;
      data[o + 3] = dir | lit;
      const p = o * 2 + 8;
      bytes[p] = c[0]!;
      bytes[p + 1] = c[1]!;
      bytes[p + 2] = c[2]!;
      bytes[p + 3] = 255;
    }
    n++;
  };
  // the tops, joined along a row where they are alike
  for (let j = 0; j < d; j++)
    for (let i = 0; i < w;) {
      const k = i + j * w;
      const h = high[k]!;
      if (h < 0 || h < least[k]! || h * size >= eyes) {
        i++;
        continue;
      }
      const m = of[k]!;
      const lit = sunny(i + 0.5, j + 0.5, h);
      let long = 1;
      while (
        i + long < w &&
        high[k + long] === h &&
        of[k + long] === m &&
        h >= least[k + long]! &&
        sunny(i + long + 0.5, j + 0.5, h) === lit
      )
        long++;
      side(4, i, j, h, long, 1, m, lit);
      i += long;
    }
  // and the sides of its steps
  const step = (dir: 0 | 1 | 2 | 3): void => {
    const along = dir > 1;
    const next = [1, -1, w, -w][dir]!;
    const run = along ? 1 : w;
    const [nx, ny] = SIDES[dir].n;
    /** How much of each sun gets to one. A step on a slope that lies aslant to it gets little: with all of
     * it a dark hill would be full of bright strokes. */
    const light = (k: number, z: number, h: number): number => {
      const i = k % w;
      const j = Math.floor(k / w);
      const sx = high[Math.max(0, i - 3) + j * w]! - high[Math.min(w - 1, i + 3) + j * w]!;
      const sy = high[i + Math.max(0, j - 3) * w]! - high[i + Math.min(d - 1, j + 3) * w]!;
      const steep = Math.hypot(sx, sy);
      return told((way) => {
        const [gx, gy] = way;
        if (nx * gx + ny * gy <= 0) return 1;
        const [x, y] = [i + 0.5 + nx * 0.55, j + 0.5 + ny * 0.55];
        if (!sees(way, x, y, Math.max(z, h - 1) + 0.5)) return 0;
        if (steep < 2) return 1;
        return Math.max(0, Math.min(1, (1.35 * (sx * gx + sy * gy)) / steep));
      });
    };
    /** Whether anybody sees one so high up, wherever they are. */
    const seen = (k: number, h: number, edge: boolean): boolean =>
      h >= Math.min(least[k]!, edge ? Infinity : least[k + next]!);
    const [rows, most] = along ? [d, w] : [w, d];
    for (let v = 0; v < rows; v++) {
      if (away(dir, v + (dir === 0 ? 1 : 0), v + (dir === 2 ? 1 : 0))) continue;
      for (let u = 0; u < most;) {
        const i = along ? u : v;
        const j = along ? v : u;
        const k = i + j * w;
        const h = high[k]!;
        const edge = dir === 0 ? i + 1 >= w : dir === 1 ? i < 1 : dir === 2 ? j + 1 >= d : j < 1;
        const z = edge ? h : Math.max(0, high[k + next]!);
        if (h <= z || !seen(k, h, edge)) {
          u++;
          continue;
        }
        const lit = light(k, z, h);
        let long = 1;
        for (let o = k + run; u + long < most; long++, o += run) {
          if (high[o] !== h || of[o] !== of[k] || !seen(o, h, edge)) break;
          if (Math.max(0, high[o + next]!) !== z || light(o, z, h) !== lit) break;
        }
        const first = dir === 1 || dir === 2;
        const [a, b] = [i + (dir === 0 ? 1 : 0), j + (dir === 2 ? 1 : 0)];
        // a wall of layers: from where one begins to where the next one does
        for (let from = z; from < h;) {
          const m = layers && h - z > 1 ? layers(from) : of[k]!;
          let to = from + 1;
          while (to < h && (!layers || h - z < 2 || layers(to) === m)) to++;
          side(dir, a, b, from, first ? to - from : long, first ? long : to - from, m, lit);
          from = to;
        }
        u += long;
      }
    }
  };
  for (const dir of [0, 1, 2, 3] as const) step(dir);
  for (const { i, j, z, long, wide, up, m } of placed) {
    if (z + up < (least[i + j * w] ?? 0)) continue;
    side(0, i + long, j, z, wide, up, m, full);
    side(1, i, j, z, up, wide, m, full);
    side(2, i, j + wide, z, up, long, m, full);
    side(3, i, j, z, long, up, m, full);
    side(4, i, j, z + up, long, wide, m, sunny(i + long / 2, j + wide / 2, z + up));
  }
  // slice by slice, by where the middle of each side lies as seen from the middle of the world
  const [mx, my] = [((inner.x0 + inner.x1) / 2) | 0, ((inner.y0 + inner.y1) / 2) | 0];
  const slices = Array.from({ length: CAKE }, () => ({
    n: 0,
    box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] as Box,
  }));
  const which = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    // two corners that lie opposite to one another
    const p = (i * 4 * CORNER) / 2;
    const q = p + CORNER;
    const a = Math.atan2(data[p + 1]! + data[q + 1]! - my * 2, data[p]! + data[q]! - mx * 2);
    const slice = slices[(which[i] = Math.floor((a / Math.PI + 1) * (CAKE / 2)) % CAKE)]!;
    slice.n++;
    const { box } = slice;
    for (let c = 0; c < 3; c++) {
      box[c] = Math.min(box[c]!, data[p + c]!, data[q + c]!);
      box[c + 3] = Math.max(box[c + 3]!, data[p + c]!, data[q + c]!);
    }
  }
  const order = new Uint32Array(n * 6);
  const cake: Slice[] = [];
  const next: number[] = [];
  let from = 0;
  for (const slice of slices) {
    next.push(from);
    if (slice.n) cake.push({ from, n: slice.n * 6, box: slice.box });
    from += slice.n * 6;
  }
  for (let i = 0; i < n; i++) {
    const o = next[which[i]!]!;
    next[which[i]!] = o + 6;
    for (let k = 0; k < 6; k++) order[o + k] = i * 4 + BOTH[k]!;
  }
  const corners = bytes.buffer.slice(0, n * 4 * CORNER);
  // (a builder is seldom cleared up: that would lie about there all evening)
  spent(bytes, high, of, tops, least, which);
  return { corners, order, cake };
}

/** The corners of the two triangles a side is drawn as. */
const BOTH = [0, 1, 2, 0, 2, 3] as const;
