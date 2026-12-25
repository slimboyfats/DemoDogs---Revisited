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
/** The first number of each side, in that order. */
const first = (...l: (typeof SIDES)[number][]): string =>
  `vec4(${l.map((s) => f(1 + SIDES.indexOf(s) * STEPS)).join()})`;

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

/** For whoever looks at the picture: how much light a point gives off, by its fourth number. */
export const GIVEN = `
mediump float given(mediump float told) { return min(floor((told * 255.0 + 0.5) / ${f(ALL)}) * ${f(1 / LIGHTS)}, 1.0); }
`;

/** What the last look at a picture knows of the edges at a point that says `own`, while those to the left,
 * to the right, below and above say `about`: how much of each of them lies in it, beyond an edge of its own
 * or this side of one of theirs; and which of them has a side of one colour as this one has. */
export const SHARED = `
${ROUGHLY}
vec4 shared(float own, vec4 about, out bvec4 even) {
  // (more than all the light there is comes of light laid over light, and says nothing of an edge)
  float mine = min(own * 255.0, ${f((LIGHTS + 1) * ALL)}) + 0.5;
  vec4 theirs = min(about * 255.0, ${f((LIGHTS + 1) * ALL)}) + 0.5;
  mine -= floor(mine / ${f(ALL)}) * ${f(ALL)};
  theirs -= floor(theirs / ${f(ALL)}) * ${f(ALL)};
  even = mine > ${f(EVEN)} ? greaterThan(theirs, vec4(${f(EVEN)})) : bvec4(false);
  // how many steps off the middle that edge is, from half a one on
  vec4 a = mine - ${first('left', 'right', 'below', 'above')}, b = theirs - ${first('right', 'left', 'above', 'below')};
  vec4 over = step(0.0, a) * max(${f(STEPS / 2)} - a, 0.0);
  vec4 in_ = step(b, vec4(${f(STEPS)})) * max(b - ${f(STEPS / 2)}, 0.0);
  vec4 much = max(over, in_) * ${f(1 / STEPS)};
  // of its own there is always something left
  return much * min(1.0, 0.75 / max(much.x + much.y + much.z + much.w, 0.01));
}
${EXACTLY}
`;

/** How far such a step is looked along, each way: so many looks, every one at four points at once. */
const LOOKS = 4;
/** And no less than this do two points differ there, 0 to 1. */
const APART = 0.05;

/** The same where one thing goes through another, for whoever looks at the picture as `u_from`: `p` is a
 * point of that, `point` how broad one is and `last` where the last are, `mine` how bright it is, and
 * `theirs` those to its sides, as far as they are `even`. */
export const CROSSED = `
${ROUGHLY}
const vec3 SEEN = vec3(0.3, 0.55, 0.15);
vec4 crossed(highp vec2 p, highp vec2 point, highp vec2 last, float mine, vec4 theirs, bvec4 even) {
  vec4 apart = abs(theirs - mine) * vec4(even), much = vec4(0.0);
  float longest = 0.0;
  // the step may run up the picture, to the left or the right of this point, or across it, below or above.
  // In a corner of it there are both, and what goes on for longer is the line
  for (int k = 0; k < 4; k += 2) {
    int i = apart[k] > apart[k + 1] ? k : k + 1;
    if (apart[i] < ${f(APART)}) continue;
    float aside = i == k ? -0.5 : 0.5, more = theirs[i] - mine, both = mine + more * 0.5;
    highp vec2 at = p + (k == 0 ? vec2(aside, 0.0) : vec2(0.0, aside)), way = k == 0 ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
    // in the middle between their two rows it is as bright as both of them, up to where the step ends
    vec2 far = vec2(${f(LOOKS * 2)}), turns = vec2(0.0);
    for (int side = 0; side < 2; side++) {
      for (float d = 1.5; d < ${f(LOOKS * 2)}; d += 2.0) {
        highp vec2 next = (at + way * (side == 0 ? -d : d)) * point;
        float off = (dot(textureLod(u_from, min(next, last), 0.0).rgb, SEEN) - both) / more;
        if (abs(off) < 0.125) continue;
        // past the end is the second of the two points along the way, or the first already
        far[side] = abs(off) < 0.375 ? d : d - 1.0;
        turns[side] = off;
        break;
      }
    }
    if (far.x + far.y <= longest) continue;
    longest = far.x + far.y;
    // a line from the middle of one end to the middle of the other: on its near half it runs through this
    // point if what is over there comes in at that end
    much = vec4(0.0);
    if ((far.x < far.y ? turns.x : turns.y) > 0.0) much[i] = 0.5 - min(far.x, far.y) / longest;
  }
  return much;
}
${EXACTLY}
`;
