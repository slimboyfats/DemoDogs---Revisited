import { ROUGHLY } from './digits';
import { EDGED } from './edges';
import { FACE, HEAD, LIGHTS, MIRRORED, SHADE, SHOWN, SMALL, THROWN, UNDER } from './shaders';
import { STEPS } from './smooth';

/** Which of the sixteen tones of a material there is in all of it: one block is as light as the next. */
const TONE = 3 + 8;
/** So far out of its side the shadow on it is looked up, in blocks: what throws it is built of bigger
 * ones, and those stand out of it here and lie in it there. */
const LIFT = 1.15;

/**
 * What is seen from right before the eye (engine/smooth.ts): its blocks are so small that none is to be
 * told from the next, so there are no grooves between them and no tones, and each side of one says which way
 * the whole of the thing goes there. By that the light bends over a wheel, a wing and a roof, and what
 * is polished has the sky, the clouds and the sun in it where they belong. It goes with the corners of
 * all else that is made of blocks (`blockVS`).
 */
export const polishFS = (): string => `${HEAD}
${LIGHTS}
${SHOWN}
${FACE}
${SHADE}
${MIRRORED}
${UNDER}
${EDGED}
${THROWN}
flat in mediump vec3 v_n;
flat in mediump vec3 v_u;
flat in mediump vec4 v_own;
flat in mediump vec3 v_cloud;
in mediump vec4 v_fill;
in mediump vec3 v_back;
in vec3 v_view;
out vec4 o_color;
${ROUGHLY}
${SMALL}
vec3 tone(uint of) { return texelFetch(u_mats, ivec2(of, ${TONE}), 0).rgb; }
void main() {
  ivec2 cell;
  uvec4 F = face(cell);
  highp vec2 f = clamp(v_uv - vec2(cell), 0.0, 1.0), dx = dFdx(v_uv), dy = dFdy(v_uv);
  vec2 px = max(abs(dx) + abs(dy), 1e-4);
  vec3 color = tone(F.r);
  ivec2 next = cell;
  float some = beside(min(f, 1.0 - f), px, greaterThan(f, vec2(0.5)), many(), next);
  if (some > 0.0) color = mix(color, tone(faceAt(next).r), some);
  color *= color * v_own.rgb;

  // which way the whole of it goes there
  highp vec2 to = vec2(uvec2(F.g & 15u | (F.b & 3u) << 4, F.g >> 4 | (F.b & 12u) << 2)) / ${(STEPS / 2).toFixed(1)} - 1.0;
  highp vec3 n = normalize(v_n * sqrt(max(1.0 - dot(to, to), 0.005)) + v_u * to.x + cross(v_n, v_u) * to.y);
  float sky = float(F.b >> 4) / 15.0 * v_fill.a;

  highp vec3 at = u_eye - v_view, v = normalize(v_view);
  float sun = 0.0, nl = dot(n, u_sun);
  if (nl > 0.0) {
    highp vec3 falls = throws(at + n * ${LIFT.toFixed(2)} + u_sun * 0.5), its = moving(falls);
    sun = thins(its.xy, texture(u_shadow, its)) * nl;
    if (v_own.a < 0.5) sun *= texture(u_still, vec3(falls.xy * u_stillAt, falls.z));
  }
  // (where the sun does not get to, there is some light from where one looks)
  vec3 fill = mix(thrown(v_back), SKY, 0.5 + 0.5 * n.z) * filled(sky) * (1.0 + 1.8 * max(dot(n, v), 0.0) * (1.0 - max(nl, 0.0)));
  vec3 c = (color + 0.022) * SUN * sun + (color + 0.035) * fill;
  float shines = 0.0;
  // (over a half: it shines, or gives off light)
  if (texelFetch(u_mats, ivec2(F.r, ${TONE}), 0).a >= 0.5) {
    vec4 finish = texelFetch(u_mats, ivec2(F.r, 1), 0);    // rough, metal
    float glow = texelFetch(u_mats, ivec2(F.r, 0), 0).a;
    float coat = max(0.8 - finish.x * 1.4, 0.0);
    highp vec3 h = normalize(v + u_sun);
    vec3 f0 = mix(vec3(0.045), color, finish.y);
    // the sun's glint; a low one lies on all of a roof at once, and is not to have that white
    float side = 1.0 - smoothstep(0.3, 0.6, abs(n.z)), top = smoothstep(0.6, 0.95, n.z);
    highp float nh = max(dot(n, h), 0.0), r2 = max(finish.x * finish.x, 0.004), d = nh * nh * (r2 * r2 - 1.0) + 1.0;
    float g = 1.0 - max(dot(h, v), 0.0), spark = min(r2 * r2 / (d * d) * 0.3, mix(6.0, 1.0, top * (1.0 - finish.y)));
    vec3 glint = GLINT * sun * (f0 + (1.0 - f0) * (g * g) * (g * g) * g) * spark;
    shines = min(glow * 0.9 + max(dot(glint, vec3(0.33)) - 0.7, 0.0) * 0.35, 1.0);
    // and what is all round: the ground lies along its foot, the sky over that
    highp vec3 r = reflect(-v, n);
    float s = 1.0 - max(dot(n, v), 0.03);
    vec3 fe = f0 + (max(vec3(1.0 - finish.x), f0) - f0) * (s * s) * (s * s) * s;
    vec3 low = v_back * 0.75;
    low = mix(low, vec3(dot(low, vec3(0.5))), finish.y * 0.75);
    float up = smoothstep(-0.12, 0.06, r.z), lit = 0.3 + 0.7 * sky;
    vec3 high = mirrored(at, r, clamp(finish.x * 1.8 - 0.3, 0.0, 1.0)), seen = mix(low, high, up);
    // lacquer: the clouds lie over the colour, and the sun as a broad sheen
    float cloud = smoothstep(0.66, 0.84, dot(high, vec3(0.3, 0.45, 0.25))) * up;
    highp float broad = nh * nh * (0.0144 - 1.0) + 1.0;
    float sheen = 0.0216 / (broad * broad);
    // (it brings out the colour of what it lies on, or in the evening a blue car is a pale one, and a black hat grey)
    vec3 over = (color * 0.6 + 0.03 * (1.0 - side)) * min(sheen, 1.5);
    c = color * (1.0 - finish.y) * (SUN * sun + fill)
      + glint
      + GLINT * sun * coat * over
      + seen * fe * (0.25 + 0.75 * sky) * mix(1.0, 0.72, finish.x)
      + mix(vec3(1.0), sqrt(color), 0.25) * cloud * coat * lit * 0.8
      + color * glow * 4.4;
    // light lies across paint and glass in two strokes, still over the ground: whoever drives has them run
    // over the roof
    float t = sin(dot(at.xy, vec2(0.046, 0.06)) + r.x * 2.6 + r.y * 1.7);
    float light = smoothstep(0.76, 0.86, t) + 0.5 * smoothstep(0.36, 0.43, t) * smoothstep(0.58, 0.51, t);
    c += mix(HORIZON, HORIZON * sqrt(color), 0.35) * light * coat * lit * max(n.z, 0.2) * 0.7;
  }
  // one that was just struck is white for a moment
  c += v_own.rgb - 1.0;
  float dim = dot(fill, vec3(0.33));
  o_color = vec4(shown(c) * under(v_cloud, sqrt(dim / (dim + dot(SUN, vec3(0.33)) * sun + 1e-3))),
    says(shines, u_tells ? edged(F.a, f, dx, dy) : 0.0, gl_FragCoord.xy));
}`;
