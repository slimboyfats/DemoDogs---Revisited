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
/** How far off there are any, whoever looks from near by, and more of the way for who does from afar. */
const REACH = { least: 420, more: 0.55 } as const;
/** And tufts so many times as far: there are few of them, and one would see where they end. */
const FURTHER = 1.6;
/** They are drawn those far off first: for so many ways to look there is an order of its own. */
const WAYS = 8;
/** The further off a square is, the fewer of its blades are there: each list has half as many as the
 * one before. */
const LISTS = 4;
/** The most waves of air that go through it at once, and how fast they go. */
export const BLOWN = 4;
const SPEED = 620;
/** A picture so many points high has all of them, a coarser one fewer. */
const FINE = 760;
/** Where it grows in tufts, one is so many of them by as many, and so many of those go to a side of a
 * square; and these are the numbers that say where there are more of them. */
const TUFT = 5;
/** More squares than there ever are. */
const ROOMY = 1 << 14;
const TUFTS = SIDE / TUFT;
const GROUPS = [0.013, 0.008, -0.006, 0.011] as const;
/** What is told of each square, or tuft: its corner, which picture of the ground is its own, and which
 * of its tufts it is. */
const EACH = 4;
/** Where it does not grow in tufts a square is told of once. */
const ONE: readonly number[] = [0];
/** More squares than any world has from its south to its north. */
const SPREAD = 4096;
/** When each blade of a square goes, the first of them near by, the last far off: two next to each
 * other never do at once. */
const RANK = [0.7548777, 0.5698403] as const;

/** From the middle of a square to its corners. */
const HALF = SQUARE * 0.71;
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
  /** From how far off the eye there are none, in the picture there is to be. */
  private reach = 0;
  private readonly p: Program;
  private vao: WebGLVertexArrayObject | null = null;
  private list: WebGLBuffer | null = null;
  /** The squares of ground there are to be some on, four numbers each: its corner, its picture, how far
   * off it is; and what is told of them, those furthest off first. */
  private squares = new Float64Array(EACH * 64);
  private many = 0;
  private order = new Float64Array(64);
  private told = new Float32Array(EACH * 256);
  /** How many squares, or tufts, go by each of the lists, and how many that is; and how many of all the
   * blades there can be there are, 0 to 1. */
  private readonly goes = new Int32Array(LISTS + 1);
  private n = 0;
  private share = 1;
  /** Which tufts each square has, those of them that were asked for, by where it is (`many` is one
   * number for all of a world); and what those of that world are, and the colours of that. */
  private readonly tufts = new Map<number, readonly number[]>();
  private known: Tufts | null = null;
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

  /** Begin a picture whose eye is so far away from what it is about. */
  begin(away: number, tufts = false): void {
    this.reach = (REACH.least + away * REACH.more) * (tufts ? FURTHER : 1);
    this.many = 0;
  }

  /** There is a square of the ground, `far` off, painted on that page (`NEARER`: and on a fine one). */
  square(x: number, y: number, page: number, far: number): void {
    if (far >= this.reach + HALF) return;
    const o = this.many++ * EACH;
    if (o === this.squares.length) {
      const more = new Float64Array(o * 2);
      more.set(this.squares);
      this.squares = more;
    }
    const { squares } = this;
    squares[o] = x;
    squares[o + 1] = y;
    squares[o + 2] = page;
    squares[o + 3] = far;
  }

  /** None are to grow through what lies there, `a` being the way it goes. */
  covers(x: number, y: number, a: number, long: number, wide: number): void {
    this.under.set([x, y, Math.cos(a), Math.sin(a), long / 2, wide / 2]);
  }

  /** Tell the chip where there are to be any, and what lies flat: before anything of the picture is drawn.
   * `high`: how many points high that is. */
  send(high: number, now: number, all: boolean, tufts?: Tufts): void {
    const { gl, squares, units, many: count } = this;
    this.n = 0;
    if (!count) return;
    this.trodden.send(gl, units['u_trodden']!, now, all);
    const many = (this.share = Math.min(1, Math.max(0.35, high / FINE)));
    if (tufts && this.known !== tufts) {
      this.known = tufts;
      this.tufts.clear();
      const all = [...tufts.on, ...tufts.of];
      this.of = Float32Array.from(all.flatMap((m) => linear(materialOf(m).color)));
    }
    // those far off first, and of those there are fewer blades: how many squares go by each list
    if (this.order.length < count) this.order = new Float64Array(count * 2);
    const order = this.order.subarray(0, count);
    // how near and which, as one number
    for (let i = 0; i < count; i++) order[i] = i - Math.round(squares[i * EACH + 3]! * 64) * ROOMY;
    order.sort();
    const { goes } = this;
    goes.fill(0);
    // room for all there can be of them
    const most = count * (tufts ? TUFTS * TUFTS : 1) * EACH;
    if (this.told.length < most) this.told = new Float32Array(most * 2);
    const { told } = this;
    let n = 0;
    for (let i = 0; i < count; i++) {
      const o = (((order[i]! % ROOMY) + ROOMY) % ROOMY) * EACH;
      const x = squares[o]!;
      const y = squares[o + 1]!;
      const page = squares[o + 2]!;
      let l = ONE;
      if (tufts) l = this.on(x, y, tufts.many);
      else {
        const stays = many * left(Math.max(0, squares[o + 3]! - HALF) / this.reach);
        if (stays <= 0) continue;
        goes[Math.min(LISTS - 1, Math.max(0, 31 - Math.clz32(1 / stays)))]!++;
      }
      for (let k = 0; k < l.length; k++, n += EACH) {
        told[n] = x;
        told[n + 1] = y;
        told[n + 2] = page;
        told[n + 3] = l[k]!;
      }
    }
    this.n = n / EACH;
    if (!n) return;
    if (tufts) goes[LISTS] = this.n;
    this.vao ??= this.lay();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.list);
    gl.bufferData(gl.ARRAY_BUFFER, this.told, gl.STREAM_DRAW, 0, n);
  }

  /** Draw them all. `ahead`: which way the eye looks; `point`: how broad a point of the screen is one
   * block off. */
  draw(lit: (p: Program) => void, ahead: Vec3, point: number, tufts?: Tufts): void {
    const { gl, goes, n, vao } = this;
    if (!n || !vao) return;
    shows(gl, this.units['u_trodden']!, this.trodden.tex!);
    const p = this.p.use();
    lit(p);
    const flat = Math.hypot(ahead[0], ahead[1]) || 1;
    const [x, y] = [ahead[0] / flat, ahead[1] / flat];
    p.four('u_blades', y, -x, point, this.reach);
    p.one('u_many', this.share);
    p.one('u_tufts', tufts?.many ?? 0);
    if (tufts) gl.uniform3fv(p.u('u_of'), this.of);
    gl.uniform4fv(p.u('u_under'), this.under);
    p.many('u_blows', this.blows);
    if (this.blows) {
      gl.uniform4fv(p.u('u_blown'), this.blown);
      gl.uniform1fv(p.u('u_far'), this.far);
    }
    corners(gl, vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.list);
    const way = Math.round((Math.atan2(y, x) * WAYS) / (2 * Math.PI) + WAYS) % WAYS;
    gl.depthMask(false);
    let first = 0;
    for (let list = LISTS; list >= 0; list--) {
      const many = goes[list]!;
      if (!many) continue;
      const { from, n: blades } = this.lists[way * (LISTS + 1) + list]!;
      gl.vertexAttribPointer(0, EACH, gl.FLOAT, false, EACH * 4, first * EACH * 4);
      gl.drawElementsInstanced(gl.TRIANGLES, blades * 6, gl.UNSIGNED_SHORT, from * 12, many);
      first += many;
    }
    gl.depthMask(true);
  }

  /** Which tufts a square has: asked for each of them in every picture, so by a number. */
  private on(x: number, y: number, many: number): readonly number[] {
    const key = (x / SQUARE) * SPREAD + y / SQUARE;
    let l = this.tufts.get(key);
    if (!l) this.tufts.set(key, (l = tuftsOf(x, y, many)));
    return l;
  }

  /** What there is to a square: four corners a blade. For every way to look there is a list of all of
   * them, one of half as many and so on, and one of those of a tuft. */
  private lay(): WebGLVertexArrayObject {
    const { gl, lists } = this;
    const vao = gl.createVertexArray();
    this.list = gl.createBuffer();
    corners(gl, vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribDivisor(0, 1);
    const index: number[] = [];
    let from = 0;
    for (let way = 0; way < WAYS; way++) {
      const a = (way * 2 * Math.PI) / WAYS;
      const put = (side: number, stays: (x: number, y: number) => boolean): void => {
        const off = (i: number): number =>
          (i % side) * Math.cos(a) + Math.floor(i / side) * Math.sin(a);
        const cells = Array.from({ length: side * side }, (_, i) => i)
          .filter((i) => stays(i % side, Math.floor(i / side)))
          .sort((i, j) => off(j) - off(i));
        for (const cell of cells) index.push(...[0, 1, 2, 0, 2, 3].map((c) => cell * 4 + c));
        lists.push({ from, n: cells.length });
        from += cells.length;
      };
      // (a little more than those: the chip works out by itself which of them there are)
      for (let k = 0; k < LISTS; k++)
        put(SIDE, (x, y) => (x * RANK[0] + y * RANK[1]) % 1 < 1 / (1 << k) + 0.01);
      put(TUFT, () => true);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(index), gl.STATIC_DRAW);
    return vao;
  }

  /** Forget what was told of this picture. */
  end(): void {
    this.many = 0;
    this.blows = 0;
    this.under.fill(0);
  }
}

const BLADES_VS = `${HEAD}
${LIGHTS}
layout(location=0) in vec4 a_square;    // its corner, its picture, which of its tufts this is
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
  float near = floor(a_square.z / ${NEARER.toFixed(1)});
  return near > 0.0 ? textureLod(u_near, vec3(at, near - 1.0), 2.0) : textureLod(u_paint, vec3(at, a_square.z), 1.0);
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
  int cell = gl_VertexID >> 2, corner = gl_VertexID & 3, which = int(a_square.w);
  bool tufts = u_tufts > 0.0;
  ivec2 q = tufts ? ivec2(which % ${TUFTS}, which / ${TUFTS}) * ${TUFT} + ivec2(cell % ${TUFT}, cell / ${TUFT}) : ivec2(cell % ${SIDE}, cell / ${SIDE});
  ivec2 own = ivec2(a_square.xy) / ${SQUARE} * ${SIDE} + q;
  uint seed = uint(own.x * 7919 + own.y * 104729);
  vec4 roll = dice(seed), more = dice(seed), whose = vec4(0.0);
  vec2 l = (vec2(q) + roll.xy) * ${(SQUARE / SIDE).toFixed(3)}, core = vec2(0.0), heart = l;
  if (tufts) {
    // each of its place and size, and more of them here than there
    ivec2 one = ivec2(a_square.xy) / ${SQUARE} * ${TUFTS} + q / ${TUFT};
    uint its = uint(one.x * 6151 + one.y * 98317) + 7u;
    whose = dice(its);
    heart = (vec2(q / ${TUFT}) + 0.2 + 0.6 * whose.xy) * ${((SQUARE / SIDE) * TUFT).toFixed(3)};
    core = vec2(q % ${TUFT}) - ${((TUFT - 1) / 2).toFixed(1)} + roll.xy - 0.5;
    l = heart + core * (0.7 + 0.7 * whose.w);
  }
  vec2 foot = a_square.xy + l, by = foot - u_under[0].xy;
  if (all(lessThan(abs(vec2(dot(by, u_under[0].zw), dot(by, vec2(-u_under[0].w, u_under[0].z)))), u_under[1].xy))) return;
  float far = distance(vec3(foot, 0.0), u_eye);
  // of those beside the picture nothing more is worked out: it is a square that is in it, and not all of that
  vec4 on_ = u_vp * vec4(foot, 0.0, 1.0);
  float room = on_.w + 24.0 + 24.0 * max(length(vec3(u_facts[0].x, u_facts[1].x, u_facts[2].x)), length(vec3(u_facts[0].y, u_facts[1].y, u_facts[2].y)));
  if (max(abs(on_.x), abs(on_.y)) > room) return;
  float stays = (1.0 - smoothstep(0.5, 1.0, far / u_blades.w)) * 1.25 * (tufts ? 1.0 : u_many)
    - fract(dot(vec2(q), vec2(${RANK[0]}, ${RANK[1]})));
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
  float sun = textureLod(u_shadow, moving(throws(vec3(foot, 1.5) + u_sun * 0.4)), 0.0);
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
