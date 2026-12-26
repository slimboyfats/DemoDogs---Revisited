import { EXACTLY, ROUGHLY } from './digits';
import { crossed, GIVEN, SHARED, TELLS } from './edges';
import { colorTarget, corners, drop, Program, sets, shows, type Target } from './gl';
import { HEAD, SHEET_VS } from './shaders';

/**
 * What a picture goes through on its way to the screen. It is drawn into a place of its own, as sharp
 * as the chip can keep up with, and that may change from one picture to the next without anything of
 * it being made anew. What shines in it by itself, fire, lamps, the sun on chrome, runs over into what
 * is about it, as it does in any eye; at great speed its edges stream by; and the air that a blast
 * pushes before it bends what is behind.
 *
 * What a thing gives off by itself is told by the fourth number of its colour: 0 is nothing. So what is
 * only white and lies in the sun does not glow.
 *
 * Its edges are smoothed here as well, where the points of it tell of them (engine/edges.ts): that takes
 * nothing but the five points of the picture that are looked at for each of the screen's anyway. Where
 * they do not, each is drawn several times over, which takes a phone much longer.
 *
 * It is the only pass that has every point of the screen to do however sharp the picture is, so what it
 * does for each counts: about 180 sums on a phone's chip, most of them two to a beat. Whatever only few
 * points need is behind an `if`: the chip goes past that where none of some hundred side by side does.
 */
export interface Through {
  /** How hard it streams away from the place one heads for, 0 to 1, and where in the picture that is. */
  readonly rush: number;
  readonly towards: readonly [u: number, v: number];
  /** Rings of pressed air, four numbers each: where their middle is in the picture, how wide they are,
   * in heights of it, and how hard they bend what is behind. */
  readonly rings: Float32Array;
  readonly n: number;
}

/** No more rings than this at once. */
export const BENDS = 4;
/** How often what shines is halved, the first time to a quarter: that is how far it runs. */
const LEVELS = 5;
/** And what has run over stays as it is for so many milliseconds: where pictures come twice as quickly as on most
 * screens it is worked out for every other one. It is soft, so nobody sees that it is of the one before. */
export const SPILT = 12;
/** Points smoothed out of so many, where they do not tell of their edges. */
const SAMPLES = 4;
/** The ways a picture is shown (`lensFS`). */
const WAYS = ['bends', 'fits', 'flies', 'plain'] as const;
type Way = (typeof WAYS)[number];

interface Place {
  /** What is drawn into, each point of it several times over; and as one point each. */
  readonly many: { fbo: WebGLFramebuffer; color: WebGLRenderbuffer } | null;
  readonly depth: WebGLRenderbuffer;
  readonly flat: Target;
  /** The same with its edges smoothed, for what looks in between its points: made when first asked for. */
  calm: Target | null;
  /** What shines, halved and halved again; and the same put together from the coarsest up. */
  readonly down: readonly Target[];
  readonly up: readonly Target[];
}

export class Lens {
  private place: Place | null = null;
  private readonly programs: Record<'calm' | 'spill' | 'halve' | 'join' | Way, Program>;
  private readonly empty: WebGLVertexArrayObject;
  /** How often each point of a picture is there, for its edges, that does not tell of them; 0: once. */
  readonly samples: number;
  /** Whether the points of this one tell of their edges. */
  private tells = false;
  /** The size of the screen's picture, and of the one that is drawn. */
  private wide = 0;
  private high = 0;
  private w = 0;
  private h = 0;
  /** When what shines ran over last, by the page's clock: never yet where the place is new. */
  private spilt = -Infinity;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: Readonly<Record<'u_from' | 'u_own' | 'u_lit', number>>,
    /** Whether its edges are smoothed. */
    smooth: boolean,
    /** For how long what has run over stays as it is: 0 where every picture is to be all its own. */
    private readonly stays: number,
  ) {
    const make = (name: string, fs: string, vs = SHEET_VS): Program =>
      new Program(gl, name, vs, fs, units);
    this.programs = {
      calm: make('calm', CALM_FS, ABOUT_VS),
      spill: make('spill', SPILL_FS),
      halve: make('halve', HALVE_FS),
      join: make('join', JOIN_FS),
      plain: make('plain', lensFS('native'), ABOUT_VS),
      flies: make('flies', lensFS('flies'), ABOUT_VS),
      fits: make('fits', lensFS('fits')),
      bends: make('bends', lensFS('bends')),
    };
    this.empty = gl.createVertexArray();
    // what a point tells of is for itself alone, so it is read as it is: nothing in between two of them
    const own = gl.createSampler();
    for (const how of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.samplerParameteri(own, how, gl.NEAREST);
    for (const how of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.samplerParameteri(own, how, gl.CLAMP_TO_EDGE);
    gl.bindSampler(units.u_own, own);
    this.samples = smooth ? Math.min(SAMPLES, Number(gl.getParameter(gl.MAX_SAMPLES))) : 0;
  }

  /** Whether all that draws has been made ready. */
  get done(): boolean {
    return Object.values(this.programs).every((p) => p.done);
  }

  /** Have the chip draw the next picture into it, `w` by `h` points, for a screen of `wide` by `high`;
   * `tells`: its points tell of their edges. */
  open(wide: number, high: number, w: number, h: number, tells: boolean): void {
    const { gl } = this;
    if (!this.place || wide !== this.wide || high !== this.high || tells !== this.tells) {
      this.drop();
      this.wide = wide;
      this.high = high;
      this.tells = tells;
      this.place = this.make(wide, high, tells ? 0 : this.samples);
      this.spilt = -Infinity;
    }
    this.w = Math.min(w, wide);
    this.h = Math.min(h, high);
    const { many, flat } = this.place;
    gl.bindFramebuffer(gl.FRAMEBUFFER, many?.fbo ?? flat.fbo);
    gl.viewport(0, 0, this.w, this.h);
  }

  private make(wide: number, high: number, samples: number): Place {
    const { gl } = this;
    const flat = colorTarget(gl, wide, high);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    if (samples)
      gl.renderbufferStorageMultisample(
        ...([gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, wide, high] as const),
      );
    else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, wide, high);
    let many: Place['many'] = null;
    if (samples) {
      const color = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, color);
      gl.renderbufferStorageMultisample(
        ...([gl.RENDERBUFFER, samples, gl.RGBA8, wide, high] as const),
      );
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferRenderbuffer(
        ...([gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color] as const),
      );
      many = { fbo, color };
    } else gl.bindFramebuffer(gl.FRAMEBUFFER, flat.fbo);
    gl.framebufferRenderbuffer(
      ...([gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth] as const),
    );
    const level = (_: unknown, i: number): Target =>
      colorTarget(gl, Math.max(2, wide >> (i + 2)), Math.max(2, high >> (i + 2)));
    return {
      many,
      depth,
      flat,
      calm: null,
      down: Array.from({ length: LEVELS }, level),
      up: Array.from({ length: LEVELS - 1 }, level),
    };
  }

  private drop(): void {
    const { gl, place } = this;
    if (!place) return;
    if (place.many) {
      gl.deleteFramebuffer(place.many.fbo);
      gl.deleteRenderbuffer(place.many.color);
    }
    gl.deleteRenderbuffer(place.depth);
    for (const t of [place.flat, place.calm, ...place.down, ...place.up]) drop(gl, t);
    this.place = null;
  }

  /** Something has just begun to shine: that runs over in the very next picture. */
  flares(): void {
    this.spilt = -Infinity;
  }

  /** What was drawn goes to the screen, at that time by the page's clock. `all`: by every way there is, as they
   * are to be made ready. */
  close(through: Through | null, now: number, all = false): void {
    const { gl, place, w, h, wide, high, programs, units, tells } = this;
    if (!place) return;
    const { many, flat, up } = place;
    for (const what of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE]) sets(gl, what, false);
    // nobody asks again how far off it all was: a phone need not carry that to its memory
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    if (many) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat.fbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    }
    corners(gl, this.empty);
    /** Which part of it there is something in, and where the last points of that are. */
    const part = [w / wide, h / high, (w - 0.5) / wide, (h - 0.5) / high] as const;
    const lay = (): void => gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (all || now - this.spilt >= this.stays) {
      this.spilt = now;
      this.spills(place, part);
    }
    shows(gl, units.u_own, flat.tex);
    const own = w === wide && h === high;
    const flies = through !== null && through.rush > 0.01;
    const way: Way = own ? (flies ? 'flies' : 'plain') : flies ? 'bends' : 'fits';
    // rings bend it where they are, and the rest of the picture is shown as ever
    const box = through?.n && way !== 'bends' && !all ? boxOf(through, wide, high) : null;
    const ways: readonly Way[] = all ? WAYS : box ? [way, 'bends'] : [way];
    const only = (at: Box | null): void => {
      if (!at) return sets(gl, gl.SCISSOR_TEST, false);
      sets(gl, gl.SCISSOR_TEST, true);
      gl.scissor(...at);
    };
    /** What looks in between the points of the picture has to have its edges smoothed before. */
    const between = (how: Way): boolean => how === 'bends' || how === 'fits';
    const calm = tells && ways.some(between);
    if (calm) {
      const to = (place.calm ??= colorTarget(gl, wide, high));
      const p = this.onto(to, programs.calm, flat.tex);
      gl.viewport(0, 0, w, h);
      only(own && box ? grown(box, Math.ceil(PRESSES * high) + 2, w, h) : [0, 0, w, h]);
      p.four('u_part', ...part);
      p.four('u_point', 1 / wide, 1 / high, wide, high);
      p.one('u_told', TELLS);
      lay();
      only(null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, wide, high);
    shows(gl, units.u_lit, up[0]!.tex);
    for (const how of ways) {
      if (box && how === 'bends') only(box);
      shows(gl, units.u_from, (calm && between(how) ? place.calm! : flat).tex);
      const p = programs[how].use();
      if (own) p.one('u_told', tells ? TELLS : 0);
      p.four('u_part', ...part);
      p.four('u_point', 1 / wide, 1 / high, wide, high);
      if (through && (how === 'bends' || how === 'flies'))
        p.three('u_rush', ...through.towards, flies ? through.rush : 0);
      if (through && how === 'bends') {
        p.many('u_n', Math.min(BENDS, through.n));
        gl.uniform4fv(p.u('u_rings'), through.rings);
      }
      lay();
    }
    if (box) only(null);
  }

  /** Have a program at work that draws all of one of its pictures out of another. */
  private onto(t: Target, p: Program, from: WebGLTexture): Program {
    const { gl, units } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.viewport(0, 0, t.w, t.h);
    shows(gl, units.u_from, from);
    return p.use();
  }

  /** What shines in the picture is taken out of it, halved and halved again, and put together from the
   * coarsest up. */
  private spills(
    { flat, down, up }: Place,
    part: readonly [wide: number, high: number, right: number, above: number],
  ): void {
    const { gl, w, h, wide, high, programs, units, tells } = this;
    const lay = (): void => gl.drawArrays(gl.TRIANGLES, 0, 3);
    const spill = this.onto(down[0]!, programs.spill, flat.tex);
    spill.one('u_told', tells ? 1 : 0);
    spill.four('u_part', ...part);
    spill.four('u_point', 1 / wide, 1 / high, w - 1, h - 1);
    lay();
    for (let i = 1; i < LEVELS; i++) {
      this.onto(down[i]!, programs.halve, down[i - 1]!.tex);
      lay();
    }
    let last = down[LEVELS - 1]!;
    for (let i = LEVELS - 2; i >= 0; i--) {
      shows(gl, units.u_lit, down[i]!.tex);
      this.onto(up[i]!, programs.join, last.tex);
      lay();
      last = up[i]!;
    }
  }
}

/** A part of the screen: from where, across and up, and how much, in its points. */
type Box = [x: number, y: number, w: number, h: number];

/** The same and so much more on every side, but no more than there is. */
function grown([x, y, w, h]: Box, by: number, wide: number, high: number): Box {
  const [l, b] = [Math.max(0, x - by), Math.max(0, y - by)];
  return [l, b, Math.min(wide, x + w + by) - l, Math.min(high, y + h + by) - b];
}

/** How far aside a ring has one see at most, in heights of the picture. */
const PRESSES = 0.045;

/** What part of the screen those rings bend. */
function boxOf({ rings, n }: Through, wide: number, high: number): Box {
  let [l, r, b, t] = [wide, 0, high, 0];
  for (let i = 0; i < Math.min(n, BENDS) * 4; i += 4) {
    const [x, y, far] = [rings[i]! * wide, rings[i + 1]! * high, rings[i + 2]!];
    const out = (far * 1.16 + 0.06) * high;
    [l, r, b, t] = [
      Math.min(l, x - out),
      Math.max(r, x + out),
      Math.min(b, y - out),
      Math.max(t, y + out),
    ];
  }
  const [x, y] = [Math.max(0, Math.floor(l)), Math.max(0, Math.floor(b))];
  return [
    x,
    y,
    Math.max(0, Math.min(wide, Math.ceil(r)) - x),
    Math.max(0, Math.min(high, Math.ceil(t)) - y),
  ];
}

/** Where in the picture a point of it lies, and where those to its left and right, below and above: a chip that
 * is told so by the corners has read all five before it begins with the point. And the dice that point
 * throws, which only want what goes along evenly. */
export const ABOUT_VS = `${HEAD}
uniform vec4 u_part;
uniform vec4 u_point;
out vec2 v_uv;
out vec2 v_left;
out vec2 v_right;
out vec2 v_below;
out vec2 v_above;
out float v_roll;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), at = p * 0.5 + 0.5;
  v_uv = at * u_part.xy;
  v_left = v_uv - vec2(u_point.x, 0.0);
  v_right = v_uv + vec2(u_point.x, 0.0);
  v_below = v_uv - vec2(0.0, u_point.y);
  v_above = v_uv + vec2(0.0, u_point.y);
  v_roll = dot(at * u_point.zw, vec2(0.06711056, 0.00583715));
  gl_Position = vec4(p, 0.0, 1.0);
}`;
const ABOUT = `
in vec2 v_uv;
in vec2 v_left;
in vec2 v_right;
in vec2 v_below;
in vec2 v_above;
in float v_roll;
uniform mediump sampler2D u_own;    // the picture, point by point
uniform mediump float u_told;       // up to where its points tell of their edges, 0: they do not`;

/** How much of the four points `l`, `r`, `o` and `u` about it lies in the point `c`: `last` as in `crossed`. */
const smoothed = (last?: string): string => `
${SHARED}
${crossed(last)}
${ROUGHLY}
vec4 smoothed(vec4 c, vec4 l, vec4 r, vec4 o, vec4 u, highp vec2 point) {
  float own = min(c.a, u_told);
  vec4 about = min(vec4(l.a, r.a, o.a, u.a), u_told), much = shared(own, about);
  if (even(own)) much = max(much, crossed(v_uv, point, about, c.rgb, l.rgb, r.rgb, o.rgb, u.rgb));
  return much;
}
// it with those in it, if \`all\` of them is anything: there is always something left of its own
vec3 mixed(vec3 c, vec3 l, vec3 r, vec3 o, vec3 u, vec4 much, float all) {
  much *= min(1.0 / WHOLE, 0.75 / all);
  return c * (1.0 - much.x - much.y - much.z - much.w) + l * much.x + r * much.y + o * much.z + u * much.w;
}
${EXACTLY}
`;
/** Less than this is nothing. */
const SOME = '0.005';

/** The picture point by point with its edges smoothed, for what looks in between its points. It may be only a
 * part of what there is room for: what lies beyond that is of another one. */
export const CALM_FS = `${HEAD}
uniform mediump sampler2D u_from;
uniform vec4 u_part;           // which part of it there is something in, and its last points
uniform vec4 u_point;          // how broad a point of it is
${ABOUT}
out vec4 o_color;
${smoothed('u_part.zw')}
${ROUGHLY}
void main() {
  vec4 c = texture(u_own, v_uv), l = texture(u_own, v_left), r = texture(u_own, min(v_right, u_part.zw));
  vec4 o = texture(u_own, v_below), u = texture(u_own, min(v_above, u_part.zw));
  vec4 much = smoothed(c, l, r, o, u, u_point.xy);
  float all = much.x + much.y + much.z + much.w;
  o_color = vec4(all > ${SOME} ? mixed(c.rgb, l.rgb, r.rgb, o.rgb, u.rgb, much, all) : c.rgb, 1.0);
}`;

/** What shines in the picture, at a quarter of its size, the root of it as light. */
const SPILL_FS = `${HEAD}
uniform mediump sampler2D u_from;
uniform vec4 u_part;           // which part of it there is something in, and its last points
uniform vec4 u_point;          // how broad a point of it is, and which are the last
uniform float u_told;          // whether its points tell of their edges
in vec2 v_uv;
out vec4 o_color;
${GIVEN}
${ROUGHLY}
void main() {
  highp vec2 at = v_uv * u_part.xy;
  vec3 all = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1) * 2.0 - 1.0;
    vec4 t = texture(u_from, min(at + o * u_point.xy, u_part.zw));
    if (u_told > 0.0 && t.a > 0.0) {
      // what lies in between what two of them tell is neither
      ivec2 p = ivec2((at + o * u_point.xy) / u_point.xy - 0.5);
      t.a = 0.0;
      for (int k = 0; k < 4; k++) t.a += given(texelFetch(u_from, min(p + ivec2(k & 1, k >> 1), ivec2(u_point.zw)), 0).a) * 0.25;
    }
    all += t.rgb * t.rgb * t.a;
  }
  o_color = vec4(sqrt(all * 0.25), 1.0);
}`;

/** Half as fine, and a little blurred. */
const HALVE_FS = `${HEAD}
uniform mediump sampler2D u_from;
in vec2 v_uv;
out vec4 o_color;
${ROUGHLY}
vec3 light(highp vec2 at) {
  vec3 c = texture(u_from, at).rgb;
  return c * c;
}
void main() {
  highp vec2 point = 1.0 / vec2(textureSize(u_from, 0));
  highp vec4 o = vec4(point, -point);
  vec3 c = light(v_uv) * 4.0 + light(v_uv + o.xy) + light(v_uv + o.zw) + light(v_uv + o.xw) + light(v_uv + o.zy);
  o_color = vec4(sqrt(c * 0.125), 1.0);
}`;

/** The coarser one, smooth, and the finer one laid over it. */
const JOIN_FS = `${HEAD}
uniform mediump sampler2D u_from;
uniform mediump sampler2D u_lit;
in vec2 v_uv;
out vec4 o_color;
${ROUGHLY}
vec3 light(highp vec2 at) {
  vec3 c = texture(u_from, at).rgb;
  return c * c;
}
void main() {
  highp vec2 point = 1.0 / vec2(textureSize(u_from, 0));
  highp vec4 o = vec4(point, -point);
  vec3 c = light(v_uv + vec2(o.x, 0.0)) + light(v_uv + vec2(o.z, 0.0)) + light(v_uv + vec2(0.0, o.y)) + light(v_uv + vec2(0.0, o.w));
  c += 2.0 * (light(v_uv + o.xy * 0.5) + light(v_uv + o.zw * 0.5) + light(v_uv + o.xw * 0.5) + light(v_uv + o.zy * 0.5));
  vec3 own = texture(u_lit, v_uv).rgb;
  o_color = vec4(sqrt(mix(own * own, c / 12.0, 0.62)), 1.0);
}`;

/**
 * The picture as it is shown. `native`: a point of it is one of the screen's; `flies`: so it is, and its
 * edges stream by; `fits`: it is less sharp than that and made to fit, with its edges kept; `bends`:
 * besides, something bends it, and its edges stream by as well.
 */
export function lensFS(how: 'native' | 'flies' | 'fits' | 'bends'): string {
  const own = how === 'native' || how === 'flies';
  const bends = how === 'bends';
  const flies = bends || how === 'flies';
  return `${HEAD}
uniform mediump sampler2D u_from;
uniform mediump sampler2D u_lit;
uniform vec4 u_part;           // which part of it there is something in, and its last points
uniform vec4 u_point;          // how broad a point is, and how many there are
${own ? ABOUT : 'in vec2 v_uv;'}
${flies ? 'uniform vec3 u_rush;           // where one heads for, and how hard all streams away from there' : ''}
${
  bends
    ? `uniform vec4 u_rings[${BENDS}];
uniform int u_n;`
    : ''
}
out vec4 o_color;
${ROUGHLY}
vec3 read(highp vec2 at) { return texture(u_from, ${own ? 'at' : 'min(at * u_part.xy, u_part.zw)'}).rgb; }
${
  own
    ? `${smoothed()}
${ROUGHLY}`
    : `// between its points, along a curve through the nearest four each way: no corner of it gets soft; and
// what lies to its four sides
vec3 curved(highp vec2 at, out vec3 l, out vec3 r, out vec3 o, out vec3 u) {
  highp vec2 p = at * u_part.xy * u_point.zw - 0.5, i = floor(p) + 0.5;
  vec2 f = fract(p);
  vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 b = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 c = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 d = f * f * (-0.5 + 0.5 * f);
  vec2 m = b + c;
  highp vec2 x = vec2(i.x + c.x / m.x, i.x), y = vec2(i.y + c.y / m.y, i.y), k = u_point.xy;
  vec3 mid = texture(u_from, min(vec2(x.x, y.x) * k, u_part.zw)).rgb;
  l = texture(u_from, vec2(x.y - 1.0, y.x) * k).rgb; r = texture(u_from, min(vec2(x.y + 2.0, y.x) * k, u_part.zw)).rgb;
  o = texture(u_from, vec2(x.x, y.y - 1.0) * k).rgb; u = texture(u_from, min(vec2(x.x, y.y + 2.0) * k, u_part.zw)).rgb;
  float all = m.x * m.y + (a.x + d.x) * m.y + (a.y + d.y) * m.x;
  vec3 v = (mid * m.x * m.y + (l * a.x + r * d.x) * m.y + (o * a.y + u * d.y) * m.x) / all;
  // but never brighter or darker than what is there
  vec3 low = min(mid, min(min(l, r), min(o, u))), high = max(mid, max(max(l, r), max(o, u)));
  return clamp(v, low, high);
}`
}
void main() {
  highp vec2 at = v_uv;
  // a number that belongs to a point of the screen, 0 to 1
  float roll = fract(52.9829189 * fract(${own ? 'v_roll' : 'dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))'}));
  ${
    bends
      ? `// a ring of pressed air: what is behind it is seen a little aside
  highp float broad = u_point.z / u_point.w;
  float press = 0.0;
  for (int i = 0; i < u_n; i++) {
    highp vec4 q = u_rings[i];
    highp vec2 d = (v_uv - q.xy) * vec2(broad, 1.0);
    highp float far = length(d);
    float k = (far - q.z) / (0.06 + 0.16 * q.z);
    float wave = max(1.0 - k * k, 0.0);
    at -= d / max(far, 1e-3) / vec2(broad, 1.0) * (wave * wave * q.w * ${PRESSES});
    press += wave * wave * wave * q.w;
  }`
      : ''
  }
  vec3 l, r, o, u, c;
  ${
    flies
      ? `// what one flies past at great speed streams by, the more the further from where one heads for:
  // that is smeared, and has no edges to be kept
  highp vec2 off = at - u_rush.xy;
  float streams = u_rush.z > 0.0 ? smoothstep(0.3, 0.75, length(off * vec2(1.0, 0.7))) * u_rush.z : 0.0;
  vec3 smear = vec3(0.0);
  float smears = 0.0;
  if (streams > 0.0) {
    // it is looked at every three points of the way, or six times where that is a long one
    highp vec2 way = off * (streams * 0.09);
    float far = length(way * u_point.zw) / 3.0, n = clamp(ceil(far), 2.0, 6.0);
    way /= n;
    smear = read(at);
    // (half a point aside, now to the one and now to the other: that has the edges in it smooth as well)
    highp vec2 aside = u_point.xy * vec2(0.5, -0.5);
    for (float i = 1.0; i <= n; i++) smear += read(at - way * (i - roll) + (mod(i, 2.0) < 0.5 ? aside : -aside));
    smear /= n + 1.0;
    // over less than three points it is only on its way there
    smears = min(far, 1.0);
  }
  if (smears < 1.0) {`
      : ''
  }
  ${
    own
      ? `vec4 C = texture(u_own, v_uv), L = texture(u_own, v_left), R = texture(u_own, v_right);
  vec4 O = texture(u_own, v_below), U = texture(u_own, v_above);
  c = C.rgb; l = L.rgb; r = R.rgb; o = O.rgb; u = U.rgb;
  // how much of each of those lies in this one
  vec4 much = smoothed(C, L, R, O, U, u_point.xy);
  float all = much.x + much.y + much.z + much.w;`
      : 'c = curved(at, l, r, o, u);'
  }
  // a point that is brighter or darker than all about it is one that flickers with the next step: it
  // comes most of the way to them
  vec3 low = min(min(l, r), min(o, u)), high = max(max(l, r), max(o, u));
  c = mix(c, clamp(c, low, high), 0.7);
  ${
    own
      ? `// (an edge that runs through this point is what is to be smooth)
  if (all > ${SOME}) c = mixed(c, l, r, o, u, much, all); else`
      : ''
  }
  {
    // its edges a little crisper, where there is room for that between black and white (as green tells,
    // which is most of what one sees): not by much, or each has a seam of its own that flickers
    float dark = min(c.g, low.g), light = max(c.g, high.g);
    float k = sqrt(clamp(min(dark, 1.0 - light) / max(light, 1e-3), 0.0, 1.0)) * ${own ? '-0.05' : '-0.1'};
    c = clamp((c + (l + r + o + u) * k) / (1.0 + 4.0 * k), 0.0, 1.0);
  }
  ${flies ? 'c = mix(c, smear, smears);\n  } else c = smear;' : ''}
  ${bends ? 'c += press * 0.05;' : ''}
  vec3 g = texture(u_lit, at).rgb;
  // light is laid over light: what is missing to white is filled up, and never more than that
  if (g.r + g.g + g.b > 0.01) { c *= c; c = sqrt(c + (1.0 - c) * min(g * g * 1.9, 1.0)); }
  vec2 q = v_uv - 0.5;
  c *= 1.0 - dot(q, q) * 0.2;
  // a sky without steps
  o_color = vec4(c + (roll - 0.5) / 255.0, 1.0);
}`;
}
