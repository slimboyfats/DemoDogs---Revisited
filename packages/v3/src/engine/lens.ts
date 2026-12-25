import { bind, colorTarget, drop, Program, type Target } from './gl';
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
/** Points smoothed out of so many. */
const SAMPLES = 4;
/** The ways a picture is shown (`lensFS`). */
const WAYS = ['bends', 'fits', 'flies', 'plain'] as const;
type Way = (typeof WAYS)[number];

interface Place {
  /** What is drawn into, each point of it several times over; and as one point each. */
  readonly many: { fbo: WebGLFramebuffer; color: WebGLRenderbuffer } | null;
  readonly depth: WebGLRenderbuffer;
  readonly flat: Target;
  /** What shines, halved and halved again; and the same put together from the coarsest up. */
  readonly down: readonly Target[];
  readonly up: readonly Target[];
}

export class Lens {
  private place: Place | null = null;
  private readonly programs: Record<'spill' | 'halve' | 'join' | Way, Program>;
  private readonly empty: WebGLVertexArrayObject;
  /** How often each point of the picture is there, for its edges; 0: once. */
  readonly samples: number;
  /** The size of the screen's picture, and of the one that is drawn. */
  private wide = 0;
  private high = 0;
  private w = 0;
  private h = 0;
  /** Whether what shines runs over at all. */
  glows = true;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: { readonly u_from: number; readonly u_lit: number },
    /** Whether its edges are smoothed. */
    smooth: boolean,
  ) {
    const make = (name: string, fs: string): Program => new Program(gl, name, SHEET_VS, fs, units);
    this.programs = {
      spill: make('spill', SPILL_FS),
      halve: make('halve', HALVE_FS),
      join: make('join', JOIN_FS),
      plain: make('plain', lensFS('native')),
      flies: make('flies', lensFS('flies')),
      fits: make('fits', lensFS('fits')),
      bends: make('bends', lensFS('bends')),
    };
    this.empty = gl.createVertexArray();
    this.samples = smooth ? Math.min(SAMPLES, Number(gl.getParameter(gl.MAX_SAMPLES))) : 0;
  }

  /** Whether all that draws has been made ready. */
  get done(): boolean {
    return Object.values(this.programs).every((p) => p.done);
  }

  /** Have the chip draw the next picture into it, `w` by `h` points, for a screen of `wide` by `high`. */
  open(wide: number, high: number, w: number, h: number): void {
    const { gl } = this;
    if (!this.place || wide !== this.wide || high !== this.high) {
      this.drop();
      this.wide = wide;
      this.high = high;
      this.place = this.make(wide, high);
    }
    this.w = Math.min(w, wide);
    this.h = Math.min(h, high);
    const { many, flat } = this.place;
    gl.bindFramebuffer(gl.FRAMEBUFFER, many?.fbo ?? flat.fbo);
    gl.viewport(0, 0, this.w, this.h);
  }

  private make(wide: number, high: number): Place {
    const { gl, samples } = this;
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
    for (const t of [place.flat, ...place.down, ...place.up]) drop(gl, t);
    this.place = null;
  }

  /** What was drawn goes to the screen. `all`: by every way there is, as they are to be made ready. */
  close(through: Through | null, all = false): void {
    const { gl, place, w, h, wide, high, programs, units } = this;
    if (!place) return;
    const { many, flat, down, up } = place;
    for (const what of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE]) gl.disable(what);
    // nobody asks again how far off it all was: a phone need not carry that to its memory
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    if (many) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat.fbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    }
    gl.bindVertexArray(this.empty);
    /** Which part of it there is something in, and where the last points of that are. */
    const part = [w / wide, h / high, (w - 0.5) / wide, (h - 0.5) / high] as const;
    const onto = (t: Target, p: Program, from: WebGLTexture): Program => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.viewport(0, 0, t.w, t.h);
      bind(gl, units.u_from, from);
      return p.use();
    };
    const lay = (): void => gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (this.glows) {
      const p = onto(down[0]!, programs.spill, flat.tex);
      gl.uniform4f(p.u('u_part'), ...part);
      gl.uniform2f(p.u('u_point'), 1 / wide, 1 / high);
      lay();
      for (let i = 1; i < LEVELS; i++) {
        const last = down[i - 1]!;
        gl.uniform2f(onto(down[i]!, programs.halve, last.tex).u('u_point'), 1 / last.w, 1 / last.h);
        lay();
      }
      let last = down[LEVELS - 1]!;
      for (let i = LEVELS - 2; i >= 0; i--) {
        bind(gl, units.u_lit, down[i]!.tex);
        gl.uniform2f(onto(up[i]!, programs.join, last.tex).u('u_point'), 1 / last.w, 1 / last.h);
        lay();
        last = up[i]!;
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, wide, high);
    bind(gl, units.u_from, flat.tex);
    bind(gl, units.u_lit, up[0]!.tex);
    const own = w === wide && h === high;
    const flies = through !== null && through.rush > 0.01;
    const way: Way = own ? (flies ? 'flies' : 'plain') : flies ? 'bends' : 'fits';
    // rings bend it where they are, and the rest of the picture is shown as ever
    const box = through?.n && way !== 'bends' && !all ? boxOf(through, wide, high) : null;
    const ways: readonly Way[] = all ? WAYS : box ? [way, 'bends'] : [way];
    for (const how of ways) {
      if (box && how === 'bends') {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(...box);
      }
      const p = programs[how].use();
      gl.uniform4f(p.u('u_part'), ...part);
      gl.uniform4f(p.u('u_point'), 1 / wide, 1 / high, wide, high);
      gl.uniform1f(p.u('u_glows'), this.glows ? 1 : 0);
      if (through && (how === 'bends' || how === 'flies'))
        gl.uniform3f(p.u('u_rush'), ...through.towards, flies ? through.rush : 0);
      if (through && how === 'bends') {
        gl.uniform1i(p.u('u_n'), Math.min(BENDS, through.n));
        gl.uniform4fv(p.u('u_rings'), through.rings);
      }
      lay();
    }
    if (box) gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
  }
}

/** What part of the screen those rings bend: from where, across and up, and how much, in its points. */
function boxOf(
  { rings, n }: Through,
  wide: number,
  high: number,
): [number, number, number, number] {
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

/** What shines in the picture, at a quarter of its size, the root of it as light. */
const SPILL_FS = `${HEAD}
uniform mediump sampler2D u_from;
uniform vec4 u_part;           // which part of it there is something in, and its last points
uniform vec2 u_point;
in vec2 v_uv;
out vec4 o_color;
void main() {
  vec2 at = v_uv * u_part.xy;
  vec3 all = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1) * 2.0 - 1.0;
    vec4 t = texture(u_from, min(at + o * u_point, u_part.zw));
    all += t.rgb * t.rgb * t.a;
  }
  o_color = vec4(sqrt(all * 0.25), 1.0);
}`;

/** Half as fine, and a little blurred. */
const HALVE_FS = `${HEAD}
uniform mediump sampler2D u_from;
uniform vec2 u_point;
in vec2 v_uv;
out vec4 o_color;
vec3 light(vec2 at) {
  vec3 c = texture(u_from, at).rgb;
  return c * c;
}
void main() {
  vec4 o = vec4(u_point, -u_point);
  vec3 c = light(v_uv) * 4.0 + light(v_uv + o.xy) + light(v_uv + o.zw) + light(v_uv + o.xw) + light(v_uv + o.zy);
  o_color = vec4(sqrt(c * 0.125), 1.0);
}`;

/** The coarser one, smooth, and the finer one laid over it. */
const JOIN_FS = `${HEAD}
uniform mediump sampler2D u_from;
uniform mediump sampler2D u_lit;
uniform vec2 u_point;
in vec2 v_uv;
out vec4 o_color;
vec3 light(vec2 at) {
  vec3 c = texture(u_from, at).rgb;
  return c * c;
}
void main() {
  vec4 o = vec4(u_point, -u_point);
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
function lensFS(how: 'native' | 'flies' | 'fits' | 'bends'): string {
  const own = how === 'native' || how === 'flies';
  const bends = how === 'bends';
  const flies = bends || how === 'flies';
  return `${HEAD}
uniform mediump sampler2D u_from;
uniform mediump sampler2D u_lit;
uniform vec4 u_part;           // which part of it there is something in, and its last points
uniform vec4 u_point;          // how broad a point is, and how many there are
uniform float u_glows;
${flies ? 'uniform vec3 u_rush;           // where one heads for, and how hard all streams away from there' : ''}
${
  bends
    ? `uniform vec4 u_rings[${BENDS}];
uniform int u_n;`
    : ''
}
in vec2 v_uv;
out vec4 o_color;
// a number that belongs to a point of the screen, 0 to 1
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 read(vec2 at) { return texture(u_from, min(at * u_part.xy, u_part.zw)).rgb; }
${
  own
    ? `vec3 seen(ivec2 p) { return texelFetch(u_from, clamp(p, ivec2(0), ivec2(u_point.zw) - 1), 0).rgb; }`
    : `// between its points, along a curve through the nearest four each way: no corner of it gets soft; and
// what lies to its four sides
vec3 curved(vec2 at, out vec3 l, out vec3 r, out vec3 o, out vec3 u) {
  vec2 p = at * u_part.xy * u_point.zw - 0.5;
  vec2 f = fract(p), i = floor(p) + 0.5;
  vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 b = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 c = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 d = f * f * (-0.5 + 0.5 * f);
  vec2 m = b + c;
  vec2 x = vec2(i.x + c.x / m.x, i.x), y = vec2(i.y + c.y / m.y, i.y);
  vec2 k = u_point.xy;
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
  vec2 at = v_uv;
  ${
    bends
      ? `// a ring of pressed air: what is behind it is seen a little aside
  float broad = u_point.z / u_point.w;
  float press = 0.0;
  for (int i = 0; i < u_n; i++) {
    vec4 q = u_rings[i];
    vec2 d = (v_uv - q.xy) * vec2(broad, 1.0);
    float far = length(d);
    float k = (far - q.z) / (0.06 + 0.16 * q.z);
    float wave = max(1.0 - k * k, 0.0);
    at -= d / max(far, 1e-3) / vec2(broad, 1.0) * (wave * wave * q.w * 0.045);
    press += wave * wave * wave * q.w;
  }`
      : ''
  }
  vec3 l, r, o, u, c;
  ${
    flies
      ? `// what one flies past at great speed streams by, the more the further from where one heads for:
  // that is smeared, and has no edges to be kept
  vec2 off = at - u_rush.xy;
  float streams = u_rush.z > 0.0 ? smoothstep(0.3, 0.75, length(off * vec2(1.0, 0.7))) * u_rush.z : 0.0;
  if (streams > 0.0) {
    float roll = grain(gl_FragCoord.xy);
    // it is looked at every three points of the way, or six times where that is a long one
    vec2 way = off * (streams * 0.09);
    float n = clamp(ceil(length(way * u_point.zw) / 3.0), 2.0, 6.0);
    way /= n;
    c = read(at);
    for (float i = 1.0; i <= n; i++) c += read(at - way * (i - roll));
    c /= n + 1.0;
  } else {`
      : ''
  }
  ${
    own
      ? `ivec2 p = ivec2(gl_FragCoord.xy);
  c = seen(p); l = seen(p - ivec2(1, 0)); r = seen(p + ivec2(1, 0)); o = seen(p - ivec2(0, 1)); u = seen(p + ivec2(0, 1));`
      : 'c = curved(at, l, r, o, u);'
  }
  // a point that is brighter or darker than all about it is one that flickers with the next step: it
  // comes most of the way to them
  vec3 low = min(min(l, r), min(o, u)), high = max(max(l, r), max(o, u));
  c = mix(c, clamp(c, low, high), 0.7);
  // its edges a little crisper, where there is room for that between black and white (as green tells,
  // which is most of what one sees): not by much, or each has a seam of its own that flickers
  float dark = min(c.g, low.g), light = max(c.g, high.g);
  float k = sqrt(clamp(min(dark, 1.0 - light) / max(light, 1e-3), 0.0, 1.0)) * ${own ? '-0.05' : '-0.1'};
  c = clamp((c + (l + r + o + u) * k) / (1.0 + 4.0 * k), 0.0, 1.0);
  ${flies ? '}' : ''}
  ${bends ? 'c += press * 0.05;' : ''}
  vec3 g = texture(u_lit, at).rgb * u_glows;
  // light is laid over light: what is missing to white is filled up, and never more than that
  if (g.r + g.g + g.b > 0.01) c = sqrt(1.0 - (1.0 - c * c) * (1.0 - min(g * g * 1.9, 1.0)));
  vec2 q = v_uv - 0.5;
  c *= 1.0 - dot(q, q) * 0.2;
  // a sky without steps
  o_color = vec4(c + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
}
