import { ROUGHLY } from './digits';
import { sq } from './exact';
import {
  CLOUDED,
  HAIR,
  HAZE,
  HEAD,
  HIGH,
  ICE,
  LIGHTS,
  LIVING,
  MIRRORED,
  PLACED,
  PLAINLY,
  RIM,
  SHADE,
  SHOWN,
  SHUT,
  TAKEN,
  THROWN,
  TOP,
} from './shaders';

/**
 * The ground is painted once, a square at a time, and kept: a picture of it from straight above,
 * four points and more to a block, with its light in it. It takes a while to work out all that
 * grows on it, how soft each shadow is and how dark it is under a tree; to look it up takes no time
 * at all. Only the shade of what moves is laid over it as it is drawn.
 *
 * A square is painted in two goes: first the light, coarser, then the colours.
 */

/** Blocks a side of a square, columns of its neighbours about it in the table it is painted from,
 * and how many blocks more than itself the light and the picture of it take in all round. */
export const SQUARE = 64;
export const PAD = 6;
export const RIMS = { light: 3, paint: 1 } as const;
/** Points of the light to a block. */
export const FINE = 2;

const side = (rim: number): string => (SQUARE + rim * 2).toFixed(1);

/** The table of columns, squares one below the other (engine/soils.ts), and what is told of the one that is painted:
 * how high all of it is, if that is alike, as no column says so then, or 0; and in which row it begins. */
const HIGH_AT = `
uniform usampler2D u_soil;
uniform vec2 u_high;
`;

/** A place in the table of columns: what its top is; how light it is (4 bits), and how many blocks
 * high what grows on it is (4 bits); how high it is. Of a square that is level (`u_high.x`) there is only what is
 * on top of each column, as nothing grows on it, and how light they are comes after all of those, two to a point
 * (engine/soil.ts, `inOne`). */
const SOIL = `${HIGH_AT}
uniform vec2 u_at;             // where the square's corner is in the world
const int PAD = ${PAD};
const int SIDE = ${SQUARE + PAD * 2};
uvec4 soil(ivec2 c) {
  c = clamp(c, ivec2(0), ivec2(SIDE - 1));
  return texelFetch(u_soil, ivec2(c.x, c.y + int(u_high.y)), 0);
}
// how light a column of a level one is, 0 to 15: none that lies outside the table
uint light(ivec2 c) {
  uint two = texelFetch(u_soil, ivec2((c.x >> 1) + (c.y & 1) * (SIDE >> 1), SIDE + (c.y >> 1) + int(u_high.y)), 0).r;
  return (c.x & 1) == 0 ? two & 15u : two >> 4;
}
`;

/** So many places all over a round, each as far from the next. */
const spread = (n: number): string => {
  const l = Array.from({ length: n }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / n);
    const a = i * 2.39996;
    return `vec2(${(Math.cos(a) * r).toFixed(3)}, ${(Math.sin(a) * r).toFixed(3)})`;
  });
  return `vec2[${n}](${l.join(', ')})`;
};

/** A square of the ground from above, under all that stands on it: its colour as lit, and its height
 * (engine/kept.ts, `rise`). */
export const FLOOR_FS = `${HEAD}
${HIGH_AT}
uniform mediump sampler2D u_mats;
in vec2 v_uv;
out vec4 o_color;
void main() {
  ivec2 c = ivec2(${PAD.toFixed(1)} + v_uv * ${SQUARE.toFixed(1)});
  uvec4 s = texelFetch(u_soil, ivec2(c.x, c.y + int(u_high.y)), 0);
  vec3 paint = texelFetch(u_mats, ivec2(s.r, 0), 0).rgb;
  o_color = vec4(paint * paint * (0.55 + 1.15 * u_sun.z), (float(s.b) + u_high.x - u_level) / ${TOP.toFixed(1)});
}`;

/**
 * How much of the sun gets to a place of the ground, and how much of the sky. The shade of a thing
 * is as soft as the thing is high above where it falls.
 */
export const LIGHT_FS = `${HEAD}
${LIGHTS}
${SOIL}
${SHADE}
${SHUT}
uniform sampler2D u_tops;      // the sun's map of what stands still, as it is: how high things are
uniform sampler2D u_round;
in vec2 v_uv;
out vec4 o_color;
const vec2 LOOK[10] = ${spread(10)};
const vec2 SOFT[24] = ${spread(24)};
void main() {
  vec2 g = v_uv * ${side(RIMS.light)} - ${RIMS.light.toFixed(1)};
  float z = float(soil(ivec2(floor(g)) + PAD).b) + u_high.x - u_level;
  vec2 at = u_at + g;
  vec3 q = throws(vec3(at, z) + u_sun * 0.5 + vec3(0.0, 0.0, 0.35));
  // how high above it what is in the way is, on the whole
  float n = 0.0, up = 0.0;
  for (int i = 0; i < 10; i++) {
    float d = textureLod(u_tops, (q.xy + LOOK[i] * 4.5) * u_stillAt, 0.0).r;
    if (d < q.z) { n++; up += (q.z - d) * ${(HIGH.half * 2).toFixed(1)}; }
  }
  float sun = 1.0;
  if (n > 0.0) {
    float wide = clamp(up / n * 0.05, 0.3, 4.5);
    sun = 0.0;
    for (int i = 0; i < 24; i++) sun += textureLod(u_still, vec3((q.xy + SOFT[i] * wide) * u_stillAt, q.z), 0.0);
    sun /= 24.0;
  }
  float sky = open(textureLod(u_round, at * u_stillAt, 0.0), z);
  o_color = vec4(sun, sky, 0.0, 1.0);
}`;

/** How far about a block one looks for what its ground is of on the whole: `soft` is how far on that
 * goes from all to half. */
const EVEN = { reach: 4, soft: 1.5 } as const;

/**
 * What the ground is of on the whole about each block: most of what lies near it, and by how much. A
 * ring or a line at a slant is a flight of steps, block by block; where the one is as much as the other
 * is a line that runs on smoothly. Holes have a height of their own, so those keep their steps.
 */
export const EVEN_FS = `${HEAD}
${SOIL}
in vec2 v_uv;
out vec4 o_color;
bool same(uvec4 a, uvec4 b) { return a.b == b.b && (a.g >> 4) == 0u; }
void main() {
  // (it lies beside others of its sort)
  ivec2 c = ivec2(v_uv * float(SIDE));
  uvec4 own = soil(c);
  o_color = vec4(float(own.r) / 255.0, 1.0, 0.0, 1.0);
  // nearly everywhere there is but one
  bool one = true;
  for (int i = 0; i < 24 && one; i++) {
    int k = i < 12 ? i : i + 1;
    uvec4 t = soil(c + ivec2(k % 5, k / 5) - 2);
    one = t.r == own.r || !same(t, own);
  }
  for (int i = 0; i < 8 && one; i++) {
    int k = i < 4 ? i : i + 1;
    uvec4 t = soil(c + (ivec2(k % 3, k / 3) - 1) * ${EVEN.reach});
    one = t.r == own.r || !same(t, own);
  }
  if (one) return;
  uint of[6];
  float much[6];
  int n = 0;
  float all = 0.0;
  for (int y = -${EVEN.reach}; y <= ${EVEN.reach}; y++)
    for (int x = -${EVEN.reach}; x <= ${EVEN.reach}; x++) {
      uvec4 t = soil(c + ivec2(x, y));
      if (!same(t, own)) continue;
      float w = exp(float(x * x + y * y) * ${(-0.5 / sq(EVEN.soft)).toFixed(4)});
      all += w;
      int k = 0;
      while (k < n && of[k] != t.r) k++;
      if (k == 6) continue;
      if (k == n) {
        of[n] = t.r;
        much[n] = 0.0;
        n++;
      }
      much[k] += w;
    }
  int best = 0;
  for (int k = 1; k < n; k++) if (much[k] > much[best]) best = k;
  float next = 0.0;
  for (int k = 0; k < n; k++) if (k != best) next = max(next, much[k]);
  o_color = vec4(float(of[best]) / 255.0, (much[best] - next) / all, 0.0, 1.0);
}`;

/** The picture itself. */
export const PAINT_FS = `${HEAD}
${LIGHTS}
${SHOWN}
${SOIL}
uniform mediump sampler2D u_mats;
uniform mediump sampler2D u_lit;       // the light, worked out before
uniform mediump sampler2D u_even;      // what the ground is of about each block, and by how much
uniform vec3 u_grows;          // how many points of the picture go to a block; what the stalks of what grows
                               // in this square are made of, and how high the highest of it is
uniform vec2 u_cell;           // the light and what the ground is of lie beside those of others: how many come before
                               // its own, and what part of all of them one is
in vec2 v_uv;
out vec4 o_color;
// how far behind it a thing hides the ground, for each block it is high: the eye looks down so steeply
const float BEHIND = 0.9;

// a number that belongs to a place, 0 to 1
float dice(ivec2 p) {
  uint h = uint(p.x + 65536) * 374761393u ^ uint(p.y + 65536) * 668265263u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) & 65535u) / 65535.0;
}
float tall(uvec4 s) { return float(s.g >> 4); }
// the colour of a material as it is laid; shade: how light its block is, 0 to 15; rolls: a grain, and a
// coarser one; line: whether that is the groove between two blocks
vec3 laid(int m, float shade, vec2 rolls, float line) {
  vec4 lay = texelFetch(u_mats, ivec2(m, 2), 0);  // how it is laid, its grain, its grooves
  rolls -= 0.5;
  if (lay.r > 0.75) shade += rolls.x * 5.0;
  else if (lay.r > 0.25) shade += rolls.x * 2.4 + rolls.y * 1.6;
  else shade += rolls.x * 2.0;
  vec3 color = texelFetch(u_mats, ivec2(m, 0), 0).rgb;
  color = color * color * (1.0 + (shade / 7.5 - 1.0) * lay.g);
  return lay.r < 0.25 ? color * (1.0 - 0.1 * lay.b * line) : color;
}
// how much higher the ground is there: where grass goes on in grass, or sand in sand, a step of one
// block hardly shows
float higher(uvec4 s, uvec4 than, bool soft) {
  float d = float(s.b) - float(than.b);
  if (!soft || d == 0.0 || texelFetch(u_mats, ivec2(s.r, 2), 0).r < 0.25) return d;
  return sign(d) * max(abs(d) - 0.8, 0.0);
}

void main() {
  vec2 g = v_uv * ${side(RIMS.paint)} + ${(PAD - RIMS.paint).toFixed(1)};
  ivec2 c = ivec2(floor(g));
  uvec4 S = soil(c);
  uint base = S.b;
  bool level = u_high.x > 0.0;       // then nothing grows there
  if (level) S.g = light(c);

  // ---- what grows to the south of a place hides it: the first of it one meets on the way down
  float z = 0.0;
  bool face = false;
  for (int i = level ? -1 : min(${PAD - 1}, int(u_grows.z)); i >= 0; i--) {
    uvec4 T = soil(ivec2(c.x, c.y - i));
    float t = tall(T);
    if (t == 0.0 || T.b != base) continue;
    float south = (g.y - float(c.y - i)) / BEHIND;
    if (t > south) { face = true; z = south; S = T; break; }
    if (t > south - 1.0 / BEHIND) { z = t; S = T; break; }
  }
  vec2 at = vec2(g.x, g.y - z * BEHIND);        // where on the ground it stands
  vec2 f = fract(at);
  ivec2 w = ivec2(floor(vec2(g.x, face ? z * 1.2 + 90.0 : g.y) * 4.0 + (u_at + 0.5) * 4.0)); // a grain
  float high = tall(S);

  bool soft = texelFetch(u_mats, ivec2(S.r, 2), 0).r > 0.25;
  vec2 rolls = vec2(dice(w), dice(ivec2(floor((g + u_at) * 2.0)) + 977));
  vec2 lit;
  float dark = 0.0, edge = 0.0, line = 0.0;

  // ---- the blocks about it: what is higher darkens the corner, where it goes down it has an edge
  if (level) {
    // (neither is there: only the groove between two blocks that lie side by side)
    vec2 l = step(f, vec2(0.25));
    line = max(l.x, l.y);
  } else if (!face) {
    ivec2 k = ivec2(floor(at));
    ivec2 to = ivec2(f.x < 0.5 ? -1 : 1, f.y < 0.5 ? -1 : 1);
    vec2 off = abs(f - 0.5) * 2.0;               // 0 in its middle, 1 at its edge
    uvec4 X = soil(k + ivec2(to.x, 0)), Y = soil(k + ivec2(0, to.y)), D = soil(k + to);
    vec3 up = vec3(higher(X, S, soft), higher(Y, S, soft), higher(D, S, soft)) + vec3(tall(X), tall(Y), tall(D)) - high;
    vec3 more = clamp(up, 0.0, 2.0) * 0.5;
    dark = max(max(more.x * off.x, more.y * off.y), more.z * off.x * off.y);
    vec2 less = step(up.xy, vec2(-0.5)) * step(0.5, off);
    edge = max(less.x, less.y);
    // the groove between two blocks that lie side by side
    vec2 l = step(f, vec2(0.25)) * step(abs(up.xy), vec2(0.5));
    line = max(l.x, l.y);
  } else dark = 0.75 * (1.0 - z / high);

  // ---- what it is made of
  vec3 color;
  if (high > 0.0) color = laid(face && z < high - 1.0 ? int(u_grows.y) : int(S.r), float(S.g & 15u), rolls, line);
  else {
    // the four blocks whose middles lie about it: how near each is, what the ground is of there and
    // how surely, what the block itself is of and how light
    vec2 q = g - 0.5;
    ivec2 i = ivec2(floor(q));
    vec2 k = q - vec2(i);
    vec4 near = vec4((1.0 - k.x) * (1.0 - k.y), k.x * (1.0 - k.y), (1.0 - k.x) * k.y, k.x * k.y);
    vec4 sure, shades;
    ivec4 of, own;
    for (int j = 0; j < 4; j++) {
      ivec2 p = i + ivec2(j & 1, j >> 1);
      uvec4 t = soil(p);
      vec4 e = texelFetch(u_even, ivec2(p.x + int(u_cell.x) * SIDE, p.y), 0);
      if (t.b != base || tall(t) > 0.0) near[j] = 0.0;
      of[j] = int(e.r * 255.0 + 0.5);
      sure[j] = e.g;
      own[j] = int(t.r);
      shades[j] = float(level ? light(p) : t.g & 15u);
    }
    // the two that come to most there
    int a = -1, b = -1;
    vec2 much = vec2(-9.0);
    for (int j = 0; j < 4; j++) {
      int m = of[j];
      if (near[j] == 0.0 || m == a || m == b) continue;
      float v = dot(near, mix(-sure, sure, equal(of, ivec4(m))));
      if (v > much.x) { b = a; a = m; much = vec2(v, much.x); }
      else if (v > much.y) { b = m; much.y = v; }
    }
    vec3 two[2];
    for (int j = 0; j < 2; j++) {
      int m = j == 0 ? a : b;
      if (m < 0) break;
      vec4 its = near * vec4(equal(own, ivec4(m)));
      float all = its.x + its.y + its.z + its.w;
      float shade = all > 0.0 ? dot(shades, its) / all : 7.0;
      // a sheet goes from light to dark without a step, others block by block
      float lay = texelFetch(u_mats, ivec2(m, 2), 0).r;
      if (int(S.r) == m && (lay < 0.25 || lay > 0.75)) shade = float(S.g & 15u);
      two[j] = laid(m, shade, rolls, line);
    }
    color = b < 0 ? two[0] : mix(two[1], two[0], clamp(0.5 + (much.x - much.y) * u_grows.x, 0.5, 1.0));
  }
  color *= 1.0 + 0.16 * edge;

  // ---- its light
  vec2 l = (at + ${(RIMS.light - PAD).toFixed(1)}) / ${side(RIMS.light)};
  lit = texture(u_lit, vec2((l.x + u_cell.x) * u_cell.y, l.y)).rg;
  // small things throw small shadows
  vec2 way = normalize(u_sun.xy);
  float rise = u_sun.z / length(u_sun.xy);
  for (int i = level ? 5 : 1; i <= 4; i++) {
    float r = float(i) * 0.75 - 0.2;
    uvec4 T = soil(ivec2(floor(at + way * r)));
    if (higher(T, S, soft) + tall(T) > z + r * rise + 0.12) { lit.x *= 0.12; break; }
  }
  float nl = face ? max(-u_sun.y, 0.0) : u_sun.z;
  float sky = lit.y * (1.0 - 0.5 * dark);
  vec3 fill = (color + 0.035) * SKY * (face ? 0.72 : 1.0) * filled(sky);
  vec3 full = shown((color + 0.022) * SUN * nl * lit.x + fill);
  // how bright it still is when something that moves stands in its sun
  vec3 none = shown(fill);
  const vec3 EYE = vec3(0.3, 0.55, 0.15);
  o_color = vec4(full, clamp(dot(none, EYE) / max(dot(full, EYE), 0.01), 0.0, 1.0));
}`;

/** The ground in the picture: what was painted, and the shade of what moves. `far`: what lies further
 * off is there as a picture of its own (engine/plain.ts), and this goes over into it. */
export const groundVS = (far = false): string => `${HEAD}
${TAKEN}
${HAIR}
${SHADE}
out highp vec3 v_uv;           // where on which picture
flat out float v_near;         // and which fine one, if any
out vec3 v_shadow;             // where in the map of what moves
flat out float v_dusky;
${far ? 'out highp vec3 v_at;' : ''}
void main() {
  uvec4 Q;
  ivec2 at;
  if (!taken(Q, at)) { gl_Position = NOWHERE; return; }
  int c = gl_VertexID & 3;
  vec2 k = vec2(c == 1 || c == 2 ? 1.0 : 0.0, c >= 2 ? 1.0 : 0.0);
  vec2 l = vec2(Q.x & 1023u, (Q.x >> 10) & 1023u) + k * vec2(Q.y & 1023u, (Q.y >> 10) & 1023u);
  // the square's corner, whether anything that moves throws a shadow on it, and its own picture
  vec4 own = texelFetch(u_things, at + ivec2(3, 0), 0);
  vec3 p = vec3(own.xy + l, float(Q.x >> 20) + 1.0 - u_level);
  vec2 hair = (k * 2.0 - 1.0) * hairOf(p);
  l += hair;
  p.xy += hair;
  float near = floor(own.w / 4096.0);
  v_uv = vec3((l + ${RIMS.paint.toFixed(1)}) / ${side(RIMS.paint)}, own.w - near * 4096.0);
  v_near = near - 1.0;
  v_dusky = own.z;
  ${far ? 'v_at = vec3(p.xy, distance(p, u_eye));' : ''}
  gl_Position = u_vp * vec4(p, 1.0);
  v_shadow = moving(shadowed(p, vec3(0.0, 0.0, 1.0)));
}`;
export const groundFS = (far = false): string => `${HEAD}
${
  far
    ? `${LIGHTS}
${SHOWN}
in highp vec3 v_at;            // where it is, and how far off
${HAZE}
${PLAINLY}
${LIVING}
${CLOUDED}
${ICE}`
    : ''
}
uniform mediump sampler2DArray u_paint;
uniform mediump sampler2DArray u_near;
uniform mediump sampler2DShadow u_shadow;
${RIM}
in highp vec3 v_uv;
flat in float v_near;
in vec3 v_shadow;
flat in float v_dusky;
out vec4 o_color;
${ROUGHLY}
void main() {
  vec4 t = v_near < 0.0 ? texture(u_paint, v_uv) : texture(u_near, vec3(v_uv.xy, v_near));
  vec3 c = t.rgb;
  if (v_dusky > 0.5) {
    // read at four places about it: the shadow of what moves has no steps, and as soft an edge as others
    highp vec4 o = vec4(0.22, 0.52, -0.22, -0.52) * u_shadowAt.zwzw;
    highp vec3 at = v_shadow;
    float sun = texture(u_shadow, vec3(at.xy + o.xy, at.z)) + texture(u_shadow, vec3(at.xy + o.zw, at.z))
      + texture(u_shadow, vec3(at.x + o.w, at.y + o.y * 0.42, at.z)) + texture(u_shadow, vec3(at.x - o.w, at.y - o.y * 0.42, at.z));
    c *= mix(t.a * u_dusk, vec3(1.0), thins(at.xy, sun * 0.25));
  }
  ${
    far
      ? `highp vec2 dx = dFdx(v_at.xy), dy = dFdy(v_at.xy);
  float gone = smoothstep(u_fade.z, u_fade.w, distance(v_at.xy, u_fade.xy));
  if (gone > 0.0) c = mix(c, closely(v_at.xy, dx, dy), gone);
  c = living(c, v_at.xy, vec3(v_at.xy, 0.0) - u_eye, max(length(dx), length(dy)));
  float a = u_ice.y > 0.0 ? clear(c, u_eye.z / v_at.z) * (1.0 - haze(v_at.z)) : 0.0;
  c *= clouded(v_at.xy);
  // (what lies under ice shines through it by that number)
  o_color = vec4(hazed(c, v_at.z) * (1.0 - a), u_ice.y > 0.0 ? a : 0.0);`
      : 'o_color = vec4(c, 0.0);'
  }
}`;

/**
 * What stands still (engine/coats.ts): each face of each of its blocks is one point of a table,
 * and each rectangle a run of them. `own` says how far from a face's place on its page its place
 * in that table is. A point holds all there is to know to draw the face, so that is one look-up:
 * its colour as lit, eight bits a part; how bright it still is without the sun (6 bits) and how deep
 * its grooves are (2 bits); then its corners, its edges and its sky and shade as the face has them.
 */
export const coatVS = (rows: number): string => `${HEAD}
${PLACED}
flat out ivec4 v_run;          // its first point; how many faces go along it, how many there are; its first face
flat out vec3 v_from;          // its corner, the ways its faces go, and where it looks
flat out vec3 v_du;
flat out vec3 v_dv;
flat out vec3 v_n;
flat out vec3 v_tint;          // what the green of its leaves is times: no two trees are quite alike
void main() {
  Corner c;
  if (!corner(c)) { gl_Position = NOWHERE; return; }
  vec2 foot = vec2(texelFetch(u_things, c.own - ivec2(3, 0), 0).w, texelFetch(u_things, c.own - ivec2(2, 0), 0).w);
  vec2 roll = fract(sin(vec2(dot(foot, vec2(12.9898, 78.233)), dot(foot, vec2(39.346, 11.135)))) * 43758.547);
  v_tint = mix(vec3(0.84, 0.95, 0.98), vec3(1.16, 1.04, 0.84), roll.x) * (0.86 + 0.26 * roll.y);
  ivec2 size = ivec2(c.face.y & 1023u, (c.face.y >> 10) & 1023u);
  int first = int(c.face.x) + int(texelFetch(u_things, c.own, 0).x);
  int n = size.x * size.y;
  v_run = ivec4(first, size.x, n, c.face.x);
  v_du = c.u * c.big;
  v_dv = c.v * c.big;
  v_from = c.p - v_du * c.uv.x - v_dv * c.uv.y;
  v_n = c.n;
  // a run that goes on in the next row takes in all of both
  int a = first >> 11, b = (first + n - 1) >> 11;
  vec2 x = a == b ? vec2(first & 2047, (first & 2047) + n) : vec2(0.0, 2048.0);
  vec2 k = vec2(c.uv.x > 0.0 ? 1.0 : 0.0, c.uv.y > 0.0 ? 1.0 : 0.0);
  gl_Position = vec4(mix(x.x, x.y, k.x) / 1024.0 - 1.0, (float(a) + k.y * float(b + 1 - a)) / ${(rows / 2).toFixed(1)} - 1.0, 0.0, 1.0);
}`;
export const COAT_FS = `${HEAD}
${LIGHTS}
${SHOWN}
${SHADE}
${SHUT}
${THROWN}
uniform usampler2D u_faces;
uniform mediump sampler2D u_mats;
uniform sampler2D u_tops;
uniform sampler2D u_over;
uniform sampler2D u_round;
uniform bool u_about;          // whether it is looked at from every side
${MIRRORED}
flat in ivec4 v_run;
flat in vec3 v_from;
flat in vec3 v_du;
flat in vec3 v_dv;
flat in vec3 v_n;
flat in vec3 v_tint;
out uvec4 o_coat;
const vec2 LOOK[8] = ${spread(8)};
void main() {
  int i = int(gl_FragCoord.x) + int(gl_FragCoord.y) * 2048 - v_run.x;
  if (i < 0 || i >= v_run.z) discard;
  int at = v_run.w + i;
  uvec4 F = texelFetch(u_faces, ivec2(at & 2047, at >> 11), 0);
  vec4 paint = texelFetch(u_mats, ivec2(F.r, 3u + (F.b & 15u)), 0);
  bool plain = paint.a < 0.5;
  float groove = (plain ? paint.a : paint.a - 0.55) * 2.222;
  vec3 color = paint.rgb * paint.rgb;
  bool leafy = texelFetch(u_mats, ivec2(F.r, 2), 0).a > 0.5;
  if (leafy) color *= v_tint;
  vec3 mid = v_from + v_du * (float(i % v_run.y) + 0.5) + v_dv * (float(i / v_run.y) + 0.5);

  // ---- the sun: looked for all over the face, and wider the higher above it what is in the way is
  float nl = max(dot(v_n, u_sun), 0.0);
  float sun = 0.0;
  if (nl > 0.0) {
    vec3 q = shadowed(mid, v_n);
    vec2 du = v_du.xy - v_du.z * u_slope, dv = v_dv.xy - v_dv.z * u_slope;
    float du3 = -v_du.z / ${(HIGH.half * 2).toFixed(1)}, dv3 = -v_dv.z / ${(HIGH.half * 2).toFixed(1)};
    float up = max(q.z - textureLod(u_tops, q.xy * u_stillAt, 0.0).r, 0.0) * ${(HIGH.half * 2).toFixed(1)};
    float wide = clamp(up * 0.045, 0.1, 2.6);
    for (int k = 0; k < 8; k++) {
      vec2 o = LOOK[k] * 0.44;
      vec3 r = q + vec3(du * o.x + dv * o.y, du3 * o.x + dv3 * o.y);
      sun += textureLod(u_still, vec3((r.xy + LOOK[(k + 3) & 7] * wide) * u_stillAt, r.z), 0.0);
    }
    sun *= nl / 8.0;
  }

  // ---- the sky, and what the ground throws back
  vec2 on = (mid.xy + v_n.xy * 3.0) * u_stillAt;
  float sky = float(F.b >> 4) / 15.0 * open(textureLod(u_round, on, 0.0), mid.z + v_n.z * 0.5);
  vec3 back = v_n.z > 0.95 ? vec3(0.3) : textureLod(u_over, on + v_n.xy * 14.0 * u_stillAt, 4.2).rgb;
  vec3 fill = mix(thrown(back), SKY, 0.5 + 0.5 * v_n.z) * filled(sky);
  vec3 full, none;
  float glow = 0.0;
  if (plain) {
    none = (color + 0.035) * fill;
    // some of the sun comes through the leaves, warmer than it went in
    if (leafy) none += color * vec3(1.15, 1.0, 0.55) * SUN * 0.13 * sky;
    full = (color + 0.022) * SUN * sun + none;
  } else {
    // what shines: as it is seen from the middle of the picture, or by whoever stands before it
    vec4 finish = texelFetch(u_mats, ivec2(F.r, 1), 0);
    glow = texelFetch(u_mats, ivec2(F.r, 0), 0).a;
    vec3 v = u_about ? normalize(vec3(v_n.xy, 0.45)) : vec3(0.0, -0.669, 0.743);
    vec3 h = normalize(v + u_sun);
    vec3 f0 = mix(vec3(0.045), color, finish.y);
    float nh = max(dot(v_n, h), 0.0);
    float r2 = max(finish.x * finish.x, 0.004);
    float d = nh * nh * (r2 * r2 - 1.0) + 1.0;
    float g = 1.0 - max(dot(h, v), 0.0);
    float s = 1.0 - max(dot(v_n, v), 0.03);
    vec3 fr = f0 + (1.0 - f0) * (g * g) * (g * g) * g;
    vec3 fe = f0 + (max(vec3(1.0 - finish.x), f0) - f0) * (s * s) * (s * s) * s;
    // each block has its own bit of what lies before it, most of all in the panes of a window
    vec2 own = askew(F.b, ivec2(i % v_run.y, i / v_run.y)) * 0.3;
    vec3 r = reflect(-v, normalize(v_n + normalize(v_du) * own.x + normalize(v_dv) * own.y));
    vec3 seen = mix(back * 0.75, mirrored(mid, r, clamp(finish.x * 1.8 - 0.3, 0.0, 1.0)), smoothstep(-0.12, 0.1, r.z));
    none = color * (1.0 - finish.y) * fill + seen * fe * (0.25 + 0.75 * sky) * mix(1.0, 0.72, finish.x) + color * glow * 4.4;
    full = none + sun * (color * (1.0 - finish.y) * SUN + GLINT * fr * min(r2 * r2 / (d * d) * 0.3, 6.0));
  }
  full = shown(full);
  const vec3 EYE = vec3(0.3, 0.55, 0.15);
  float stays = clamp(dot(shown(none), EYE) / max(dot(full, EYE), 0.01), 0.0, 1.0);
  uvec3 c = uvec3(clamp(full, 0.0, 1.0) * 255.0 + 0.5);
  uint code = uint(stays * 63.0 + 0.5) << 2 | uint(clamp(groove, 0.0, 1.0) * 3.0 + 0.5);
  // the last says besides how much light it gives off by itself
  o_coat = uvec4(c.r | c.g << 8, c.b | code << 8, F.g | F.a << 8, F.b | uint(min(glow * 0.9, 1.0) * 255.0) << 8);
}`;
