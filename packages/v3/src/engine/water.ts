import { FACE, HEAD, heads, LIGHTS, PLACED, SHADE, SHOWN } from './shaders';

/**
 * Water: a sheet laid over its bed, see-through where it is shallow. It is made of blocks as all
 * else is, each of one colour, but what they show moves: a web of light on it, or streaks down a
 * stream, foam along the shore and about what stands in it, the sky, and in that, as in a mirror,
 * whatever stands behind: that is looked for in the picture of the world from above.
 */

/** How high it stands, the road's level being 0, and by how much that is under a whole block. */
const UNDER = 0.35;
export const SURFACE = -1 - UNDER;

/** One of its blocks as its mesh has it: how far down a stream it is, and how far aside of its
 * middle, over again after 256 blocks; how deep it is under it, up to 15, and how far off the shore,
 * in halves of a block, up to 15; how much of a stream it is, 0 to 254. `DRY`: it is none. */
export const DRY = 255;

/** The rings that go out over the water in one picture: where from, how wide by now, how bold. */
export class Rings {
  static readonly most = 24;
  n = 0;
  readonly all = new Float32Array(Rings.most * 4);

  add(x: number, y: number, wide: number, much: number): void {
    if (this.n === Rings.most) return;
    this.all.set([x, y, wide, much], this.n++ * 4);
  }
}

export const waterVS = (many: boolean): string => `${heads(many)}
${LIGHTS}
${PLACED}
flat out uvec2 v_face;
out vec2 v_uv;
out vec3 v_at;
void main() {
  Corner c = corner();
  c.p.z -= ${UNDER.toFixed(2)};
  v_face = c.face;
  v_uv = c.uv;
  v_at = c.p;
  gl_Position = u_vp * vec4(c.p, 1.0);
}`;

export const WATER_FS = `${HEAD}
${LIGHTS}
${SHOWN}
${FACE}
uniform vec3 u_sun;
uniform vec3 u_eye;
uniform vec2 u_overAt;
uniform sampler2D u_over;
uniform float u_time;
uniform vec4 u_rings[${Rings.most}];
uniform int u_ringed;
${SHADE}
in vec3 v_at;
out vec4 o_color;
float dice(ivec2 p) {
  uint h = uint(p.x + 65536) * 374761393u ^ uint(p.y + 65536) * 668265263u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) & 65535u) / 65535.0;
}
// hills and dales; over again after so many of them
float hills(vec2 p, int over) {
  ivec2 i = ivec2(floor(p));
  vec2 f = p - vec2(i);
  f *= f * (3.0 - 2.0 * f);
  ivec2 a = ((i % over) + over) % over;
  ivec2 b = (a + 1) % over;
  return mix(mix(dice(a), dice(ivec2(b.x, a.y)), f.x), mix(dice(ivec2(a.x, b.y)), dice(b), f.x), f.y);
}
void main() {
  ivec2 cell;
  uvec4 F = face(cell);
  if (F.a == ${DRY}u) { o_color = vec4(0.0); return; }
  float deep = float(F.b >> 4);
  float shore = float(F.b & 15u) * 0.5;
  float runs = float(F.a) / 254.0;
  vec3 p = vec3(floor(v_at.xy) + 0.5, v_at.z);
  float t = u_time;

  // ---- how it moves: two fields of hills go over one another, and where they cross there is light
  vec2 q = p.xy;
  float one = hills(q / 13.0 + vec2(t * 0.42, t * 0.17), 4096);
  float two = hills(q / 9.0 - vec2(t * 0.31, t * 0.38), 4096);
  float gate = hills(q / 29.0 - vec2(t * 0.09, t * 0.05), 4096);
  float wide = 0.03 + 0.13 * max(gate - 0.4, 0.0);
  float web = (1.0 - smoothstep(wide * 0.55, wide, abs(one - two))) * smoothstep(0.4, 0.56, gate);
  vec2 lean = (vec2(one, two) - 0.5) * 0.34;
  // a stream: streaks of it, all going its way
  vec2 s = vec2(float(F.r) + 0.5, float(F.g) + 0.5);
  float fast = hills(vec2((s.x - t * 62.0) / 16.0, s.y / 4.0), 64);
  float more = hills(vec2((s.x - t * 90.0) / 8.0, s.y / 2.0) + 7.0, 128);
  float streak = smoothstep(0.62, 0.72, fast * 0.6 + more * 0.4);
  float line = mix(web, streak, runs);
  lean = mix(lean, vec2(more - 0.5, fast - 0.5) * 0.3, runs);
  // what goes out from whoever came in: a ring, and a fainter one after it
  float ring = 0.0;
  for (int i = 0; i < u_ringed; i++) {
    vec4 g = u_rings[i];
    vec2 to = p.xy - g.xy;
    float far = max(length(to), 0.5);
    float off = far - g.z;
    float on = max(1.0 - abs(off) / 2.0, 0.55 - abs(off + 7.0) / 3.0) * g.w;
    if (on <= 0.0) continue;
    ring = max(ring, on);
    lean += to / far * sign(off) * on * 0.3;
  }

  // ---- what is mirrored in it
  vec3 v = normalize(u_eye - p);
  vec3 r = normalize(vec3(lean.x - v.x, lean.y - v.y, v.z));
  vec3 sky = mix(HORIZON, ZENITH, pow(clamp(r.z, 0.0, 1.0), 0.55));
  vec3 seen = vec3(0.0);
  float open = 1.0;
  float far = 2.5;
  for (int i = 0; i < 7; i++) {
    vec3 a = p + r * far;
    vec4 o = textureLod(u_over, a.xy * u_overAt, float(i) * 0.45);
    float hit = smoothstep(0.0, 3.0 + far * 0.12, o.a * TOP - a.z) * open;
    seen += o.rgb * 0.62 * hit;
    open -= hit;
    far *= 1.72;
  }
  seen += sky * open;

  // ---- its own colour: the deeper, the bluer, and the less one sees of the bed
  vec3 at = throws(p + vec3(0.0, 0.0, 0.6));
  float sun = sunlit(at);
  vec3 light = SUN * sun * u_sun.z + SKY;
  float d = smoothstep(0.0, 8.0, deep + (one - 0.5) * 1.5);
  vec3 body = mix(vec3(0.11, 0.55, 0.58), vec3(0.012, 0.16, 0.36), d) * light * 0.62;
  float hides = mix(0.32, 0.93, sqrt(d));
  float mirror = 0.3;
  float thick = 1.0 - (1.0 - hides) * (1.0 - mirror);
  vec3 c = (body * hides * (1.0 - mirror) + seen * mirror) / thick;
  float shine = line * (0.35 + 0.65 * sun) * mix(0.5, 1.0, d);
  c += (vec3(0.5, 0.62, 0.62) * 0.55) * shine;
  thick = mix(thick, 1.0, shine * 0.35);

  // ---- foam where it ends, that comes and goes; and drops of sun
  float lap = shore - 1.1 - 1.5 * hills(q / 6.0 + vec2(t * 0.35, -t * 0.28), 4096);
  float foam = step(lap, 0.0);
  float crest = step(0.9, streak * runs) * step(deep, 2.5) * step(0.5, more);
  foam = max(foam, crest * 0.8);
  foam = max(foam, step(0.3, ring * (0.45 + 0.9 * two)) * min(1.0, 0.45 + ring));
  float drop = step(0.9965, dice(ivec2(p.xy) + ivec2(floor(t * 7.0)) * 131)) * step(0.5, sun) * step(0.35, web + streak);
  vec3 white = vec3(0.86, 0.95, 0.97) * light * 0.52;
  c = mix(c, white, foam * 0.85);
  thick = max(thick, foam * 0.9);
  c += SUN * drop * 1.3;
  thick = max(thick, drop);
  o_color = vec4(shown(c, gl_FragCoord.xy * u_frame.xy) * thick, thick);
}`;
