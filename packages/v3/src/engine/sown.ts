import { OFF } from './edges';
import { RIMS, SQUARE } from './painter';
import { CLOUDED, HAZE, HEAD, LIGHTS, LIVING, SHADE, SHOWN } from './shaders';
import { TRODDEN } from './trodden';

/**
 * Each blade of the grass (blades.ts), worked out once and before the picture is begun: where it stands, how the
 * wind and what went over it have it lean, how high it is and what colour it has. That is a point of a table of
 * four whole numbers, and in the picture its corners only look it up there. They worked all of it out by
 * themselves first, four of them for each blade, and a phone's chip goes through the corners of a picture twice:
 * that made it a fifteenth of all that a picture took.
 */

/** So many blades to a side of a square of the ground, one to each cell of it. */
export const SIDE = 20;
/** A square is told of in quarters, so many blades to a side: more of what is not in the picture, or where
 * nothing grows, is left out before the chip hears of it. */
export const PART = SIDE / 2;
/** Where it grows in tufts, one is so many of them by as many, and so many of those go to a side of a
 * square. */
export const TUFT = 5;
export const TUFTS = SIDE / TUFT;
/** What is told of each quarter, or tuft: which square it is in, two numbers; which of its quarters it is, or
 * of its tufts, and in which list (from `ROLE` on); and which pictures of the ground are that square's own (from
 * `PAGES` on the fine one). */
export const EACH = 4;
export const PAGES = 9;
export const ROLE = 4;
/** The most waves of air that go through it at once, and how fast they go. */
export const BLOWN = 4;
const SPEED = 620;

/** When each blade of a quarter goes, the first of them near by, the last far off: two next to each
 * other never do at once. */
const RANK = [0.7548777, 0.5698403] as const;
const rank = (cell: number): number =>
  ((cell % PART) * RANK[0] + Math.floor(cell / PART) * RANK[1]) % 1;
/** The further off a quarter is, the fewer of its blades are there. So there are lists of all of them and of
 * those that stay longest, as many as make a square with so many to a side: even numbers, as a chip works out four
 * points at a time, two by two. */
export const WIDTHS = [PART, 8, 6, 4] as const;
export const LISTS = WIDTHS.length;
/** The blades of a quarter in the order in which they stay. */
const STAY = Array.from({ length: PART * PART }, (_, i) => i).sort((i, j) => rank(i) - rank(j));
/** How many of them all, 0 to 1, there may be left for each list to have every one of those. */
export const SHARES = WIDTHS.map((n) => (n < PART ? rank(STAY[n * n]!) : 1));
/** Which blade lies where in the square of a quarter in the table, row by row: the square of a shorter list is a corner
 * of that of a longer one. */
export const PLACES: readonly number[] = (() => {
  const all: number[] = [];
  let next = 0;
  for (const n of [...WIDTHS].reverse())
    for (let i = 0; i < n * n; i++) all[(i % n) + Math.floor(i / n) * PART] ??= STAY[next++]!;
  return all;
})();

/** There are so many quarters side by side in the table, and it is so many points high at first. A list takes so many
 * points to a side for each of them; the last one is that of the tufts. */
export const ROW = 64;
export const TALL = 256;
export const TILES = [...WIDTHS, TUFT + 1] as const;

/** How finely all of it is told: a foot from a corner of the world not far off on, by so many steps to a block; how
 * far over the tip is, and half how broad the blade, by so many; how high; and how many points of the picture
 * it is from side to side, and up. */
export const FINE = { foot: 16, lean: 256, broad: 64, tip: 1024, wide: 8, tall: 8 } as const;
/** That corner lies so many blocks to the south-west of the square the eye is over. */
export const BACK = 2048;
/** Colours go up to here. */
const MOST = 1.25;
const f = (v: number): string => v.toFixed(8);

/** One quarter: a square of the table. */
export const SOWN_VS = `${HEAD}
layout(location=0) in ivec4 a_part;    // its square; which of its quarters this is, or of its tufts, and in which list; its pictures
uniform ivec3 u_lists[${TILES.length}];       // of each list: how many points a side one has there, in which row they begin, and which is the first
uniform float u_rows;          // how high the table is
flat out ivec4 v_part;
flat out ivec2 v_from;
void main() {
  ivec3 list = u_lists[a_part.z >> ${ROLE}];
  int one = gl_VertexID - list.z;
  v_part = ivec4(a_part.xy, a_part.z & ${(1 << ROLE) - 1}, a_part.w & 0xffff);
  v_from = ivec2(one % ${ROW}, one / ${ROW}) * list.x + ivec2(0, list.y);
  gl_PointSize = float(list.x);
  gl_Position = vec4((vec2(v_from) * 2.0 + gl_PointSize) / vec2(${(ROW * PART).toFixed(1)}, u_rows) - 1.0, 0.0, 1.0);
}`;

/** One blade: a point of it. */
export const SOWN_FS = `${HEAD}
${LIGHTS}
flat in ivec4 v_part;
flat in ivec2 v_from;
out highp uvec4 o_blade;
uniform vec2 u_base;           // the corner of the world feet are told from
uniform vec4 u_looks;          // which way the eye looks over the ground; how far down, and along it
uniform float u_point;         // how broad a point of the picture is one block off
uniform float u_reach;         // how far off there are any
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
const int PLACES[${PLACES.length}] = int[${PLACES.length}](${PLACES.join()});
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
  int near = v_part.w >> ${PAGES};
  return near > 0 ? textureLod(u_near, vec3(at, near - 1), 2.0) : textureLod(u_paint, vec3(at, v_part.w), 1.0);
}
// how something level looks out in the sun, as the ground is painted (painter.ts)
vec3 sunny(vec3 c) { return shown((c + 0.022) * SUN * u_sun.z + (c + 0.035) * SKY); }
// how unlike two colours are, whatever light there is on them
float unlike(vec3 a, vec3 b) { return distance(a / dot(a, vec3(1.0)), b / dot(b, vec3(1.0))); }
// a number that is not under 0, in so many steps and no more than there is room for
uint told(float v, float steps, float most) { return uint(min(v * steps + 0.5, most)); }
void main() {
  // (one that is not there has neither breadth nor height)
  o_blade = uvec4(0u);
  bool tufts = u_tufts > 0.0;
  ivec2 here = ivec2(gl_FragCoord.xy) - v_from;
  int cell = PLACES[here.x + here.y * ${PART}];
  ivec2 q = tufts ? ivec2(v_part.z % ${TUFTS}, v_part.z / ${TUFTS}) * ${TUFT} + here
    : ivec2(v_part.z & 1, v_part.z >> 1) * ${PART} + ivec2(cell % ${PART}, cell / ${PART});
  ivec2 own = v_part.xy * ${SIDE} + q;
  uint seed = uint(own.x * 7919 + own.y * 104729);
  vec4 roll = dice(seed), more = dice(seed), whose = vec4(0.0);
  vec2 l = (vec2(q) + roll.xy) * ${(SQUARE / SIDE).toFixed(3)}, core = vec2(0.0), heart = l;
  if (tufts) {
    // each of its place and size, and more of them here than there
    ivec2 one = v_part.xy * ${TUFTS} + q / ${TUFT};
    uint its = uint(one.x * 6151 + one.y * 98317) + 7u;
    whose = dice(its);
    heart = (vec2(q / ${TUFT}) + 0.2 + 0.6 * whose.xy) * ${((SQUARE / SIDE) * TUFT).toFixed(3)};
    core = vec2(q % ${TUFT}) - ${((TUFT - 1) / 2).toFixed(1)} + roll.xy - 0.5;
    l = heart + core * (0.7 + 0.7 * whose.w);
  }
  vec2 foot = vec2(v_part.xy * ${SQUARE}) + l, by = foot - u_under[0].xy;
  if (all(lessThan(abs(vec2(dot(by, u_under[0].zw), dot(by, vec2(-u_under[0].w, u_under[0].z)))), u_under[1].xy))) return;
  float far = distance(vec3(foot, 0.0), u_eye);
  float stays = (1.0 - smoothstep(0.5, 1.0, far / u_reach)) * 1.25 * (tufts ? 1.0 : u_many)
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
  float stands = high * (1.0 - 0.8 * flat_);
  // the further over, the lower
  lean *= stands / sqrt(1.0 + 0.6 * dot(lean, lean));
  float tip = stands / sqrt(1.0 + 0.6 * dot(lean, lean) / (stands * stands + 0.01));
  vec3 falls = moving(throws(vec3(foot, 1.5) + u_sun * 0.4));
  float sun = thins(falls.xy, textureLod(u_shadow, falls, 0.0));
  vec3 color = living(t.rgb * mix(t.a * u_dusk, vec3(1.0), sun), foot, vec3(foot, 0.0) - u_eye, 9.0);
  if (tufts) {
    // some green, some dry, in the light there is on the ground; far off they go over into that
    vec3 own = sunny(u_of[fract(whose.x * 7.0 + 0.22 * more.z) < 0.5 ? 2 : 3]) * (dot(color, vec3(1.0)) / dot(on, vec3(1.0)));
    color = mix(own, color, smoothstep(0.65, 1.0, far / u_reach));
  }
  color = hazed(color * clouded(foot), far) * (0.95 + 0.12 * more.w);
  // at least a block and a quarter broad, and a point and a half of the picture
  float wide = max(1.25, far * u_point * 1.5), points = 1.0 / (far * u_point);
  float tall = dot(lean, u_looks.xy) * u_looks.z + tip * u_looks.w;
  uvec2 from = uvec2((foot - u_base) * ${FINE.foot.toFixed(1)});
  uvec2 over = uvec2(clamp(lean, -7.9, 7.9) * ${FINE.lean.toFixed(1)} + 2048.5);
  uvec3 of = uvec3(clamp(color / ${MOST}, 0.0, 1.0) * 511.0 + 0.5);
  o_blade = uvec4(
    from.x | (from.y << 16),
    over.x | (over.y << 12) | (told(wide * 0.5, ${FINE.broad.toFixed(1)}, 255.0) << 24),
    // it is darker at the foot, where little light gets to, and paler at the tip: not what lies flat
    of.r | (of.g << 9) | (of.b << 18) | (told(smoothstep(0.5, 3.5, stands), 31.0, 31.0) << 27),
    told(tip, ${FINE.tip.toFixed(1)}, 16383.0) | (told(wide * points, ${FINE.wide.toFixed(1)}, 255.0) << 14)
      | (told(max(tall * points, 0.2), ${FINE.tall.toFixed(1)}, 1023.0) << 22));
}`;

/** What is drawn of each: its four corners. */
export const BLADES_VS = `${HEAD}
layout(location=0) in ivec2 a_place;   // where it lies in the square of its quarter
layout(location=1) in vec2 a_on;       // which corner of it: to its one side or the other, and at its foot or its tip
layout(location=2) in vec3 a_tone;     // how much brighter it is there
uniform ivec2 u_list;          // how many points a side a quarter has in the table, and in which row the first is
uniform vec2 u_across;         // which way is across the picture
uniform mat4 u_at;             // from where a foot is told from into the picture
uniform highp usampler2D u_sown;
out mediump vec3 v_color;
out mediump vec3 v_off;        // how many points of the picture it is to its left side, its right one and its tip
void main() {
  uvec4 all = texelFetch(u_sown, ivec2(gl_InstanceID % ${ROW}, gl_InstanceID / ${ROW}) * u_list.x + ivec2(a_place.x, a_place.y + u_list.y), 0);
  vec2 lean = vec2(all.y & 4095u, (all.y >> 12) & 4095u) * ${f(FINE.foot / FINE.lean)} - ${((2048 * FINE.foot) / FINE.lean).toFixed(1)};
  float broad = float(all.y >> 24) * ${f(FINE.foot / FINE.broad)};
  gl_Position = u_at * vec4(vec2(all.x & 65535u, all.x >> 16) + lean * a_on.y + u_across * (broad * a_on.x),
    float(all.w & 16383u) * a_on.y, 1.0);
  vec3 color = vec3(all.z & 511u, (all.z >> 9) & 511u, (all.z >> 18) & 511u) * ${f(MOST / 511)};
  v_color = color + color * a_tone * (float(all.z >> 27) * ${f(1 / 31)});
  float wide = float((all.w >> 14) & 255u) * ${f(1 / FINE.wide)}, tall = float(all.w >> 22) * ${f(1 / FINE.tall)};
  v_off = vec3(max(vec2(a_on.x, -a_on.x), 0.0) * wide, tall - tall * a_on.y);
}`;

export const BLADES_FS = `${HEAD}
${OFF}
in mediump vec3 v_color;
in mediump vec3 v_off;
out vec4 o_color;
// (its foot goes over into the ground)
void main() { o_color = vec4(v_color, ends(off(v_off))); }`;
