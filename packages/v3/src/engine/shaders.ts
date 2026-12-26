import { BENCHES, ENDS, HOLDS, HOPS, LOOSE, OLA } from './cheers';
import { EXACTLY, ROUGHLY } from './digits';
import { EDGED, EVEN, GIVES, RIMMED } from './edges';
import { linear, M, materialOf } from './materials';
import { KNOWN } from './facts';
import { FINER, LEVEL_WITH } from './mesher';
import { HOMES, PRINT, SHADED } from './prints';
import { PAGE, ROW } from './store';

/**
 * The engine's shaders. Everything solid goes through one pair: the vertex shader reads a
 * rectangle out of a table (engine/mesher.ts) and the fragment shader looks up which block's face
 * it is on, so a flat side costs two triangles however many blocks it has. What can be known for a
 * whole face, or a whole corner of one, is worked out there, and each point only does the rest.
 *
 * Every shader ends in `shown`, which makes light into a colour of the screen: a picture takes no more
 * room than the screen's own does, and all that comes after it (engine/lens.ts) is one look at each of
 * its points. The fourth number of a colour says how much light a thing gives off by itself.
 */

/** What is read out of a texture is as fine as it was put in, unless it is said to be `mediump`, as
 * colours are: a shader that says nothing is told no more than eleven bits of a number, and there are
 * phones that go by that. */
export const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp usampler2D;
precision highp sampler2DShadow;
precision highp sampler2DArray;
${KNOWN}
${ROUGHLY}
${GIVES}
// the fourth number of a point: how much light it gives off, and its edge
float says(float shines, float edge, highp vec2 at) {
  return u_tells ? (gives(shines, at) + edge) / 255.0 : shines;
}
// that of one that gives off none
float ends(float edge) { return u_tells ? edge / 255.0 : 0.0; }
${EXACTLY}
`;

/** The height above the road that is 1 in the picture from above. */
export const TOP = 128;
/** What heights the sun's maps have room for: so many blocks to both sides of the middle. */
export const HIGH = { middle: 144, half: 200 } as const;

/** The light of the day (engine/light.ts): the sun on what lies square to it, and in what shines;
 * the sky straight up and low down; and what of it fills in a level roof. */
export const LIGHTS = `
#define SUN u_tints[0].rgb
#define GLINT u_tints[1].rgb
#define ZENITH u_tints[2].rgb
#define HORIZON u_tints[3].rgb
#define SKY u_tints[4].rgb
#define BACK u_tints[5].rgb
const float TOP = ${TOP.toFixed(1)};
`;

/** From light to what the screen shows. */
export const SHOWN = `
${ROUGHLY}
// how much light of the sky there is where one sees so much of it: under a roof some comes back from all that is about
float filled(float sky) { return (0.42 + 0.58 * sky) * (0.7 + 0.3 * sky); }
// keeps a colour's own hue as it gets bright, and only then lets it go white; a yellow car in the sun is to
// be yellow, not cream: what is bright gets a little more of its colour
vec3 shown(vec3 c) {
  c *= 0.9;
  float x = min(c.r, min(c.g, c.b));
  c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak > 0.76) {
    float np = 1.0 - 0.0576 / (peak - 0.52);
    c = mix(c * (np / peak), vec3(np), 1.0 - 1.0 / (0.025 * (peak - np) + 1.0));
  }
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, 1.06 + 0.14 * smoothstep(0.55, 0.95, max(c.r, max(c.g, c.b)))), 0.0);
  // the screen's own curve, near enough: a root; and what lies in the shade a little darker, what lies
  // in the sun a little brighter than it is
  vec3 s = min(sqrt(c), 1.0);
  return mix(s, s * s * (3.0 - 2.0 * s), 0.45);
}
${EXACTLY}
`;

/** What the ground throws back at what looks to the side: its colour, but not all of that, or a blue
 * board over red sand would be a purple one. */
export const THROWN = `
mediump vec3 thrown(mediump vec3 back) {
  return mix(vec3(dot(back, vec3(0.3, 0.55, 0.15))), back, 0.5) * BACK;
}
`;

/** The air between the eye and what is far off: that goes over into the colour of the sky low down,
 * what the air has most of first. So a far hill is a blue one long before it is a pale one. */
export const HAZE = `
${ROUGHLY}
float haze(highp float far) {
  return 1.0 - exp(-max(far - u_haze.x, 0.0) * u_haze.y);
}
vec3 aired(vec3 c, float much) {
  vec3 most = u_air * u_haze.z;
  return mix(c, u_air, much * most * most);
}
vec3 hazed(vec3 c, highp float far) {
  return aired(c, haze(far));
}
${EXACTLY}
`;

/** The ground from afar at a place, for whoever has its picture: `at` that place, `dx` and `dy` how
 * far it is from one point of the screen to the next. */
export const PLAINLY = `
uniform mediump sampler2D u_plain;
${ROUGHLY}
vec3 plainly(vec4 t, highp vec2 at, highp vec2 dx, highp vec2 dy) {
  // its blocks, for as long as one can be told from the next
  highp vec2 wide = abs(dx) + abs(dy);
  highp float roll = fract(sin(dot(floor(at), vec2(12.9898, 78.233))) * 43758.547) - 0.5;
  float tone = 1.0 + 0.3 * roll * clamp(1.6 - max(wide.x, wide.y), 0.0, 1.0), sun = u_sun.z * t.a;
  vec3 color = t.rgb * t.rgb * tone;
  return shown((color + 0.022) * SUN * sun + (color + 0.035) * SKY);
}
// (whoever asks for it at every point need not say how far apart those are: that way it is read faster)
vec3 plainly(highp vec2 at) {
  return plainly(texture(u_plain, (at - u_whole.xy) * u_whole.zw), at, dFdx(at), dFdy(at));
}
vec3 plainly(highp vec2 at, highp vec2 dx, highp vec2 dy) {
  return plainly(textureGrad(u_plain, (at - u_whole.xy) * u_whole.zw, dx * u_whole.zw, dy * u_whole.zw), at, dx, dy);
}
// (not so far off its points are hardly smaller than the screen's: one look does, where the one above
// takes a chip as long as all else there is about the ground)
vec3 closely(highp vec2 at, highp vec2 dx, highp vec2 dy) {
  highp float lod = max(0.5 * log2(max(dot(dx, dx), dot(dy, dy))) - 3.0, 0.0);
  return plainly(textureLod(u_plain, (at - u_whole.xy) * u_whole.zw, lod), at, dx, dy);
}
${EXACTLY}
`;

/** What one sees where one looks down and nothing is drawn. That is where the side of one bit of the
 * ground meets the corners of others: a hair of a gap, a point here and a point there, and white
 * sparks if the sky were in them. So it is the ground there, as it is from afar. */
export const UNDERFOOT = `
${LIGHTS}
${SHOWN}
${PLAINLY}
${HAZE}
bool underfoot(vec3 eye, vec3 way, out mediump vec3 c) {
  float far = eye.z / max(-way.z, 0.004);
  vec2 at = eye.xy + way.xy * far;
  vec2 dx = dFdx(at), dy = dFdy(at), k = (at - u_whole.xy) * u_whole.zw;
  if (way.z > -0.004 || !u_footed || min(k.x, k.y) < 0.0 || max(k.x, k.y) > 1.0) return false;
  c = hazed(plainly(at, dx, dy), far);
  return true;
}
`;

/** What moves over the ground by itself. The wind presses the grass down in long waves, and those are
 * lighter; grass is lighter, too, towards the sun, that shines through it there. Here and there a
 * block of ice or snow throws the sun right into the eye, others with each step one takes. `c` is
 * what the screen shows of a place, `way` where that is from the eye, `wide` how many blocks go to a
 * point of the screen. */
export const LIVING = `
${ROUGHLY}
vec3 living(vec3 c, highp vec2 at, highp vec3 way, highp float wide) {
  if (u_living.y > 0.0) {
    float grass = clamp((c.g - max(c.r, c.b * 1.25)) * 6.0, 0.0, 1.0) * u_living.y;
    float bent = sin(dot(at, vec2(0.0125, 0.018)) + 1.6 * sin(dot(at, vec2(-0.0091, 0.0067))) - u_living.x * 1.25);
    float torn = 0.7 + 0.3 * sin(dot(at, vec2(0.061, -0.043)) + 2.0 * sin(at.x * 0.021));
    float towards = 0.7 * dot(way.xy, u_sun.xy) * inversesqrt(dot(way.xy, way.xy));
    c += c * vec3(1.25, 1.0, 0.5) * (grass * (smoothstep(0.35, 1.0, bent) * torn + towards));
  }
  if (u_living.z > 0.0 && wide < 1.4) {
    highp vec2 cell = floor(at);
    if (fract(sin(dot(cell, vec2(73.156, 52.235))) * 43758.547) > 0.97) {
      highp vec2 roll = fract(sin(vec2(dot(cell, vec2(12.9898, 78.233)), dot(cell, vec2(39.346, 11.135)))) * 43758.547);
      highp vec3 n = normalize(vec3((roll - 0.5) * 1.5, 1.0));
      highp float k = dot(n, normalize(u_sun - normalize(way)));
      float much = u_living.z * smoothstep(0.985, 0.996, k) * smoothstep(1.4, 0.7, wide);
      c += (vec3(1.0) - c) * much;
    }
  }
  return c;
}
${EXACTLY}
`;

/** The shade of the clouds, that wanders over the world. `c` is what the screen shows of a place. */
export const CLOUDED = `
uniform mediump sampler2D u_clouds;
mediump vec3 clouded(vec2 at) {
  mediump float k = u_drift.w * smoothstep(0.42, 0.78, textureLod(u_clouds, at * u_drift.z + u_drift.xy, 0.0).r);
  return mix(vec3(1.0), vec3(0.78, 0.82, 0.89), k);
}
`;
/** What a cloud takes away is the sun, and next to nothing of the light of the sky: what lies in the
 * shade as it is hardly gets darker by it. `stays`: how bright that is without the sun. */
export const UNDER = `
mediump vec3 under(mediump vec3 cloud, mediump float stays) { return mix(cloud, vec3(1.0), 0.65 * smoothstep(0.55, 1.0, stays)); }
`;

/** Ice: how much of what lies under a place of the ground shows through it, be that what stands on it
 * upside down or what swims there. It is ice where it is green as mint, and more of a mirror the flatter one
 * looks at it. `c` is what the screen shows of the ground itself, `down` how steeply one looks. */
export const ICE = `
mediump float clear(mediump vec3 c, mediump float down) {
  mediump vec2 much = u_ice;
  mediump float up = 1.0 - down;
  return mix(much.x, much.y, up * up * up) * (1.0 - smoothstep(0.82, 0.92, c.r / max(c.g, 0.02)));
}
`;

/** How high one of a crowd is off its seat (engine/cheers.ts), `who`: its number, `at`: where. */
export const CROWD = `
const float PI = 3.14159265;
// how high one of them is off the seat, and how far into the wave
vec2 hops(uint who, vec2 at) {
  float own = float(who - 1u) / 254.0;
  float beat = fract(u_crowd.x * (${HOPS.beat.toFixed(2)} + own * ${HOPS.quicker.toFixed(2)}) + own * 7.0);
  float z = own < ${HOPS.few.toFixed(2)} + u_crowd.y * ${HOPS.more.toFixed(2)}
    ? max(0.0, sin(beat * PI)) * (${HOPS.high.toFixed(1)} + u_crowd.y * ${HOPS.higher.toFixed(1)}) : 0.0;
  float off = atan(at.y, at.x) / (2.0 * PI) - u_crowd.z + (own - 0.5) * ${LOOSE.toFixed(3)};
  float d = abs(fract(off + 0.5) - 0.5) / ${OLA.wide.toFixed(3)};
  float rises = d < 1.0 ? u_crowd.w * (0.5 + 0.5 * cos(d * PI)) : 0.0;
  // no two of them sit quite as high, or where they overlap one would see now this one and now that
  return vec2(max(z, rises) + fract(own * 61.0) * 0.8, rises / ${OLA.high.toFixed(1)});
}
`;

/** How much wider each rectangle is drawn than it is, a hair, more of it the further off its corner
 * `p` is: where the side of a long one meets the corners of short ones the sky would shine through
 * between them else, a point here and a point there, others with each step. */
export const HAIR = `
float hairOf(vec3 p) {
  // (the first four rows of those are u_vp)
  return 0.003 + 0.00007 * max(u_facts[0].w * p.x + u_facts[1].w * p.y + u_facts[2].w * p.z + u_facts[3].w, 0.0);
}
`;

/** Which rectangle a corner is one of, and whose: engine/batch.ts has them cut up into runs, and one
 * call draws many of those. `sited`: the runs may be those of what stands far off, and all of those things
 * are in a table of their own (engine/sites.ts). */
const taken = (sited: boolean): string => `
uniform usampler2D u_quads;
uniform sampler2D u_things;    // four rows for each thing; then the runs, two to a point: the first of its rectangles, how many and whose
uniform int u_runs;            // where the runs of this call begin
${
  sited
    ? `uniform sampler2D u_sites;      // the four rows of each thing that stands far off
uniform bool u_sited;         // whether the runs are of those: they say as well how many blocks of the thing go to one here, in quarters`
    : ''
}
const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);
// Q: what the table says of the rectangle; at: where that has the thing's first row. A run may be shorter than
// others of its call: then there is none, and its corners go where nobody sees them
bool taken(out uvec4 Q, out ivec2 at${sited ? ', out float many' : ''}) {
  int r = u_runs + gl_InstanceID, k = gl_VertexID >> 2;
  vec4 two = texelFetch(u_things, ivec2((r >> 1) & 255, r >> 9), 0);
  vec2 run = (r & 1) == 0 ? two.xy : two.zw;
  int more = int(run.y), q = int(run.x) + k, i = more >> 6;
  if (k >= (more & 63)) return false;
  ${
    sited
      ? `many = 1.0;
  if (u_sited) {
    many = float(i & 63) * 0.25;
    i >>= 6;
  }`
      : ''
  }
  Q = texelFetch(u_quads, ivec2(q & 2047, q >> 11), 0);
  at = ivec2((i & 63) * 4, i >> 6);
  return true;
}
`;
export const TAKEN = taken(false);

/** Where a rectangle's corner is in the world. `printed`: its faces are (engine/prints.ts), four to a block or one. */
const placed = (sited: boolean, printed = false): string => `
${taken(sited)}
${HAIR}
const vec3 N[6] = vec3[6](vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0), vec3(0,0,1), vec3(0,0,-1));
const vec3 U[6] = vec3[6](vec3(0,1,0), vec3(0,0,1), vec3(0,0,1), vec3(1,0,0), vec3(1,0,0), vec3(0,1,0));
const vec3 V[6] = vec3[6](vec3(0,0,1), vec3(0,1,0), vec3(1,0,0), vec3(0,0,1), vec3(0,1,0), vec3(1,0,0));
// still: how far it is from its place because it leans over; own: where the table says more of it; more:
// what its fourth number says (PRINT in engine/prints.ts)
struct Corner { vec3 p; vec3 n; vec3 u; vec3 v; vec2 uv; uvec2 face; float big; vec2 still; ivec2 own; uint more; };
bool corner(out Corner o) {
  uvec4 Q;
  ivec2 at;
  ${sited ? 'float many;' : ''}
  if (!taken(Q, at${sited ? ', many' : ''})) return false;
  int c = gl_VertexID & 3;
  vec2 k = vec2(c == 1 || c == 2 ? 1.0 : 0.0, c >= 2 ? 1.0 : 0.0);
  vec2 size = vec2(Q.y & 1023u, (Q.y >> 10) & 1023u);
  int dir = int(Q.y >> 20) & 7;
  o.n = N[dir];
  o.u = U[dir];
  o.v = V[dir];
  o.uv = size * k;
  o.face = uvec2(Q.z, Q.y & 0xfffffu);
  o.more = Q.w;
  vec3 l = vec3(Q.x & 1023u, (Q.x >> 10) & 1023u, Q.x >> 20);${
    sited
      ? ''
      : `
  // (over how many go each way: where it begins in its thing, as far as SMALL has to know that)
  o.face.y |= (uint(dot(o.u, l)) & 3u) << 20 | (uint(dot(o.v, l)) & 3u) << 22;`
  }
  l += max(o.n, 0.0) + o.u * o.uv.x + o.v * o.uv.y;
  ${
    sited
      ? `vec4 a, b, e;
  if (u_sited) {
    a = texelFetch(u_sites, at, 0);
    b = texelFetch(u_sites, at + ivec2(1, 0), 0);
    e = texelFetch(u_sites, at + ivec2(2, 0), 0);
  } else {
    a = texelFetch(u_things, at, 0);
    b = texelFetch(u_things, at + ivec2(1, 0), 0);
    e = texelFetch(u_things, at + ivec2(2, 0), 0);
  }
  l *= many;`
      : `vec4 a = texelFetch(u_things, at, 0);
  vec4 b = texelFetch(u_things, at + ivec2(1, 0), 0);
  vec4 e = texelFetch(u_things, at + ivec2(2, 0), 0);`
  }
  o.p = vec3(dot(a.xyz, l) + a.w, dot(b.xyz, l) + b.w, dot(e.xyz, l) + e.w);
  mat3 R = transpose(mat3(a.xyz, b.xyz, e.xyz));
  o.n = normalize(R * o.n);
  o.u = R * o.u;
  o.big = length(o.u);
  o.u /= o.big;${sited ? '\n  o.big *= many;' : ''}
  o.v = normalize(R * o.v);
  vec2 hair = (k * 2.0 - 1.0) * hairOf(o.p);
  o.p += o.u * hair.x + o.v * hair.y;
  o.uv += hair / o.big;
  ${
    printed
      ? `// four faces to a block, as fine as the next smaller ones (engine/mesher.ts, FINER)
  if ((Q.y & ${FINER}u) != 0u) {
    o.uv *= 2.0;
    o.big *= 0.5;
    o.face.y <<= 1;
  }`
      : ''
  }
  o.still = e.x == 0.0 && e.y == 0.0 ? vec2(a.z, b.z) * l.z : vec2(0.0);
  o.own = at + ivec2(3, 0);
  return true;
}
`;
export const PLACED = placed(false);

/** Which block's face a point is on. */
export const FACE = `
uniform mediump usampler2D u_faces;
uniform mediump sampler2D u_mats;
flat in uvec2 v_face;          // its first face; how many go each way
in vec2 v_uv;
ivec2 many() { return ivec2(v_face.y & 1023u, (v_face.y >> 10) & 1023u); }
mediump uvec4 faceAt(ivec2 cell) {
  int i = int(v_face.x) + cell.y * int(v_face.y & 1023u) + cell.x;
  return texelFetch(u_faces, ivec2(i & 2047, i >> 11), 0);
}
mediump uvec4 face(out ivec2 cell) {
  cell = clamp(ivec2(v_uv), ivec2(0), many() - 1);
  return faceAt(cell);
}
`;

/**
 * What becomes of a block's edges as it gets small to the eye. `px` is how much of a block a point of the picture takes in,
 * each way, `off` how far it is to the nearest border of its block, and `far` whether that is the one further on.
 *
 * A line a point wide between blocks that are two points wide is grain, and a car seen from behind was nothing but that. So
 * a point has as much of a line in it as lies in it, and of those between blocks every second one goes, and then every
 * second of what is left: what is far off is built of blocks as well, only of bigger ones. Where bigger ones take over
 * (`LEAST` in engine/renderer.ts) nothing of all this is left, so that nothing jumps there.
 */
export const SMALL = `
float fine(float px) { return 1.0 - smoothstep(0.3, 0.58, px); }
// how much of a line lies between a border and this far off it: 1 is as far as the line goes, that fades out on the way
vec2 upTo(vec2 off) {
  vec2 t = clamp(off, -1.0, 1.0);
  return t - t * abs(t) * 0.5;
}
// a groove to the next block, the \`which\` one of its thing there are, or, where a side ends, how bright its worn edge is
// (a floor seen at a flat angle keeps the lines that run away from the eye: how small its blocks are is told by their width)
vec2 lined(ivec2 which, vec2 off, vec2 px, bvec2 ends) {
  vec2 end = vec2(ends), point = max(px, 0.02) * 0.5, by = 1.0 / max(vec2(0.13), px * (0.9 - 0.4 * end));
  vec2 to = (off + point) * by, from = max((off - point) * by, end - 1.0);
  // (the lowest bit of the number it has says how many blocks apart those are that go when it does)
  which |= 4;
  vec2 goes = max(1.0 - smoothstep(0.25, 0.42, px / vec2(which & -which)), end);
  return (upTo(to) - upTo(from)) / (to - from) * goes * fine(min(px.x, px.y));
}
// how much a point takes in of the next block of the same side, and which that is: colours meet as softly as edges do
float beside(vec2 off, vec2 px, bvec2 far, ivec2 size, inout ivec2 cell) {
  vec2 much = 0.5 - off / px;
  bool up = much.y > much.x;
  cell += up ? ivec2(0, far.y ? 1 : -1) : ivec2(far.x ? 1 : -1, 0);
  return all(greaterThanEqual(cell, ivec2(0))) && all(lessThan(cell, size)) ? max(much.x, much.y) : 0.0;
}
// the shade in its four corners: each by itself near by, and all of them at once from afar
float cornered(vec4 k, vec2 f, vec2 px) {
  return mix(dot(k, vec4(0.25)), mix(mix(k.x, k.y, f.x), mix(k.z, k.w, f.x), f.y), fine(max(px.x, px.y)));
}
`;

/** Where the map of what moves ends in the middle of a world, shadows thin out and are not cut off: how much sun
 * there is at a place of it where it says so much. */
export const RIM = `
mediump float thins(highp vec2 at, mediump float sun) {
  highp vec2 o = abs(at - 0.5);
  return mix(1.0, sun, clamp((0.497 - max(o.x, o.y)) * u_rim, 0.0, 1.0));
}
`;

/**
 * The sun's two maps. A place is kept in them where its shadow falls on level ground, by how high it
 * is. One has all that stands still: it lies fixed over the world, goes round and round, and is
 * only touched where something changed. The other has what moves, and only as far as the picture
 * goes.
 */
export const SHADE = `
uniform mediump sampler2DShadow u_still;
uniform mediump sampler2DShadow u_shadow;
vec3 throws(vec3 p) {
  return vec3(p.xy - p.z * u_slope, 0.5 - (p.z - ${HIGH.middle.toFixed(1)}) / ${(HIGH.half * 2).toFixed(1)});
}
vec3 shadowed(vec3 p, vec3 n) {
  return throws(p + n * 0.7 + u_sun * 0.4);
}
vec3 moving(vec3 at) {
  return vec3((at.xy - u_shadowAt.xy) * u_shadowAt.zw, at.z);
}
${RIM}
mediump float sunlit(vec3 at) {
  if (distance(at.xy, u_known.xy) > u_known.z) return 1.0;
  vec3 m = moving(at);
  return textureLod(u_still, vec3(at.xy * u_stillAt, at.z), 0.0) * thins(m.xy, textureLod(u_shadow, m, 0.0));
}
`;

/** The matrix that puts the world into one of them: the stretch of level ground from `x`, `y`, so
 * long and so wide, with whatever throws its shadow there. */
export function castMatrix(
  m: Float32Array,
  slope: ArrayLike<number>,
  x: number,
  y: number,
  long: number,
  wide: number,
): void {
  m.fill(0);
  m[0] = 2 / long;
  m[5] = 2 / wide;
  m[8] = (-2 * slope[0]!) / long;
  m[9] = (-2 * slope[1]!) / wide;
  m[10] = -1 / HIGH.half;
  m[12] = (-2 * x) / long - 1;
  m[13] = (-2 * y) / wide - 1;
  m[14] = HIGH.middle / HIGH.half;
  m[15] = 1;
}

/**
 * A hole through what stands before a place that is to be seen: a round one, from there towards the
 * eye, and more of them towards the sun and straight up, or it would be dark in there. The foot of
 * a wall stays.
 */
const HOLE = `
bool gone(vec3 at, vec3 way, float wide) {
  vec3 q = at - u_hole.xyz;
  float along = dot(q, way);
  bool foot = q.z < -4.0;
  q -= way * along;
  float r = u_hole.w * wide;
  return along > 12.0 && !foot && dot(q, q) < r * r;
}
`;
/** The same for a point of the picture. Blocks go whole, so that the hole has the steps of what it
 * is cut into, and its edge is a ragged one. */
const HOLED = `
flat in float v_big;           // how big its blocks are
${HOLE}
bool holed(vec3 u, vec2 f, uint own) {
  vec3 mid = (u * (0.5 - f.x) + cross(v_n, u) * (0.5 - f.y) - v_n * 0.5) * v_big;
  return gone(u_eye - v_view + mid, normalize(u_eye - u_hole.xyz), 0.9 + 0.2 * float(own & 15u) / 15.0);
}
`;

/** How much of the sky what stands about a place takes from it, out of how high all that stands
 * within four reaches of it is on the whole. */
export const SHUT = `
const vec4 REACH = vec4(2.5, 5.5, 12.3, 27.3);
float open(vec4 about, float z) {
  vec4 up = max(about * TOP - z, 0.0);
  return 1.0 - dot(up / (REACH * 0.45 + up), vec4(0.2, 0.19, 0.145, 0.1));
}
`;

export const blockVS = (cut = false): string => `${HEAD}
${LIGHTS}
${PLACED}
uniform mediump usampler2D u_faces;
uniform sampler2D u_over;
uniform sampler2D u_round;     // how high things stand on the whole about a place, from near to far
${SHADE}
${SHUT}
${THROWN}
${CLOUDED}
flat out uvec2 v_face;
flat out mediump vec3 v_cloud; // what a cloud before the sun leaves of it
flat out mediump vec3 v_sun;   // how squarely the sun falls on it, and along its two ways
flat out mediump vec3 v_n;
flat out mediump vec3 v_u;
flat out mediump vec4 v_own;   // what its colours are times, and whether nothing still shades it
out vec2 v_uv;
out vec3 v_shadow;
out mediump vec4 v_fill;       // the light of the sky, and how much of that gets here
out mediump vec3 v_back;       // what the ground throws back
out vec3 v_view;
${cut ? 'flat out float v_big;' : ''}
void main() {
  Corner c;
  if (!corner(c)) { gl_Position = NOWHERE; return; }
  ${cut ? 'v_big = c.big;' : ''}
  // the side of a small step in grass or sand is lit as the ground is that it leads up to
  if (texelFetch(u_faces, ivec2(c.face.x & 2047u, c.face.x >> 11), 0).a == ${LEVEL_WITH}u) c.n = vec3(0.0, 0.0, 1.0);
  v_face = c.face;
  v_uv = c.uv;
  v_own = texelFetch(u_things, c.own, 0);
  v_sun = vec3(dot(c.n, u_sun), dot(c.u, u_sun), dot(c.v, u_sun));
  v_n = c.n;
  v_u = c.u;
  // what leans over takes its shade along
  v_shadow = shadowed(c.p - vec3(c.still, 0.0), c.n);
  vec2 at = (c.p.xy + c.n.xy * 3.0) * u_stillAt;
  float sky = open(textureLod(u_round, at, 0.0), c.p.z + c.n.z * 0.5);
  // only what looks to the side sees any of the ground
  v_back = c.n.z > 0.95 ? vec3(0.3) : textureLod(u_over, at + c.n.xy * 14.0 * u_stillAt, 4.2).rgb;
  v_fill = vec4(mix(thrown(v_back), SKY, 0.5 + 0.5 * c.n.z), sky);
  v_view = u_eye - c.p;
  // what looks back at whoever drives is to be seen there, also with the sun behind it
  v_fill.rgb *= 1.0 + 1.8 * max(dot(c.n, normalize(v_view)), 0.0) * (1.0 - max(v_sun.x, 0.0));
  v_cloud = clouded(c.p.xy);
  gl_Position = u_vp * vec4(c.p, 1.0);
}`;

/** What somebody at `p` sees who looks the way `r`, as light: `dull` from 0 for something polished to
 * 1. It is the picture of what lies all round (engine/mirror.ts) where there is one, seen as from
 * there: whoever drives has it run over the paint. Under the horizon it knows nothing. */
export const MIRRORED = `
uniform mediump sampler2D u_mirror;
mediump vec3 mirrored(vec3 p, vec3 r, mediump float dull) {
  if (u_walls.z <= 0.0) return mix(HORIZON, ZENITH, pow(clamp(r.z, 0.0, 1.0), 0.55));
  vec2 o = (p.xy - u_walls.xy) / u_walls.z;
  float a = dot(r.xy, r.xy) + 1e-4, b = dot(o, r.xy);
  float far = (sqrt(max(b * b - a * (dot(o, o) - 1.0), 0.0)) - b) / a;
  vec3 w = normalize(vec3(o + r.xy * far, max(r.z, 0.0) * far));
  vec2 at = vec2(atan(w.y, w.x) * 0.15915494, sqrt(w.z) * 0.496 + 0.002);
  mediump vec3 c = mix(textureLod(u_mirror, at, 0.0).rgb, textureLod(u_mirror, at + vec2(0.0, 0.5), 0.0).rgb, dull);
  return c * c;
}
// bricks lie a little askew: each has its own bit of what is all round
mediump vec2 askew(uint rolls, ivec2 cell) {
  uint own = rolls * 5u + uint(cell.x * 7 + cell.y * 11);
  return vec2(float(rolls & 15u), float(own & 15u)) / 15.0 - 0.5;
}
`;

export const blockFS = (cut = false): string => `${HEAD}
${LIGHTS}
${SHOWN}
${FACE}
${SHADE}
${MIRRORED}
${UNDER}
${EDGED}
flat in mediump vec3 v_sun;
flat in mediump vec3 v_n;
flat in mediump vec3 v_u;
flat in mediump vec4 v_own;
flat in mediump vec3 v_cloud;
in vec3 v_shadow;
in mediump vec4 v_fill;
in mediump vec3 v_back;
in vec3 v_view;
out vec4 o_color;
${cut ? HOLED : ''}
${ROUGHLY}
${SMALL}
void main() {
  ivec2 cell;
  mediump uvec4 F = face(cell);
  // each block a little lighter or darker than the next; over a half: it shines, or gives off light
  vec4 paint = texelFetch(u_mats, ivec2(F.r, 3u + (F.b & 15u)), 0);
  bool plain = paint.a < 0.5;
  float groove = (plain ? paint.a : paint.a - 0.55) * 2.222;
  vec2 f = clamp(v_uv - vec2(cell), 0.0, 1.0), off = min(f, 1.0 - f);
  bvec2 far = greaterThan(f, vec2(0.5));
  vec2 dx = dFdx(v_uv), dy = dFdy(v_uv), px = max(abs(dx) + abs(dy), 1e-4);
  ${cut ? 'if (holed(v_u, f, F.b)) { discard; return; }' : ''}
  vec3 color = paint.rgb;
  ivec2 next = cell;
  float some = beside(off, px, far, many(), next);
  if (some > 0.0) {
    mediump uvec4 G = faceAt(next);
    color = mix(color, texelFetch(u_mats, ivec2(G.r, 3u + (G.b & 15u)), 0).rgb, some);
  }
  color *= color * v_own.rgb;

  // the corners between blocks are dark, and so is what stands close under something
  float dark = cornered(vec4(uvec4(F.g, F.g >> 2, F.g >> 4, F.g >> 6) & 3u), f, px) / 3.0;
  float sky = float(F.b >> 4) / 15.0 * (1.0 - 0.55 * dark) * v_fill.a;

  // every block has a worn edge: a fine groove to the next one, a bright bevel where it ends
  mediump uvec2 e = uvec2(F.a >> (far.x ? 2 : 0), F.a >> (far.y ? 6 : 4)) & 3u;
  bvec2 ends = equal(e, uvec2(1u));
  vec2 near = lined(cell + ivec2(far) + (ivec2(v_face.y >> 20, v_face.y >> 22) & 3), off, px, ends);
  vec2 outer = near * vec2(ends);
  vec2 level = near * vec2(equal(e, uvec2(0u))) * groove;
  color *= (1.0 - 0.22 * max(level.x, level.y)) * (1.0 + 0.2 * max(outer.x, outer.y));
  vec2 lean = (vec2(far) * 2.0 - 1.0) * (outer * 0.75 + level * 0.16);

  float nl = max(v_sun.x + dot(lean, v_sun.yz), 0.0) * inversesqrt(1.0 + dot(lean, lean));
  float sun = 0.0;
  if (v_sun.x > -0.02 && nl > 0.0) {
    highp vec3 at = moving(v_shadow);
    sun = thins(at.xy, texture(u_shadow, at)) * nl;
    if (v_own.a < 0.5) sun *= texture(u_still, vec3(v_shadow.xy * u_stillAt, v_shadow.z));
  }
  vec3 fill = v_fill.rgb * filled(sky);
  vec3 c;
  float shines = 0.0;
  if (plain) c = (color + 0.022) * SUN * sun + (color + 0.035) * fill;
  else {
    // the shine: the sun's glint and the sky in it
    vec4 finish = texelFetch(u_mats, ivec2(F.r, 1), 0);    // rough, metal
    float glow = texelFetch(u_mats, ivec2(F.r, 0), 0).a;
    // from afar it is one smooth sheet: a shine that jumped from edge to edge would be noise
    float whole = 1.0 - smoothstep(0.16, 0.5, max(px.x, px.y));
    float coat = max(0.8 - finish.x * 1.4, 0.0);
    vec2 own = askew(F.b, cell) * (0.1 * whole);
    lean = lean * whole + own;
    highp vec3 n = v_n;
    n = normalize(n + v_u * lean.x + cross(n, v_u) * lean.y);
    highp vec3 v = normalize(v_view);
    highp vec3 h = normalize(v + u_sun);
    vec3 f0 = mix(vec3(0.045), color, finish.y);
    float side = 1.0 - smoothstep(0.3, 0.6, abs(v_n.z)), flat_ = 1.0 - side;
    // (what is polished shines in so narrow a cone that a rough sum has it anywhere or nowhere)
    highp float nh = max(dot(n, h), 0.0);
    highp float r2 = max(finish.x * finish.x, 0.004) + 0.1 * (1.0 - whole);
    highp float d = nh * nh * (r2 * r2 - 1.0) + 1.0;
    float g = 1.0 - max(dot(h, v), 0.0), spark = min(r2 * r2 / (d * d) * 0.3, mix(6.0, 1.0, flat_ * (1.0 - finish.y)));
    vec3 fr = f0 + (1.0 - f0) * (g * g) * (g * g) * g;
    vec3 glint = GLINT * sun * fr * spark;
    shines = min(glow * 0.9 + max(dot(glint, vec3(0.33)) - 0.7, 0.0) * 0.35, 1.0);
    // a side is seen as if it were round: the ground lies along its foot, the sky over that
    highp vec3 at = u_eye - v_view;
    highp vec3 m = normalize(n + vec3(0.0, 0.0, side * clamp((at.z - 9.0) * 0.045, -0.6, 0.9)));
    highp vec3 r = reflect(-v, m);
    float s = 1.0 - max(dot(m, v), 0.03);
    vec3 fe = f0 + (max(vec3(1.0 - finish.x), f0) - f0) * (s * s) * (s * s) * s;
    // metal shows less of the ground's colour than it would: it is to look like metal on any
    vec3 low = v_back * 0.75;
    low = mix(low, vec3(dot(low, vec3(0.5))), finish.y * 0.75);
    float up = smoothstep(-0.05, 0.03, r.z), lit = 0.3 + 0.7 * sky;
    vec3 high = mirrored(at, r, clamp(finish.x * 1.8 - 0.3, 0.0, 1.0));
    vec3 seen = mix(low, high, up);
    // lacquer: of what is out there the clouds lie over the colour, and the sun as a broad sheen
    float cloud = smoothstep(0.66, 0.84, dot(high, vec3(0.3, 0.45, 0.25))) * up;
    highp float broad = nh * nh * (0.0144 - 1.0) + 1.0;
    float sheen = 0.0216 / (broad * broad);
    // (the sun lies in all the sides at once that look one way, those that look back at it from behind the eye in the evening,
    // or a whole roof: so it brings out their own colour, or a blue car is a pale one then, and the top of a black hat white)
    vec3 over = (color * 0.6 + 0.03 * (1.0 - side)) * min(sheen, 1.5);
    c = color * (1.0 - finish.y) * (SUN * sun + fill)
      + glint
      + GLINT * sun * coat * over
      + seen * fe * (0.25 + 0.75 * sky) * mix(1.0, 0.72, finish.x)
      + mix(vec3(1.0), sqrt(color), 0.25) * cloud * coat * lit * 0.8
      + color * glow * 4.4;
    // light lies across paint and glass in two strokes, still over the ground: whoever drives has
    // them run over the roof
    highp vec3 sheet = reflect(-v, normalize(v_n + v_u * own.x));
    float t = sin(dot(at.xy, vec2(0.046, 0.06)) + sheet.x * 2.6 + sheet.y * 1.7);
    float light = smoothstep(0.76, 0.86, t) + 0.5 * smoothstep(0.36, 0.43, t) * smoothstep(0.58, 0.51, t);
    c += mix(HORIZON, HORIZON * sqrt(color), 0.35) * light * coat * lit * max(v_n.z, 0.2) * 0.7;
    // each block's edge is polished: that has the sky in it wherever it looks up
    c += seen * coat * 2.2 * max(outer.x, outer.y) * whole * lit;
  }
  // one that was just struck is white for a moment
  c += v_own.rgb - 1.0;
  float dim = dot(fill, vec3(0.33));
  o_color = vec4(shown(c) * under(v_cloud, sqrt(dim / (dim + dot(SUN, vec3(0.33)) * sun + 1e-3))),
    says(shines, u_tells ? edged(F.a, f, dx, dy) : 0.0, gl_FragCoord.xy));
}`;

/**
 * What stands still, its coat painted already (engine/coats.ts): each face of a block has its
 * colour there, as lit. Only its corners and edges are left to draw, and the shade of what moves.
 */
export const thingVS = (cut = false): string => `${HEAD}
${LIGHTS}
${PLACED}
${SHADE}
${CLOUDED}
flat out mediump vec3 v_cloud;
flat out highp ivec3 v_coat;   // where its first face is in the table of coats, how many go each way, and over that where it begins
flat out mediump vec4 v_edge;  // how much brighter its edges are in the sun, to its four sides
flat out float v_dusky;        // whether anything that moves throws a shadow on it
out vec2 v_uv;
out vec3 v_shadow;
${
  cut
    ? `flat out mediump vec3 v_n;
flat out mediump vec3 v_u;
flat out float v_big;
out vec3 v_view;`
    : ''
}
void main() {
  Corner c;
  if (!corner(c)) { gl_Position = NOWHERE; return; }
  vec4 own = texelFetch(u_things, c.own, 0);
  v_coat = ivec3(int(c.face.x) + int(own.x), c.face.y & 1023u, c.face.y >> 10);
  v_dusky = own.y;
  v_cloud = clouded(c.p.xy);
  v_uv = c.uv;
  float nl = max(dot(c.n, u_sun), 0.0);
  vec4 lean = vec4(-1.0, 1.0, -1.0, 1.0) * 0.75 * vec2(dot(c.u, u_sun), dot(c.v, u_sun)).xxyy;
  v_edge = nl > 0.0 ? sqrt(max(nl + lean, 0.0) * 0.96 / nl) - 1.0 : vec4(0.0);
  ${cut ? 'v_n = c.n; v_u = c.u; v_big = c.big; v_view = u_eye - c.p;' : ''}
  gl_Position = u_vp * vec4(c.p, 1.0);
  v_shadow = moving(shadowed(c.p - vec3(c.still, 0.0), c.n));
}`;
export const thingFS = (cut = false): string => `${HEAD}
${EDGED}
uniform mediump usampler2D u_coats;
uniform mediump sampler2DShadow u_shadow;
${RIM}
flat in highp ivec3 v_coat;
flat in mediump vec4 v_edge;
flat in mediump vec3 v_cloud;
flat in float v_dusky;
in vec2 v_uv;
in vec3 v_shadow;
out vec4 o_color;
${UNDER}
${
  cut
    ? `flat in mediump vec3 v_n;
flat in mediump vec3 v_u;
in vec3 v_view;${HOLED}`
    : ''
}
${ROUGHLY}
${SMALL}
mediump uvec4 coatAt(ivec2 cell) {
  int i = v_coat.x + cell.y * v_coat.y + cell.x;
  return texelFetch(u_coats, ivec2(i & 2047, i >> 11), 0);
}
// its colour as lit, and how bright it still is without the sun
vec4 coated(mediump uvec4 K) { return vec4(vec3(K.r & 255u, K.r >> 8, K.g & 255u) / 255.0, float(K.g >> 10) / 63.0); }
void main() {
  ivec2 size = ivec2(v_coat.y, v_coat.z & 1023);
  ivec2 cell = clamp(ivec2(v_uv), ivec2(0), size - 1);
  mediump uvec4 K = coatAt(cell);
  vec4 coat = coated(K);
  vec2 f = clamp(v_uv - vec2(cell), 0.0, 1.0), off = min(f, 1.0 - f);
  bvec2 far = greaterThan(f, vec2(0.5));
  vec2 dx = dFdx(v_uv), dy = dFdy(v_uv), px = max(abs(dx) + abs(dy), 1e-4);
  ${cut ? 'if (holed(v_u, f, K.a)) { discard; return; }' : ''}
  ivec2 next = cell;
  float some = beside(off, px, far, size, next);
  if (some > 0.0) coat = mix(coat, coated(coatAt(next)), some);
  vec3 c = coat.rgb;
  float stays = coat.a;
  float groove = float((K.g >> 8) & 3u) * 0.04;

  // the corners between blocks are dark, and so is what stands close under something
  float dark = cornered(vec4(uvec4(K.b, K.b >> 2, K.b >> 4, K.b >> 6) & 3u), f, px) * (0.035 + 0.07 * stays);

  // every block has a worn edge: a fine groove to the next one, a bright bevel where it ends
  mediump uvec2 e = uvec2(K.b >> (far.x ? 10 : 8), K.b >> (far.y ? 14 : 12)) & 3u;
  bvec2 ends = equal(e, uvec2(1u));
  vec2 near = lined(cell + ivec2(far) + (ivec2(v_coat.z >> 10, v_coat.z >> 12) & 3), off, px, ends);
  vec2 outer = near * vec2(ends);
  vec2 level = near * vec2(equal(e, uvec2(0u))) * groove;
  vec2 lit = mix(vec2(far.x ? v_edge.y : v_edge.x, far.y ? v_edge.w : v_edge.z), vec2(0.0), stays) + 0.095;
  c *= (1.0 - dark) * (1.0 - max(level.x, level.y) + dot(outer, lit));
  float sun = 1.0;
  if (v_dusky > 0.5) {
    sun = thins(v_shadow.xy, texture(u_shadow, v_shadow));
    c *= mix(stays * u_dusk, vec3(1.0), sun);
  }
  float shines = float(K.a >> 8) / 255.0;
  o_color = vec4(c * under(v_cloud, stays), says(shines, u_tells ? edged(K.b >> 8, f, dx, dy) : 0.0, gl_FragCoord.xy));
}`;

/** What the shirts and the coats of a crowd come to on each side, as roots of light, and what they sit on. */
const roots = (l: readonly number[]): string =>
  l
    .map((m) => {
      const [a, b, c] = [m, M.fur, M.furLight].map((k) => linear(materialOf(k).color));
      const root = a!.map((v, i) => Math.sqrt(v * 0.3 + b![i]! * 0.2 + c![i]! * 0.5));
      return `vec3(${root.map((v) => v.toFixed(3)).join()})`;
    })
    .join();
const seats = BENCHES.map((m) => {
  const root = linear(materialOf(m).color).map((v) => Math.sqrt(v).toFixed(3));
  return `vec3(${root.join()})`;
}).join();

/**
 * What is so far off that nothing is kept about it: the sun on each side of it and the sky, its own
 * blocks and how much of the sky each of them sees, and the air there is between it and the eye. What is only
 * ever seen from there is `printed` (engine/prints.ts), and some of that is a crowd.
 */
const farVS = (printed: boolean): string => `${HEAD}
${LIGHTS}
${placed(true, printed)}
${printed ? CROWD : ''}
${CLOUDED}
${UNDER}
uniform mediump sampler2D u_plain;
${HAZE}
${THROWN}
flat out mediump vec3 v_lit;   // the sun on it, and the light of the sky and the ground
flat out mediump vec3 v_fill;
out vec2 v_uv;
out mediump float v_haze;
${
  printed
    ? `flat out vec4 v_print;         // its first face, how far one row of them is from the next, both in rows of the page, and how many go each way
flat out float v_glows;        // so many rows further on they are there again, as nothing but their glow; 0: none of them has any
out vec4 v_off;                // how far it is to where each way begins and to where it ends, or far more where it does not
// how much of a colour is lost among all the others of a crowd, and what is there instead: so much, and so much more by the light that
// gets to it, as less of it gets to what they sit on, and that keeps its colour
flat out mediump float v_calm;
flat out mediump vec3 v_most;
flat out mediump vec3 v_more;
const mediump vec3 MANY[3] = vec3[3](${roots([M.teal, ...HOLDS])});
const mediump vec3 SEATS[3] = vec3[3](${seats});`
    : 'flat out uvec2 v_face;'
}
// how wide a side of a thing looks from so far off, in points of the picture. \`way\` is towards the eye: off that side, and
// along its own two ways
float wide(Corner c, vec3 way, float far) {
  vec2 size = vec2(c.face.y & 1023u, (c.face.y >> 10) & 1023u) * c.big;
  vec2 looks = size * sqrt(max(1.0 - way.yz * way.yz, 0.0));
  return size.x * size.y * abs(way.x) / (max(looks.x, looks.y) * far * u_broad + 1e-4);
}
void main() {
  Corner c;
  if (!corner(c)) { gl_Position = NOWHERE; return; }
  float sunny = 1.0;
  ${
    printed
      ? `int side = !u_sides || abs(c.p.x) < ${ENDS.toFixed(1)} ? 0 : c.p.x < 0.0 ? 1 : 2;
  vec2 size = vec2(c.face.y & 1023u, (c.face.y >> 10) & 1023u);
  float row = float((c.more >> ${PRINT.row}) & 1023u), which = 0.0;
  if ((c.more & ${PRINT.worn}u) != 0u) which = side == 0 ? float((c.more >> ${PRINT.wears}) & 7u) : float(${HOMES - 1} + side);
  v_print = vec4(vec2(float(c.face.x) + which * size.y * row, row) * ${(1 / ROW).toFixed(11)}, size);
  v_glows = (c.more & ${PRINT.glows}u) != 0u ? size.y : 0.0;
  v_off = vec4(c.uv, size - c.uv) + 999.0 * vec4(uvec4(c.more) >> uvec4(${[0, 1, 2, 3].map((k) => `${PRINT.on + k}u`).join()}) & 1u);
  // who sits high up sits under a roof; and whoever stands up in the wave stands in the sun: that is
  // how one sees it from the other end
  uint who = c.more & ${PRINT.whose}u;
  if (who > 0u) {
    vec2 up = hops(who, c.p.xy);
    sunny = mix(1.0, 0.62, smoothstep(95.0, 125.0, c.p.z)) + up.y * 0.9;
    c.p.z += up.x;
  }`
      : 'v_face = c.face;'
  }
  v_uv = c.uv;
  // a side narrower than a point (the tread of a step, the edge of a seat) is there in one picture and not in the next. So it is
  // lit as all is on the whole that one sees there, by how much of each of the three sides one sees, and nobody sees it go
  vec3 to = u_eye - c.p;
  float far = length(to);
  vec3 way = vec3(dot(to, c.n), dot(to, c.u), dot(to, c.v)) / far, much = way / dot(abs(way), vec3(1.0));
  vec3 suns = vec3(dot(c.n, u_sun), dot(c.u, u_sun), dot(c.v, u_sun));
  float own = smoothstep(0.7, 2.0, wide(c, way, far));
  float up = mix(dot(much, vec3(c.n.z, c.u.z, c.v.z)), c.n.z, own);
  v_lit = SUN * mix(dot(max(suns * sign(way), 0.0), abs(much)), max(suns.x, 0.0), own);
  // what is near is told of its ground by the pictures from above (engine/kept.ts), and this has to
  // come to the same, or things would change their colour on the way to them
  vec3 back = vec3(0.3);
  if (up < 0.95) {
    back = textureLod(u_plain, (c.p.xy + c.n.xy * 17.0 - u_whole.xy) * u_whole.zw, 3.2).rgb;
    back *= back * (0.55 + 1.15 * u_sun.z);
  }
  v_fill = mix(thrown(back), SKY, 0.5 + 0.5 * up);
  float dim = dot(v_fill, vec3(0.25));
  // (as light, and not as the screen shows it)
  vec3 cloud = under(clouded(c.p.xy), sqrt(dim / (dim + dot(v_lit, vec3(0.33)) + 1e-3)));
  cloud *= cloud * sunny;
  v_lit *= cloud;
  v_fill *= cloud;
  v_haze = haze(far);
  ${
    printed
      ? `// of a crowd at the other end one sees that it is one more than each shirt in it
  v_calm = who > 0u ? 0.35 * smoothstep(400.0, 1500.0, far) : 0.0;
  v_more = (MANY[side] - SEATS[side]) * v_calm * ${(1 / (1 - SHADED)).toFixed(4)};
  v_most = MANY[side] * v_calm - v_more;`
      : ''
  }
  gl_Position = u_vp * vec4(c.p, 1.0);
}`;
export const FAR_VS = farVS(false);
export const PRINT_VS = farVS(true);

/** What a point of something far off shows, for one who knows the `root` of its colour, how much light gets to it (`sky`),
 * how much it glows, and its edge. */
const FAROFF = `
${ROUGHLY}
vec4 faroff(vec3 root, float sky, float glow, float edge) {
  vec3 color = root * root;
  vec3 c = (color + 0.022) * v_lit * (0.55 + 0.45 * sky) + (color + 0.035) * v_fill * filled(sky) + color * glow * 4.4;
  return vec4(aired(shown(c), v_haze), says(glow * 0.9 * (1.0 - v_haze), edge, gl_FragCoord.xy));
}
${EXACTLY}
`;
const FAR_IN = `
flat in mediump vec3 v_lit;
flat in mediump vec3 v_fill;
in mediump float v_haze;
out vec4 o_color;
`;

export const FAR_FS = `${HEAD}
${SHOWN}
${FACE}
${HAZE}
${EDGED}
${FAR_IN}
${FAROFF}
${ROUGHLY}
void main() {
  // a point has as much of each block in it as that takes up of the point, or all that is chequered, and all that is written
  // somewhere, would flicker with every step
  ivec2 size = many();
  highp vec2 dx = dFdx(v_uv), dy = dFdy(v_uv);
  highp vec2 reach = clamp((abs(dx) + abs(dy)) * 0.5, 1e-3, 2.0);
  highp vec2 at = clamp(v_uv, vec2(0.0), vec2(size)), from = max(at - reach, vec2(0.0)), to = min(at + reach, vec2(size));
  ivec2 a = ivec2(from), b = min(ivec2(to), size - 1);
  // (roots mix as what the screen shows does, near enough, and so all that light does to them is worked out only once)
  vec3 root = vec3(0.0);
  float sky = 0.0, glow = 0.0;
  for (int y = a.y; y <= b.y; y++) for (int x = a.x; x <= b.x; x++) {
    highp vec2 cell = vec2(x, y), takes = min(to, cell + 1.0) - max(from, cell);
    float much = takes.x * takes.y;
    mediump uvec4 F = faceAt(ivec2(x, y));
    vec4 paint = texelFetch(u_mats, ivec2(F.r, 3u + (F.b & 15u)), 0);
    // what stands close about a block, all four of its corners at once
    mediump uvec4 k = uvec4(F.g, F.g >> 2, F.g >> 4, F.g >> 6) & 3u;
    root += paint.rgb * much;
    sky += float(F.b >> 4) / 15.0 * (1.0 - 0.55 * float(k.x + k.y + k.z + k.w) / 12.0) * much;
    if (paint.a > 0.5) glow += texelFetch(u_mats, ivec2(F.r, 0), 0).a * much;
  }
  vec3 all = vec3(1.0, sky, glow) / ((to.x - from.x) * (to.y - from.y));
  float edge = 0.0;
  if (u_tells) {
    ivec2 cell;
    uint ends = face(cell).a;
    edge = edged(ends, clamp(v_uv - vec2(cell), 0.0, 1.0), dx, dy);
  }
  o_color = faroff(root * all.x, all.y, all.z, edge);
}`;

/** The same for what is printed, which is nearly all there is: a point has as much of each block in it here too, but
 * it takes two of them that lie side by side with one look. */
export const PRINT_FS = `${HEAD}
${SHOWN}
${HAZE}
${RIMMED}
${FAR_IN}
${FAROFF}
uniform mediump sampler2D u_faces;
in vec2 v_uv;
flat in vec4 v_print;
flat in float v_glows;
in vec4 v_off;
flat in mediump float v_calm;
flat in mediump vec3 v_most;
flat in mediump vec3 v_more;
// a place in the row of faces that begins there, in rows of the page
highp vec2 on(highp float row, highp float x) {
  return vec2(fract(row) + x * ${(1 / ROW).toFixed(11)}, (floor(row) + 0.5) * ${(1 / PAGE.far).toFixed(11)});
}
${ROUGHLY}
void main() {
  highp vec2 size = v_print.zw, dx = dFdx(v_uv), dy = dFdy(v_uv);
  // (of a crowd it takes in a little more than its own: that costs hardly any of the dogs, and a tenth of the flicker)
  highp vec2 reach = clamp((abs(dx) + abs(dy)) * (0.5 + v_calm * 0.7), 1e-3, 2.0);
  highp vec2 at = clamp(v_uv, vec2(0.0), size), from = max(at - reach, vec2(0.0)), to = min(at + reach, size);
  // (roots mix as what the screen shows does, near enough, and so all that light does to them is worked out only once)
  mediump vec4 all = vec4(0.0);
  mediump float glow = 0.0;
  for (highp float y = floor(from.y); y < to.y; y += 1.0) {
    highp float row = v_print.x + y * v_print.y, high = min(to.y, y + 1.0) - max(from.y, y);
    for (highp float x = floor(from.x); x < to.x; x += 2.0) {
      highp float wide = min(to.x, x + 2.0) - max(from.x, x), middle = x + 0.5 + clamp(to.x - x - 1.0, 0.0, 1.0) / wide;
      mediump float much = wide * high;
      all += textureLod(u_faces, on(row, middle), 0.0) * much;
      if (v_glows > 0.0) glow += textureLod(u_faces, on(row + v_glows * v_print.y, middle), 0.0).a * much;
    }
  }
  mediump float whole = 1.0 / ((to.x - from.x) * (to.y - from.y));
  all *= whole;
  o_color = faroff(all.rgb * (1.0 - v_calm) + v_most + v_more * all.a, all.a, glow * whole, u_tells ? rimmed(v_off, dx, dy) : 0.0);
}`;

/** What one sees through: a tint, the sky in it, and light in two strokes across each pane. */
export const paneFS = (cut = false): string => `${HEAD}
${LIGHTS}
${SHOWN}
${FACE}
${MIRRORED}
flat in mediump vec3 v_n;
in mediump vec4 v_fill;
in vec3 v_view;
out vec4 o_color;
${cut ? `flat in mediump vec3 v_u;${HOLED}` : ''}
${ROUGHLY}
float stroke(highp float t, float from, float to) {
  float w = max(fwidth(t), 0.004);
  return smoothstep(from - w, from + w, t) - smoothstep(to - w, to + w, t);
}
void main() {
  ivec2 cell;
  mediump uvec4 F = face(cell);
  ${cut ? 'if (holed(v_u, clamp(v_uv - vec2(cell), 0.0, 1.0), F.b)) { discard; return; }' : ''}
  vec3 color = texelFetch(u_mats, ivec2(F.r, 0), 0).rgb;
  float hides = texelFetch(u_mats, ivec2(F.r, 1), 0).g;
  highp vec3 v = normalize(v_view);
  highp vec3 r = reflect(-v, normalize(v_n + vec3(askew(F.b, cell), 0.0) * 0.08));
  float s = 1.0 - max(dot(v_n, v), 0.0);
  float shine = 0.05 + 0.95 * (s * s) * (s * s) * s;
  highp vec2 size = vec2(many());
  highp float t = dot(v_uv / size, vec2(0.7, 1.0));
  float light = min(size.x, size.y) > 2.5 ? stroke(t, 0.72, 1.0) + 0.7 * stroke(t, 1.1, 1.18) : 0.0;
  vec3 sky = mirrored(u_eye - v_view, r, 0.0);
  float glint = pow(max(dot(v_n, normalize(v + u_sun)), 0.0), 160.0);
  float thick = min(1.0, hides + 0.7 * shine + 0.2 * light + glint);
  vec3 c = mix(color * color * (v_fill.rgb * 0.6 + SUN * 0.4), sky, min(1.0, shine * 2.0 + 0.3 * light)) + SUN * (0.12 * light + 2.0 * glint);
  o_color = vec4(shown(c) * thick, thick);
}`;

/** The sun's map: only how far things are. */
export const sunVS = (cut = false): string => `${HEAD}
${PLACED}
${cut ? 'out vec3 v_at;' : ''}
void main() {
  Corner c;
  if (!corner(c)) { gl_Position = NOWHERE; return; }
  ${cut ? 'v_at = c.p;' : ''}
  gl_Position = u_vp * vec4(c.p, 1.0);
}`;
export const depthFS = (cut = false): string => `${HEAD}
${
  cut
    ? `in vec3 v_at;
${HOLE}`
    : ''
}
void main() {
  ${cut ? 'if (gone(v_at, u_sun, 1.0)) discard;' : ''}
}`;

/** The world from straight above, for what lies round a point: its colour as lit, its height. */
export const ABOVE_VS = `${HEAD}
${LIGHTS}
${PLACED}
flat out uvec2 v_face;
out vec2 v_uv;
out vec2 v_lit;
void main() {
  Corner c;
  if (!corner(c)) { gl_Position = NOWHERE; return; }
  v_face = c.face;
  v_uv = c.uv;
  v_lit = vec2(0.55 + 1.15 * max(dot(c.n, u_sun), 0.0), c.p.z / TOP);
  gl_Position = u_vp * vec4(c.p, 1.0);
}`;
export const ABOVE_FS = `${HEAD}
${FACE}
in vec2 v_lit;
out vec4 o_color;
void main() {
  ivec2 cell;
  vec4 paint = texelFetch(u_mats, ivec2(face(cell).r, 0), 0);
  o_color = vec4(paint.rgb * paint.rgb * (v_lit.x + paint.a * 2.0), clamp(v_lit.y, 0.0, 1.0));
}`;

/** The whole of a target: `v_uv` runs from 0 to 1 over it. */
export const SHEET_VS = `${HEAD}
out vec2 v_uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  v_uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

/** How high things stand on the whole about each place, within four reaches of it. */
export const ROUND_FS = `${HEAD}
uniform sampler2D u_over;
uniform vec4 u_at;             // the corner and the size of the part that is worked out
const vec4 LODS = vec4(1.6, 2.75, 3.9, 5.0);   // how coarse a copy does for each reach
in vec2 v_uv;
out vec4 o_color;
float about(vec2 at, float lod) {
  // read four times half a point apart, or the coarse copy shows its squares
  vec2 t = vec2(0.6, 0.25) * exp2(lod) / vec2(textureSize(u_over, 0));
  vec2 s = vec2(-t.y, t.x);
  return 0.25 * (textureLod(u_over, at + t, lod).a + textureLod(u_over, at - t, lod).a
    + textureLod(u_over, at + s, lod).a + textureLod(u_over, at - s, lod).a);
}
void main() {
  vec2 at = u_at.xy + v_uv * u_at.zw;
  o_color = vec4(about(at, LODS.x), about(at, LODS.y), about(at, LODS.z), about(at, LODS.w));
}`;

/** What is the same all over a triangle is taken from its last corner: the others need not work it
 * out. */
const LAST = 'if (gl_VertexID % 3 != 2) return;';

/** How big the blocks are that are torn out of the ground. */
const CLOD = '3.0';
/** What tyres left on the ground (engine/marks.ts), block by block of it. */
export const MARK_VS = `${HEAD}
layout(location=0) in vec4 a_ends;     // where it begins and ends, in quarters of a block
layout(location=1) in vec4 a_look;     // half its breadth in sixteenths, how dark, what it is
out vec2 v_p;
flat out vec4 v_ends;
flat out vec3 v_look;
flat out vec3 v_own;                   // what the ground is like there without it
flat out vec3 v_worn;                  // and what a mark at its darkest has of that, colour by colour
uniform vec3 u_ground[8];              // the road, what tyres leave on it; earth, grass, ice, and it trodden
uniform float u_icy;                   // whether it is those on ice that are drawn now, or all others
void main() {
  vec2 a = a_ends.xy * 0.25, b = a_ends.zw * 0.25;
  float wide = a_look.x / 16.0 + 0.8;
  float far = length(b - a);
  vec2 along = far > 0.01 ? (b - a) / far : vec2(1.0, 0.0);
  int k = int[6](0, 1, 2, 0, 2, 3)[gl_VertexID];
  v_p = (k == 1 || k == 2 ? b + along * wide : a - along * wide)
    + vec2(-along.y, along.x) * (k >= 2 ? wide : -wide);
  bool icy = a_look.z > 7.5;
  gl_Position = a_look.x > 0.0 && icy == (u_icy > 0.5) ? u_vp * vec4(v_p, 0.12, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  v_ends = vec4(a, b);
  // the last two in five of them fade, so none is gone at once
  float old = mod(u_age.x - 1.0 - float(gl_InstanceID) + u_age.y, u_age.y) / u_age.y;
  v_look = vec3(a_look.x / 16.0, a_look.y / 255.0 * min(1.0, (1.0 - old) * 2.5), mod(a_look.z, 4.0));
  v_own = v_worn = vec3(0.0);
  ${LAST}
  int on = icy ? 6 : a_look.z > 3.5 ? 4 : a_look.z > 1.5 ? 2 : 0;
  v_own = u_ground[on];
  // what is torn up is the earth itself
  if (a_look.z == 3.0) v_own = u_ground[3];
  // hardly another colour, as it may lie on something else: earth on grass would be red on white
  vec3 worn = u_ground[on + 1] / max(v_own, 0.004);
  float dark = dot(u_ground[on + 1], vec3(1.0)) / max(dot(v_own, vec3(1.0)), 0.012);
  v_worn = clamp(worn, vec3(dark * 0.86), vec3(dark * 1.12));
}`;
export const MARK_FS = `${HEAD}
in vec2 v_p;
flat in vec4 v_ends;
flat in vec3 v_look;
flat in mediump vec3 v_own;
flat in mediump vec3 v_worn;
uniform float u_icy;
uniform mediump sampler2D u_plain;
${LIGHTS}
${SHOWN}
${HAZE}
${SHADE}
${CLOUDED}
out vec4 o_color;
// whether a block of the ground is torn out there, and by its own dice how deep it is: 0 if it is not
float gone(vec2 at, vec2 ab) {
  float t = clamp(dot(at - v_ends.xy, ab) / max(dot(ab, ab), 0.01), 0.0, 1.0);
  float roll = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.547);
  return length(at - v_ends.xy - ab * t) < v_look.x * (0.3 + 0.6 * roll) ? 0.01 + roll : 0.0;
}
void main() {
  vec2 ab = v_ends.zw - v_ends.xy;
  float t = clamp(dot(v_p - v_ends.xy, ab) / max(dot(ab, ab), 0.01), 0.0, 1.0);
  float off = length(v_p - v_ends.xy - ab * t);
  float roll = fract(sin(dot(floor(v_p * 2.0), vec2(12.9898, 78.233))) * 43758.547);
  // it is fainter towards its edges, and the finer one sees it the sharper those are
  float soft = max(0.5, length(fwidth(v_p)) * 0.7);
  float in_ = 1.0 - smoothstep(v_look.x - soft, v_look.x + soft * 0.5, off);
  float much = v_look.y * (0.78 + 0.3 * roll) * in_;
  // the plates of a track
  if (v_look.z == 1.0) {
    float on = mod(t * length(ab) + dot(v_ends.xy, vec2(0.7, 0.3)), 4.0);
    much *= 1.0 - 0.65 * smoothstep(0.0, 0.3, on) * (1.0 - smoothstep(1.4, 1.7, on));
  }
  // of what is torn up whole blocks are gone, more of them in the middle, and one lies in the shade
  // of the next one towards the sun if that is still there; from afar it is as much of all of it
  bool torn = v_look.z == 3.0 && u_icy < 0.5;
  mediump float deep = 1.0;
  if (torn) {
    vec2 at = (floor(v_p / ${CLOD}) + 0.5) * ${CLOD};
    vec2 beside = at + normalize(u_sun.xy) * ${CLOD};
    float far = smoothstep(0.8, 2.2, length(fwidth(v_p)));
    vec2 here = vec2(gone(at, ab), gone(beside, ab));
    deep = mix(0.78 + 0.3 * here.x, 0.86, far) * mix(here.y > 0.0 ? 1.0 : 0.72, 0.9, far);
    in_ = mix(step(1e-3, here.x), 0.72 * (1.0 - smoothstep(v_look.x * 0.6, v_look.x, off)), far);
    much = v_look.y * in_;
  }
  // what is white leaves the ground as it is, as the darker of the two is what is seen, and on ice,
  // where it is the lighter, what is black
  o_color = vec4(vec3(1.0 - u_icy), 1.0);
  if (in_ <= 0.0) return;
  much = min(much, 1.0);
  // it is what lies there, only darker: a blue floor stays blue, a white line white
  mediump vec3 own = v_own;
  if (u_whole.z > 0.0 && u_icy < 0.5) {
    own = textureLod(u_plain, (v_p - u_whole.xy) * u_whole.zw, 0.0).rgb;
    own *= own;
  }
  own = torn ? mix(own, v_own * deep, much) : own * mix(vec3(1.0), v_worn, much);
  // it lies in the same light as the ground does there
  vec3 p = vec3(v_p, 0.12);
  mediump float sun = sunlit(throws(p + vec3(0.0, 0.0, 0.5))) * u_sun.z;
  mediump vec3 c = shown((own + 0.022) * SUN * sun + (own + 0.035) * SKY);
  o_color.rgb = hazed(c * clouded(v_p), distance(p, u_eye));
}`;

// ---- loose cubes: no blocks on them, so each of their sides is lit once, as a whole

/** The corners of a cube, wherever it is and however it is turned: whoever has cubes makes them so. */
export const CUBED = `
// its seven corners that are seen (engine/swarm.ts): the one nearest to the eye, the three next to
// it, and three that belong to one of its three sides alone and speak for it
const vec3 CORNERS[7] = vec3[7](vec3(1, 1, 1), vec3(-1, 1, 1), vec3(1, -1, 1), vec3(1, 1, -1),
  vec3(1, -1, -1), vec3(-1, 1, -1), vec3(-1, -1, 1));
// at: its middle; side: how long, and how much more of that it is along its first way; turn: how far
// about z, how far tipped; k: which corner
vec3 cubed(vec3 at, float side, float more, vec2 turn, int k, out vec3 n) {
  float c = cos(turn.x), s = sin(turn.x), d = cos(turn.y), t = sin(turn.y);
  mat3 R = mat3(c * d, s * d, -t, -s, c, 0.0, c * t, s * t, d);
  // each of its ways is turned to this side
  vec3 to = (u_eye - at) * R;
  R[0] *= to.x < 0.0 ? -1.0 : 1.0;
  R[1] *= to.y < 0.0 ? -1.0 : 1.0;
  R[2] *= to.z < 0.0 ? -1.0 : 1.0;
  n = R[max(k - 4, 0)];
  // one that flies right past the eye hides nothing: none looks bigger, or longer, than so much of the picture
  float far = distance(u_eye, at);
  side = min(side, far * 0.048);
  more = min(more, far * 0.3);
  if (u_clear > 0.0) {
    // nor does any hide the vehicle one drives: what flies between that and the eye gets small
    vec3 way = u_eye - u_hole.xyz, off = at - u_hole.xyz;
    float t = dot(off, way) / dot(way, way);
    float wide = u_clear * (1.0 - 0.8 * t);
    float near = 1.0 - smoothstep(wide * 0.6, wide * 1.3, length(off - way * t));
    side *= 1.0 - 0.94 * near * smoothstep(0.24, 0.42, t);
  }
  return at + R * (CORNERS[k] * (side * 0.5) + vec3(CORNERS[k].x * more * 0.5, 0.0, 0.0));
}
// what is the same all over a side is told by its own corner: the others need not work it out
const int OWN = 4;
`;
const CUBE = `
layout(location=0) in vec4 a_at;       // its middle, and a side of it
layout(location=1) in vec3 a_turn;     // turned about z, tipped, and how much longer it is that way
layout(location=2) in vec4 a_paint;    // the root of its colour, and its glow
${CUBED}
vec3 cube(out vec3 n) {
  return cubed(a_at.xyz, a_at.w, a_turn.z, a_turn.xy, gl_VertexID, n);
}
`;

export const CUBE_VS = `${HEAD}
${LIGHTS}
${SHOWN}
${CUBE}
${SHADE}
${CLOUDED}
flat out vec3 v_color;
flat out vec3 v_edge;          // what a worn edge of it looks like
flat out vec3 v_side;          // which way that side looks: along that no edge is ever near
flat out float v_shines;       // how much light it gives off by itself
out vec3 v_on;                 // where on the cube, -1 to 1
void main() {
  vec3 n;
  gl_Position = u_vp * vec4(cube(n), 1.0);
  v_color = v_edge = v_side = vec3(0.0);
  v_shines = min(a_paint.a * 1.2, 1.0);
  v_on = CORNERS[gl_VertexID];
  if (gl_VertexID < OWN) return;
  v_side[gl_VertexID - OWN] = 1.0;
  vec3 color = a_paint.rgb * a_paint.rgb;
  float sun = max(dot(n, u_sun), 0.0);
  if (sun > 0.0) sun *= sunlit(shadowed(a_at.xyz + n * a_at.w * 0.5, n));
  // what burns is brightest on top, and redder down its sides
  float side = 1.0 - max(n.z, 0.0);
  vec3 fire = color * a_paint.a * (4.4 - 2.3 * side) * (1.0 - side * vec3(0.0, 0.16, 0.3));
  vec3 cloud = clouded(a_at.xy);
  vec3 c = (color + 0.02) * (SUN * sun + mix(BACK * 0.5, SKY, 0.5 + 0.5 * n.z)) * cloud * cloud + fire;
  v_color = shown(c);
  // but fire has no edges, nor smoke (that is tipped the other way)
  float worn = a_turn.y < 0.0 ? 0.0 : 1.0 - clamp(a_paint.a * 12.0 - 2.0, 0.0, 1.0);
  v_edge = mix(v_color, vec3(1.0), (0.1 + 0.26 * dot(v_color, vec3(0.3, 0.55, 0.15))) * worn);
}`;
/** What a point of a side of a cube tells of its edges, for one that is so far from its middle each way
 * (-1 to 1), and looks this way: all four ends of that are edges, and it is of one colour, or nearly. */
export const CUBE_EDGED = `
${EDGED}
mediump float edged(vec3 on, mediump vec3 side) {
  if (!u_tells) return 0.0;
  vec2 at = (side.x > 0.5 ? on.yz : side.y > 0.5 ? on.xz : on.xy) * 0.5 + 0.5;
  mediump float edge = edged(0x55u, clamp(at, 0.0, 1.0), dFdx(at), dFdy(at));
  return edge > 0.0 ? edge : ${EVEN.toFixed(1)};
}
`;
export const CUBE_FS = `${HEAD}
${CUBE_EDGED}
flat in mediump vec3 v_color;
flat in mediump vec3 v_edge;
flat in mediump vec3 v_side;
flat in mediump float v_shines;
in vec3 v_on;
out vec4 o_color;
${ROUGHLY}
void main() {
  // from the nearest edge of this side: it is worn bright there, as long as it is big enough to show
  highp vec3 in_ = 1.0 - abs(v_on) + v_side * 4.0;
  highp float near = min(in_.x, min(in_.y, in_.z));
  float px = max(fwidth(near), 1e-4);
  float edge = (1.0 - smoothstep(0.17, 0.17 + px, near)) * clamp(1.5 - px * 7.0, 0.0, 1.0);
  o_color = vec4(mix(v_color, v_edge, edge), says(v_shines, edged(v_on, v_side), gl_FragCoord.xy));
}`;
export const CUBE_SUN_VS = `${HEAD}
${CUBE}
void main() {
  vec3 n;
  // what burns throws no shadow, and the higher up a cube is the less is left of its shadow, but for the
  // big ones a road is made of: that throws one shadow and no dots
  float left = a_paint.a > 0.2 ? 0.0 : a_at.w > 13.0 ? 1.0 : clamp((150.0 - a_at.z) / 80.0, 0.0, 1.0);
  gl_Position = left > 0.0 ? u_vp * vec4(mix(a_at.xyz, cube(n), left), 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

/** The glow in the air about fire: light laid over the picture, thinning out to its edge. */
export const HALO_VS = `${HEAD}
layout(location=0) in vec4 a_at;
layout(location=1) in vec2 a_turn;
layout(location=2) in vec4 a_paint;
uniform vec2 u_wide;           // what a block comes to across the picture and up it
flat out vec3 v_color;
flat out float v_star;
out vec2 v_q;
void main() {
  int k = int[6](0, 1, 2, 0, 2, 3)[gl_VertexID % 6];
  v_q = vec2(k == 1 || k == 2 ? 1.0 : -1.0, k >= 2 ? 1.0 : -1.0);
  v_color = a_paint.rgb * a_paint.a;
  v_star = a_turn.x;
  gl_Position = u_vp * vec4(a_at.xyz, 1.0);
  gl_Position.xy += v_q * a_at.w * u_wide;
  // it is as deep in the picture as its near side is
  vec4 near = u_vp * vec4(a_at.xyz + normalize(u_eye - a_at.xyz) * a_at.w * 0.7, 1.0);
  gl_Position.z = near.z / max(near.w, 1.0) * gl_Position.w;
}`;
export const HALO_FS = `${HEAD}
flat in mediump vec3 v_color;
flat in mediump float v_star;
in mediump vec2 v_q;
out vec4 o_color;
${ROUGHLY}
void main() {
  float a = max(1.0 - dot(v_q, v_q), 0.0);
  if (v_star > 0.5) {
    // a star of small squares, seven by seven: a cross with a thick heart
    vec2 c = abs(floor(v_q * 3.5 + 0.5));
    a = min(c.x, c.y) < 0.5 || c.x + c.y < 2.5 ? 1.0 : 0.0;
  }
  a *= a;
  // (whatever is there still tells of its edges: that light is laid on top)
  o_color = vec4(v_color * a, says(a * 0.5, 0.0, gl_FragCoord.xy));
}`;
