import type { Area } from './area';
import { bind, Program, texture } from './gl';
import { linear, materialOf } from './materials';
import { sides, type Mat4, type Vec3 } from './math';
import { HAZE, HEAD, LIGHTS, SHOWN } from './shaders';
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
  /** What stands on it: boxes, their corner and their size in its blocks, `z` from its ground up. */
  readonly boxes: readonly (readonly [
    x: number,
    y: number,
    z: number,
    long: number,
    wide: number,
    high: number,
    m: number,
  ])[];
}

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
/** How big those are, how thick a cloud is, and how high it is up. */
const CLOUD = { size: 110, thick: 60, high: 760 } as const;

const SKY = `
${HAZE}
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
${SKY}
bool cloud(vec2 c) {
  return texelFetch(u_things, ivec2(c) & ${CLOUDS - 1}, 0).r > 0.5;
}
void main() {
  vec3 way = normalize(v_way);
  // below where it meets the land one looks into a mirror, if there is anything to be seen at all:
  // clouds have no sides in there
  int sides = way.z < 0.0 ? 0 : 7;
  way.z = abs(way.z);
  vec3 c = heaven(way);
  float glow = max(dot(way, u_sun), 0.0);
  c += (1.0 - c) * vec3(1.0, 0.95, 0.8) * (pow(glow, 24.0) * 0.35 + pow(glow, 400.0));
  // clouds of blocks: along the way through the sheet they lie in, from one to the next
  if (way.z > 0.035) {
    float low = (${CLOUD.high.toFixed(1)} - u_eye.z) / way.z;
    float more = ${CLOUD.thick.toFixed(1)} / way.z;
    vec2 at = (u_eye.xy + vec2(u_time * 5.0, u_time * 2.0) + way.xy * low) / ${CLOUD.size.toFixed(1)};
    vec2 go = way.xy / ${CLOUD.size.toFixed(1)};
    vec2 cell = floor(at);
    vec2 to = vec2(go.x > 0.0 ? 1.0 : -1.0, go.y > 0.0 ? 1.0 : -1.0);
    vec2 each = 1.0 / max(abs(go), 1e-5);
    vec2 next = (cell + max(to, 0.0) - at) / (go + sign(go) * 1e-6);
    float hit = cloud(cell) ? 1.0 : 0.0;
    vec3 seen = vec3(0.80, 0.88, 0.96);
    for (int i = 0; i < sides && hit < 0.5; i++) {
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
  o_color = vec4(c, 1.0);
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
  gl_Position = u_vp * vec4(a_at.xyz, 1.0);
}`;
const LAND_FS = `${HEAD}
${SHOWN}
uniform float u_size;          // how big its blocks are
flat in vec3 v_lit;
flat in vec3 v_n;
in vec3 v_p;
in vec3 v_way;
out vec4 o_color;
${SKY}
void main() {
  // each block a little lighter or darker than the next, and a groove about it
  vec3 at = v_p / u_size;
  vec3 cell = floor(at - v_n * 0.5);
  float roll = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.547);
  vec3 f = abs(fract(at) - 0.5) + abs(v_n);
  vec3 px = max(fwidth(at), 1e-4);
  vec3 line = smoothstep(0.5 - max(vec3(0.05), px), vec3(0.5), f) * (1.0 - abs(v_n)) * min(vec3(1.0), 0.12 / px);
  vec3 c = v_lit * (0.86 + 0.28 * roll) * (1.0 - 0.3 * max(line.x, max(line.y, line.z)));
  o_color = vec4(hazed(shown(c, vec2(0.5)), length(v_way)), 1.0);
}`;

export class Afar {
  private readonly sky: Program;
  private readonly space: Program;
  private readonly land: Program;
  private readonly clouds: WebGLTexture;
  private readonly earth: WebGLTexture;
  /** Whether it is the black one now. */
  private black = false;
  private readonly empty: WebGLVertexArrayObject;
  private vao: WebGLVertexArrayObject | null = null;
  private buffers: WebGLBuffer[] = [];
  private cake: readonly Slice[] = [];
  private size = 16;
  haze = CLEAR;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: Readonly<Record<string, number>>,
  ) {
    this.sky = new Program(gl, 'sky', SKY_VS, SKY_FS, units);
    this.space = new Program(gl, 'space', SKY_VS, SPACE_FS, units);
    this.land = new Program(gl, 'land', LAND_VS, LAND_FS, units);
    this.empty = gl.createVertexArray();
    this.clouds = texture(gl, gl.NEAREST, gl.NEAREST, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, CLOUDS, CLOUDS, 0, gl.RED, gl.UNSIGNED_BYTE, cloudy());
    this.earth = texture(gl, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
    const { round, high } = GLOBE;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, round, high, 0, gl.RG, gl.UNSIGNED_BYTE, globe());
  }

  get done(): boolean {
    return this.sky.done && this.space.done && this.land.done;
  }

  /** Have the land there is from now on. */
  lay(b: Beyond, sun: Vec3): void {
    const { gl } = this;
    this.clear();
    const { corners, order, cake } = landOf(b, sun);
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
    gl.uniform2f(p.u('u_haze'), this.haze.from, 1 / this.haze.over);
    gl.uniform3fv(p.u('u_air'), this.haze.air ?? LOW);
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

  /** Draw the sky wherever nothing is yet. `ways`: to the right, up and ahead, as far as the edges
   * of the picture are. */
  heaven(eye: Vec3, ways: Float32Array, sun: Vec3, time: number, unit: number): void {
    const { gl } = this;
    const p = (this.black ? this.space : this.sky).use();
    gl.uniformMatrix3fv(p.u('u_ways'), false, ways);
    if (!this.black) gl.uniform3fv(p.u('u_eye'), eye);
    gl.uniform3fv(p.u('u_sun'), sun);
    gl.uniform1f(p.u('u_time'), time);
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
  readonly box: readonly [number, number, number, number, number, number];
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

/** All that is to be drawn of the land: its corners, and which of them belong together, slice after
 * slice. */
export function landOf(
  { inner, eyes, out, size, land, boxes }: Beyond,
  sun: Vec3,
): { corners: ArrayBuffer; order: Uint32Array; cake: Slice[] } {
  const [ax, ay] = [Math.round(inner.x0 / size), Math.round(inner.y0 / size)];
  const [bx, by] = [Math.round(inner.x1 / size), Math.round(inner.y1 / size)];
  const more = Math.round(out / size);
  const [w, d] = [bx - ax + more * 2, by - ay + more * 2];
  const [x0, y0] = [ax - more, ay - more];
  /** How high each of its columns is, -1 where there is none, and what of. */
  const high = new Int16Array(w * d).fill(-1);
  const of = new Uint8Array(w * d);
  for (let j = 0; j < d; j++)
    for (let i = 0; i < w; i++) {
      const [x, y] = [x0 + i, y0 + j];
      if (x >= ax && x < bx && y >= ay && y < by) continue;
      const [h, m] = land((x + 0.5) * size, (y + 0.5) * size);
      high[i + j * w] = h;
      of[i + j * w] = m;
    }
  // what stands on it is higher than it, for the shadows
  const tops = Float32Array.from(high);
  const placed = boxes.map(([x, y, z, long, wide, up, m]) => {
    const [i, j] = [Math.floor(x / size) - x0, Math.floor(y / size) - y0];
    const mid = high[Math.min(w - 1, i + (long >> 1)) + Math.min(d - 1, j + (wide >> 1)) * w]!;
    const top = mid + z + up;
    for (let b = j; b < j + wide; b++)
      for (let a = i; a < i + long; a++)
        if (a >= 0 && b >= 0 && a < w && b < d) tops[a + b * w] = Math.max(tops[a + b * w]!, top);
    return { i, j, z: mid + z, long, wide, up, m };
  });
  const far = Math.hypot(sun[0], sun[1]);
  const [gx, gy, gz] = [sun[0] / far, sun[1] / far, sun[2] / far];
  /** Whether the sun gets to a place. */
  const sunny = (x: number, y: number, z: number): number => {
    for (let t = 0.8; t < 24; t += 0.8) {
      const [i, j] = [Math.floor(x + gx * t), Math.floor(y + gy * t)];
      if (i < 0 || j < 0 || i >= w || j >= d) return 1;
      if (tops[i + j * w]! > z + gz * t + 0.05) return 0;
    }
    return 1;
  };

  let n = 0;
  let room = 1 << 14;
  let data = new DataView(new ArrayBuffer(room * 4 * CORNER));
  const colours = new Map<number, readonly number[]>();
  const side = (
    dir: number,
    at: readonly [number, number, number],
    long: number,
    up: number,
    m: number,
    lit: number,
  ): void => {
    // nobody ever sees the back of a hill, nor what is on top of what is higher than all eyes
    if (dir === 0 && at[0] >= bx - x0) return;
    if (dir === 1 && at[0] <= ax - x0) return;
    if (dir === 2 && at[1] >= by - y0) return;
    if (dir === 3 && at[1] <= ay - y0) return;
    if (dir === 4 && at[2] * size >= eyes) return;
    if (n === room) {
      room *= 2;
      const bigger = new DataView(new ArrayBuffer(room * 4 * CORNER));
      new Uint8Array(bigger.buffer).set(new Uint8Array(data.buffer));
      data = bigger;
    }
    let c = colours.get(m);
    if (!c)
      colours.set(m, (c = linear(materialOf(m).color).map((v) => Math.round(Math.sqrt(v) * 255))));
    const { u, v } = SIDES[dir]!;
    for (let k = 0; k < 4; k++) {
      const p = [...at] as [number, number, number];
      if (k === 1 || k === 2) p[u] += long;
      if (k >= 2) p[v] += up;
      const o = (n * 4 + k) * CORNER;
      data.setInt16(o, (p[0] + x0) * size, true);
      data.setInt16(o + 2, (p[1] + y0) * size, true);
      data.setInt16(o + 4, p[2] * size, true);
      data.setInt16(o + 6, dir, true);
      for (let i = 0; i < 3; i++) data.setUint8(o + 8 + i, c[i]!);
      data.setUint8(o + 11, Math.round(lit * 255));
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
      side(4, [i, j, h], long, 1, m, lit);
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
      const [i, j] = [k % w, Math.floor(k / w)];
      if (!sunny(i + 0.5 + nx * 0.55, j + 0.5 + ny * 0.55, Math.max(z, h - 1) + 0.5)) return 0;
      const [a, b] = [Math.max(0, i - 3), Math.min(w - 1, i + 3)];
      const [c, e] = [Math.max(0, j - 3), Math.min(d - 1, j + 3)];
      const [sx, sy] = [high[a + j * w]! - high[b + j * w]!, high[i + c * w]! - high[i + e * w]!];
      const steep = Math.hypot(sx, sy);
      if (steep < 2) return 1;
      return Math.round(4 * Math.max(0, Math.min(1, (1.35 * (sx * gx + sy * gy)) / steep))) / 4;
    };
    for (let v = 0; v < (along ? d : w); v++)
      for (let u = 0; u < (along ? w : d);) {
        const [i, j] = along ? [u, v] : [v, u];
        const k = i + j * w;
        const edge = dir === 0 ? i + 1 >= w : dir === 1 ? i < 1 : dir === 2 ? j + 1 >= d : j < 1;
        const h = high[k]!;
        const z = edge ? h : Math.max(0, high[k + next]!);
        if (h <= z) {
          u++;
          continue;
        }
        const lit = light(k, z, h);
        let long = 1;
        while (
          u + long < (along ? w : d) &&
          high[k + run * long] === h &&
          Math.max(0, high[k + run * long + next]!) === z &&
          of[k + run * long] === of[k] &&
          light(k + run * long, z, h) === lit
        )
          long++;
        const at: [number, number, number] = [i + (dir === 0 ? 1 : 0), j + (dir === 2 ? 1 : 0), z];
        const first = dir === 1 || dir === 2;
        side(dir, at, first ? h - z : long, first ? long : h - z, of[k]!, lit);
        u += long;
      }
  };
  for (const dir of [0, 1, 2, 3] as const) step(dir);
  for (const { i, j, z, long, wide, up, m } of placed) {
    side(0, [i + long, j, z], wide, up, m, 1);
    side(1, [i, j, z], up, wide, m, 1);
    side(2, [i, j + wide, z], up, long, m, 1);
    side(3, [i, j, z], long, up, m, 1);
    side(4, [i, j, z + up], long, wide, m, sunny(i + long / 2, j + wide / 2, z + up));
  }
  // slice by slice, by where the middle of each side lies as seen from the middle of the world
  const [mx, my] = [((inner.x0 + inner.x1) / 2) | 0, ((inner.y0 + inner.y1) / 2) | 0];
  const slices = Array.from({ length: CAKE }, () => ({
    all: [] as number[],
    box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] as [
      number,
      number,
      number,
      number,
      number,
      number,
    ],
  }));
  for (let i = 0; i < n; i++) {
    const at = (k: number, c: number): number => data.getInt16((i * 4 + k) * CORNER + c * 2, true);
    const a = Math.atan2(at(0, 1) + at(2, 1) - my * 2, at(0, 0) + at(2, 0) - mx * 2);
    const { all, box } = slices[Math.floor((a / Math.PI + 1) * (CAKE / 2)) % CAKE]!;
    all.push(i);
    for (const k of [0, 2])
      for (const c of [0, 1, 2]) {
        box[c] = Math.min(box[c]!, at(k, c));
        box[c + 3] = Math.max(box[c + 3]!, at(k, c));
      }
  }
  const order = new Uint32Array(n * 6);
  const cake: Slice[] = [];
  let o = 0;
  for (const { all, box } of slices) {
    if (all.length) cake.push({ from: o, n: all.length * 6, box });
    for (const i of all) for (const k of [0, 1, 2, 0, 2, 3]) order[o++] = i * 4 + k;
  }
  return { corners: data.buffer.slice(0, n * 4 * CORNER), order, cake };
}
