/** What the shaders that read the sun's shadow map share (see sun-shadow.ts). */

/** The highest anything is told apart in the sun's map (art px above flat ground). */
export const SUN_TOP = 512;
/** How much higher than a point something must stand over it to shade it (art px). */
export const SUN_BIAS = 1.6;

/**
 * GLSL: is the point `p` (ground x, y and how high it stands above flat ground) in shade?
 * `sunShade` is 1 where the sun's map holds something higher in the same ray.
 */
export const SUN_GLSL = `
uniform highp sampler2D u_sh;
uniform vec4 u_shbox;   // the ground the sun's map covers: x, y, width, height
uniform vec3 u_shear;   // ground px a shadow reaches per px of height (x, y), and the map's top
float sunHigh(vec2 uv) {
  return (1.0 - textureLod(u_sh, uv, 0.0).r) * u_shear.z;
}
// How much of the sun is kept off the point \`p\`, 0 to 1. The further what stands in the way is
// from where its shadow falls, the softer the edge: crisp at the foot of a wall, wide under a
// tree's crown. (Five looks say whether there is an edge here at all; only there are more taken.)
float sunShade(vec3 p) {
  vec2 at = (p.xy + max(p.z, 0.0) * u_shear.xy - u_shbox.xy);
  vec2 uv = at / u_shbox.zw;
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return 0.0;
  float lim = p.z + ${SUN_BIAS.toFixed(1)};
  float n = 0.0;
  float over = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 o = i == 0 ? vec2(0.0) : i == 1 ? vec2(1.1, 0.5) : i == 2 ? vec2(-0.5, 1.1) : i == 3 ? vec2(-1.1, -0.5) : vec2(0.5, -1.1);
    float h = sunHigh((at + o * 1.3) / u_shbox.zw);
    if (h >= lim) {
      n += 1.0;
      over += h - lim;
    }
  }
  if (n < 0.5) return 0.0;
  if (n > 4.5) return 1.0;
  float r = clamp(over / n * 0.05, 0.45, 2.0);
  float a = 0.0;
  for (int i = 0; i < 12; i++) {
    float t = float(i) * 2.39996;
    vec2 o = vec2(cos(t), sin(t)) * sqrt((float(i) + 0.5) / 12.0);
    a += step(lim, sunHigh((at + o * r) / u_shbox.zw));
  }
  return smoothstep(0.08, 0.92, a / 12.0);
}
uniform vec4 u_cloud;   // the clouds' drift (x, y), how dark their shade is, and 1 / their size
float cloudHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float cloudNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), f.x),
             mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// how much of the sun a passing cloud takes off the point \`p\`: big soft patches that drift
float cloudShade(vec3 p) {
  if (u_cloud.z <= 0.0) return 0.0;
  vec2 q = (p.xy + max(p.z, 0.0) * u_shear.xy + u_cloud.xy) * u_cloud.w;
  float n = cloudNoise(q) * 0.62 + cloudNoise(q * 2.07 + 7.3) * 0.38;
  return smoothstep(0.46, 0.64, n) * u_cloud.z;
}`;
