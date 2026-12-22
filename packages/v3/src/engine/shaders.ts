/**
 * The new engine's shaders. Everything solid goes through one pair: the vertex shader reads a
 * rectangle out of a texture (engine/mesher.ts) and the fragment shader looks up which block's face
 * it is on, so a flat side costs two triangles however many blocks it has.
 */

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
precision highp sampler2DShadow;
`;

/** The sun, the sky, and what a point is lit by. Colours are light, not paint: linear. */
const LIGHT = `
uniform vec3 u_sun;        // towards the sun
uniform vec3 u_eye;
uniform mat4 u_shadowVP;
uniform float u_shadowTexel;   // one texel of the sun's map, in blocks
uniform sampler2DShadow u_shadow;
uniform sampler2D u_over;      // the world from straight above: its colour as lit, its height
uniform vec4 u_overAt;         // corner x, y, one over its size, the height that is 1
const vec3 SUN = vec3(1.0, 0.92, 0.77) * 3.3;
const vec3 ZENITH = vec3(0.30, 0.52, 0.95) * 1.05;
const vec3 HORIZON = vec3(0.86, 0.93, 1.0) * 1.25;

float sunAt(vec3 p, vec3 n) {
  vec3 q = p + n * u_shadowTexel * 1.6 + u_sun * u_shadowTexel * 0.8;
  vec3 s = (u_shadowVP * vec4(q, 1.0)).xyz * 0.5 + 0.5;
  if (s.z > 1.0 || any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) return 1.0;
  vec2 t = 1.0 / vec2(textureSize(u_shadow, 0));
  float l = 0.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++)
      l += texture(u_shadow, vec3(s.xy + (vec2(x, y) * 1.25) * t, s.z));
  return l / 9.0;
}

// what stands round a point, from the picture taken from above: how much of the sky it takes away
// (a car over the road, a wall beside it), and the light it throws back
vec4 around(vec3 p, vec3 n) {
  float shut = 0.0;
  vec3 back = vec3(0.0);
  float all = 1e-3;
  for (int i = 0; i < 4; i++) {
    float r = 2.5 * exp2(float(i) * 1.15);
    vec2 at = (p.xy + n.xy * r * 0.8 - u_overAt.xy) * u_overAt.z;
    // far off it is read four times half a texel apart, or the coarse picture shows its squares
    float lod = float(i) * 1.1 + 0.6;
    vec4 o;
    if (i < 2) o = textureLod(u_over, at, lod);
    else {
      vec2 t = vec2(0.6, 0.25) * exp2(lod) / float(textureSize(u_over, 0).x);
      o = 0.25 * (textureLod(u_over, at + t, lod) + textureLod(u_over, at - t, lod)
        + textureLod(u_over, at + vec2(-t.y, t.x), lod) + textureLod(u_over, at + vec2(t.y, -t.x), lod));
    }
    // something high up shuts out less than its shadow on this picture says: light comes in under it
    float up = max(o.a * u_overAt.w - p.z, 0.0);
    float rise = min(up / r, 1.0) * r / (r + 0.25 * up);
    float w = i == 0 ? 0.32 : (i == 1 ? 0.3 : (i == 2 ? 0.23 : 0.15));
    shut += clamp(rise * 0.9, 0.0, 1.0) * w;
    // the colour comes from further off, or a thing would only see its own
    float far = float(i * i) / (1.0 + up * 0.06);
    back += o.rgb * far;
    all += far;
  }
  return vec4(back / all, shut);
}

vec3 skyAt(vec3 d, vec3 ground) {
  float up = clamp(d.z, 0.0, 1.0);
  vec3 s = mix(HORIZON, ZENITH, pow(up, 0.55));
  return mix(ground * 0.75, s, smoothstep(-0.12, 0.10, d.z));
}

vec3 lit(vec3 p, vec3 n, vec3 face, vec3 paint, float rough, float metal, float open, float glow) {
  vec3 v = normalize(u_eye - p);
  float sun = sunAt(p, face);
  vec4 a = around(p + face * 0.5, face);
  float sky = open * (1.0 - a.w);
  float nl = max(dot(n, u_sun), 0.0) * step(0.0, dot(face, u_sun) + 0.02);
  // the sky's own light: from above blue and full, from the side half of it and what lies about
  vec3 fill = mix(a.rgb * 0.95, mix(HORIZON, ZENITH, 0.38), 0.5 + 0.5 * n.z) * (0.32 + 0.68 * sky);
  fill *= mix(0.62, 1.0, sky);
  vec3 body = paint * (1.0 - metal);
  vec3 c = body * (SUN * nl * sun / 1.9 + fill * 0.66);
  // the shine: the sun's glint and the sky in it
  vec3 f0 = mix(vec3(0.045), paint, metal);
  vec3 h = normalize(v + u_sun);
  float nh = max(dot(n, h), 0.0);
  float r2 = max(rough * rough, 0.004);
  float d = nh * nh * (r2 * r2 - 1.0) + 1.0;
  float ggx = r2 * r2 / (d * d);
  float nv = max(dot(n, v), 0.03);
  vec3 fr = f0 + (1.0 - f0) * pow(1.0 - max(dot(h, v), 0.0), 5.0);
  c += SUN * sun * nl * fr * min(ggx * 0.30, 6.0);
  vec3 fe = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
  c += skyAt(reflect(-v, n), a.rgb) * fe * (0.25 + 0.75 * sky) * mix(1.0, 0.72, rough);
  return c + paint * glow * 2.2;
}
`;

export const BLOCK_VS = `${HEAD}
uniform usampler2D u_quads;
uniform mat4 u_vp;
uniform int u_first;
layout(location=0) in vec4 a_r0;
layout(location=1) in vec4 a_r1;
layout(location=2) in vec4 a_r2;
layout(location=3) in vec4 a_mix;   // a material to wear instead (0: its own), glow, 0, 0
flat out uvec2 v_base;              // the first face, and how many lie in a row
flat out ivec2 v_size;
flat out vec3 v_n;
flat out vec3 v_t;
flat out vec3 v_ln;
flat out vec4 v_mix;
out vec3 v_p;
out vec3 v_l;
out vec2 v_uv;
const vec3 N[6] = vec3[6](vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0), vec3(0,0,1), vec3(0,0,-1));
const vec3 U[6] = vec3[6](vec3(0,1,0), vec3(0,0,1), vec3(0,0,1), vec3(1,0,0), vec3(1,0,0), vec3(0,1,0));
void main() {
  int q = u_first + (gl_VertexID >> 2);
  uvec4 Q = texelFetch(u_quads, ivec2(q & 2047, q >> 11), 0);
  int corner = gl_VertexID & 3;
  vec2 k = vec2(corner == 1 || corner == 2 ? 1.0 : 0.0, corner >= 2 ? 1.0 : 0.0);
  vec3 o = vec3(Q.x & 1023u, (Q.x >> 10) & 1023u, (Q.x >> 20) & 1023u);
  vec2 size = vec2(Q.y & 1023u, (Q.y >> 10) & 1023u);
  int dir = int(Q.y >> 20) & 7;
  vec3 n = N[dir];
  vec3 u = U[dir];
  vec3 v = cross(n, u);
  vec3 l = o + max(n, 0.0) + (u * size.x) * k.x + (v * size.y) * k.y;
  mat3 R = mat3(a_r0.x, a_r1.x, a_r2.x, a_r0.y, a_r1.y, a_r2.y, a_r0.z, a_r1.z, a_r2.z);
  v_p = R * l + vec3(a_r0.w, a_r1.w, a_r2.w);
  v_l = l;
  v_uv = size * k;
  v_base = uvec2(Q.z, uint(size.x));
  v_size = ivec2(size);
  v_n = normalize(R * n);
  v_t = normalize(R * u);
  v_ln = n;
  v_mix = a_mix;
  gl_Position = u_vp * vec4(v_p, 1.0);
}`;

const FACE = `
uniform usampler2D u_faces;
uniform sampler2D u_mats;
flat in uvec2 v_base;
flat in ivec2 v_size;
flat in vec3 v_n;
flat in vec3 v_t;
flat in vec3 v_ln;
flat in vec4 v_mix;
in vec3 v_p;
in vec3 v_l;
in vec2 v_uv;
uvec4 faceAt(out ivec2 cell) {
  cell = clamp(ivec2(floor(v_uv)), ivec2(0), v_size - 1);
  uint i = v_base.x + uint(cell.y) * v_base.y + uint(cell.x);
  return texelFetch(u_faces, ivec2(int(i & 2047u), int(i >> 11u)), 0);
}
float hash(vec3 c) {
  uvec3 q = uvec3(ivec3(c) + 4096) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
  n ^= n >> 15;
  return float(n & 65535u) / 65535.0;
}
`;

export const BLOCK_FS = `${HEAD}
${LIGHT}
${FACE}
out vec4 o_color;
void main() {
  ivec2 cell;
  uvec4 F = faceAt(cell);
  int m = v_mix.x > 0.5 ? int(v_mix.x) : int(F.r);
  vec4 paint = texelFetch(u_mats, ivec2(m, 0), 0);
  vec4 finish = texelFetch(u_mats, ivec2(m, 1), 0);
  vec2 f = clamp(v_uv - vec2(cell), 0.0, 1.0);
  vec2 px = max(fwidth(v_uv), 1e-4);

  // each block a little lighter or darker than the next, and patches of them worn
  vec3 at = floor(v_l - v_ln * 0.5);
  float own = hash(at) - 0.5;
  float patchy = hash(floor(at / 5.0) + 77.0) - 0.5;
  vec3 color = paint.rgb * (1.0 + (own * 1.5 + patchy * 0.5) * finish.z);

  // the corners between blocks are dark
  vec4 k = vec4(F.g & 3u, (F.g >> 2) & 3u, (F.g >> 4) & 3u, (F.g >> 6) & 3u);
  float dark = mix(mix(k.x, k.y, f.x), mix(k.z, k.w, f.x), f.y) / 3.0;
  float open = (float(F.b) / 255.0) * (1.0 - 0.55 * dark);

  // every block has a worn edge: a fine groove to the next one, a bright bevel where it ends
  vec4 e = vec4(F.a & 3u, (F.a >> 2) & 3u, (F.a >> 4) & 3u, (F.a >> 6) & 3u);
  vec4 d = vec4(f.x, 1.0 - f.x, f.y, 1.0 - f.y);
  vec4 pp = px.xxyy;
  vec4 w = max(vec4(0.13), pp * 0.9);
  vec4 near = (1.0 - smoothstep(vec4(0.0), w, d)) * min(vec4(1.0), 0.42 / pp);
  vec4 outer = near * vec4(equal(e, vec4(1.0)));
  vec4 flat_ = near * vec4(equal(e, vec4(0.0)));
  vec3 b = cross(v_n, v_t);
  vec3 n = normalize(v_n + (v_t * (outer.y - outer.x) + b * (outer.w - outer.z)) * 0.75
                         + (v_t * (flat_.y - flat_.x) + b * (flat_.w - flat_.z)) * 0.16 * finish.w);
  float groove = max(max(flat_.x, flat_.y), max(flat_.z, flat_.w));
  color *= 1.0 - 0.20 * groove * finish.w;
  color *= 1.0 + 0.16 * max(max(outer.x, outer.y), max(outer.z, outer.w));
  o_color = vec4(lit(v_p, n, v_n, color, finish.x, finish.y, open, paint.a + v_mix.y), 1.0);
}`;

/** Smoke and dust: see-through cubes, lit softly, whole boxes and no blocks on them. */
export const SOFT_VS = `${HEAD}
${LIGHT}
uniform mat4 u_vp;
layout(location=0) in vec4 a_at;      // its middle, and a side of it
layout(location=1) in vec4 a_color;   // paint, and how thick it is
layout(location=2) in vec2 a_turn;    // turned about z, tipped
flat out vec4 v_color;
void main() {
  // a cube out of its corner numbers: six sides of two triangles
  int side = gl_VertexID / 6;
  int k = int[6](0, 1, 2, 0, 2, 3)[gl_VertexID % 6];
  vec2 q = vec2(k == 1 || k == 2 ? 0.5 : -0.5, k >= 2 ? 0.5 : -0.5);
  int axis = side >> 1;
  float up = (side & 1) == 0 ? 1.0 : -1.0;
  vec3 n = axis == 0 ? vec3(up, 0, 0) : (axis == 1 ? vec3(0, up, 0) : vec3(0, 0, up));
  vec3 u = axis == 0 ? vec3(0, up, 0) : (axis == 1 ? vec3(0, 0, up) : vec3(up, 0, 0));
  vec3 l = n * 0.5 + u * q.x + abs(cross(n, u)) * q.y;
  float c = cos(a_turn.x), s = sin(a_turn.x), d = cos(a_turn.y), t = sin(a_turn.y);
  mat3 R = mat3(c, s, 0, -s, c, 0, 0, 0, 1) * mat3(d, 0, -t, 0, 1, 0, t, 0, d);
  vec3 p = a_at.xyz + R * l * a_at.w;
  n = R * n;
  float sun = sunAt(a_at.xyz, vec3(0, 0, 1));
  vec3 lightOn = SUN * (0.30 + 0.34 * max(dot(n, u_sun), 0.0)) * sun / 1.9
    + mix(HORIZON, ZENITH, 0.3) * (0.42 + 0.14 * n.z);
  v_color = vec4(a_color.rgb * lightOn, a_color.a);
  gl_Position = u_vp * vec4(p, 1.0);
}`;

export const SOFT_FS = `${HEAD}
flat in vec4 v_color;
out vec4 o_color;
void main() {
  o_color = vec4(v_color.rgb * v_color.a, v_color.a);
}`;

/** The sun's map: only how far things are. */
export const DEPTH_FS = `${HEAD}
void main() {}`;

/** The world from straight above, for what lies round a point. */
export const OVER_FS = `${HEAD}
uniform vec3 u_sun;
uniform float u_top;
${FACE}
out vec4 o_color;
void main() {
  ivec2 cell;
  uvec4 F = faceAt(cell);
  int m = v_mix.x > 0.5 ? int(v_mix.x) : int(F.r);
  vec4 paint = texelFetch(u_mats, ivec2(m, 0), 0);
  vec3 c = paint.rgb * (0.55 + 1.15 * max(dot(v_n, u_sun), 0.0)) + paint.rgb * paint.a;
  o_color = vec4(min(c, 1.0), clamp(v_p.z / u_top, 0.0, 1.0));
}`;

export const SCREEN_VS = `${HEAD}
out vec2 v_uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  v_uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

export const BRIGHT_FS = `${HEAD}
uniform sampler2D u_src;
uniform vec2 u_step;
uniform float u_keep;
in vec2 v_uv;
out vec4 o_color;
void main() {
  vec3 c = vec3(0.0);
  for (int y = -1; y <= 1; y += 2)
    for (int x = -1; x <= 1; x += 2) {
      vec3 s = min(texture(u_src, v_uv + vec2(x, y) * u_step).rgb, vec3(12.0));
      float l = max(s.r, max(s.g, s.b));
      c += u_keep > 0.0 ? s * (max(l - u_keep, 0.0) / max(l, 1e-3)) : s;
    }
  o_color = vec4(c * 0.25, 1.0);
}`;

export const FINAL_FS = `${HEAD}
uniform sampler2D u_src;
uniform sampler2D u_bloom1;
uniform sampler2D u_bloom2;
uniform vec2 u_texel;
in vec2 v_uv;
out vec4 o_color;
// keeps a colour's own hue as it gets bright, and only then lets it go white
vec3 film(vec3 c) {
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float peak = max(c.r, max(c.g, c.b));
  const float START = 0.76;
  if (peak < START) return c;
  float d = 1.0 - START;
  float np = 1.0 - d * d / (peak + d - START);
  c *= np / peak;
  float g = 1.0 - 1.0 / (0.15 * (peak - np) + 1.0);
  return mix(c, vec3(np), g);
}
void main() {
  vec3 c = texture(u_src, v_uv).rgb;
  vec3 s = texture(u_src, v_uv + vec2(u_texel.x, 0.0)).rgb + texture(u_src, v_uv - vec2(u_texel.x, 0.0)).rgb
         + texture(u_src, v_uv + vec2(0.0, u_texel.y)).rgb + texture(u_src, v_uv - vec2(0.0, u_texel.y)).rgb;
  c = max(c + clamp((c - s * 0.25) * 0.35, -0.12, 0.12), 0.0);
  c += texture(u_bloom1, v_uv).rgb * 0.35 + texture(u_bloom2, v_uv).rgb * 0.35;
  c = film(c * 0.9);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, 1.06), 0.0);
  vec2 q = v_uv - 0.5;
  c *= 1.0 - dot(q, q) * 0.28;
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  o_color = vec4(c, 1.0);
}`;
