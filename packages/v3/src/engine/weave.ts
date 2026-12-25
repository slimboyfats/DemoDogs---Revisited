import { bind, drop, Program, texture, type Target } from './gl';
import { inverse, type Mat4 } from './math';
import { HEAD } from './shaders';

/**
 * Most of what a picture shows stands still, and only the eye goes past it: what was worked out for a
 * point of it a moment ago still holds. So all that stands is drawn into a small picture, of a good
 * third as many points as the screen has, seen a part of a point further on each time; and each point
 * of the screen is put together out of what the last few of those have nearest to it. Where in an older
 * one that is needs no guess: how far off a point is is known, and from where it was looked at.
 *
 * All that moves by itself (vehicles, loose blocks, fire, smoke) and all one looks through is drawn
 * over that, in every point of the screen and with its edges smoothed as ever, before and behind what
 * stands, as how far off that is comes along (`gl_FragDepth`). So none of it lags, smears or gets soft.
 *
 * What was seen there a moment ago may not be there any more: a wall one drives past uncovers what is
 * behind it, a hole is blown into it, a shadow goes over it. So an older point is only taken for what it
 * may still be: no brighter and no darker than what lies about it now, and it counts the less the more
 * of that had to be done to it.
 */
export const WEAVE = {
  /** So many of the points a side are drawn of what stands: more is sharper and dearer. */
  share: 0.6,
  /** Where a screen has fewer points than this for each of the page's own, one can tell them apart:
   * there all of them are drawn. A phone has two to three. */
  fine: 1.5,
  /** Out of how many pictures besides the new one: more is calmer and dearer, and what is gone stays
   * longer. */
  past: 4,
  /** What hardly goes by, no more than so many points of the screen from one picture to the next, is
   * looked at for longer than what does, so many pictures more: any flicker shows most there. */
  calm: 1.5,
  more: 2,
  /** How fast a point counts less the further off it is, in points of the screen (squared, times this,
   * what is left to 1 to the fourth): more is crisper, and flickers more. The same for the new one's by
   * themselves, and how much those count where there is nothing older, and where there is. */
  near: 0.62,
  soft: 0.17,
  alone: 0.65,
  among: 0.05,
  /** By how much an older one may be brighter or darker than all there is about it now, 0 to 1: more
   * keeps what is finer than the new picture's points, and what is gone. And by how much more where
   * nothing has changed: where that point is as it was one time round ago, but for so much. */
  beyond: 0.05,
  holds: 0.3,
  same: 0.06,
  /** How much less one counts that was. */
  doubt: 20,
  /** What is of one colour all about, but for so much, needs no older ones. */
  even: 0.03,
  /** Whose edge lies next to a point goes by with what is nearer, if that is so many times as near. */
  nearer: 1.06,
} as const;
const { past: PAST } = WEAVE;
/** How many older pictures there are in all. */
const ALL = PAST + WEAVE.more;

/** How many of the points a side are drawn of what stands (`Renderer.weaves`), where a screen has so many
 * for each of the page's own. */
export const shareOf = (finest: number): number => (finest < WEAVE.fine ? 0 : WEAVE.share);

/** Which part of a point each of the pictures is looked at through, −0.5 to 0.5: no two that follow on
 * one another lie near to each other, and all that are looked back to fill it evenly. */
export function shiftOf(n: number): readonly [x: number, y: number] {
  const i = (n % (PAST + 1)) + 1;
  return [turned(i, 2) - 0.5, turned(i, 3) - 0.5];
}

/** A number written the other way round behind the point: each lies in the widest gap that is left. */
function turned(n: number, base: number): number {
  let [out, much] = [0, 1];
  for (let left = n; left > 0; left = Math.floor(left / base)) {
    much /= base;
    out += much * (left % base);
  }
  return out;
}

/** A picture of what stands: how it was looked at, through which part of a point, and where it is. */
interface Was {
  readonly vp: Mat4;
  readonly shift: readonly [number, number];
  readonly w: number;
  readonly h: number;
  readonly tex: WebGLTexture;
}

/** Where a point of the screen is in a picture that was looked at like that, in its points and times how
 * far off it is: for its place on the screen, −1 to 1 each way, and one less how deep it lies there.
 * `back` is what the screen shows, the other way round. */
export function into(
  { vp, shift, w, h }: Pick<Was, 'vp' | 'shift' | 'w' | 'h'>,
  back: ArrayLike<number>,
  out: Float32Array,
  at: number,
): void {
  for (let c = 0; c < 4; c++) {
    let [x, y, z] = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      // a depth of 0 to 1 is one of −1 to 1, and one less it goes the other way
      const b = c === 2 ? -2 * back[8 + k]! : back[c * 4 + k]! + (c === 3 ? back[8 + k]! : 0);
      x += vp[k * 4]! * b;
      y += vp[k * 4 + 1]! * b;
      z += vp[k * 4 + 3]! * b;
    }
    out[at + c * 4] = (x + z) * 0.5 * w + shift[0] * z;
    out[at + c * 4 + 1] = (y + z) * 0.5 * h + shift[1] * z;
    out[at + c * 4 + 2] = z;
    out[at + c * 4 + 3] = 0;
  }
}

/** The same picture, all of it that much further to the side and up, 2 being as far as it goes. */
export function aside(vp: Mat4, x: number, y: number): Mat4 {
  const m = vp.slice();
  for (let c = 0; c < 16; c += 4) {
    m[c]! += x * m[c + 3]!;
    m[c + 1]! += y * m[c + 3]!;
  }
  return m;
}

/** One less the depth of a place goes by one over how far off it is, but for so much. */
export function leastOf(vp: Mat4): number {
  const [z, w] = [2, 3].map((r) => Math.hypot(vp[r]!, vp[4 + r]!, vp[8 + r]!)) as [number, number];
  return w ? (z / w - 1) / 2 : 0;
}

export class Weave {
  private readonly program: Program;
  private readonly probe: Program;
  private readonly empty: WebGLVertexArrayObject;
  /** Room for one more picture than is looked back to; and how far off all is in the new one. */
  private ring: Target[] = [];
  private deep: WebGLTexture | null = null;
  /** The last ones, the newest first. */
  private readonly was: Was[] = [];
  private n = 0;
  private w = 0;
  private h = 0;
  private readonly from = new Float32Array(16 * ALL);
  private readonly ends = new Int32Array(2 * ALL);
  private works: boolean | null = null;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: {
      readonly u_from: number;
      readonly u_deep: number;
      readonly u_past: number;
    },
  ) {
    this.program = new Program(gl, 'weave', WEAVE_VS, WEAVE_FS, units);
    this.probe = new Program(gl, 'probe', WEAVE_VS, PROBE_FS, units);
    this.empty = gl.createVertexArray();
  }

  /** Whether all that draws has been made ready. */
  get done(): boolean {
    return this.program.done && this.probe.done;
  }

  /** Through which part of its points the new picture is to be looked at. */
  get shift(): readonly [x: number, y: number] {
    return shiftOf(this.n);
  }

  /** Nothing that was seen holds any more: another world. */
  forget(): void {
    this.was.length = 0;
  }

  /** Have the chip draw what stands into it from now on, `w` by `h` points, and never more than `wide`
   * by `high`. */
  open(wide: number, high: number, w: number, h: number): void {
    const { gl, ring } = this;
    if (ring[0]?.w !== wide || ring[0].h !== high) this.make(wide, high);
    this.n++;
    this.w = Math.min(w, wide);
    this.h = Math.min(h, high);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.own.fbo);
    gl.viewport(0, 0, this.w, this.h);
  }

  private get own(): Target {
    return this.ring[this.n % this.ring.length]!;
  }

  private make(wide: number, high: number): void {
    const { gl } = this;
    this.drop();
    const deep = (this.deep = texture(gl, gl.NEAREST));
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, wide, high);
    this.ring = Array.from({ length: ALL + 1 }, () => {
      const tex = texture(gl, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, wide, high);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, deep, 0);
      return { fbo, tex, w: wide, h: high };
    });
  }

  private drop(): void {
    const { gl, ring, deep } = this;
    this.forget();
    for (const t of ring) drop(gl, t);
    if (deep) gl.deleteTexture(deep);
    this.ring = [];
    this.deep = null;
  }

  /** What stands goes into whatever is drawn into now, `wide` by `high` points of it, as far off as it
   * is, for one who looks at it like that from so far `above` the ground (`Infinity`: no grass grows on
   * it, and the fourth number of its points has nothing to say about that). `tells`: there each point
   * tells of its edges (edges.ts). */
  lay(vp: Mat4, above: number, wide: number, high: number, tells: boolean): void {
    const { gl, units, was, own, shift, from, ends, w, h } = this;
    const back = inverse(vp);
    const now: Was = { vp: vp.slice(), shift, w, h, tex: own.tex };
    const p = this.program.use();
    bind(gl, units.u_from, own.tex);
    bind(gl, units.u_deep, this.deep!);
    for (let j = 0; j < ALL; j++) {
      const o = was[j] ?? now;
      into(o, back, from, j * 16);
      ends.set([o.w - 1, o.h - 1], j * 2);
      gl.uniform1i(p.u(`u_past${j}`), units.u_past + j);
      bind(gl, units.u_past + j, o.tex);
    }
    gl.uniformMatrix4fv(p.u('u_was'), false, from);
    gl.uniform2iv(p.u('u_ends'), ends);
    gl.uniform4f(p.u('u_to'), w / wide, h / high, ...shift);
    gl.uniform2fv(p.u('u_shift'), (was[0] ?? now).shift as [number, number]);
    gl.uniform2i(p.u('u_end'), w - 1, h - 1);
    gl.uniform1i(p.u('u_many'), was.length);
    gl.uniform2f(p.u('u_low'), 1 / above, leastOf(vp));
    gl.uniform3f(p.u('u_finer'), 0, 0, tells ? -1 : 0);
    this.sheet();
    was.unshift(now);
    was.length = Math.min(was.length, ALL);
  }

  /** All of the picture, by the program at work, with how far off each point is. */
  private sheet(): void {
    const { gl } = this;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.depthFunc(gl.LESS);
  }

  /** Whether all this comes out right on this chip, where each point is drawn into so many times over:
   * it is tried once, on a few points, as a chip that leaves something black does not say so. That has
   * the page wait for it. */
  fits(samples: number): boolean {
    return (this.works ??= this.tries(samples));
  }

  private tries(samples: number): boolean {
    const { gl, empty } = this;
    const n = 8;
    this.open(n, n, n, n);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    // what stands: near on the left, far on the right
    gl.enable(gl.SCISSOR_TEST);
    for (const [x, tone, deep] of [
      [0, NEAR, 0.25],
      [n / 2, FAR, 0.75],
    ] as const) {
      gl.scissor(x, 0, n / 2, n);
      gl.clearColor(tone[0] / 255, tone[1] / 255, tone[2] / 255, 0);
      gl.clearDepth(deep);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    // each point of it several times over, as in `Lens`
    const [many, flat] = [gl.createFramebuffer(), gl.createFramebuffer()];
    const kinds = [
      [many, gl.COLOR_ATTACHMENT0, gl.RGBA8, samples],
      [many, gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24, samples],
      [flat, gl.COLOR_ATTACHMENT0, gl.RGBA8, 0],
    ] as const;
    const held = kinds.map(([fbo, what, kind, so]) => {
      const b = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, b);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, so, kind, n, n);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, what, gl.RENDERBUFFER, b);
      return b;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, many);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // twice, so that there is something older
    const level = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    for (const vp of [level, level]) this.lay(vp, Infinity, n, n, samples === 0);
    // and what moves, in between
    this.probe.use();
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat);
    gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, flat);
    const got = new Uint8Array(n * n * 4);
    gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, got);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    for (const b of held) gl.deleteRenderbuffer(b);
    for (const f of [many, flat]) gl.deleteFramebuffer(f);
    this.drop();
    const is = (x: number, from: Tone, to = from): boolean =>
      from.every((v, c) => {
        const seen = got[(x + (n / 2) * n) * 4 + c]!;
        return seen > Math.min(v, to[c]!) - 6 && seen < Math.max(v, to[c]!) + 6;
      });
    // (the last one on the left has some of what is beside it)
    return is(1, NEAR) && is(n / 2 - 1, NEAR, FAR) && is(n - 2, MOVES);
  }
}

/** The colours of what is looked at to see whether it works: what stands near and far off, and what
 * moves in between. */
type Tone = readonly [number, number, number];
const NEAR: Tone = [51, 102, 204];
const FAR: Tone = [204, 153, 51];
const MOVES: Tone = [102, 204, 102];

export const WEAVE_VS = `${HEAD}
uniform mat4 u_was[${ALL}];
// where a point is in each of the older pictures if it is as far off as can be
out highp vec3 v_was[${ALL}];
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  for (int j = 0; j < ${ALL}; j++) v_was[j] = (u_was[j][0] * p.x + u_was[j][1] * p.y + u_was[j][3]).xyz;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const PROBE_FS = `${HEAD}
out vec4 o_color;
void main() { o_color = vec4(${MOVES.map((v) => (v / 255).toFixed(4)).join()}, 0.0); }`;

/** Said once for each of the older pictures there are from one to before another. */
const each = (from: number, to: number, does: (j: number) => string): string =>
  Array.from({ length: to - from }, (_, k) => does(from + k)).join('\n');
const f = (v: number): string => v.toFixed(4);

export const WEAVE_FS = `${HEAD}
uniform mediump sampler2D u_from;
uniform highp sampler2D u_deep;
${each(0, ALL, (j) => `uniform mediump sampler2D u_past${j};`)}
uniform mat4 u_was[${ALL}];
uniform ivec2 u_ends[${ALL}];      // the last point of each of them, and of the new one
uniform ivec2 u_end;
uniform int u_many;            // how many there are
uniform vec4 u_to;             // how many of its points go to one of the screen, and their shift
uniform vec2 u_shift;          // that of the last one before
uniform vec2 u_low;            // one over how high up the eye is, and what is left of how near all is
                               // where it is as far off as can be
in highp vec3 v_was[${ALL}];
out vec4 o_color;
// (what is a colour, or how much one counts, need not be worked out as finely as where it is: a phone is
// twice as fast with that)
// how much a point counts that is so far off, in points of the screen
mediump float near(mediump vec2 d) {
  mediump float k = max(1.0 - ${f(WEAVE.near)} * dot(d, d), 0.0);
  k *= k;
  return k * k;
}
// whether its fourth number says that it lies in the shadow of something that moves (\`says\`: 8 to 15)
bool shaded(mediump vec4 o) { return o.a > 7.5 / 255.0 && o.a < 15.5 / 255.0; }
// what comes of it; how sure all is that older ones said; what an older one may be, and whether there is
// sun about it, and such a shadow
mediump vec4 sum;
mediump float had = 0.0;
mediump vec3 low, high;
bool lit, dim;
void adds(mediump vec4 o, mediump vec2 d, mediump float counts) {
  mediump vec3 is = clamp(o.rgb, low, high), z = abs(is - o.rgb);
  mediump float sure = counts / (1.0 + ${f(WEAVE.doubt)} * max(z.r, max(z.g, z.b)));
  // what lay in a shadow that has moved on tells nothing of what is in the sun now
  if (!(shaded(o) ? dim : lit)) sure *= 0.02;
  sum += vec4(is, 1.0) * near(d) * sure;
  had += sure;
}
bool alike(mediump vec4 a, mediump vec4 b, mediump float much) {
  mediump vec3 z = abs(a.rgb - b.rgb);
  return max(z.r, max(z.g, z.b)) < much;
}
// where in each of the older ones what is so far off was, and the point there and how far off that is
${each(
  0,
  ALL,
  (j) => `highp vec2 where${j}(highp float e) {
  highp vec3 q = v_was[${j}] + u_was[${j}][2].xyz * e;
  return q.xy / q.z;
}
bool old${j}(highp float e, out mediump vec4 o, out mediump vec2 d) {
  highp vec2 p = where${j}(e);
  ivec2 i = ivec2(floor(p));
  if (u_many <= ${j} || min(i.x, i.y) < 0 || i.x > u_ends[${j}].x || i.y > u_ends[${j}].y) return false;
  o = texelFetch(u_past${j}, i, 0);
  d = (vec2(i) + 0.5 - p) / u_to.xy;
  return true;
}`,
)}
void main() {
  // the nearest point of the new picture, and those to its four sides
  vec2 at = gl_FragCoord.xy * u_to.xy + u_to.zw;
  ivec2 k = ivec2(at);
  vec2 one = 1.0 / u_to.xy, off = (vec2(k) + 0.5 - at) * one;
  mediump vec4 c = texelFetch(u_from, k, 0);
  mediump vec4 l = texelFetch(u_from, max(k - ivec2(1, 0), ivec2(0)), 0), r = texelFetch(u_from, min(k + ivec2(1, 0), u_end), 0);
  mediump vec4 b = texelFetch(u_from, max(k - ivec2(0, 1), ivec2(0)), 0), a = texelFetch(u_from, min(k + ivec2(0, 1), u_end), 0);
  low = min(c.rgb, min(min(l.rgb, r.rgb), min(b.rgb, a.rgb)));
  high = max(c.rgb, max(max(l.rgb, r.rgb), max(b.rgb, a.rgb)));
  mediump vec3 wide = high - low;
  // those five going over into one another, for where nothing else is known
  mediump vec4 side = vec4(off - one, off + one), much = max(1.0 - ${f(WEAVE.soft)} * side * side, 0.0);
  mediump vec2 mid = 1.0 - ${f(WEAVE.soft)} * off * off;
  much *= much;
  much *= much;
  mid *= mid;
  mid *= mid;
  mediump vec4 soft = vec4(c.rgb, 1.0) * mid.x * mid.y + (vec4(l.rgb, 1.0) * much.x + vec4(r.rgb, 1.0) * much.z) * mid.y
    + (vec4(b.rgb, 1.0) * much.y + vec4(a.rgb, 1.0) * much.w) * mid.x;
  sum = vec4(c.rgb, 1.0) * near(off);

  // what its fourth number says
  int code = int(c.a * 255.0 + 0.5);
  bool dark = code < 16;
  highp float e = 1.0 - texelFetch(u_deep, k, 0).r;
  if (dark && (code & 7) > 0) {
    // a blade of grass stands nearer than the ground does that is all that is known there
    e = (e + u_low.y) / (1.0 - float(code & 7) * 2.0 * u_low.x) - u_low.y;
  }
  gl_FragDepth = 1.0 - e;

  mediump vec4 o, n, q;
  mediump vec2 d, m, g;
  // how far it has gone since the last one, in points of the screen
  float goes = length((where0(e) - u_shift - gl_FragCoord.xy * u_to.xy) * one);
  bool even = max(wide.r, max(wide.g, wide.b)) < ${f(WEAVE.even)};
  // what is thinner than its points the new one may have missed. Where all goes by nobody sees that, but
  // what hardly moves would come and go: so the last two are asked as well
  if (even && goes < ${f(WEAVE.calm)})
    even = !(old0(e, o, d) && !alike(o, c, ${f(WEAVE.even)})) && !(old1(e, n, m) && !alike(n, c, ${f(WEAVE.even)}));
  if (!even) {
    // an edge goes by with what is nearer of what lies to both sides of it
    highp float by = 1.0 - min(texelFetch(u_deep, clamp(k + ivec2(off.x < 0.0 ? 1 : -1, 0), ivec2(0), u_end), 0).r,
      texelFetch(u_deep, clamp(k + ivec2(0, off.y < 0.0 ? 1 : -1), ivec2(0), u_end), 0).r);
    if (by + u_low.y > (e + u_low.y) * ${f(WEAVE.nearer)}) {
      e = by;
      goes = length((where0(e) - u_shift - gl_FragCoord.xy * u_to.xy) * one);
    }
    dim = shaded(c);
    lit = !dim;
    low -= ${f(WEAVE.beyond)};
    high += ${f(WEAVE.beyond)};
    bool first = old0(e, o, d), second = old1(e, n, m);
    float calm = 1.0 - goes / ${f(WEAVE.calm)};
    if (first && calm > 0.0) {
      // it hardly moves. Whatever the last two had there may still be there
      if (shaded(o) == dim) {
        low = min(low, o.rgb);
        high = max(high, o.rgb);
      }
      if (second && shaded(n) == dim) {
        low = min(low, n.rgb);
        high = max(high, n.rgb);
      }
      // and what was seen there one time round ago, through the same part of a point: if that is what is
      // there now nothing has changed, and all between is as good as the new one
      float counts = min(goes * 4.0, 1.0);
      if (old${PAST}(e, q, g)) {
        if (shaded(q) == dim) {
          if (alike(q, c, ${f(WEAVE.same)})) {
            low -= ${f(WEAVE.holds)} * calm;
            high += ${f(WEAVE.holds)} * calm;
          }
          bool some = shaded(l) || shaded(r) || shaded(b) || shaded(a), every = shaded(l) && shaded(r) && shaded(b) && shaded(a);
          lit = lit || !every;
          dim = dim || some;
        }
        adds(q, g, counts);
      }
${each(PAST + 1, ALL, (j) => `      if (old${j}(e, q, g)) adds(q, g, counts);`)}
    }
    if (first) adds(o, d, 1.0);
    if (second) adds(n, m, 1.0);
${each(2, PAST, (j) => `    if (old${j}(e, q, g)) adds(q, g, 1.0);`)}
  }
  soft *= mix(${f(WEAVE.alone)}, ${f(WEAVE.among)}, min(had * 0.33, 1.0));
  // (of an edge it says nothing: it is smooth as it is)
  o_color = vec4((sum.rgb + soft.rgb) / (sum.a + soft.a), dark ? 0.0 : says(c.a, 0.0, gl_FragCoord.xy));
}`;
