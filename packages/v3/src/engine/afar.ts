import type { Area } from './area';
import { bind, Program, texture } from './gl';
import { linear, materialOf } from './materials';
import { sides, type Mat4, type Vec3 } from './math';
import { HAZE, HEAD, LIGHTS, SHOWN, UNDERFOOT } from './shaders';
import { GLOBE, globe, SPACE_FS } from './space';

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
const CLOUDS = 64;
/** The air where nothing is said of it. */
const CLEAR: Haze = { from: 700, over: 2600 };
/** A blue sky low down, as the screen shows it, and what is far off with it. */
export const LOW: Vec3 = [0.7, 0.89, 0.99];
/** How big those are, how thick a cloud is, how high it is up, and how far the wind takes it in a
 * second. */
const CLOUD = { size: 110, thick: 60, high: 760, goes: [13, 6] } as const;

const SKY = `
const vec3 TOP_SKY = vec3(0.17, 0.52, 0.93);
// the sky's own colour one way, as the screen shows it
vec3 heaven(vec3 way) {
  float up = clamp(way.z, 0.0, 1.0);
  return mix(vec3(${LOW.join()}), TOP_SKY, 1.0 - pow(1.0 - up, 2.6));
}
`;

const SKY_VS = `${HEAD}
uniform mat3 u_ways;           // to the right, up and ahead, as far as the picture's edges
out vec3 v_way;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  v_way = u_ways * vec3(p, 1.0);
  gl_Position = vec4(p, 1.0, 1.0);
}`;
const SKY_FS = `${HEAD}
uniform sampler2D u_things;    // where there are clouds
uniform vec3 u_eye;
uniform vec3 u_sun;
uniform float u_time;
in vec3 v_way;
out vec4 o_color;
${UNDERFOOT}
${SKY}
bool cloud(vec2 c) {
  return texelFetch(u_things, ivec2(c) & ${CLOUDS - 1}, 0).r > 0.5;
}
void main() {
  vec3 way = normalize(v_way);
  vec3 foot;
  if (underfoot(u_eye, way, foot)) {
    o_color = vec4(foot, 0.0);
    return;
  }
  // below where it meets the land one looks into a mirror, if there is anything to be seen at all:
  // ice, and clouds are soft in there
  bool mirror = way.z < 0.0;
  way.z = abs(way.z);
  vec3 c = heaven(way);
  float glow = max(dot(way, u_sun), 0.0);
  c += (1.0 - c) * vec3(1.0, 0.95, 0.8) * (pow(glow, 24.0) * 0.35 + pow(glow, 400.0));
  // clouds of blocks: along the way through the sheet they lie in, from one to the next
  if (way.z > 0.035) {
    float low = (${CLOUD.high.toFixed(1)} - u_eye.z) / way.z;
    float more = ${CLOUD.thick.toFixed(1)} / way.z;
    vec2 at = (u_eye.xy + vec2(${CLOUD.goes.map((v) => v.toFixed(1)).join()}) * u_time + way.xy * low) / ${CLOUD.size.toFixed(1)};
    vec2 go = way.xy / ${CLOUD.size.toFixed(1)};
    if (mirror) {
      float k = smoothstep(0.3, 0.85, textureLod(u_things, at / ${CLOUDS.toFixed(1)}, 0.0).r);
      o_color = vec4(mix(c, vec3(0.86, 0.93, 0.99), k * 0.7 * smoothstep(0.035, 0.16, way.z)), 0.0);
      return;
    }
    vec2 cell = floor(at);
    vec2 to = vec2(go.x > 0.0 ? 1.0 : -1.0, go.y > 0.0 ? 1.0 : -1.0);
    vec2 each = 1.0 / max(abs(go), 1e-5);
    vec2 next = (cell + max(to, 0.0) - at) / (go + sign(go) * 1e-6);
    float hit = cloud(cell) ? 1.0 : 0.0;
    vec3 seen = vec3(0.80, 0.88, 0.96);
    for (int i = 0; i < 7 && hit < 0.5; i++) {
      bool x = next.x < next.y;
      float t = x ? next.x : next.y;
      if (t > more) break;
      if (x) { cell.x += to.x; next.x += each.x; } else { cell.y += to.y; next.y += each.y; }
      if (cloud(cell)) {
        hit = 1.0;
        // a side of it, brighter where the sun gets to
        float light = x ? -to.x * u_sun.x : -to.y * u_sun.y;
        seen = mix(vec3(0.89, 0.94, 0.99), vec3(1.0), clamp(0.5 + light, 0.0, 1.0)) - 0.05 * (1.0 - t / more);
      }
    }
    c = mix(c, seen, hit * 0.96 * smoothstep(0.035, 0.16, way.z));
  }
  o_color = vec4(c, 0.0);
}`;

const LAND_VS = `${HEAD}
layout(location=0) in vec4 a_at;       // its place, and which way it looks
layout(location=1) in vec4 a_paint;    // the root of its colour, and how much of the sun gets there
uniform mat4 u_vp;
uniform vec3 u_eye;
uniform vec3 u_sun;
const vec3 N[6] = vec3[6](vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0), vec3(0,0,1), vec3(0,0,-1));
${LIGHTS}
flat out vec3 v_lit;
flat out vec3 v_n;
out vec3 v_p;
out vec3 v_way;
void main() {
  vec3 n = N[int(a_at.w)];
  vec3 color = a_paint.rgb * a_paint.rgb;
  float sun = max(dot(n, u_sun), 0.0) * a_paint.a;
  v_lit = (color + 0.022) * SUN * sun + (color + 0.035) * SKY * (0.74 + 0.26 * n.z);
  v_n = n;
  v_p = a_at.xyz;
  v_way = a_at.xyz - u_eye;
  // a little lower than it says, so that it stays under the world's own ground where both are
  gl_Position = u_vp * vec4(a_at.xy, a_at.z - 2.0, 1.0);
}`;
const LAND_FS = `${HEAD}
${SHOWN}
uniform float u_size;          // how big its blocks are
flat in vec3 v_lit;
flat in vec3 v_n;
in vec3 v_p;
in vec3 v_way;
out vec4 o_color;
${HAZE}
void main() {
  // each block is a little lighter or darker than the next, and made of smaller ones that are so too,
  // for as long as one can be told from the next: from high up it is a land and not a tiled floor
  vec3 wide = fwidth(v_p) * FINER;
  float most = max(wide.x, max(wide.y, wide.z));
  bool top = v_n.z > 0.5;
  float tone = 1.0;
  float size = u_size;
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
    vec3 at = v_p / u_size;
    vec3 px = max(wide / u_size, 1e-4);
    vec3 f = smoothstep(0.5 - max(vec3(0.05), px), vec3(0.5), abs(fract(at) - 0.5)) * (1.0 - abs(v_n)) * min(vec3(1.0), 0.12 / px);
    line = max(f.x, max(f.y, f.z));
  }
  vec3 c = v_lit * tone * (1.0 - 0.12 * line);
  o_color = vec4(hazed(shown(c), length(v_way)), 0.0);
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
  private readonly empty: WebGLVertexArrayObject;
  private vao: WebGLVertexArrayObject | null = null;
  private buffers: WebGLBuffer[] = [];
  private cake: readonly Slice[] = [];
  private size = 16;
  haze = CLEAR;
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
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, CLOUDS, CLOUDS, 0, gl.RED, gl.UNSIGNED_BYTE, cloudy());
    this.earth = texture(gl, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
    const { round, high } = GLOBE;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, round, high, 0, gl.RG, gl.UNSIGNED_BYTE, globe());
  }

  get done(): boolean {
    return this.sky.done && this.space.done && this.land.done;
  }

  /** Have the land there is from now on. */
  lay(b: Beyond, { corners, order, cake }: Hills): void {
    const { gl } = this;
    this.clear();
    this.cake = cake;
    this.size = b.size;
    this.haze = b.haze;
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
    const round = CLOUD.size * CLOUDS;
    const [a, b] = CLOUD.goes;
    const on = (sun: number, goes: number): number =>
      (((sun / z) * CLOUD.high + goes * time) / round) % 1;
    this.drift.set([on(x, a), on(y, b), 1 / round, this.vao && !this.black ? 1 : 0]);
  }

  /** Tell a program of the air (`HAZE` in shaders.ts). */
  airs(p: Program): void {
    const { from, over, air = LOW } = this.haze;
    this.gl.uniform3f(p.u('u_haze'), from, 1 / over, 1 / Math.max(...air));
    this.gl.uniform3fv(p.u('u_air'), air);
  }

  /** Draw the land, after all that may stand before it. */
  draw(vp: Mat4, eye: Vec3, day: Float32Array, sun: Vec3): void {
    const { gl } = this;
    if (!this.vao) return;
    const p = this.land.use();
    gl.uniformMatrix4fv(p.u('u_vp'), false, vp);
    gl.uniform3fv(p.u('u_light'), day);
    gl.uniform3fv(p.u('u_sun'), sun);
    gl.uniform3fv(p.u('u_eye'), eye);
    gl.uniform1f(p.u('u_size'), this.size);
    gl.uniform3f(p.u('u_finer'), ...this.finer);
    this.airs(p);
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
    gl.uniform3fv(p.u('u_sun'), sun);
    gl.uniform1f(p.u('u_time'), time);
    gl.uniform3f(p.u('u_finer'), ...this.finer);
    bind(gl, unit, this.black ? this.earth : this.clouds);
    gl.disable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.depthFunc(gl.LESS);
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

/** Where there are clouds: hills of dice that go on at the edges, all that stands out of them. */
function cloudy(): Uint8Array {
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
    for (let x = 0; x < CLOUDS; x++)
      out[x + y * CLOUDS] =
        hills(x, y, 8, 1) * 0.66 + hills(x, y, 4, 2) * 0.34 + (roll(x, y, 3) - 0.5) * 0.1 > 0.6
          ? 255
          : 0;
  return out;
}

/** The four corners of a side of a block, in the order that turns them outwards: along and up. */
const SIDES = [
  { n: [1, 0, 0], u: 1, v: 2 },
  { n: [-1, 0, 0], u: 2, v: 1 },
  { n: [0, 1, 0], u: 2, v: 0 },
  { n: [0, -1, 0], u: 0, v: 2 },
  { n: [0, 0, 1], u: 0, v: 1 },
] as const;

/** What there is to be drawn of the land, by the light of that sun. */
export function landOf({ inner, eyes, out, size, land, boxes }: Beyond, sun: Vec3): Hills {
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
  const far = Math.hypot(sun[0], sun[1]);
  const [gx, gy, gz] = [sun[0] / far, sun[1] / far, sun[2] / far];
  /** Whether the sun gets to a place. */
  const sunny = (x: number, y: number, z: number): number => {
    for (let t = 0.8; t < 24; t += 0.8) {
      const ray = z + gz * t + 0.05;
      if (ray > most) return 1;
      const i = Math.floor(x + gx * t);
      const j = Math.floor(y + gy * t);
      if (i < 0 || j < 0 || i >= w || j >= d) return 1;
      if (tops[i + j * w]! > ray) return 0;
    }
    return 1;
  };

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
    if (dir === 0 && i >= bx - x0) return;
    if (dir === 1 && i <= ax - x0) return;
    if (dir === 2 && j >= by - y0) return;
    if (dir === 3 && j <= ay - y0) return;
    if (dir === 4 && z * size >= eyes) return;
    if (n === room) {
      room *= 2;
      const bigger = new Uint8Array(room * 4 * CORNER);
      bigger.set(bytes);
      bytes = bigger;
      data = new Int16Array(bytes.buffer);
    }
    let c = colours.get(m);
    if (!c)
      colours.set(m, (c = linear(materialOf(m).color).map((v) => Math.round(Math.sqrt(v) * 255))));
    const { u, v } = SIDES[dir]!;
    const sunlit = Math.round(lit * 255);
    for (let k = 0; k < 4; k++) {
      const [a, b] = [k === 1 || k === 2 ? long : 0, k >= 2 ? up : 0];
      const o = ((n * 4 + k) * CORNER) / 2;
      data[o] = (i + (u === 0 ? a : 0) + (v === 0 ? b : 0) + x0) * size;
      data[o + 1] = (j + (u === 1 ? a : 0) + (v === 1 ? b : 0) + y0) * size;
      data[o + 2] = (z + (u === 2 ? a : 0) + (v === 2 ? b : 0)) * size;
      data[o + 3] = dir;
      const p = o * 2 + 8;
      bytes[p] = c[0]!;
      bytes[p + 1] = c[1]!;
      bytes[p + 2] = c[2]!;
      bytes[p + 3] = sunlit;
    }
    n++;
  };
  // the tops, joined along a row where they are alike
  for (let j = 0; j < d; j++)
    for (let i = 0; i < w;) {
      const k = i + j * w;
      const h = high[k]!;
      if (h < 0) {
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
    const faces = nx * gx + ny * gy > 0;
    /** How much of the sun gets to one. A step on a slope that lies aslant to it gets little: with all of
     * it a dark hill would be full of bright strokes. */
    const light = (k: number, z: number, h: number): number => {
      if (!faces) return 1;
      const i = k % w;
      const j = Math.floor(k / w);
      if (!sunny(i + 0.5 + nx * 0.55, j + 0.5 + ny * 0.55, Math.max(z, h - 1) + 0.5)) return 0;
      const sx = high[Math.max(0, i - 3) + j * w]! - high[Math.min(w - 1, i + 3) + j * w]!;
      const sy = high[i + Math.max(0, j - 3) * w]! - high[i + Math.min(d - 1, j + 3) * w]!;
      const steep = Math.hypot(sx, sy);
      if (steep < 2) return 1;
      return Math.round(4 * Math.max(0, Math.min(1, (1.35 * (sx * gx + sy * gy)) / steep))) / 4;
    };
    const [rows, most] = along ? [d, w] : [w, d];
    for (let v = 0; v < rows; v++)
      for (let u = 0; u < most;) {
        const i = along ? u : v;
        const j = along ? v : u;
        const k = i + j * w;
        const h = high[k]!;
        const edge = dir === 0 ? i + 1 >= w : dir === 1 ? i < 1 : dir === 2 ? j + 1 >= d : j < 1;
        const z = edge ? h : Math.max(0, high[k + next]!);
        if (h <= z) {
          u++;
          continue;
        }
        const lit = light(k, z, h);
        let long = 1;
        for (let o = k + run; u + long < most; long++, o += run) {
          if (high[o] !== h || of[o] !== of[k]) break;
          if (Math.max(0, high[o + next]!) !== z || light(o, z, h) !== lit) break;
        }
        const first = dir === 1 || dir === 2;
        const [a, b] = [i + (dir === 0 ? 1 : 0), j + (dir === 2 ? 1 : 0)];
        side(dir, a, b, z, first ? h - z : long, first ? long : h - z, of[k]!, lit);
        u += long;
      }
  };
  for (const dir of [0, 1, 2, 3] as const) step(dir);
  for (const { i, j, z, long, wide, up, m } of placed) {
    side(0, i + long, j, z, wide, up, m, 1);
    side(1, i, j, z, up, wide, m, 1);
    side(2, i, j + wide, z, up, long, m, 1);
    side(3, i, j, z, long, up, m, 1);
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
  return { corners: bytes.buffer.slice(0, n * 4 * CORNER), order, cake };
}

/** The corners of the two triangles a side is drawn as. */
const BOTH = [0, 1, 2, 0, 2, 3] as const;
