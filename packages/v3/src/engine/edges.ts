import { EXACTLY, ROUGHLY } from './digits';

/**
 * The edges of what moves are smoothed, though no point of the picture is drawn more than once: to draw
 * each four times over, as chips offer to, was the dearest thing in a picture on a phone. A face knows
 * where its blocks end. So a point of it tells how far off its nearest edge is and to which side, to a
 * sixth of a point, and the last look at the picture (lens.ts) has as much of the next point in it as
 * lies beyond that edge.
 *
 * That is told by the fourth number of a colour, beside how much light the point gives off by itself: of
 * 255, so many for each step of light there is, and what is left over is the edge.
 *
 * Where one thing goes through another, as loose blocks in a heap do, there is an edge no face knows of.
 * So a side that is of one colour says that as well, and where two such points lie side by side and are
 * not alike, that last look goes along between them until it finds where the step ends (`CROSSED`).
 */
export const EDGE = {
  /** The sides an edge can be to, and so many steps from the middle of a point to that of the next. */
  sides: ['left', 'right', 'below', 'above'],
  steps: 6,
  /** So many steps from no light to all of it. */
  lights: 8,
} as const;
const { steps: STEPS, lights: LIGHTS, sides: SIDES } = EDGE;
/** What a point says that has no edge near and is one of a side all of one colour. */
export const EVEN = 1 + SIDES.length * STEPS;
/** How many there are to tell apart: none, one at each side and step, and that. */
const ALL = EVEN + 1;
const f = (v: number): string => v.toFixed(5);
/** The first number of the side `i`, and which one lies over against it. */
const first = (i: number): number => 1 + i * STEPS;
const against = (i: number): number => i ^ 1;
const at = (side: (typeof SIDES)[number]): string => f(SIDES.indexOf(side));

/** Light, 0 to 1, as the point `at` tells it; an edge is put on top of that. Of what lies between two of
 * its steps some points say the one and some the other: it runs over into all about it anyway. */
export const GIVES = `
mediump float gives(mediump float shines, vec2 at) {
  mediump float roll = fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715))));
  return floor(min(shines, 1.0) * ${f(LIGHTS)} + roll * 0.99) * ${f(ALL)};
}
`;

/** For whoever draws what moves: the number of a point of a face, 0 if no edge is near. `ends`: whether
 * the face ends to the west, east, south and north of a block, two bits each (engine/mesher.ts), `at`:
 * where in the block the point is, 0 to 1, `dx` and `dy`: how far it is from one point to the next. */
export const EDGED = `
${ROUGHLY}
float edged(uint ends, vec2 at, vec2 dx, vec2 dy) {
  // how much nearer one comes to it with one step across the picture or up it, whichever is more
  vec2 steps = max(max(abs(dx), abs(dy)), 1e-4);
  vec4 off = vec4(at, 1.0 - at) / steps.xyxy;
  off += 9.0 * vec4(equal(uvec4(ends, ends >> 4, ends >> 2, ends >> 6) & 3u, uvec4(0u)));
  vec2 near = min(off.xy, off.zw);
  bool up = near.y < near.x;
  float far = up ? near.y : near.x;
  if (far >= 1.0) return 0.0;
  vec2 way = up ? vec2(dx.y, dy.y) : vec2(dx.x, dy.x);
  if (up ? off.y < off.w : off.x < off.z) way = -way;
  float side = abs(way.x) >= abs(way.y) ? (way.x < 0.0 ? 0.0 : 1.0) : (way.y < 0.0 ? 2.0 : 3.0);
  return 1.0 + side * ${STEPS}.0 + floor(far * ${STEPS}.0);
}
${EXACTLY}
`;

/** The same for a rectangle that ends on its four sides and nowhere else: `off` is how far it is to where each way
 * begins and to where it ends, and far more where what it is a part of goes on. */
export const RIMMED = `
${ROUGHLY}
float rimmed(highp vec4 off, vec2 dx, vec2 dy) {
  vec2 near = min(off.xy, off.zw) / max(max(abs(dx), abs(dy)), 1e-4);
  float far = max(min(near.x, near.y), 0.0);
  if (far >= 1.0) return 0.0;
  bool up = near.y < near.x;
  vec2 way = up ? vec2(dx.y, dy.y) : vec2(dx.x, dy.x);
  if (up ? off.y < off.w : off.x < off.z) way = -way;
  float side = abs(way.x) >= abs(way.y) ? (way.x < 0.0 ? 0.0 : 1.0) : (way.y < 0.0 ? 2.0 : 3.0);
  return 1.0 + side * ${STEPS}.0 + floor(far * ${STEPS}.0);
}
${EXACTLY}
`;

/** The same for who knows how many points of the picture it is to where it ends to its left, to its right and above:
 * that takes a third of the sums. */
export const OFF = `
${ROUGHLY}
float off(vec3 to) {
  float near = max(min(min(to.x, to.y), to.z), 0.0);
  float side = near == to.z ? ${at('above')} : near == to.y ? ${at('right')} : ${at('left')};
  return near < 1.0 ? 1.0 + side * ${STEPS}.0 + floor(near * ${STEPS}.0) : 0.0;
}
${EXACTLY}
`;

/** For whoever looks at the picture: how much light a point gives off, by its fourth number. */
export const GIVEN = `
mediump float given(mediump float told) { return min(floor((told * 255.0 + 0.5) / ${f(ALL)}) * ${f(1 / LIGHTS)}, 1.0); }
`;

/** A picture tells of its edges up to here, whoever reads it: what is more is light laid over light, and says
 * nothing of any. */
export const TELLS = ((LIGHTS + 1) * ALL) / 255;
/** For whoever looks at the picture, how far the numbers of a point are turned round, for each side: then
 * those that count for it come last before they begin anew, and how far they go beyond `mark` is how much
 * of the one lies in the other, in steps. That takes a third of the sums of asking for each side. `theirs`:
 * what the point beyond that side says, of an edge on this side of its middle; `own`: what this one says of
 * its own, told backwards, as it is the less the further off that edge is. */
export const TURNED = {
  theirs: SIDES.map((_, i) => ALL - first(against(i)) - STEPS + 0.5),
  own: SIDES.map((_, i) => first(i) - 0.5),
  mark: ALL - STEPS / 2,
} as const;
const parts = (l: readonly number[]): string => `vec4(${l.map((v) => f(v / ALL)).join()})`;

/** What the last look at a picture knows of the edges at a point that says `own`, while those to the left,
 * to the right, below and above say `about`, none of it more than `TELLS`: how much of each of them lies in
 * it, beyond an edge of its own or this side of one of theirs. All of a point is `WHOLE` of that. */
export const SHARED = `
${ROUGHLY}
const float WHOLE = ${f(STEPS / ALL)};
vec4 shared(float own, vec4 about) {
  vec4 theirs = fract(about * ${f(255 / ALL)} + ${parts(TURNED.theirs)});
  vec4 its = fract(${parts(TURNED.own)} - own * ${f(255 / ALL)});
  return clamp(max(theirs, its) - ${f(TURNED.mark / ALL)}, 0.0, 1.0);
}
// whether it is one of a side all of one colour, and has no edge near
bool even(float own) { return fract(own * ${f(255 / ALL)} + ${f(0.5 / ALL)}) > ${f(EVEN / ALL)}; }
${EXACTLY}
`;

/** How far such a step is looked along, each way: at so many places, two points on from one to the next. */
const LOOKS = [1.5, 3.5, 5.5, 7.5] as const;
/** And no less than this do two points differ there, 0 to 1. */
const APART = 0.05;

/** The same for a point that is `even`, where one thing goes through another, for whoever looks at the
 * picture as `u_from`: `at` is where in that the point is, `point` how broad one is, and `last`, if it does
 * not end where the picture does, where the last are; `c` is its colour, `l`, `r`, `o` and `u` are those to
 * its sides, that say `about`. (All that is looked at is looked at in one go: a chip does that at once, and
 * goes on, where it would wait for each if the next hung on what it saw.) */
export const crossed = (last?: string): string => `
${ROUGHLY}
const vec3 SEEN = vec3(0.3, 0.55, 0.15);
float bright(highp vec2 at) { return dot(textureLod(u_from, ${last ? `min(at, ${last})` : 'at'}, 0.0).rgb, SEEN); }
// how far it is to where the step ends, and what is there, out of what is seen on the way there: past the end
// is the second of the two points that a look takes in, or the first already
vec2 ends(vec4 seen) {
  vec4 off = abs(seen);
  vec3 end = ${LOOKS.map((d, i) => `off.${'xyzw'[i]!} >= 0.125 ? vec3(${f(d)}, seen.${'xyzw'[i]!}, off.${'xyzw'[i]!}) : `).join('')}vec3(${f(LOOKS[3] + 0.5)}, 0.0, 0.0);
  return vec2(end.z < 0.375 ? end.x : end.x - 1.0, end.y);
}
// how much of what lies beside it, \`more\` brighter, is in a point as bright as \`mine\`, and how long the step
// between them is. \`at\` is the middle between their two rows, where it is as bright as both of them, up to
// where the step ends, and \`way\` is one point along it
vec2 stepped(float mine, float more, highp vec2 at, highp vec2 way) {
  float both = mine + more * 0.5, by = 1.0 / more;
  vec2 one = ends((vec4(${LOOKS.map((d) => `bright(at - way * ${f(d)})`).join(', ')}) - both) * by);
  vec2 other = ends((vec4(${LOOKS.map((d) => `bright(at + way * ${f(d)})`).join(', ')}) - both) * by);
  float all = one.x + other.x;
  // a line from the middle of one end to the middle of the other: on its near half it runs through this
  // point if what is over there comes in at that end
  return vec2((one.x < other.x ? one.y : other.y) > 0.0 ? 0.5 - min(one.x, other.x) / all : 0.0, all);
}
vec4 crossed(highp vec2 at, highp vec2 point, vec4 about, vec3 c, vec3 l, vec3 r, vec3 o, vec3 u) {
  float mine = dot(c, SEEN);
  vec4 apart = vec4(dot(l, SEEN), dot(r, SEEN), dot(o, SEEN), dot(u, SEEN)) - mine;
  apart *= vec4(even(about.x), even(about.y), even(about.z), even(about.w));
  // the step may run up the picture, to the left or the right of this point, or across it, below or above.
  // In a corner of it there are both, and what goes on for longer is the line
  bool right = abs(apart.x) <= abs(apart.y), above = abs(apart.z) <= abs(apart.w);
  float beside = right ? apart.y : apart.x, over = above ? apart.w : apart.z;
  vec2 up = vec2(0.0), across = vec2(0.0);
  if (abs(beside) >= ${f(APART)}) up = stepped(mine, beside, at + vec2(right ? 0.5 : -0.5, 0.0) * point, vec2(0.0, point.y));
  if (abs(over) >= ${f(APART)}) across = stepped(mine, over, at + vec2(0.0, above ? 0.5 : -0.5) * point, vec2(point.x, 0.0));
  if (across.y > up.y) up.x = 0.0; else across.x = 0.0;
  return vec4(right ? 0.0 : up.x, right ? up.x : 0.0, above ? 0.0 : across.x, above ? across.x : 0.0) * WHOLE;
}
${EXACTLY}
`;
