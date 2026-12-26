import { ROUGHLY } from './digits';
import { EDGED } from './edges';
import { corners, Program, shows } from './gl';
import { NEARER, type Tufts } from './kept';
import { linear, materialOf } from './materials';
import type { Vec3 } from './math';
import { RIMS, SQUARE } from './painter';
import { CLOUDED, HAZE, HEAD, LIGHTS, LIVING, SHADE, SHOWN } from './shaders';
import { Trodden, TRODDEN } from './trodden';

/** So many blades to a side of a square of the ground, one to each cell of it. */
const SIDE = 20;
/** A square is told of in quarters, so many blades to a side: more of what is not in the picture, or where
 * nothing grows, is left out before the chip hears of it. */
const PART = SIDE / 2;
const WIDE = SQUARE / 2;
/** How far off there are any, whoever looks from near by, and more of the way for who does from afar. */
const REACH = { least: 420, more: 0.55 } as const;
/** And tufts so many times as far: there are few of them, and one would see where they end. */
const FURTHER = 1.6;
/** They are drawn those far off first: for so many ways to look there is an order of its own. */
const WAYS = 8;
/** The further off a quarter is, the fewer of its blades are there: how many of them all each list has. */
const SHARES = [1, 0.72, 0.44, 0.2] as const;
const LISTS = SHARES.length;
/** They are put in order by how far off they are, in so many steps. */
const STEPS = 256;
/** The most waves of air that go through it at once, and how fast they go. */
export const BLOWN = 4;
const SPEED = 620;
/** A picture so many points high has all of them, a coarser one fewer. */
const FINE = 760;
/** Where it grows in tufts, one is so many of them by as many, and so many of those go to a side of a
 * square; and these are the numbers that say where there are more of them. */
const TUFT = 5;
const TUFTS = SIDE / TUFT;
const GROUPS = [0.013, 0.008, -0.006, 0.011] as const;
/** What is told of each quarter, or tuft: which square it is in, two numbers; which of its quarters it is, or
 * of its tufts; and which pictures of the ground are that square's own (`PAGES` for the fine one). */
const EACH = 4;
const PAGES = 9;
/** More squares than any world has from its south to its north. */
const SPREAD = 4096;
/** When each blade of a quarter goes, the first of them near by, the last far off: two next to each
 * other never do at once. */
const RANK = [0.7548777, 0.5698403] as const;
/** A blade reaches no further than that from its foot, whichever way it leans. */
const LEANS = 12;

/** A blade is two halves of a rectangle: which of its four corners each has. */
const CORNERS = [0, 1, 2, 0, 2, 3] as const;

/** From the middle of a quarter to its corners, and of a square. */
const HALF = WIDE * 0.71;
const ALL = SQUARE * 0.71;
/** How many of the blades there are left so far off, the whole reach being 1. */
const left = (far: number): number => {
  const t = Math.min(1, Math.max(0, far * 2 - 1));
  return (1 - t * t * (3 - 2 * t)) * 1.25;
};

/** Which tufts of a square there are, for so many of them in all: the chip throws the same dice. */
export function tuftsOf(x: number, y: number, many: number): number[] {
  const all: number[] = [];
  for (let k = 0; k < TUFTS * TUFTS; k++) {
    const [i, j] = [k % TUFTS, Math.floor(k / TUFTS)];
    const u = (x / SQUARE) * TUFTS + i;
    const v = (y / SQUARE) * TUFTS + j;
    let n = (Math.imul(u, 6151) + Math.imul(v, 98317) + 7) >>> 0;
    n = (Math.imul(n, 747796405) + 2891336453) >>> 0;
    let w = Math.imul((n >>> ((n >>> 28) + 4)) ^ n, 277803737) >>> 0;
    w = ((w >>> 22) ^ w) >>> 0;
    const size = SQUARE / TUFTS;
    const at = (o: number, roll: number): number => o + (0.2 + (0.6 * roll) / 255) * size;
    const [p, q] = [at(x + i * size, w & 255), at(y + j * size, (w >>> 8) & 255)];
    const [a, b, c, d] = GROUPS;
    const group = 0.5 + 0.5 * Math.sin(p * a + q * b + 2 * Math.sin(p * c + q * d));
    if (((w >>> 16) & 255) / 255 <= many * group * group) all.push(k);
  }
  return all;
}

/** The same list, with twice the room. */
function wider<T extends Int16Array | Uint8Array>(l: T, of: new (n: number) => T): T {
  const more = new of(l.length * 2);
  more.set(l);
  return more;
}

/**
 * Grass that stands: blades about the place the picture is about, no more of them than one can tell
 * apart, each in the colour of the ground at its foot as that was painted, light and shade and all. So
 * there is some wherever the ground is green, and none on a path, a line or in a burnt hole. The chip
 * works out by itself where each stands; it is told only which squares of the ground there are, what
 * is pressed down (`trodden`) and the waves of air that go through it. For show only.
 *
 * On ground that is not green there may be `Tufts`: here and there one, in a colour of its own.
 *
 * They leave no depth behind: what is laid over the ground after them, tracks, rings and shade, lies
 * over them as well, and nothing loose is ever hidden in them.
 */
export class Blades {
  readonly trodden = new Trodden();
  /** Waves of air, for this frame: where each began, how long ago, how hard it is there. The second
   * list says how far each goes. */
  readonly blown = new Float32Array(BLOWN * 4);
  readonly far = new Float32Array(BLOWN);
  blows = 0;
  /** Where there are none in this picture, as something lies there: its middle, the way it goes, and
   * half of how long and how wide it is. */
  private readonly under = new Float32Array(8);
  /** From how far off the eye there are none, in the picture there is to be; where that is, what shuts the
   * picture in, and how near to each side of it a quarter is when some of it may be in there. */
  private reach = 0;
  private eye: Vec3 = [0, 0, 0];
  private planes: Float64Array = new Float64Array(0);
  private readonly near = new Float64Array(8);
  private readonly p: Program;
  private vao: WebGLVertexArrayObject | null = null;
  private list: WebGLBuffer | null = null;
  /** What is told of the quarters, or tufts, there are to be; how far off each is, in steps; and all of
   * that once more, those furthest off first. */
  private parts = new Int16Array(EACH * 512);
  private steps = new Uint8Array(512);
  private told = new Int16Array(EACH * 512);
  private n = 0;
  /** How many there are of each step. */
  private readonly counts = new Int32Array(STEPS);
  /** How many go by each of the lists; and how many of all the blades there can be there are, 0 to 1. */
  private readonly goes = new Int32Array(LISTS + 1);
  private share = 1;
  /** Which tufts each square has, those of them that were asked for, by where it is (`many` is one
   * number for all of a world); and what those of that world are, and the colours of that. */
  private readonly tufts = new Map<number, readonly number[]>();
  private known: Tufts | null = null;
  private sown = false;
  private of = new Float32Array(0);
  /** Where in the order of the corners each list begins, and how many blades it has. */
  private readonly lists: { from: number; n: number }[] = [];

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: Readonly<Record<string, number>>,
  ) {
    this.p = new Program(gl, 'blades', BLADES_VS, BLADES_FS, units);
  }

  /** Whether what draws them is ready. */
  get done(): boolean {
    return this.p.done;
  }

  /** Begin a picture: where its eye is, what shuts it in, and how far away it is from what it is about.
   * `tufts`: what grows on this world's ground, where that is not green. */
  begin(eye: Vec3, planes: Float64Array, away: number, tufts?: Tufts): void {
    this.sown = tufts !== undefined;
    if (tufts && this.known !== tufts) {
      this.known = tufts;
      this.tufts.clear();
      this.of = Float32Array.from(
        [...tufts.on, ...tufts.of].flatMap((m) => linear(materialOf(m).color)),
      );
    }
    this.reach = (REACH.least + away * REACH.more) * (tufts ? FURTHER : 1);
    this.eye = eye;
    this.planes = planes;
    for (let p = 0; p < planes.length; p += 4)
      this.near[p >> 2] =
        planes[p + 3]! + (Math.abs(planes[p]!) + Math.abs(planes[p + 1]!)) * (WIDE / 2) + LEANS;
    this.none();
  }

  private none(): void {
    this.n = 0;
    this.counts.fill(0);
    this.goes.fill(0);
  }

  /** There is a square of the ground, painted on that page (`NEARER`: and on a fine one). `grows`: in which
   * of its quarters anything does. */
  square(a: number, b: number, page: number, grows: number): void {
    const { reach, eye, sown } = this;
    const own = (page % NEARER) | (Math.floor(page / NEARER) << PAGES);
    const x = a * SQUARE;
    const y = b * SQUARE;
    if (sown) {
      const far = Math.hypot(x + WIDE - eye[0], y + WIDE - eye[1], eye[2]);
      if (far >= reach + ALL) return;
      const l = this.on(x, y);
      for (let k = 0; k < l.length; k++) this.put(a, b, l[k]!, own, far / (reach + ALL));
      return;
    }
    const { planes, near } = this;
    for (let k = 0; k < 4; k++) {
      if (!(grows & (1 << k))) continue;
      const u = x + ((k & 1) + 0.5) * WIDE;
      const v = y + ((k >> 1) + 0.5) * WIDE;
      let p = 0;
      while (p < planes.length && planes[p]! * u + planes[p + 1]! * v + near[p >> 2]! >= 0) p += 4;
      if (p < planes.length) continue;
      const far = Math.hypot(u - eye[0], v - eye[1], eye[2]);
      if (far < reach + HALF) this.put(a, b, k, own, far / (reach + HALF));
    }
  }

  /** One of its quarters, or tufts, `far` off: 1 is where there are none any more. */
  private put(a: number, b: number, which: number, own: number, far: number): void {
    const i = this.n++;
    if (i === this.steps.length) {
      this.parts = wider(this.parts, Int16Array);
      this.steps = wider(this.steps, Uint8Array);
      this.told = new Int16Array(this.parts.length);
    }
    const { parts } = this;
    const o = i * EACH;
    parts[o] = a;
    parts[o + 1] = b;
    parts[o + 2] = which;
    parts[o + 3] = own;
    const step = (far * STEPS) | 0;
    this.steps[i] = step;
    this.counts[step]!++;
  }

  /** None are to grow through what lies there, `a` being the way it goes. */
  covers(x: number, y: number, a: number, long: number, wide: number): void {
    this.under.set([x, y, Math.cos(a), Math.sin(a), long / 2, wide / 2]);
  }

  /** Tell the chip where there are to be any, and what lies flat: before anything of the picture is drawn.
   * `high`: how many points high that is. */
  send(high: number, now: number, all: boolean): void {
    const { gl, units, n, parts, steps, counts, goes, told, reach } = this;
    if (!n) return;
    this.trodden.send(gl, units['u_trodden']!, now, all);
    this.share = Math.min(1, Math.max(0.35, high / FINE));
    // those far off first, and of those there are fewer blades: where those of each step begin
    let at = 0;
    for (let s = STEPS - 1; s >= 0; s--) {
      const many = counts[s]!;
      counts[s] = at;
      if (!many) continue;
      at += many;
      goes[this.sown ? LISTS : this.shorter((s / STEPS) * (reach + HALF) - HALF)]! += many;
    }
    for (let i = 0; i < n; i++) {
      const to = counts[steps[i]!]!++ * EACH;
      const o = i * EACH;
      told[to] = parts[o]!;
      told[to + 1] = parts[o + 1]!;
      told[to + 2] = parts[o + 2]!;
      told[to + 3] = parts[o + 3]!;
    }
    this.vao ??= this.lay();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.list);
    gl.bufferData(gl.ARRAY_BUFFER, told, gl.STREAM_DRAW, 0, n * EACH);
  }

  /** By which list those go whose nearest blade is so far off: the shortest that has all there are of them. */
  private shorter(far: number): number {
    const stays = this.share * left(Math.max(0, far) / this.reach);
    let l = LISTS - 1;
    while (l > 0 && SHARES[l]! < stays) l--;
    return l;
  }

  /** Draw them all, no depth being written. `ahead`: which way the eye looks; `point`: how broad a point of the screen is one
   * block off. */
  draw(lit: (p: Program) => void, ahead: Vec3, point: number): void {
    const { gl, goes, n, vao } = this;
    if (!n || !vao) return;
    shows(gl, this.units['u_trodden']!, this.trodden.tex!);
    const p = this.p.use();
    lit(p);
    const flat = Math.hypot(ahead[0], ahead[1]) || 1;
    const [x, y] = [ahead[0] / flat, ahead[1] / flat];
    p.four('u_blades', y, -x, point, this.reach);
    p.one('u_many', this.share);
    p.one('u_tufts', this.sown ? this.known!.many : 0);
    if (this.sown) gl.uniform3fv(p.u('u_of'), this.of);
    gl.uniform4fv(p.u('u_under'), this.under);
    p.many('u_blows', this.blows);
    if (this.blows) {
      gl.uniform4fv(p.u('u_blown'), this.blown);
      gl.uniform1fv(p.u('u_far'), this.far);
    }
    corners(gl, vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.list);
    const way = Math.round((Math.atan2(y, x) * WAYS) / (2 * Math.PI) + WAYS) % WAYS;
    let first = 0;
    for (let list = LISTS; list >= 0; list--) {
      const many = goes[list]!;
      if (!many) continue;
      const { from, n: blades } = this.lists[way * (LISTS + 1) + list]!;
      gl.vertexAttribIPointer(0, EACH, gl.SHORT, EACH * 2, first * EACH * 2);
      gl.drawElementsInstanced(gl.TRIANGLES, blades * 6, gl.UNSIGNED_SHORT, from * 12, many);
      first += many;
    }
  }

  /** Which tufts a square has: asked for each of them in every picture, so by a number. */
  private on(x: number, y: number): readonly number[] {
    const key = (x / SQUARE) * SPREAD + y / SQUARE;
    let l = this.tufts.get(key);
    if (!l) this.tufts.set(key, (l = tuftsOf(x, y, this.known!.many)));
    return l;
  }

  /** What there is to a quarter: four corners a blade. For every way to look there is a list of all of
   * them, one of fewer and so on, and one of those of a tuft. */
  private lay(): WebGLVertexArrayObject {
    const { gl, lists } = this;
    const vao = gl.createVertexArray();
    this.list = gl.createBuffer();
    corners(gl, vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribDivisor(0, 1);
    // (there is room for all of them in every list)
    const index = new Uint16Array(WAYS * (LISTS * PART * PART + TUFT * TUFT) * 6);
    let from = 0;
    for (let way = 0; way < WAYS; way++) {
      const a = (way * 2 * Math.PI) / WAYS;
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      const put = (side: number, stays: (x: number, y: number) => boolean): void => {
        const off = new Float64Array(side * side);
        const cells: number[] = [];
        for (let i = 0; i < side * side; i++) {
          const [x, y] = [i % side, Math.floor(i / side)];
          off[i] = x * dx + y * dy;
          if (stays(x, y)) cells.push(i);
        }
        cells.sort((i, j) => off[j]! - off[i]!);
        for (let n = 0; n < cells.length; n++)
          for (let k = 0; k < 6; k++) index[(from + n) * 6 + k] = cells[n]! * 4 + CORNERS[k]!;
        lists.push({ from, n: cells.length });
        from += cells.length;
      };
      // (a little more than those: the chip works out by itself which of them there are)
      for (const share of SHARES)
        put(PART, (x, y) => (x * RANK[0] + y * RANK[1]) % 1 < share + 0.01);
      put(TUFT, () => true);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index.subarray(0, from * 6), gl.STATIC_DRAW);
    return vao;
  }

  /** Forget what was told of this picture. */
  end(): void {
    this.none();
    this.blows = 0;
    this.under.fill(0);
  }
}

const BLADES_VS = `${HEAD}
${LIGHTS}
layout(location=0) in ivec4 a_part;    // its square; which of its quarters this is, or of its tufts; its pictures
uniform vec4 u_blades;         // which way is across the picture; how broad a point is one off; how far off there are any
uniform float u_many;          // how many of them there are
uniform vec4 u_under[2];       // what lies there: its middle and the way it goes, half its length and width
uniform int u_blows;
uniform vec4 u_blown[${BLOWN}];
uniform float u_far[${BLOWN}];
uniform float u_tufts;         // how many tufts there are; none: it is grass
uniform vec3 u_of[4];          // the colours of the ground they stand on, and their own
uniform sampler2DArray u_paint;
uniform sampler2DArray u_near;
uniform sampler2D u_trodden;
${SHADE}
${HAZE}
${LIVING}
${CLOUDED}
${SHOWN}
flat out mediump vec3 v_color;
out mediump vec3 v_tone;
out mediump vec2 v_on;         // where on it: from its one side to the other, and up it
// some of what is random about a blade, 0 to 1 each
vec4 dice(inout uint n) {
  n = n * 747796405u + 2891336453u;
  uint w = ((n >> ((n >> 28u) + 4u)) ^ n) * 277803737u;
  w = (w >> 22u) ^ w;
  return vec4(uvec4(w, w >> 8, w >> 16, w >> 24) & 255u) / 255.0;
}
// the ground at a place of the square, a little blurred, out of its fine picture if it has one
vec4 painted(vec2 l) {
  vec2 at = (l + ${RIMS.paint.toFixed(1)}) / ${(SQUARE + RIMS.paint * 2).toFixed(1)};
  int near = (a_part.w & 0xffff) >> ${PAGES};
  return near > 0 ? textureLod(u_near, vec3(at, near - 1), 2.0) : textureLod(u_paint, vec3(at, a_part.w), 1.0);
}
// how something level looks out in the sun, as the ground is painted (painter.ts)
vec3 sunny(vec3 c) { return shown((c + 0.022) * SUN * u_sun.z + (c + 0.035) * SKY); }
// how unlike two colours are, whatever light there is on them
float unlike(vec3 a, vec3 b) { return distance(a / dot(a, vec3(1.0)), b / dot(b, vec3(1.0))); }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  v_color = vec3(0.0);
  v_tone = vec3(1.0);
  v_on = vec2(0.0);
  int cell = gl_VertexID >> 2, corner = gl_VertexID & 3, which = a_part.z;
  bool tufts = u_tufts > 0.0;
  ivec2 q = tufts ? ivec2(which % ${TUFTS}, which / ${TUFTS}) * ${TUFT} + ivec2(cell % ${TUFT}, cell / ${TUFT})
    : ivec2(which & 1, which >> 1) * ${PART} + ivec2(cell % ${PART}, cell / ${PART});
  ivec2 own = a_part.xy * ${SIDE} + q;
  uint seed = uint(own.x * 7919 + own.y * 104729);
  vec4 roll = dice(seed), more = dice(seed), whose = vec4(0.0);
  vec2 l = (vec2(q) + roll.xy) * ${(SQUARE / SIDE).toFixed(3)}, core = vec2(0.0), heart = l;
  if (tufts) {
    // each of its place and size, and more of them here than there
    ivec2 one = a_part.xy * ${TUFTS} + q / ${TUFT};
    uint its = uint(one.x * 6151 + one.y * 98317) + 7u;
    whose = dice(its);
    heart = (vec2(q / ${TUFT}) + 0.2 + 0.6 * whose.xy) * ${((SQUARE / SIDE) * TUFT).toFixed(3)};
    core = vec2(q % ${TUFT}) - ${((TUFT - 1) / 2).toFixed(1)} + roll.xy - 0.5;
    l = heart + core * (0.7 + 0.7 * whose.w);
  }
  vec2 foot = vec2(a_part.xy * ${SQUARE}) + l, by = foot - u_under[0].xy;
  if (all(lessThan(abs(vec2(dot(by, u_under[0].zw), dot(by, vec2(-u_under[0].w, u_under[0].z)))), u_under[1].xy))) return;
  float far = distance(vec3(foot, 0.0), u_eye);
  // of those beside the picture nothing more is worked out: it is a quarter that is in it, and not all of that
  vec4 on_ = u_vp * vec4(foot, 0.0, 1.0);
  float room = on_.w + 24.0 + 24.0 * max(length(vec3(u_facts[0].x, u_facts[1].x, u_facts[2].x)), length(vec3(u_facts[0].y, u_facts[1].y, u_facts[2].y)));
  if (max(abs(on_.x), abs(on_.y)) > room) return;
  float stays = (1.0 - smoothstep(0.5, 1.0, far / u_blades.w)) * 1.25 * (tufts ? 1.0 : u_many)
    - fract(dot(vec2(q % ${PART}), vec2(${RANK[0]}, ${RANK[1]})));
  if (stays <= 0.0) return;
  vec4 t = painted(l);
  float green = clamp((t.g - max(t.r, t.b * 1.25)) * 6.0, 0.0, 1.0);
  // it stands higher in tufts, and is shorter right before the eye
  float tuft = sin(dot(foot, vec2(0.21, 0.13)) + 2.0 * sin(dot(foot, vec2(-0.09, 0.17))));
  float high = mix(3.2, 6.8, roll.z * roll.z) * (1.0 + 0.35 * tuft) * mix(0.66, 1.0, smoothstep(110.0, 280.0, far))
    * smoothstep(0.3, 0.6, green) * smoothstep(0.0, 0.3, stays);
  vec3 on = tufts ? sunny(u_of[0]) : vec3(1.0);
  if (tufts) {
    vec3 other = sunny(u_of[1]), in_ = painted(heart).rgb + 0.001;
    float off = max(min(unlike(t.rgb + 0.001, on), unlike(t.rgb + 0.001, other)), min(unlike(in_, on), unlike(in_, other)));
    high = mix(6.0, 11.5, whose.w) * (1.2 - 0.17 * length(core)) * mix(0.75, 1.15, roll.z)
      * (1.0 - smoothstep(0.012, 0.017, off)) * smoothstep(0.0, 0.3, stays);
  }
  if (high < 0.6) return;
  // what is pressed down, and the way out of that
  vec2 at = foot / ${TRODDEN.toFixed(1)};
  const vec2 e = vec2(1.0 / 256.0, 0.0);
  float flat_ = textureLod(u_trodden, at, 0.0).r;
  vec2 out_ = vec2(textureLod(u_trodden, at - e, 0.0).r - textureLod(u_trodden, at + e, 0.0).r,
    textureLod(u_trodden, at - e.yx, 0.0).r - textureLod(u_trodden, at + e.yx, 0.0).r);
  // the wind, as it goes over the ground (living), and what a blast sends through it
  float bent = sin(dot(foot, vec2(0.0125, 0.018)) + 1.6 * sin(dot(foot, vec2(-0.0091, 0.0067))) - u_living.x * 1.25);
  vec2 lean = vec2(0.57, 0.82) * (0.1 + 0.5 * smoothstep(-0.2, 1.0, bent))
    + (vec2(roll.w, more.y) - 0.5) * 0.7 + 0.08 * sin(u_living.x * 5.0 + roll.x * 40.0) + out_ * 1.6 + core * 0.24;
  for (int i = 0; i < u_blows; i++) {
    vec2 d = foot - u_blown[i].xy;
    float off = length(d) + 0.01, since = u_blown[i].z - off / ${SPEED.toFixed(1)}, near = 1.0 - off / u_far[i];
    if (since > 0.0 && near > 0.0) lean += d / off * (2.6 * u_blown[i].w * near * exp(-2.6 * since) * sin(since * (8.0 + 3.0 * more.z)));
  }
  float up = corner >= 2 ? 1.0 : 0.0;
  float stands = high * (1.0 - 0.8 * flat_);
  // the further over, the lower
  lean *= stands / sqrt(1.0 + 0.6 * dot(lean, lean));
  float tip = stands / sqrt(1.0 + 0.6 * dot(lean, lean) / (stands * stands + 0.01));
  float wide = max(1.25, far * u_blades.z * 1.5);
  v_on = vec2(corner == 1 || corner == 2 ? 1.0 : 0.0, up);
  float side = (v_on.x - 0.5) * wide * (1.0 - 0.3 * up);
  vec3 p = vec3(foot + lean * up + u_blades.xy * side, tip * up);
  vec3 falls = moving(throws(vec3(foot, 1.5) + u_sun * 0.4));
  float sun = thins(falls.xy, textureLod(u_shadow, falls, 0.0));
  vec3 color = living(t.rgb * mix(t.a * u_dusk, vec3(1.0), sun), foot, vec3(foot, 0.0) - u_eye, 9.0);
  if (tufts) {
    // some green, some dry, in the light there is on the ground; far off they go over into that
    vec3 own = sunny(u_of[fract(whose.x * 7.0 + 0.22 * more.z) < 0.5 ? 2 : 3]) * (dot(color, vec3(1.0)) / dot(on, vec3(1.0)));
    color = mix(own, color, smoothstep(0.65, 1.0, far / u_blades.w));
  }
  v_color = hazed(color * clouded(foot), far) * (0.95 + 0.12 * more.w);
  // darker at the foot, where little light gets to, and paler at the tip: not what lies flat
  vec3 tone = mix(vec3(tufts ? 0.62 : 0.83), vec3(1.18, 1.15, 1.04), up);
  v_tone = mix(vec3(1.0), tone, smoothstep(0.5, 3.5, stands));
  gl_Position = u_vp * vec4(p, 1.0);
}`;
const BLADES_FS = `${HEAD}
${EDGED}
flat in mediump vec3 v_color;
in mediump vec3 v_tone;
in mediump vec2 v_on;
out vec4 o_color;
${ROUGHLY}
void main() {
  // (it ends to both sides and at its tip; its foot goes over into the ground)
  float edge = u_tells ? edged(0x45u, clamp(v_on, 0.0, 1.0), dFdx(v_on), dFdy(v_on)) : 0.0;
  o_color = vec4(v_color * v_tone, says(0.0, edge, gl_FragCoord.xy));
}`;
