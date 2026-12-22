/**
 * Shaders for the voxel renderer: everything that stands up in the world is a block of real,
 * solid pixels, and what is seen of it is found by walking the eye's ray through the block.
 *
 * A thing (a car's body, a wheel, a tree) is one instance: a box of cells with a place, three
 * axes (so it can be turned, sheared, tilted and stretched) and a strip in the atlas that says
 * what each cell is. The near faces of the box are drawn, and for every pixel they cover the ray
 * goes from cell to cell until it meets a solid one. Empty cells know how far the nearest solid
 * one is (`airOf` in strips.ts), so the ray crosses open space in a few steps.
 *
 * The frame is made in two parts. The first pass writes only which cell of which instance each
 * pixel sees (`VIS_FS`), sorted by depth; the second lights each pixel of the screen once
 * (`LIT_FS`), however many things lie over each other there. The same walk, along the sun's rays,
 * draws the sun's shadow map (`SUNCAST_FS`), and straight down it draws the map of what stands in
 * the way of lamps (`MASS_FS`).
 */

import { AZS, ELS } from './aux';
import { SHADE_BODY, SHADE_HEAD } from './stack-shaders';
import { TURN_GLSL } from '../turn';

/** Texels of the data texture an instance takes, and instances to a row of it. */
export const ROWS = 7;
export const ACROSS = 128;
/** The most cells a ray looks at before it is given up. */
const STEPS = 112;
/** What stands higher than this (art px) is left out of wet ground's reflections. */
export const MIRROR_TALL = 16;

/**
 * One instance, read from the data texture:
 *  0: where the middle of its lowest slice is (x, y, height over its ground), and that ground's height
 *  1, 2: a step of one cell across and along it, in the world; how see-through; its tint
 *  3: a step of one slice up; how much of the light reaches the ground it is on
 *  4: its strip's texel in the atlas, and a slice's size (or a flat colour, -1, and its size)
 *  5: the part of the slices with anything in it: x0, y0, x1, y1
 *  6: its first slice, one past its last, slices to a row of the strip, how far it is off the ground
 */
const INSTANCE_GLSL = `
uniform highp sampler2D u_inst;
vec4 inst(int id, int k) {
  return texelFetch(u_inst, ivec2((id % ${ACROSS}) * ${ROWS} + k, id / ${ACROSS}), 0);
}`;

/** The box drawn for an instance: the three faces of it a ray that goes \`dir\` can come in by. */
const BOX_GLSL = `
// corner k (0 to 5) of face f (0 to 2) of the box lo..hi, on the side the ray comes from
vec3 cornerOf(int f, int k, vec3 lo, vec3 hi, vec3 dir) {
  vec2 q = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : 0.0, k == 2 || k == 4 || k == 5 ? 1.0 : 0.0);
  float near = dir[f] > 0.0 ? 0.0 : 1.0;
  vec3 u = f == 0 ? vec3(near, q) : f == 1 ? vec3(q.x, near, q.y) : vec3(q, near);
  return mix(lo, hi, u);
}`;

const VARYINGS = (io: 'in' | 'out'): string => `
${io} vec3 v_loc;            // where the ray comes into the box, in cells
flat ${io} vec4 v_ray;       // the way it goes, in cells; or the eye it comes from (w 1)
flat ${io} vec4 v_dl;        // the depth of a place in the box: dot(place, xyz) + w
flat ${io} vec4 v_strip;     // the strip's texel in the atlas, a slice's size
flat ${io} vec4 v_lo;        // the box's corner nearest nought; slices to a row of the strip
flat ${io} vec4 v_hi;        // its far corner; how see-through it is
flat ${io} int v_face;       // which way the face looks: 0, 1 or 2
flat ${io} int v_id;`;

/**
 * The walk. From `p` (on the box's skin, come in by a face that looks along `axis`) the way `d`
 * (its largest part 1): true when it meets a solid cell, with that cell, the way the face it was
 * met by looks, and how far along that was.
 */
const WALK_GLSL = `
uniform highp sampler2D u_atlas;
ivec2 texelOf(ivec3 c) {
  int cols = int(v_lo.w);
  return ivec2(v_strip.xy) + ivec2((c.z % cols) * int(v_strip.z) + c.x, (c.z / cols) * int(v_strip.w) + c.y);
}
bool walk(vec3 p, vec3 d, inout int axis, out ivec3 c, out float t) {
  vec3 lo = v_lo.xyz;
  vec3 hi = v_hi.xyz - 1.0;
  vec3 up = step(vec3(0.0), d);
  ivec3 way = ivec3(up * 2.0 - 1.0);
  vec3 inv = 1.0 / mix(d, vec3(1e-6), lessThan(abs(d), vec3(1e-6)));
  t = 0.0;
  c = ivec3(clamp(floor(p + d * 1e-3), lo, hi));
  // a loose block is solid right through
  if (v_strip.y < 0.0) return true;
  ivec3 L = ivec3(lo);
  ivec3 H = ivec3(hi);
  for (int i = 0; i < ${STEPS}; i++) {
#ifdef COUNT
    g_steps += 1.0;
#endif
    float a = texelFetch(u_atlas, texelOf(c), 0).a;
    if (a >= 0.5) return true;
    float free = floor(a * 255.0 + 0.5);
    if (free > 2.0) {
      // nothing within that many cells: on in one go
      t += free - 1.0;
      c = ivec3(floor(p + d * t));
    }
    vec3 to = (vec3(c) + up - p) * inv;
    if (to.x < to.y && to.x < to.z) {
      axis = 0;
      t = max(t, to.x);
      c.x += way.x;
    } else if (to.y < to.z) {
      axis = 1;
      t = max(t, to.y);
      c.y += way.y;
    } else {
      axis = 2;
      t = max(t, to.z);
      c.z += way.z;
    }
    if (any(lessThan(c, L)) || any(greaterThan(c, H))) return false;
  }
  return false;
}`;

/** The instance's box, its axes and the ray in its own cells. */
const BOX_READ = `
  int id = int(a_id);
  v_id = id;
  vec4 i0 = inst(id, 0), i1 = inst(id, 1), i2 = inst(id, 2), i3 = inst(id, 3);
  vec4 i4 = inst(id, 4), i5 = inst(id, 5), i6 = inst(id, 6);
  mat3 M = mat3(i1.xyz, i2.xyz, i3.xyz);
  vec3 lo = vec3(i5.xy, i6.x);
  vec3 hi = vec3(i5.zw, i6.y);
  // a place in the box to the world: org + M * place (height over its own ground)
  vec3 org = i0.xyz - M * vec3(i4.zw * 0.5, i6.x);
  v_strip = i4;`;

/** How far down the line of sight a place is, as every pass of the frame has it. */
const DEPTH_GLSL = `
uniform vec2 u_dir;      // depth along the view: y * dir.x + z * dir.y
uniform vec2 u_drange;   // nearest depth, 1 / depth range`;

export const VIS_VS = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uint a_id;
uniform vec2 u_view;
uniform vec2 u_origin;
uniform float u_scale;
uniform float u_ys;
uniform float u_mirror;  // 1: everything upside down under its foot (wet ground)
uniform vec3 u_grow;     // a race rising out of the ground: focus x, y and how far it has got; z < 0: off${DEPTH_GLSL}${INSTANCE_GLSL}${BOX_GLSL}${TURN_GLSL}
${VARYINGS('out')}
void main() {${BOX_READ}
  float gz = i0.w;
  if (u_grow.z >= 0.0) {
    // rising a layer of pixels at a time: the front climbs, later the further from the focus
    float f = u_grow.z - distance(i0.xy, u_grow.xy) * 0.14;
    hi.z = min(hi.z, lo.z + ceil((f - i0.z) / max(1e-4, i3.z)));
  }
  if (u_mirror > 0.5) {
    M = mat3(M[0] * vec3(1.0, 1.0, -1.0), M[1] * vec3(1.0, 1.0, -1.0), M[2] * vec3(1.0, 1.0, -1.0));
    org.z = -org.z;
  }
  // (under the 3D camera a thing on a hill stands that much nearer the eye; else the hill only
  // lifts it up the picture)
  if (u_spot.w > 0.5) {
    org.z += gz;
    gz = 0.0;
  }
  mat3 W = inverse(M);
  int face = gl_VertexID / 6;
  bool stoodUp = u_upright.y > 0.0;
  float rise = u_scale * u_dir.x;       // device px a unit of height lifts
  vec3 eye = vec3(0.0);
  vec3 dir;
  if (stoodUp) {
    // the view over a table-top racer: the rays come from one eye, over the spot the picture's
    // rows close in on (see turn.ts)
    vec2 ev = vec2((u_upright.x - u_origin.x) / u_scale, (u_upright.y + gz * rise - u_origin.y) / (u_scale * u_ys));
    eye = W * (vec3(toWorld(ev), u_upright.z / rise) - org);
    dir = clamp(eye, lo, hi) - eye;
  } else {
    vec2 h = worldWay(vec2(0.0, -u_dir.x));
    dir = W * vec3(h, -u_dir.y);
    dir /= max(abs(dir.x), max(abs(dir.y), abs(dir.z)));
  }
  vec3 loc = cornerOf(face, gl_VertexID % 6, lo, hi, dir);
  vec3 w = org + M * loc;
  vec2 v = toView(w.xy);
  vec2 foot = u_origin + vec2(v.x * u_scale, v.y * u_scale * u_ys - gz * rise);
  // the depth of a place in the box, as a sum of its three parts
  vec3 ax = vec3(viewWay(M[0].xy).y * u_dir.x + M[0].z * u_dir.y,
                 viewWay(M[1].xy).y * u_dir.x + M[1].z * u_dir.y,
                 viewWay(M[2].xy).y * u_dir.x + M[2].z * u_dir.y);
  float d0 = toView(org.xy).y * u_dir.x + (org.z + gz) * u_dir.y;
  v_dl = vec4(-ax * u_drange.y, 1.0 - (d0 - u_drange.x) * u_drange.y);
  float far = clamp(dot(v_dl.xyz, loc) + v_dl.w, 0.0, 1.0);
  vec2 c = u_view * 0.5;
  if (stoodUp) {
    float k = 1.0 - w.z * rise / u_upright.z;
    vec2 at = (u_upright.xy - c) * k + (foot - u_upright.xy);
    gl_Position = vec4(at.x / c.x, -at.y / c.y, -k, k);
  } else {
    vec2 at = foot - vec2(0.0, w.z * rise) - c;
    gl_Position = vec4(at.x / c.x, -at.y / c.y, far * 2.0 - 1.0, 1.0);
  }
  if (any(lessThanEqual(hi, lo)) || (u_mirror > 0.5 && i0.z > ${MIRROR_TALL.toFixed(1)})) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  v_loc = loc;
  v_ray = vec4(stoodUp ? eye : dir, stoodUp ? 1.0 : 0.0);
  v_lo = vec4(lo, i6.z);
  v_hi = vec4(hi, i1.w);
  v_face = face;
}`;

const RAY_GLSL = `
vec3 rayIn() {
  if (v_ray.w < 0.5) return v_ray.xyz;
  vec3 d = v_loc - v_ray.xyz;
  return d / max(abs(d.x), max(abs(d.y), abs(d.z)));
}`;

const BAYER_GLSL = `
float grid4(ivec2 p) {
  int i = (p.y & 3) * 4 + (p.x & 3);
  int t[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(t[i]) + 0.5) / 16.0;
}`;

/** (Where the browser can say so, a hit is never nearer than its box: what is hidden is turned away unwalked.) */
const DEPTH_OUT = `
#ifdef GL_EXT_conservative_depth
layout(depth_greater) out highp float gl_FragDepth;
#endif`;
const FS_HEAD = `#version 300 es
#extension GL_EXT_conservative_depth : enable
precision highp float;
precision highp int;`;

/** Which cell each pixel sees: the instance (and one), and the cell with the face it is seen by. */
export const VIS_FS = `${FS_HEAD}${VARYINGS('in')}${DEPTH_OUT}
uniform float u_scale;
layout(location = 0) out highp uvec2 o;${WALK_GLSL}${RAY_GLSL}${BAYER_GLSL}
void main() {
  // see-through in screen space, on cells as fine as the art
  if (v_hi.w < 1.0 && grid4(ivec2(floor(gl_FragCoord.xy * 3.0 / u_scale))) >= v_hi.w) discard;
  vec3 d = rayIn();
  int axis = v_face;
  ivec3 c;
  float t;
  if (!walk(v_loc, d, axis, c, t)) discard;
  gl_FragDepth = clamp(dot(v_dl.xyz, v_loc + d * t) + v_dl.w, 0.0, 1.0);
  o = uvec2(uint(v_id + 1), uint(c.x) | (uint(c.y) << 10) | (uint(c.z) << 20) | (uint(axis) << 30));
}`;

/** For the overdraw meter (overdraw.ts): the same walk, its rays, steps and hits added up. */
export const COUNT_FS = `${FS_HEAD}${VARYINGS('in')}
#define COUNT
uniform float u_count;
float g_steps = 0.0;
out vec4 o;${WALK_GLSL}${RAY_GLSL}
void main() {
  int axis = v_face;
  ivec3 c;
  float t;
  bool hit = walk(v_loc, rayIn(), axis, c, t);
  o = vec4(1.0, g_steps, hit ? 1.0 : 0.0, 0.0) * u_count;
}`;

/** The reflections in wet ground, in their own light: laid over the ground by `WET_FS`. */
export const MIRROR_FS = `${FS_HEAD}${VARYINGS('in')}${DEPTH_OUT}
uniform vec3 u_amb;
uniform vec3 u_sun;
uniform float u_glow;
uniform highp sampler2D u_aux;
layout(location = 0) out vec4 o;${WALK_GLSL}${RAY_GLSL}
void main() {
  vec3 d = rayIn();
  int axis = v_face;
  ivec3 c;
  float t;
  if (v_hi.w < 0.5 || !walk(v_loc, d, axis, c, t)) discard;
  gl_FragDepth = clamp(dot(v_dl.xyz, v_loc + d * t) + v_dl.w, 0.0, 1.0);
  vec3 col;
  float lamp = 0.0;
  if (v_strip.y < 0.0) {
    int p = int(v_strip.x);
    col = vec3(float((p >> 16) & 255), float((p >> 8) & 255), float(p & 255)) / 255.0;
  } else {
    ivec2 tx = texelOf(c);
    col = texelFetch(u_atlas, tx, 0).rgb;
    lamp = float(int(texelFetch(u_aux, tx, 0).g * 255.0 + 0.5) & 7) / 7.0;
  }
  vec3 r = col * (u_amb + u_sun * 0.5) * (axis == 2 ? 0.7 : 0.9) * vec3(0.8, 0.86, 0.95);
  o = vec4(mix(r, min(vec3(1.0), col * 1.2), lamp * u_glow), 1.0);
}`;

/** The same boxes as the sun sees them, laid along its rays on to the ground (sun-shadow.ts). */
export const SUNCAST_VS = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uint a_id;
uniform vec4 u_shbox;
uniform vec3 u_shear;${INSTANCE_GLSL}${BOX_GLSL}
${VARYINGS('out')}
void main() {${BOX_READ}
  mat3 W = inverse(M);
  vec3 dir = W * vec3(u_shear.xy, -1.0);
  dir /= max(abs(dir.x), max(abs(dir.y), abs(dir.z)));
  int face = gl_VertexID / 6;
  vec3 loc = cornerOf(face, gl_VertexID % 6, lo, hi, dir);
  vec3 w = org + M * loc;
  w.z += i0.w;
  vec2 g = (w.xy + w.z * u_shear.xy - u_shbox.xy) / u_shbox.zw;
  v_dl = vec4(-vec3(M[0].z, M[1].z, M[2].z) / u_shear.z, 1.0 - (org.z + i0.w) / u_shear.z);
  gl_Position = vec4(g * 2.0 - 1.0, clamp(1.0 - w.z / u_shear.z, 0.0, 1.0) * 2.0 - 1.0, 1.0);
  // what has all but faded away throws nothing
  if (any(lessThanEqual(hi, lo)) || i1.w < 0.15 || i2.w > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  v_loc = loc;
  v_ray = vec4(dir, 0.0);
  v_lo = vec4(lo, i6.z);
  v_hi = vec4(hi, i1.w);
  v_face = face;
}`;

export const SUNCAST_FS = `${FS_HEAD}${VARYINGS('in')}${DEPTH_OUT}${WALK_GLSL}
void main() {
  int axis = v_face;
  ivec3 c;
  float t;
  if (!walk(v_loc, v_ray.xyz, axis, c, t)) discard;
  gl_FragDepth = clamp(dot(v_dl.xyz, v_loc + v_ray.xyz * t) + v_dl.w, 0.0, 1.0);
}`;

/** The same boxes from straight above: the map of what stands in the way of lamps (light-block.ts). */
export const MASS_VS = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uint a_id;
uniform vec4 u_lmbox;${INSTANCE_GLSL}${BOX_GLSL}
${VARYINGS('out')}
flat out float v_air;
void main() {${BOX_READ}
  mat3 W = inverse(M);
  vec3 dir = W * vec3(0.0, 0.0, -1.0);
  dir /= max(abs(dir.x), max(abs(dir.y), abs(dir.z)));
  int face = gl_VertexID / 6;
  vec3 loc = cornerOf(face, gl_VertexID % 6, lo, hi, dir);
  vec3 w = org + M * loc;
  vec2 g = (w.xy - u_lmbox.xy) / u_lmbox.zw;
  v_dl = vec4(M[0].z, M[1].z, M[2].z, org.z);
  gl_Position = vec4(g * 2.0 - 1.0, 0.0, 1.0);
  if (any(lessThanEqual(hi, lo)) || i1.w < 0.15 || i2.w > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  v_loc = loc;
  v_ray = vec4(dir, 0.0);
  v_lo = vec4(lo, i6.z);
  v_hi = vec4(hi, i1.w);
  v_air = i6.w;
  v_face = face;
}`;

/**
 * Red: how high the thing stands; green: its underside's height from the top; the second target
 * its colour there (and its height as alpha), for the light things throw back; the third the light
 * of what glows in it. Blended by MAX.
 */
export const MASS_FS = `#version 300 es
precision highp float;
precision highp int;${VARYINGS('in')}
flat in float v_air;
uniform highp sampler2D u_aux;
uniform float u_lamps;   // 1: the atlas has its second texture, where the lamps are marked
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 oc;
layout(location = 2) out vec4 oe;${WALK_GLSL}
void main() {
  vec3 d = v_ray.xyz;
  int axis = v_face;
  ivec3 c;
  float t;
  if (!walk(v_loc, d, axis, c, t)) discard;
  float top = max(0.0, dot(v_dl.xyz, v_loc + d * t) + v_dl.w);
  // where the ray leaves the box, and back up it from there to the underside
  vec3 inv = 1.0 / mix(d, vec3(1e-6), lessThan(abs(d), vec3(1e-6)));
  vec3 out3 = max((v_lo.xyz - v_loc) * inv, (v_hi.xyz - v_loc) * inv);
  float te = min(out3.x, min(out3.y, out3.z)) - 1e-3;
  float low = top;
  int ax2 = 2;
  ivec3 c2;
  float t2;
  if (walk(v_loc + d * te, -d, ax2, c2, t2)) low = max(0.0, dot(v_dl.xyz, v_loc + d * (te - t2)) + v_dl.w);
  low = min(low, top);
  vec3 col;
  vec3 glow = vec3(0.0);
  float lamp = 0.0;
  if (v_strip.y < 0.0) {
    int p = int(v_strip.x);
    col = vec3(float((p >> 16) & 255), float((p >> 8) & 255), float(p & 255)) / 255.0;
  } else {
    col = texelFetch(u_atlas, texelOf(c), 0).rgb;
    if (u_lamps > 0.5) {
      // the lamps anywhere down the column, under a bonnet's lip or a lamp's own hat
      for (int i = 0; i < 24; i++) {
        float tt = mix(t, te - t2, (float(i) + 0.5) / 24.0);
        ivec3 q = ivec3(clamp(floor(v_loc + d * tt), v_lo.xyz, v_hi.xyz - 1.0));
        ivec2 tx = texelOf(q);
        float g = float(int(texelFetch(u_aux, tx, 0).g * 255.0 + 0.5) & 7) / 7.0;
        if (g > lamp) {
          vec4 e = texelFetch(u_atlas, tx, 0);
          if (e.a >= 0.5) {
            lamp = g;
            glow = e.rgb * g;
          }
        }
      }
    }
  }
  float h = min(255.0, top + 1.0) / 255.0;
  o = vec4(h, 1.0 - clamp(low - mod(v_air, 1e3), 0.0, 255.0) / 255.0, 0.0, 1.0);
  oc = vec4(col, h);
  oe = vec4(glow, lamp);
}`;

/** One triangle over the whole screen. */
export const SCREEN_VS = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

/** Lights what `VIS_FS` found: each pixel of the screen once. */
export const LIT_FS = `#version 300 es
precision highp float;
precision highp int;
uniform highp usampler2D u_vis;
uniform float u_rim;       // 1: some instance has a line round it${INSTANCE_GLSL}
${SHADE_HEAD}
// (what the light reads of the thing the pixel is part of)
vec2 v_tex;
vec3 v_world;
vec2 v_scr;
vec4 v_uv;
vec2 v_cs;
float v_tint;
float v_shade;
float v_gz;
vec3 g_view;               // towards the eye
// how open the air is at cell \`q\` of the strip: nought in a solid, one \`far\` cells from any
float openAt(vec3 q, float far, vec4 s, vec4 t, vec4 z) {
  if (any(lessThan(q, vec3(t.xy, z.x))) || any(greaterThanEqual(q, vec3(t.zw, z.y)))) return 1.0;
  ivec3 c = ivec3(q);
  int cols = int(z.z);
  float a = texelFetch(u_atlas, ivec2(s.xy) + ivec2((c.z % cols) * int(s.z) + c.x, (c.z / cols) * int(s.w) + c.y), 0).a * 255.0;
  return a > 127.0 ? 0.0 : a < 0.5 ? 1.0 : min(1.0, a / far);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  uvec2 v = texelFetch(u_vis, at, 0).rg;
  if (u_rim > 0.5) {
    // the line round a thing: the pixels beside it that are not of anything with the same line
    int w = max(1, int(u_scale * 0.36 + 0.5));
    float own = v.r > 0u ? inst(int(v.r) - 1, 6).w : 0.0;
    if (own < 1e3)
      for (int i = 0; i < 4; i++) {
        ivec2 q = at + (i == 0 ? ivec2(w, 0) : i == 1 ? ivec2(-w, 0) : i == 2 ? ivec2(0, w) : ivec2(0, -w));
        uint e = texelFetch(u_vis, clamp(q, ivec2(0), ivec2(u_view) - 1), 0).r;
        if (e == 0u) continue;
        float r = inst(int(e) - 1, 6).w;
        if (r < 1e3) continue;
        int p = int(r / 1e3 + 0.5) - 1;
        o = vec4(float((p >> 8) & 15), float((p >> 4) & 15), float(p & 15), 15.0) / 15.0;
        return;
      }
  }
  if (v.r == 0u) {
    // (the return as well: discard alone lets some drivers run on to the end)
    discard;
    return;
  }
  int id = int(v.r) - 1;
  vec4 i0 = inst(id, 0), i1 = inst(id, 1), i2 = inst(id, 2), i3 = inst(id, 3);
  vec4 i4 = inst(id, 4), i5 = inst(id, 5), i6 = inst(id, 6);
  vec3 cell = vec3(float(v.g & 1023u), float((v.g >> 10) & 1023u), float((v.g >> 20) & 1023u));
  int axis = int(v.g >> 30);
  mat3 M = mat3(i1.xyz, i2.xyz, i3.xyz);
  mat3 W = inverse(M);
  vec3 org = i0.xyz - M * vec3(i4.zw * 0.5, i6.x);
  // the pixel's ray, met with the face it saw: where that is in the world, to a hair
  vec2 px = vec2(gl_FragCoord.x, u_view.y - gl_FragCoord.y);
  float rise = u_scale * u_dir.x;
  // (as VIS_VS has it: under the 3D camera the ground's height is part of the thing's own)
  float gz = u_spot.w > 0.5 ? 0.0 : i0.w;
  org.z += i0.w - gz;
  vec2 g0 = (px - u_origin + vec2(0.0, gz * rise)) / vec2(u_scale, u_scale * u_ys);
  vec3 from = vec3(toWorld(g0), 0.0);
  vec3 way = vec3(worldWay(vec2(0.0, u_dir.x)), u_dir.y);
  if (u_upright.y > 0.0) {
    vec2 ev = vec2(u_upright.x - u_origin.x, u_upright.y + gz * rise - u_origin.y) / vec2(u_scale, u_scale * u_ys);
    way = normalize(vec3(toWorld(ev), u_upright.z / rise) - from);
  }
  vec3 lf = W * (from - org);
  vec3 ld = W * way;
  float side = ld[axis] > 0.0 ? 1.0 : 0.0;
  float tt = (cell[axis] + side - lf[axis]) / (abs(ld[axis]) < 1e-6 ? 1e-6 : ld[axis]);
  v_world = from + way * tt;
  v_world.z -= i0.w - gz;
  v_gz = i0.w;
  v_tint = i2.w;
  v_uv = i4;
  v_tex = cell.xy + 0.5;
  v_cs = normalize(i1.xy);
  vec2 rv = viewWay(v_world.xy - i0.xy);
  v_scr = vec2(rv.x, rv.y * u_ys - (v_world.z) * u_dir.x);
  g_view = normalize(way);
  // the face the ray met, turned as the thing is
  vec3 fl = vec3(0.0);
  fl[axis] = side * 2.0 - 1.0;
  vec3 nf = normalize(fl * W);
  vec3 n = nf;
  float known = 1.0;
  vec4 c;
  ivec2 t = ivec2(0);
  float lamp = 0.0;
  int gloss = 0;
  bool pane = false;
  bool flake = false;
  bool sky = nf.z > 0.5;
  float ao = 1.0;
  if (i4.y < 0.0) {
    int p = int(i4.x);
    c = vec4(float((p >> 16) & 255), float((p >> 8) & 255), float(p & 255), 255.0) / 255.0;
    if (v_tint > 0.5) {
      // burning: its own colour, a little brighter on top, and over white by night so it glows
      o = vec4(c.rgb * (0.92 + 0.16 * max(0.0, nf.z)) * (1.0 + 0.7 * u_glow), 1.0);
      return;
    }
  } else {
    ivec3 q = ivec3(cell);
    int cols = int(i6.z);
    t = ivec2(i4.xy) + ivec2((q.z % cols) * int(i4.z) + q.x, (q.z / cols) * int(i4.w) + q.y);
    c = texelFetch(u_atlas, t, 0);
    ivec2 a = ivec2(texelFetch(u_aux, t, 0).rg * 255.0 + 0.5);
    if (a.x > 0) {
      // the shape's own smooth facing, with some of the pixel's hard face in it: the coarser
      // the pixels the more, so a car reads as sheet metal and a crate as a block
      int k = a.x - 1;
      float nz = float(k % ${ELS}) / ${(ELS - 1).toFixed(1)};
      float az = float(k / ${ELS}) * ${((Math.PI * 2) / AZS).toFixed(6)};
      float h = sqrt(max(0.0, 1.0 - nz * nz));
      vec2 l = vec2(cos(az), sin(az)) * h;
      vec3 nb = vec3(l.x * v_cs.x - l.y * v_cs.y, l.x * v_cs.y + l.y * v_cs.x, nz);
      nb = normalize(nb + vec3(-vec2(i1.z, i2.z) / length(i1.xy) * nz, 0.0));
      float hard = length(i1.xy) > 0.25 ? 0.42 : 0.12;
      n = normalize(mix(nb, nf, hard));
    }
    lamp = float(a.y & 7) / 7.0;
    gloss = (a.y >> 3) & 3;
    pane = (a.y & 32) != 0;
    flake = (a.y & 64) != 0;
    sky = (a.y & 128) != 0;
    if (lamp > 0.0 && v_tint < -1.5) {
      // a car's lamp that is smashed or blinking: which corner of the slice it is at says which
      vec2 where = v_tex / v_uv.zw - 0.5;
      if (abs(where.x) > 0.2) {
        int bit = (where.x > 0.0 ? 1 : 4) * (where.y > 0.0 ? 2 : 1);
        if (((int(-v_tint - 0.5)) & bit) != 0) {
          lamp = 0.0;
          gloss = 0;
          pane = false;
          c.rgb *= 0.3;
        }
      }
    }
    // the light that gets into corners: how open the air is a little way off the face, and further
    vec3 out1 = cell + 0.5 + normalize(n * M) * 1.8;
    vec3 out2 = cell + 0.5 + normalize(n * M) * 5.0;
    ao = 0.55 + 0.2 * openAt(floor(out1), 2.0, i4, i5, i6) + 0.25 * openAt(floor(out2), 4.0, i4, i5, i6);
    if (lamp > 0.0) ao = 1.0;
  }
  v_shade = i3.w * ao;
  ivec2 grain = ivec2(floor(v_world.xy * 3.0)) + ivec2(0, int(floor(v_world.z * 3.0)));
  float b = bayer(grain);
${SHADE_BODY}}`;

/** The reflections over the wet ground: rippled, and only where water stands. */
export const WET_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_mir;
${SHADE_HEAD}
void main() {
  vec2 px = vec2(gl_FragCoord.x, u_view.y - gl_FragCoord.y);
  vec2 wp = toWorld((px - u_origin) / vec2(u_scale, u_scale * u_ys));
  float stand = u_wet * (0.22 + 0.6 * puddle(wp));
  vec2 q = px / u_scale;
  float w = sin(q.y * 1.9 + u_time * 2.6) + sin(q.y * 0.83 - u_time * 1.7 + q.x * 0.2);
  vec2 uv = (gl_FragCoord.xy + vec2(w * 0.32 * u_scale, 0.0)) / u_view;
  vec4 m = textureLod(u_mir, uv, 0.0);
  float a = m.a * stand;
  if (a < 0.01) discard;
  o = vec4(m.rgb * stand, a);
}`;
