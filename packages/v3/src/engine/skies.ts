import { ROUGHLY } from './digits';
import { pow } from './exact';
import type { Vec3 } from './math';
import { HEAD, UNDERFOOT } from './shaders';

/**
 * The sky over a world that is looked at from all round, in the colours that world gives it: it goes
 * over from one low down to one high up, and is another one where the sun is. In it stand the sun, or
 * a moon, made of blocks, banks of clouds far off and a few nearer by, and, where a world has them,
 * stars, the lights of the north and a rainbow. All colours are as the screen shows them, not as light.
 */
export interface Sky {
  /** Where it meets the land: away from the sun, and right under it. */
  readonly low: Vec3;
  readonly warm: Vec3;
  /** A hand above that, how far up that is (0 to 1), and straight up. */
  readonly mid: Vec3;
  readonly rise: number;
  readonly high: Vec3;
  /** The sun or the moon in it: which way it is, if that is not where the light comes from; what colour
   * it has; half of what it takes up, in radians; and how much the sky about it glows. A `moon` has
   * dark spots, and no light runs over from it. */
  readonly disc?: { readonly at: Vec3; readonly color: Vec3; readonly big: number };
  readonly glow: number;
  readonly moon?: boolean;
  /** The clouds: their sides in the sun, what of them lies in the shade, how much of the sky there are
   * over one (0 to 1), how many stand far off round it all, and how high those are, in blocks. */
  readonly clouds: {
    readonly lit: Vec3;
    readonly dull: Vec3;
    readonly many: number;
    readonly banks: number;
    readonly tall?: number;
  };
  /** Where there is no air: the colours of the clouds of light between the stars, the band of them that
   * goes over it all first, and how bright they are (engine/space.ts). */
  readonly milk?: { readonly of: readonly [Vec3, Vec3, Vec3]; readonly much: number };
  /** How many stars there are, how bright the lights of the north, how bright a rainbow is: 0 to 1. */
  readonly stars?: number;
  readonly lights?: number;
  readonly bow?: number;
}

/** A blue sky low down, as the screen shows it, and what is far off with it. */
export const LOW: Vec3 = [0.7, 0.89, 0.99];

/** A clear day, a few clouds in it. */
export const CLEAR: Sky = {
  low: LOW,
  warm: [0.8, 0.92, 0.98],
  mid: [0.36, 0.68, 0.96],
  rise: 0.15,
  high: [0.13, 0.46, 0.9],
  glow: 0.35,
  clouds: { lit: [1, 1, 1], dull: [0.66, 0.81, 0.95], many: 0.4, banks: 13 },
};

/** The sky where there is no air (engine/space.ts). */
export const DARK: Sky = {
  // (what is far off goes over into that)
  low: [0.34, 0.36, 0.49],
  warm: [0.34, 0.36, 0.49],
  mid: [0.02, 0.02, 0.07],
  rise: 0.2,
  high: [0.012, 0.016, 0.043],
  glow: 0.3,
  clouds: { lit: [1, 1, 1], dull: [1, 1, 1], many: 0, banks: 0 },
  milk: {
    of: [
      [0.62, 0.56, 0.98],
      [0.2, 0.36, 0.92],
      [0.6, 0.24, 0.72],
    ],
    much: 0.62,
  },
};

/** How many blocks it is from the middle of the sun to its edge. */
const FINE = 7;

/** The sky as the shaders are told it: eleven times three numbers. */
export const SKY_ROWS = 11;
export function tellsSky(sky: Sky, sun: Vec3): Float32Array {
  const { low, warm, mid, high, rise, disc, glow, clouds, moon } = sky;
  const at = disc?.at ?? sun;
  const flat = Math.hypot(at[0], at[1]) || 1;
  return Float32Array.from([
    ...low,
    ...warm,
    ...mid,
    ...high,
    ...(disc?.color ?? [1, 0.98, 0.9]),
    ...clouds.lit,
    ...clouds.dull,
    ...at,
    // which way that is on the ground, and how far up the middle one is
    ...[at[0] / flat, at[1] / flat, rise],
    ...[Math.tan(disc?.big ?? 0.045), moon ? 0 : glow, moon ? 1 : 0],
    ...[sky.stars ?? 0, sky.lights ?? 0, sky.bow ?? 0],
  ]);
}

/** What colour the sky has low down one way: whatever is far off that way goes over into that. */
export const LOWLY = `
uniform vec3 u_sky[${SKY_ROWS}];
#define LOW u_sky[0]
#define WARM u_sky[1]
#define MID u_sky[2]
#define HIGH u_sky[3]
#define DISC u_sky[4]
#define LIT u_sky[5]
#define DULL u_sky[6]
#define DISC_AT u_sky[7]
#define TOWARDS u_sky[8].xy
#define RISE u_sky[8].z
#define BIG u_sky[9].x
#define GLOW u_sky[9].y
#define MOON u_sky[9].z
#define STARS u_sky[10].x
#define NORTH u_sky[10].y
#define BOW u_sky[10].z
mediump vec3 lowly(vec3 way) {
  mediump float k = 0.5 + 0.5 * dot(way.xy, TOWARDS) * inversesqrt(dot(way.xy, way.xy) + 1e-6);
  return mix(LOW, WARM, k * k * k);
}
`;

/** How far round it is one way, -0.5 to 0.5, near enough for a sheet that goes all the way round; and
 * the glow about the sun, a wide one and a small one: powers, but of so many as one gets to by
 * squaring. A chip takes long over what it would have to look up. */
export const ROUND = `
float turned(vec2 d) {
  vec2 a = abs(d);
  float t = min(a.x, a.y) / max(max(a.x, a.y), 1e-6), s = t * t;
  float r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * t + t;
  if (a.y > a.x) r = 1.57079637 - r;
  if (d.x < 0.0) r = 3.14159274 - r;
  return (d.y < 0.0 ? -r : r) * 0.15915494;
}
vec2 glows(float t) {
  float a = t * t, b = a * a, c = b * b, d = c * c, e = d * d, f = e * e, g = f * f;
  return vec2(d * b * a, g * e);
}
`;

/** A number that belongs to a place on something laid out flat. */
export const ROLLED = `
float rolled(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
`;

/** Stars lie on the six sides of a box round it all, a try for each square of them. */
export const STARRY = `
mediump vec3 starry(vec3 way, float more) {
  vec3 a = abs(way);
  vec2 at;
  float side;
  if (a.x > a.y && a.x > a.z) { at = way.yz / a.x; side = way.x > 0.0 ? 1.0 : 2.0; }
  else if (a.y > a.z) { at = way.xz / a.y; side = way.y > 0.0 ? 3.0 : 4.0; }
  else { at = way.xy / a.z; side = way.z > 0.0 ? 5.0 : 6.0; }
  vec2 q = at * 46.0;
  vec3 cell = vec3(floor(q), side);
  if (rolled(cell) < 0.86 - more) return vec3(0.0);
  float bright = rolled(cell + 11.0);
  bright *= bright;
  vec2 mid = 0.2 + 0.6 * vec2(rolled(cell + 23.0), rolled(cell + 37.0));
  vec2 d = abs(fract(q) - mid);
  if (max(d.x, d.y) > 0.035 + 0.075 * bright) return vec3(0.0);
  return (0.35 + 0.75 * bright) * mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.86, 0.66), rolled(cell + 41.0));
}
`;

export const SKY_VS = `${HEAD}
uniform mat3 u_ways;           // to the right, up and ahead, as far as the picture's edges
out vec3 v_way;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  v_way = u_ways * vec3(p, 1.0);
  gl_Position = vec4(p, 1.0, 1.0);
}`;

/** How big the blocks of the clouds are that lie over one, how thick a cloud is, how high it is up,
 * and how far the wind takes it in a second; and after how many blocks they begin anew. */
export const CLOUD = { size: 110, thick: 60, high: 760, goes: [13, 6], round: 64 } as const;

/** The clouds far off stand on the horizon: they are painted once, as blocks, on a sheet that goes all
 * the way round, so many of them, and so many up, each as high as it is broad at the horizon. A second
 * of wind turns it by that much. */
export const BANKS = { round: 1024, high: 72, goes: 0.00012 } as const;
/** In how many rows they stand, the furthest off first: how much of the air there is before one of
 * them, how big it is beside those that are nearest, how many there are, and how high its foot is. */
const ROWS = [
  { air: 0.5, size: 0.34, share: 1.6, foot: 3 },
  { air: 0.28, size: 0.6, share: 1, foot: 6 },
  { air: 0.06, size: 1, share: 0.55, foot: 10 },
] as const;

/** What of that sheet has which colour, and where there is nothing of a cloud. The sun stands `at`. */
export function banks({ clouds, low, warm, disc, lights }: Sky, sun: Vec3): Uint8Array {
  const { round, high } = BANKS;
  const out = new Uint8Array(round * high * 4);
  const { lit, dull, tall = 21 } = clouds;
  const at = disc?.at ?? sun;
  const east = (Math.atan2(at[1], at[0]) / (Math.PI * 2)) * round;
  if (lights) folds(out);
  let n = 0;
  const roll = (): number => rolls(n++);
  for (const { air, size, share, foot } of ROWS) {
    const many = Math.round(clouds.banks * share);
    for (let c = 0; c < many; c++) {
      const r = tall * size * (0.6 + roll() * 0.7);
      const x = ((c + roll() * 0.75) / many) * round;
      const z = Math.round(foot * (0.6 + roll() * 0.8));
      // which side of it the sun is on, seen from here, and whether that shines at it from behind
      const turn = ((x - east) / round) * Math.PI * 2;
      // only small ones ever stand before that
      const by = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
      if (disc && r > 8 && by < disc.big + (r * 9) / round) continue;
      const side = Math.sin(turn) * 1.4;
      const behind = Math.max(0, Math.cos(turn));
      const near = pow(Math.cos(turn) * 0.5 + 0.5, 3);
      const there = low.map((v, i) => v + (warm[i]! - v) * near);
      // a flat heap, and a few round ones upon it
      const heaps = [{ x, y: z, r: r * 0.5, wide: 3.1 }];
      for (let k = 2 + Math.floor(roll() * 4); k > 0; k--) {
        const u = (roll() - 0.5) * 2;
        const h = (0.32 + roll() * 0.34) * (1.15 - 0.55 * Math.abs(u));
        heaps.push({ x: x + u * r * 1.15, y: z + r * h * 0.55, r: r * h, wide: 1.25 });
      }
      // how deep inside of it each point about it lies, with room for the ones that are looked at from
      // those at its edge
      const half = Math.ceil(r * 2);
      const [from, wide] = [Math.floor(x) - half - 2, half * 2 + 6];
      const rows = Math.min(high, Math.ceil(z + r * 1.6)) - z;
      const deep = new Float32Array(wide * (rows + 2)).fill(-1);
      for (const h of heaps) heaped(deep, wide, h.x - from, h.y - z, h.r, h.wide);
      const look = { towards: Math.round(side * 1.6) + wide * 2, r, behind };
      const tints = { lit, dull, there, air };
      for (let v = 0; v < rows; v++)
        for (let i = 2; i < wide - 2; i++) {
          const t = deep[i + v * wide]!;
          if (t <= 0) continue;
          const u = i + from;
          const o = ((((u % round) + round) % round) + (v + z) * round) * 4;
          tinted(out, o, tints, bright(deep, i + v * wide, v, look, u * 7 + (v + z) * 131), v + z);
        }
    }
  }
  return out;
}

/** A round heap goes into those that say how deep inside of a cloud a point is: `x`, `y` where its
 * middle is among them, `flat` how much broader it is than high. */
function heaped(
  deep: Float32Array,
  wide: number,
  x: number,
  y: number,
  r: number,
  flat: number,
): void {
  for (let k = 0, u = 0, v = 0; k < deep.length; k++) {
    const dx = (u - x) / flat;
    const dy = v - y;
    const t = 1 - Math.sqrt(dx * dx + dy * dy) / r;
    if (t > deep[k]!) deep[k] = t;
    if (++u === wide) {
      u = 0;
      v++;
    }
  }
}

/** How bright a point of a cloud is, `v` up from its foot: what looks up and to the sun is bright, its
 * foot is flat and lies in the shade. */
function bright(
  deep: Float32Array,
  k: number,
  v: number,
  { towards, r, behind }: { towards: number; r: number; behind: number },
  dice: number,
): number {
  const t = deep[k]!;
  let light = 0.42 + (t - deep[k + towards]!) * r * 0.13 + v / (r * 3.2) - behind * 0.25;
  if (behind > 0.4 && t * r < 1.3) light = 1;
  if (v < 2) light -= 0.22;
  return Math.round(Math.min(1, Math.max(0, light)) * 5) / 5 + (rolls(dice) - 0.5) * 0.06;
}

/** What colour it has then, `up` over the horizon. */
function tinted(
  out: Uint8Array,
  o: number,
  { lit, dull, there, air }: { lit: Vec3; dull: Vec3; there: readonly number[]; air: number },
  light: number,
  up: number,
): void {
  const haze = Math.min(1, air + 0.5 / (1 + up * 0.3));
  for (let c = 0; c < 3; c++) {
    const seen = dull[c]! + (lit[c]! - dull[c]!) * light;
    out[o + c] = Math.min(1, Math.max(0, seen + (there[c]! - seen) * haze)) * 255;
  }
  out[o + 3] = 255;
}

/** Where on the sheet it says how the lights of the north hang: between its last two rows. */
const FOLDS = ((BANKS.high - 1) / BANKS.high).toFixed(5);
/** Paint that, once round the sky: how high their feet hang there, how bright a ray is and how bright
 * they are about there. Two of it that go past one another make folds that never come again. */
function folds(out: Uint8Array): void {
  const { round, high } = BANKS;
  const ray = (i: number): number => rolls(Math.floor(i) % Math.floor(round / 5));
  for (let i = 0; i < round; i++) {
    const a = (i / round) * Math.PI * 2;
    const t = (i / 5) % 1;
    const row = [
      0.5 + 0.26 * Math.sin(a + 0.3) + 0.15 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 7 + 2),
      ray(i / 5) * (1 - t) + ray(i / 5 + 1) * t,
      0.5 + 0.32 * Math.sin(a * 2 + 1.7) + 0.18 * Math.sin(a * 5),
      // (there is no cloud there)
      0,
    ];
    for (const j of [high - 2, high - 1])
      out.set(
        row.map((v) => v * 255),
        (i + j * round) * 4,
      );
  }
}

/** The dice those are thrown with: the same ones each time. */
function rolls(i: number): number {
  let n = Math.imul(Math.floor(i) + 101, 374761393);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export const SKY_FS = `${HEAD}
uniform mediump sampler2D u_things;    // the clouds far off, as they are painted
uniform mediump sampler2D u_clouds;    // where there are some over one
uniform vec3 u_eye;
uniform vec3 u_sun;
uniform float u_time;
in vec3 v_way;
out vec4 o_color;
${UNDERFOOT}
${LOWLY}
${ROLLED}
${STARRY}
${ROUND}
bool cloud(vec2 c) {
  return texelFetch(u_clouds, ivec2(c) & ${CLOUD.round - 1}, 0).r > 0.5;
}
${ROUGHLY}
void main() {
  highp vec3 way = normalize(v_way);
  vec3 foot;
  if (underfoot(u_eye, way, foot)) {
    o_color = vec4(foot, 0.0);
    return;
  }
  // below where it meets the land one looks into a mirror, if there is anything to be seen at all:
  // ice, and clouds are soft in there
  bool mirror = way.z < 0.0;
  highp float up = way.z = abs(way.z);
  float mid = smoothstep(0.0, RISE, up), top = smoothstep(RISE * 0.5, 0.85, up);
  vec3 c = mix(mix(lowly(way), MID, mid), HIGH, top);
  float own = 0.0;

  if (STARS > 0.0 && !mirror) c += starry(way, 0.06 * STARS) * STARS * smoothstep(0.0, 0.05, up);

  // the lights of the north hang down in folds, one behind the other, green at their feet
  if (NORTH > 0.0) {
    highp float a = turned(way.xy) + 0.5;
    vec3 all = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      highp float k = float(i);
      highp float many = 190.0 - 30.0 * k;
      highp float s = (floor(a * many) + 0.5) / many;
      vec3 x = textureLod(u_things, vec2(s + k * 0.31 + u_time * 0.0013, ${FOLDS}), 0.0).rgb;
      vec3 y = textureLod(u_things, vec2(k * 0.17 - s * 2.0 + u_time * 0.0019, ${FOLDS}), 0.0).rgb;
      highp float t = (up - 0.075 - 0.075 * k - 0.09 * (x.r + y.r - 1.0)) / (0.3 + 0.12 * k);
      if (t < -0.03 || t > 1.6) continue;
      float less = min(1.0 - 0.62 * t, 1.0);
      less *= less;
      float light = smoothstep(-0.03, 0.05, t) * less * less * (0.2 + 0.55 * x.g + 0.5 * y.g) * (0.3 + 0.7 * x.b);
      all += light * mix(vec3(0.10, 1.0, 0.52), vec3(0.62, 0.24, 1.0), smoothstep(0.05, 0.75, t)) * (0.95 - 0.2 * k);
    }
    // (one looks for them in the ice, as so little of the sky itself is in the picture)
    c += (1.0 - c) * min(all * NORTH * (mirror ? 1.7 : 1.1), 1.0);
  }

  // the sun, or the moon, in blocks, and the light that spreads about it
  highp float ahead = dot(way, DISC_AT);
  if (ahead > 0.7) {
    vec2 glow = glows(ahead);
    c += (1.0 - c) * DISC * (GLOW * (0.75 * glow.x + 0.6 * glow.y));
  }
  if (ahead > 0.8 && 1.0 - ahead * ahead < 1.3 * BIG * BIG) {
    highp vec3 right = normalize(cross(DISC_AT, vec3(0.0, 0.0, 1.0)));
    highp vec2 p = vec2(dot(way, right), dot(way, cross(right, DISC_AT))) / (ahead * BIG);
    highp vec2 on = floor(p * ${FINE.toFixed(1)});
    highp vec2 mid = (on + 0.5) / ${FINE.toFixed(1)};
    if (dot(mid, mid) < 1.0) {
      vec3 seen = DISC;
      if (MOON > 0.5) seen *= rolled(vec3(floor(on * 0.5 + 40.0), 9.0)) > 0.66 ? 0.8 : 0.94 + 0.06 * rolled(vec3(on, 2.0));
      c = seen;
      own = MOON > 0.5 ? 0.12 : 0.5;
    }
  }

  // a rainbow stands across from the sun
  if (BOW > 0.0) {
    highp float t = dot(way, vec3(-TOWARDS * 0.9998, -0.02));
    if (t < 0.8253 && t > 0.7744) {
      float b = floor((acos(t) - 0.60) / 0.085 * 6.0);
      vec3 hue = b < 1.0 ? vec3(0.55, 0.30, 0.95) : b < 2.0 ? vec3(0.20, 0.45, 1.0) : b < 3.0 ? vec3(0.15, 0.85, 0.45)
        : b < 4.0 ? vec3(1.0, 0.92, 0.20) : b < 5.0 ? vec3(1.0, 0.58, 0.12) : vec3(1.0, 0.22, 0.22);
      c = mix(c, hue, BOW * smoothstep(0.0, 0.06, up));
    }
  }

  // the clouds far off
  highp float high = up * ${(BANKS.round / 6.2831853 / BANKS.high).toFixed(5)};
  if (high < 1.0) {
    highp vec2 sheet = vec2(turned(way.xy) + u_time * ${BANKS.goes.toFixed(6)}, high);
    vec4 t = mirror ? textureLod(u_things, sheet, 0.0)
      : texelFetch(u_things, ivec2(int(fract(sheet.x) * ${BANKS.round.toFixed(1)}) & ${BANKS.round - 1}, int(sheet.y * ${BANKS.high.toFixed(1)})), 0);
    c = mix(c, t.rgb / max(t.a, 0.01), t.a * 0.96);
    own *= 1.0 - t.a;
  }

  // clouds of blocks over one: along the way through the sheet they lie in, from one to the next
  if (up > 0.1) {
    highp float low = (${CLOUD.high.toFixed(1)} - u_eye.z) / up;
    highp float more = ${CLOUD.thick.toFixed(1)} / up;
    highp vec2 at = (u_eye.xy + vec2(${CLOUD.goes.map((v) => v.toFixed(1)).join()}) * u_time + way.xy * low) / ${CLOUD.size.toFixed(1)};
    highp vec2 go = way.xy / ${CLOUD.size.toFixed(1)};
    if (mirror) {
      float k = smoothstep(0.3, 0.85, textureLod(u_clouds, at / ${CLOUD.round.toFixed(1)}, 0.0).r);
      o_color = vec4(mix(c, mix(DULL, LIT, 0.55), k * 0.7 * smoothstep(0.1, 0.24, up)), 0.0);
      return;
    }
    highp vec2 cell = floor(at);
    vec2 to = vec2(go.x > 0.0 ? 1.0 : -1.0, go.y > 0.0 ? 1.0 : -1.0);
    highp vec2 each = 1.0 / max(abs(go), 1e-5);
    highp vec2 next = (cell + max(to, 0.0) - at) / (go + sign(go) * 1e-6);
    float hit = cloud(cell) ? 1.0 : 0.0;
    vec3 seen = mix(DULL, LIT, 0.22);
    for (int i = 0; i < 7 && hit < 0.5; i++) {
      bool x = next.x < next.y;
      highp float t = x ? next.x : next.y;
      if (t > more) break;
      if (x) { cell.x += to.x; next.x += each.x; } else { cell.y += to.y; next.y += each.y; }
      if (cloud(cell)) {
        hit = 1.0;
        // a side of it, brighter where the sun gets to
        float light = x ? -to.x * u_sun.x : -to.y * u_sun.y;
        seen = mix(mix(DULL, LIT, 0.5), LIT, clamp(0.5 + light, 0.0, 1.0)) - 0.05 * (1.0 - t / more);
      }
    }
    c = mix(c, seen, hit * 0.96 * smoothstep(0.1, 0.24, up));
    own *= 1.0 - hit;
  }
  o_color = vec4(c, mirror ? 0.0 : edgy() ? says(own, 0.0, gl_FragCoord.xy) : says(own, 0.0, false));
}`;
