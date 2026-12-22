/** The steps a light's ray is walked in, at most. */
export const RAY_STEPS = 22;

/**
 * GLSL: is the way open from the point `p` (ground x, y) standing `z` above the ground to a
 * light at `l`, `lz` above it? The frame's blockers are in `u_lm` (see LightBlock): for each
 * art px of ground, the top and the underside of what stands there. The ray is walked in steps
 * that start a different way along in each cell (`jit`, the cell's place in the Bayer grid), so
 * a shadow's edge is dithered, never banded. Nothing within `near` of the light blocks it: that
 * is the thing the light comes from.
 */
export const BLOCK_GLSL = `
uniform highp sampler2D u_lm;
uniform vec4 u_lmbox;   // the ground the blockers' map covers: x, y, width, height
uniform float u_lmk;    // 0: lights throw no shadows
float lightOpen(vec2 p, float z, vec2 l, float lz, float near, float jit) {
  if (u_lmk <= 0.0) return 1.0;
  vec2 d = l - p;
  float len = length(d);
  if (len < near + 4.0) return 1.0;
  float n = clamp(ceil(len / 4.0), 4.0, ${RAY_STEPS.toFixed(1)});
  for (int i = 0; i < ${RAY_STEPS}; i++) {
    if (float(i) >= n) break;
    float t = (float(i) + jit) / n;
    float along = t * len;
    if (along < 2.5 || len - along < near) continue;
    vec2 uv = (p + d * t - u_lmbox.xy) / u_lmbox.zw;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) continue;
    vec2 m = textureLod(u_lm, uv, 0.0).rg;
    float h = mix(z, lz, t);
    // (what hovers a little off the ground, a pickup, shades it as if it stood there: only a
    // deck or a bough well overhead lets a low light pass under it)
    float under = (1.0 - m.g) * 255.0;
    float top = m.r * 255.0;
    // (a thing with some body to it, that is: a bit of wreckage in the air throws no streak)
    if (m.r > 0.0 && h <= top + 0.5 && ((under < 8.0 && top - under >= 4.0) || h >= under - 0.5)) return 0.0;
  }
  return 1.0;
}`;

/**
 * GLSL (the ground): the light thrown back at the ground point `wp` by what stands beside it
 * on the side away from the sun, so a wall or a car in the sun spills its colour on the ground
 * in front of it. `u_bounce`: the way shadows fall (unit x, y) and how strong the sun is.
 */
export const BOUNCE_GLSL = `
uniform sampler2D u_lc;
uniform vec3 u_bounce;
vec3 bounced(vec2 wp) {
  if (u_bounce.z <= 0.0 || u_lmk <= 0.0) return vec3(0.0);
  // (nothing bounces on to ground that something stands on)
  vec4 own = textureLod(u_lc, (wp - u_lmbox.xy) / u_lmbox.zw, 0.0);
  if (own.a * 255.0 > 3.0) return vec3(0.0);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float d = 2.0 + float(i) * 3.0;
    vec4 m = textureLod(u_lc, (wp + u_bounce.xy * d - u_lmbox.xy) / u_lmbox.zw, 0.0);
    // a thing throws light about as far as it is tall
    float tall = m.a * 255.0;
    sum += m.rgb * clamp((tall * 1.6 - d) / 6.0, 0.0, 1.0) * (1.0 - float(i) * 0.22);
  }
  return sum * u_bounce.z;
}`;
