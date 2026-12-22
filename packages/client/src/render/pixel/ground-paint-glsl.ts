import { ARROW, NEAR_Q, OFF, WILD_Q, type GroundPaint } from '../ground-paint';
import { Field, LEDGES } from '../terrain';
import { SHOULDER } from '@demodogs/sim';
import { WATER_OUT, WATER_Q } from '../water';

const TERRAINS = ['grass', 'dirt', 'sand', 'snow', 'gravel', 'paved'];

/** The uniforms the painter reads (ground-layer.ts sets them from a `GroundPaint`). */
export const PAINT_UNIFORMS = [
  'u_pf',
  'u_pfSize',
  'u_pn',
  'u_ps',
  'u_pw',
  'u_pwSize',
  'u_seed',
  'u_cG',
  'u_cG2',
  'u_cD',
  'u_cOut',
  'u_road',
  'u_line',
  'u_slots',
  'u_wild',
  'u_oval',
  'u_wn',
  'u_ws',
  'u_wayN',
  'u_wm',
  'u_wmSize',
  'u_wt',
  'u_pm',
  'u_pmSize',
  'u_up',
] as const;

/**
 * The ground painted in the shader: `groundPaint(wp, gc)` gives the colour of the country and the
 * road at a point of the map (art px), for the screen cell `gc` that shows it. It is terrain.ts
 * over again (the same noise, the same hash, the same road measured across and along its line),
 * but worked out for every cell of the screen's fine grid instead of once per art pixel, so a
 * road's edge, a kerb block, a painted line and a blade of grass are as fine as the screen is.
 * Speckle is a cell across. Colours are 0 to 255 as in terrain.ts until the last line.
 *
 * It is also where the paint was cleaned up: lines are whole, tarmac is a lighter grey, and the
 * far country sinks away evenly instead of in dithered steps.
 */
export function paintGlsl(P: GroundPaint): string {
  const L = P.line;
  const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
  return `
#define TERRAIN ${TERRAINS.indexOf(P.terrain)}
${P.bright ? '#define BRIGHT' : ''}
${P.style === 'dirt' ? '#define DIRT_ROAD' : ''}
${L ? '#define ROAD' : ''}
${L?.lanes ? '#define LANES' : ''}
${L?.gully ? '#define GULLY' : ''}
${P.oval ? '#define BOWL' : ''}
${P.ways ? '#define WAYS' : ''}
${P.terrain === 'paved' || P.terrain === 'gravel' || P.terrain === 'dirt' ? '#define HAZARD' : ''}
uniform sampler2D u_pf;      // the noise: big, mid, bare, small
uniform vec2 u_pfSize;
uniform highp usampler2D u_pn;  // nearest sample of the road's line: on the ground, on a deck
uniform sampler2D u_ps;      // the line's samples
uniform sampler2D u_pw;      // how far from the road
uniform vec2 u_pwSize;
uniform int u_seed;
uniform vec3 u_cG;
uniform vec3 u_cG2;
uniform vec3 u_cD;
uniform vec3 u_cOut;
uniform float u_road;
uniform vec3 u_slots;        // the grid boxes: how many, the first row's way behind the line, and between rows
uniform vec4 u_line;         // samples, step, where the pit apron begins and ends
uniform vec2 u_wild;
uniform vec4 u_oval;
// Whether this cell is on a way off the road, and which surface: 0 none, else 1 and on (ways.ts).
float g_way = 0.0;
float hash2(int x, int y, int seed) {
  uint h = uint(x) * 374761393u + uint(y) * 668265263u + uint(seed) * 974711u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h = (h ^ (h >> 15)) * 2246822519u;
  return float(h ^ (h >> 16)) / 4294967296.0;
}
vec4 fieldsAt(vec2 p) {
  return texture(u_pf, (p / ${f(Field.Q)} + 0.5) / u_pfSize);
}
// One cell of open country (terrain.ts terrainPixel). p is the art pixel's corner, as there.
// A colour made sunnier: lighter, and more itself (one that is strong already is left at that, or
// a green lawn turns neon).
vec3 sunny(vec3 c) {
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  float k = 1.35 - 0.5 * clamp((max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)) - 60.0) / 80.0, 0.0, 1.0);
  return clamp(l + (c - l) * k, 0.0, 255.0) * 1.3 + 14.0;
}
vec3 country(vec2 p, ivec2 gc, vec4 F) {
#ifdef BRIGHT
  // The bright look: the country in three plain tones with clean edges, mown in broad stripes
  // where it is grass, a few bare patches, and no more.
  vec3 bc = sunny(F.r < 0.38 ? u_cG * 0.93 : F.r < 0.7 ? u_cG : u_cG2);
#if TERRAIN == 0
  bc *= mod(floor((p.x + p.y) / 26.0), 2.0) < 0.5 ? 1.0 : 1.06;
#endif
#if TERRAIN == 5
  float bS = 24.0;
  float bsy = floor(p.y / bS);
  float box = p.x + (mod(bsy, 2.0) > 0.5 ? bS * 0.5 : 0.0);
  vec2 slab = vec2(box - floor(box / bS) * bS, p.y - bsy * bS);
  // a slab each in its own shade, sunk joints, a lit edge below each joint
  bc *= 0.965 + 0.07 * hash2(int(floor(box / bS)), int(bsy), u_seed + 41);
  float joint = min(slab.x, slab.y);
  bc *= joint < 0.7 ? 0.76 : joint < 1.3 ? 1.07 : min(bS - slab.x, bS - slab.y) < 0.5 ? 0.93 : 1.0;
#else
  if (F.b > 0.86) bc = sunny(u_cD);
#endif
#if TERRAIN == 2
  // the wind has laid the sand in long low ripples, each with a light side and a shaded one
  float lie = p.y + p.x * 0.22 + (F.g - 0.5) * 46.0 + (F.r - 0.5) * 22.0;
  float rip = fract(lie / 7.0);
  bc *= 1.0 + (rip < 0.5 ? rip * 2.0 - 0.5 : 0.5 - (rip - 0.5) * 6.0 * step(rip, 0.66) - step(0.66, rip) * (0.5 - (rip - 0.66) * 1.4)) * 0.075 * smoothstep(0.36, 0.56, F.a);
#endif
#if TERRAIN == 3
  // snow lies in drifts: a crest of light, blue in the lee, and here and there a crystal
  float drift = fract((p.y + p.x * 0.45 + (F.g - 0.5) * 70.0) / 31.0);
  bc *= mix(vec3(1.0), mix(vec3(0.89, 0.95, 1.02), vec3(1.03), smoothstep(0.0, 0.7, drift) * (1.0 - smoothstep(0.93, 1.0, drift))), smoothstep(0.35, 0.6, F.a));
  if (hash2(gc.x, gc.y, u_seed + 43) > 0.9985) bc = vec3(255.0);
#endif
#if TERRAIN == 1 || TERRAIN == 4
  // pebbles, each a small lump with a lit side and a shadow
  vec2 pc = floor(p / 9.0);
  float ph = hash2(int(pc.x), int(pc.y), u_seed + 44);
  if (ph > 0.52) {
    vec2 pd = p - (pc + 0.25 + 0.5 * vec2(fract(ph * 17.3), fract(ph * 91.7))) * 9.0;
    float pr = 0.55 + 1.1 * fract(ph * 53.1) * fract(ph * 53.1);
    pd.y *= 1.25;
    if (dot(pd, pd) < pr * pr) bc *= 1.06 - dot(pd, vec2(0.16, 0.2)) / pr;
    else if (dot(pd - pr * 0.55, pd - pr * 0.55) < pr * pr) bc *= 0.8;
  }
#endif
  return bc * (1.0 + clamp((fieldsAt(p + 3.0).r - fieldsAt(p - 3.0).r) * 2.0, -0.07, 0.07));
#endif
  float h = hash2(gc.x, gc.y, u_seed);
  float a = F.r + (h - 0.5) * 0.06;
  float b = F.g;
  float e = F.b + (hash2(gc.x, gc.y, u_seed + 9) - 0.5) * 0.07;
  float c = F.a;
  vec3 col = u_cG;
  float k = 1.0;
#if TERRAIN == 0
  if (a < 0.3) k = 0.82;
  else if (a < 0.48) k = 0.92;
  else if (a < 0.68) k = 1.0;
  else if (a < 0.84) col = u_cG2;
  else col = u_cG2 * vec3(1.2, 1.07, 0.92);
  if (e > 0.88) col = u_cD * (0.9 + c * 0.2);
  else if (e > 0.83) col = (col + u_cD) * 0.5;
  else if (c > 0.7 && b > 0.45) {
    // clumps of long grass: dark blades a few cells tall, a light tip here and there
    float blade = hash2(gc.x, gc.y / 3, u_seed + 5);
    if (blade < 0.5) k *= 0.8;
    else if (blade > 0.93) k *= 1.2;
  }
#elif TERRAIN == 1
  if (a < 0.28) k = 0.8;
  else if (a < 0.48) k = 0.91;
  else if (a < 0.7) k = 1.0;
  else if (a < 0.86) col = u_cG2;
  else col = u_cG2 * 1.1;
  if (b > 0.68) {
    if (h < 0.2) k *= 1.24;
    else if (h > 0.84) k *= 0.74;
  }
  if (e > 0.82) col = u_cD * (0.82 + c * 0.15);
#elif TERRAIN == 2
  if (a < 0.3) k = 0.88;
  else if (a < 0.5) k = 0.95;
  else if (a < 0.72) k = 1.0;
  else col = u_cG2 * (a < 0.88 ? 1.0 : 1.06);
  if (a > 0.42 && e < 0.78) {
    // wind ripples across the open sand: a dark line with a light one behind it
    float wave = mod(p.y + (b - 0.5) * 70.0 + p.x * 0.12, 6.0);
    if (wave < 0.6) k *= 0.9;
    else if (wave < 1.2) k *= 1.05;
  }
  if (e > 0.87) col = u_cD * (0.95 + c * 0.2);
  else if (e > 0.82) col = (col + u_cD) * 0.5;
  if (c > 0.82 && h < 0.1) k *= 0.76;
#elif TERRAIN == 3
  if (a < 0.3) col *= vec3(0.89, 0.93, 0.99);
  else if (a < 0.52) k = 0.96;
  else if (a < 0.78) col = u_cG2;
  else col = vec3(246.0, 249.0, 253.0);
  if (c > 0.55 && mod(p.y + floor(b * 40.0 + 0.5), 5.0) < 0.5) k *= 1.05;
  if (e > 0.87) {
    col = vec3(150.0, 182.0, 208.0) * (0.94 + c * 0.12);
    k = hash2(gc.x >> 2, gc.y, u_seed + 6) < 0.07 ? 1.25 : 1.0;
  } else if (e > 0.83 && h < 0.5) col = vec3(172.0, 198.0, 220.0);
  else if (c > 0.9 && h < 0.1) col = u_cD;
#elif TERRAIN == 4
  if (a < 0.3) k = 0.86;
  else if (a < 0.5) k = 0.94;
  else if (a < 0.72) k = 1.0;
  else col = u_cG2 * (a < 0.88 ? 1.0 : 1.07);
  // every cell a stone of its own shade
  if (h < 0.1) k *= 0.76;
  else if (h < 0.28) k *= 0.9;
  else if (h > 0.92) k *= 1.22;
  else if (h > 0.76) k *= 1.09;
  if (e > 0.8) k *= 0.76;
#else
  // slabs laid like bricks, each a shade of its own, with a dark joint and a lit edge
  float S = 20.0 + float(u_seed % 3) * 4.0;
  float sy = floor(p.y / S);
  float ox = p.x + (mod(sy, 2.0) > 0.5 ? floor(S / 2.0) : 0.0);
  float sx = floor(ox / S);
  float lx = ox - sx * S;
  float ly = p.y - sy * S;
  float hs = hash2(int(sx), int(sy), u_seed + 7);
  k = hs > 0.93 ? 0.8 : hs < 0.05 ? 1.14 : 0.94 + hs * 0.12;
  if (e > 0.9) {
    col = u_cD * (0.95 + h * 0.1);
    k = 1.0;
  } else if (lx < 0.6 || ly < 0.6) k *= 0.66;
  else if (lx < 1.2 || ly < 1.2) k *= 1.1;
  if (a < 0.2) k *= 0.93;
  else if (a > 0.86) k *= 1.05;
#endif
#if TERRAIN != 5
  // Depth. The light comes from the top left: ground that rises away from it is lit, ground
  // that falls away is in shade; and where the country steps up a level there is a ledge.
  float a0 = F.r;
  float hi = fieldsAt(p - 3.0).r;
  float lo = fieldsAt(p + 3.0).r;
  float sh = clamp((lo - hi) * 4.5 + (fieldsAt(p + 1.0).g - fieldsAt(p - 1.0).g) * 1.8, -0.2, 0.2);
  k *= 1.0 + sh;
  for (int n = 0; n < ${LEDGES.length}; n++) {
    float t = n == 0 ? ${f(LEDGES[0]!)} : ${f(LEDGES[1]!)};
    if (a0 < t && hi >= t) {
#if TERRAIN == 3
      col *= vec3(0.74, 0.82, 0.96);
#else
      k *= 0.6;
#endif
    } else if (a0 >= t && hi < t && fieldsAt(p - 1.0).r < t) k *= 1.16;
  }
#endif
  return col * k;
}
// (the colour of a way's own earth in this look: the faces of a jump piece wear it too)
#ifdef BRIGHT
#define WAYSUN(x) sunny(x)
#else
#define WAYSUN(x) (x)
#endif
#ifdef WAYS
uniform highp usampler2D u_wn;  // nearest sample of the ways' lines
uniform sampler2D u_ws;         // their samples
uniform float u_wayN;
vec4 wayOf(int i, int row) {
  return texelFetch(u_ws, ivec2(i, row), 0);
}
// A way off the road laid over the country in c: a road like the main one in another surface
// (packed dirt, planks, stone setts), unbroken along its line, up a takeoff and down a landing.
void wayOver(inout vec3 c, vec2 wp, ivec2 gc) {
  uint near = texelFetch(u_wn, ivec2(wp / 2.0), 0).r;
  if (near == 65535u) return;
  int n = int(u_wayN);
  int i = int(near);
  vec4 S = wayOf(i, 0);
  int fl = int(wayOf(i, 1).g) / 4;
  float best = dot(wp - S.xy, wp - S.xy);
  for (int o = -1; o <= 1; o += 2) {
    // (not past the end of this way into the next one's samples)
    if ((o < 0 && (fl & 1) != 0) || (o > 0 && (fl & 2) != 0)) continue;
    int j = i + o;
    if (j < 0 || j >= n) continue;
    vec4 Sj = wayOf(j, 0);
    float dj = dot(wp - Sj.xy, wp - Sj.xy);
    if (dj < best) {
      best = dj;
      S = Sj;
      i = j;
    }
  }
  vec4 Q = wayOf(i, 1);
  fl = int(Q.g) / 4;
  int kind = int(Q.g) - fl * 4;
  int skin = int(Q.r);
  float sn = sin(S.z), cs = cos(S.z);
  vec2 dd = wp - S.xy;
  float la = cs * dd.x + sn * dd.y;
  // a way ends square
  if (((fl & 1) != 0 && la < -0.5) || ((fl & 2) != 0 && la > 0.5)) return;
  float ac = -sn * dd.x + cs * dd.y;
  float d = abs(ac);
  float half_ = S.w;
  float side = ac >= 0.0 ? 1.0 : -1.0;
  float lit = side * 0.7071 * (sn - cs);
  if (d > half_) {
    // it stands a little proud of the ground: a line of shade along the side away from the light
    if (kind == 0 && d < half_ + 2.4) c *= lit < -0.15 ? 0.7 : lit > 0.15 ? 1.04 : 0.86;
    // a jump's side: the top of the wall that holds it up, in the wall's own stuff
    if (kind != 0 && d < half_ + 3.5) {
      c = skin == 1 ? vec3(104.0, 78.0, 50.0) : skin == 0 ? vec3(120.0, 116.0, 110.0)
        : skin == 2 ? WAYSUN(u_cD) * 0.6 : vec3(112.0, 112.0, 118.0);
      g_way = 1.0 + float(skin);
    }
    return;
  }
  float al = Q.a + la;
  float edge = kind == 1 ? Q.b - la : Q.b + la;
  vec3 col;
  if (skin == 2) {
    // packed dirt, the colour of the road's own verge: two faint wheel ruts, a darker shoulder
    col = WAYSUN(u_cD) * 1.06;
    if (abs(d - half_ * 0.42) < 2.6) col *= 0.92;
    if (d > half_ - 2.6) col *= 0.74;
  } else if (skin == 1) {
    // planks laid across, a beam down each edge, a nail at each end of every plank
    float pl = mod(al, 7.0);
    float tone = hash2(int(floor(al / 7.0)), 3, u_seed + 41);
    col = tone < 0.34 ? vec3(178.0, 140.0, 90.0) : tone < 0.7 ? vec3(192.0, 152.0, 100.0) : vec3(166.0, 128.0, 82.0);
    if (pl < 0.9) col = vec3(92.0, 68.0, 44.0);
    else if (d > half_ - 8.0 && d < half_ - 6.6 && pl > 3.2 && pl < 4.6) col = vec3(92.0, 68.0, 44.0);
    if (d > half_ - 4.2) col = d < half_ - 3.4 || d > half_ - 0.9 ? vec3(104.0, 78.0, 50.0) : vec3(148.0, 112.0, 72.0);
    // where the boards begin or end on another surface: a stout beam across
    int ja = min(n - 1, i + 2), jb = max(0, i - 2);
    if (int(wayOf(ja, 1).r) != 1 || int(wayOf(jb, 1).r) != 1) col = vec3(120.0, 90.0, 58.0);
  } else if (skin == 4) {
    // old boards, grey with weather: each its own width, length and slant, some gone
    float sl = (hash2(int(floor(al / 9.0)), 5, u_seed + 43) - 0.5) * 0.16;
    float ar = al + ac * sl;
    float k = floor(ar / 9.0);
    float pl = ar - k * 9.0;
    float h1 = hash2(int(k), 11, u_seed + 44);
    float h2 = hash2(int(k), 17, u_seed + 45);
    float gapw = 0.9 + h2 * 1.6;
    // (a board is short of one edge or the other, or both)
    float reach = half_ - 1.0 - 5.0 * (side > 0.0 ? h1 : h2) * step(0.35, fract(h1 * 7.0));
    bool gone = h1 > 0.9 && d < half_ - 4.0;
    if (d > reach) return;
    if (pl < gapw || gone) {
      // through the gap: the dark under the boards, and the two bearers they lie on
      col = vec3(52.0, 44.0, 40.0);
      if (abs(d - half_ * 0.55) < 2.2) col = vec3(98.0, 84.0, 70.0);
    } else {
      col = h2 < 0.3 ? vec3(150.0, 138.0, 122.0) : h2 < 0.68 ? vec3(166.0, 150.0, 128.0) : vec3(134.0, 122.0, 108.0);
      // the grain, a split, and a rusty nail over each bearer
      if (hash2(int(floor(ac / 3.0)), int(k), u_seed + 46) > 0.86) col *= 0.9;
      if (h1 < 0.22 && abs(ac - (h2 - 0.5) * half_) < 0.6 && pl > 3.0) col *= 0.7;
      if (abs(d - half_ * 0.55) < 0.8 && abs(pl - 4.8) < 0.8) col = vec3(110.0, 66.0, 44.0);
    }
  } else if (skin == 0) {
    // stone setts in rows, each row half a stone over from the last, a kerbstone down each edge
    float row = floor(al / 7.0);
    float sv = ac + 400.0 + mod(row, 2.0) * 4.0;
    float tone = hash2(int(row), int(floor(sv / 8.0)), u_seed + 42);
    col = vec3(172.0, 168.0, 158.0) * (0.86 + 0.24 * tone);
    if (mod(al, 7.0) < 0.9 || mod(sv, 8.0) < 0.9) col = vec3(112.0, 108.0, 102.0);
    if (d > half_ - 4.0) col = mod(al, 11.0) < 0.9 || d < half_ - 3.2 ? vec3(104.0, 100.0, 94.0) : vec3(150.0, 146.0, 138.0);
  } else {
    // the main road's own tarmac
    col = vec3(122.0, 126.0, 140.0);
    if (d > half_ - 5.6 && d < half_ - 2.6) col = vec3(250.0, 248.0, 238.0);
  }
  if (kind != 0 && skin == 2) {
    // a ramp of packed earth is held between boards: a board on edge down each side
    if (d > half_ - 5.0) col = d > half_ - 1.0 || d < half_ - 4.0 ? vec3(104.0, 78.0, 50.0) : vec3(160.0, 124.0, 80.0);
  }
  if (kind != 0) {
    // a jump: arrows up the takeoff, and a hazard band at the edge of the drop
    if (edge < 24.0) col = mod(floor((ac + edge + 400.0) / 7.0), 2.0) < 0.5 ? vec3(248.0, 204.0, 40.0) : vec3(34.0, 34.0, 38.0);
    else if (kind == 1 && edge > 34.0 && d < 15.0 && mod(al + d, 24.0) < 3.2) col = vec3(250.0, 248.0, 238.0);
  }
  c = col;
  g_way = 1.0 + float(skin);
}
#endif
#ifdef ROAD
vec4 sampleOf(int i, int row) {
  return texelFetch(u_ps, ivec2(i, row), 0);
}
vec3 kerbOf(float al, float q) {
#ifdef HAZARD
  return mod(floor((al + q) / 5.0), 2.0) < 0.5 ? vec3(28.0, 28.0, 32.0) : vec3(232.0, 182.0, 30.0);
#else
  return mod(floor(al / 7.0), 2.0) < 0.5 ? vec3(200.0, 50.0, 46.0) : vec3(239.0, 234.0, 224.0);
#endif
}
float g_road = 0.0; // 1: the road, its kerb or its verge covers this place whole (the bright look)
// The start line and the grid boxes behind it, \`sa\` px along the road from the line and \`ac\` to
// its right: how much of them lies here, and what colour (ground.ts draws the same on a canvas).
const int DIGIT[10] = int[10](31599, 29850, 29671, 31207, 18925, 31183, 31695, 18727, 31727, 31215);
vec4 gridOver(float sa, float ac, float half_) {
  if (sa > 8.0 || sa < -u_slots.y - u_slots.z * ceil(u_slots.x * 0.5) || abs(ac) > half_) return vec4(0.0);
  if (sa > -10.0) {
    // (three rows of chequer between two white bars)
    if ((abs(sa + 9.0) < 1.0 || abs(sa - 7.0) < 1.0) && abs(ac) < half_ - 2.0) return vec4(240.0, 238.0, 226.0, 0.95);
    if (sa < -7.0 || sa > 5.0) return vec4(0.0);
    return mod(floor((ac + half_) / 4.0) + floor((sa + 7.0) / 4.0), 2.0) < 0.5 ? vec4(242.0, 242.0, 242.0, 1.0) : vec4(17.0, 17.0, 20.0, 1.0);
  }
  // a box: an open bracket at the front, and the slot's number behind it, read from behind the car
  float row = max(0.0, floor((-sa - u_slots.y + 14.0) / u_slots.z));
  float to = ac < 0.0 ? 0.0 : 1.0;
  int slot = int(row * 2.0 + to);
  if (slot >= int(u_slots.x)) return vec4(0.0);
  vec2 q = vec2(sa + u_slots.y + row * u_slots.z, ac - (to * 2.0 - 1.0) * half_ * 0.44);
#ifdef DIRT_ROAD
  float a = 0.4;
#else
  float a = 0.8;
  if (slot < 9 && q.x > -14.0 && q.x < -4.0 && q.y > -2.5 && q.y < 3.5) {
    int bit = int((-4.0 - q.x) / 2.0) * 3 + int((q.y + 2.5) / 2.0);
    if (((DIGIT[slot + 1] >> bit) & 1) != 0) return vec4(240.0, 240.0, 232.0, a);
  }
#endif
  if (abs(q.y) < 7.0 && ((q.x > 12.0 && q.x < 13.4) || (q.x > 4.0 && q.x < 13.0 && abs(q.y) > 5.8))) return vec4(240.0, 240.0, 232.0, a);
  return vec4(0.0);
}
// The road laid over the country in c (terrain.ts paintRoad, and ground.ts paintLanes).
void roadOver(inout vec3 c, vec2 wp, ivec2 gc, vec4 F) {
  uint near = texelFetch(u_pn, ivec2(wp / ${f(NEAR_Q)}), 0).r;
  if (near == 65535u) return;
  int n = int(u_line.x);
  // the nearest sample of the three round the one the map gives (the map is in blocks)
  int i = int(near);
  vec4 S = sampleOf(i, 0);
  float best = dot(wp - S.xy, wp - S.xy);
  for (int o = -1; o <= 1; o += 2) {
    int j = (i + o + n) % n;
    vec4 Sj = sampleOf(j, 0);
    float dj = dot(wp - Sj.xy, wp - Sj.xy);
    if (Sj.w < ${f(OFF - 1)} && dj < best) {
      best = dj;
      S = Sj;
      i = j;
    }
  }
  float half_ = u_road * 0.5;
  float sn = sin(S.z), cs = cos(S.z);
  vec2 dd = wp - S.xy;
  float ac = -sn * dd.x + cs * dd.y;
  // The line is curved and its samples straight: between this one and the next along, how far off
  // the middle a point is, and how far along, go over from the one's to the other's, so an edge
  // runs round a bend in one sweep and kerb blocks are all of a length.
  float on = cs * dd.x + sn * dd.y;
  float al = float(i) * u_line.y + on;
  {
    float way = on < 0.0 ? -1.0 : 1.0;
    vec4 N = sampleOf((i + int(way) + n) % n, 0);
    vec2 nd = wp - N.xy;
    float ns = sin(N.z), nc = cos(N.z);
    float to = nc * nd.x + ns * nd.y;
    if (N.w < ${f(OFF - 1)} && on * to < 0.0) {
      float t = on / (on - to);
      al = (float(i) + way * t) * u_line.y;
      ac = mix(ac, -ns * nd.x + nc * nd.y, t);
    }
  }
  float side = ac >= 0.0 ? 1.0 : -1.0;
  float d = abs(ac);
  float ali = floor(al);
  float hsh = hash2(gc.x, gc.y, u_seed + 11);
  float bend = S.w;
  bool kerbed = bend != 0.0;
  bool outer = kerbed && (bend > 0.0 ? side < 0.0 : side > 0.0);
  float mid = F.g;
  float lit = side * 0.7071 * (sn - cs);
  bool lane = false;
  float off = 0.0;
  float climb = 1.0;
  float wide = 0.0;
#ifdef LANES
  // (between this sample and the next one along, so a lane that narrows does it in one line)
  float part = on / u_line.y;
  int ij = (i + (on < 0.0 ? -1 : 1) + n) % n;
  vec4 La = sampleOf(i, 1), Lb = sampleOf(ij, 1);
  vec2 ln = side < 0.0 ? La.xy : La.zw;
  vec2 lb = side < 0.0 ? Lb.xy : Lb.zw;
  if (ln.x > 0.0 && lb.x > 0.0) ln = mix(ln, lb, clamp(abs(part), 0.0, 1.0));
  if (ln.x > 0.0 && d >= half_ - 1.0 && d <= ln.y) {
    // an on-ramp beside raised road, and the shoulder between: the road's own surface from its
    // middle out to the line along its edge, with arrows up the lane the way it runs
    lane = true;
    wide = ln.x;
    off = abs(d - (half_ + ${f(SHOULDER)} + wide * 0.5));
    climb = sampleOf(i, 2).r;
    float kk = (d - (half_ - 1.0)) / (ln.y - (half_ - 1.0));
    d = half_ * 0.12 + kk * (half_ * 0.88 - 2.2);
  }
#endif
  // a way forks out of the road here: no kerb or verge across its mouth
  if (g_way > 0.5 && d > half_) return;
  vec3 col;
  float m = 1.0;
#ifdef BRIGHT
  // The bright look: one plain surface, broad whole lines, bold kerbs through every bend and a
  // tidy verge with a clean edge.
  if (d <= half_) {
    vec4 K = sampleOf(i, 2);
#ifdef DIRT_ROAD
    // packed earth, always a good deal darker than the country it runs through (a brown road
    // on brown ground is told by its tone), with a chalk line down each edge
    col = sunny((u_cD * 0.75 + u_cG * 0.25) * 0.84);
    float roadL = dot(col, vec3(0.3, 0.55, 0.15));
    float groundL = dot(sunny(u_cG), vec3(0.3, 0.55, 0.15));
    if (roadL > groundL * 0.6) col *= groundL * 0.6 / roadL;
    if (abs(d - half_ * 0.44) < 5.0) col *= 1.08;
    if (d > half_ - 6.2 && d < half_ - 2.8 && !(g_way > 0.5 && mod(al, 14.0) < 7.0)) col = vec3(250.0, 240.0, 214.0);
    else if (d > half_ - 2.8) col *= 0.88;
#else
#if TERRAIN == 5
    // (in a town the ground is paving as grey as a road: the road is dark asphalt with yellow
    // lines down its edges)
    col = vec3(84.0, 88.0, 104.0);
    if (d > half_ - 6.0 && d < half_ - 2.6 && !(g_way > 0.5 && mod(al, 14.0) < 7.0)) col = vec3(250.0, 204.0, 48.0);
#else
    col = vec3(116.0, 121.0, 138.0);
    // rubber laid where cars drive, darkest through the bends, and the odd fresh patch
    col *= 1.0 - (kerbed ? 0.15 : 0.07) * smoothstep(9.0, 2.0, abs(d - half_ * 0.44));
    col *= 0.975 + 0.05 * F.r;
    // (the line along the edge is broken where a way leaves)
    if (d > half_ - 5.6 && d < half_ - 2.6 && !(g_way > 0.5 && mod(al, 14.0) < 7.0)) col = vec3(250.0, 248.0, 238.0);
#endif
    else if (d < 1.5 && mod(al, 30.0) < 15.0 && !lane && K.g == 0.0) col = vec3(250.0, 248.0, 238.0);
#endif
    // three chevrons before a sharp bend, pointing the way it turns (bendArrows)
    if (K.g != 0.0 && !lane) {
      float q = abs(K.b + on);
      float v = ac * K.g + q * 0.6 - 5.0;
      if (q < ${f(ARROW)} && abs(v - 12.0 * clamp(floor(v / 12.0 + 0.5), -1.0, 1.0)) < 2.6) col = vec3(250.0, 248.0, 238.0);
    }
    float all = u_line.x * u_line.y;
    vec4 G = gridOver(al > all * 0.5 ? al - all : al, ac, half_);
    col = mix(col, G.rgb, G.a);
  } else if (kerbed && d <= half_ + 9.0) {
    // chunky kerb blocks that stand up off the road: a lit lip, a seam between blocks, a darker
    // outer face, and a short shadow thrown on the verge beyond
    float q = d - half_;
    if (q > 7.0) col = sunny(u_cD) * (q > 8.2 ? 0.72 : 0.56);
    else {
      col = mod(floor(al / 9.0), 2.0) < 0.5 ? vec3(232.0, 60.0, 52.0) : vec3(250.0, 248.0, 240.0);
      if (q < 1.5) col = min(vec3(255.0), col * 1.12 + 10.0);
      else if (q > 4.8) col *= lit < 0.0 ? 0.55 : 0.74;
      if (mod(al, 9.0) < 1.2) col *= 0.62;
    }
  } else {
    float from = kerbed ? half_ + 9.0 : half_;
    float e = d - from;
    if (e >= 6.0 + mid * 5.0) return;
#if TERRAIN == 3
    col = vec3(240.0, 244.0, 250.0);
#elif TERRAIN == 5
    // a pale kerbstone all the way round, then the pavement
    col = e < 4.0 ? vec3(236.0, 234.0, 226.0) : sunny(u_cG * 1.3);
    if (e < 4.0 && mod(al, 12.0) < 0.8) col *= 0.84;
#else
    col = sunny(u_cD);
#endif
    if (lit < -0.15 && e < 3.0) col *= 0.78;
  }
  if (lane && climb < 1.0 && off < 9.0 && mod(al + off, 30.0) < 2.6 && wide >= 30.0) {
    // (whole arrows only: none whose tip would be past the end of the lane)
    int tip = (int(floor((al + off) / 30.0) * 30.0 / u_line.y + 0.5) % n + n) % n;
    vec4 Lt = sampleOf(tip, 1);
    if (sampleOf(tip, 2).r < 1.0 && (side < 0.0 ? Lt.x : Lt.z) >= 30.0) col = vec3(250.0, 248.0, 238.0);
  }
  c = col;
  g_road = 1.0;
  return;
#endif
#ifdef DIRT_ROAD
  if (true) {
    float ext = half_ + (mid - 0.5) * 9.0;
    if (d > ext + 4.0) return;
    if (d > ext) {
      // the bank beside a sunken road
      if (hsh > 0.85) return;
      c *= lit < -0.15 ? 0.62 : lit > 0.15 ? 1.16 : 0.85;
      return;
    }
    col = (u_cD * 0.75 + u_cG * 0.25) * 0.84;
    m = 0.95 + hash2(int(floor(al / 150.0)), 0, u_seed + 12) * 0.1;
    float lw = abs(d - half_ * 0.44);
    if (lw < 5.5) {
      // the two wheel ruts: polished pale, streaked along the road
      m *= 1.17;
      if (hash2(int(floor(d * 2.0 + 0.5)), int(floor(al / 11.0)), u_seed + 13) < 0.3) m *= 0.9;
    } else if (d < 4.0) {
      if (hsh < 0.12) m *= 1.25;
#if TERRAIN == 0
      else if (hsh > 0.82) col = u_cG;
#endif
    } else if (hsh < 0.07) m *= 0.78;
    else if (hsh > 0.95) m *= 1.2;
    if (kerbed && mod(al, 5.0) < 0.6) m *= 0.9;
    if (d > ext - 6.0) m *= lit > 0.15 ? 0.64 : lit < -0.15 ? 1.2 : hsh < 0.22 ? 0.8 : 1.08;
  }
#else
  if (d <= half_) {
    // tarmac takes a little of the country's colour, so every venue's road is its own grey
    col = vec3(74.0, 74.0, 82.0) * 0.88 + u_cG * 0.072;
    float sec = floor(al / 150.0);
    m = 0.95 + hash2(int(sec), 1, u_seed + 12) * 0.1;
    if (hash2(int(sec), 2, u_seed + 12) < 0.3 && side > 0.0) m *= 0.94;
    if (mod(al, 150.0) < 0.5) m *= 0.84;
    // the middle, where nothing drives, is paler; the two lanes are dark with rubber
    if (d < half_ * 0.2) m *= 1.05;
    float lw = abs(d - half_ * 0.46);
    if (lw < 6.0 && hash2(int(floor(d * side * 2.0 + 0.5)), int(floor(al / 9.0)), u_seed + 13) < 0.72)
      m *= kerbed ? 0.88 : 0.94;
    if (lw < 1.3 && hash2(int(floor(al / 46.0)), int(side), u_seed + 17) < 0.55) m *= 0.88;
    if (d > half_ - 9.0) m *= 0.94;
#if TERRAIN == 5
    // a pavement stands above the road and shades its edge on the side towards the light
    if (lit > 0.15 && d > half_ - 3.0) m *= 0.68;
#endif
    // the country creeps onto the edge of the road: dust, sand, snow
    float creep = d - (half_ - 10.0 - mid * 6.0);
    if (creep > 0.0 && !kerbed && !lane) {
      float cm = ${P.terrain === 'snow' ? '0.2' : P.terrain === 'paved' ? '0.03' : '0.07'};
      float pr = pow(creep / (10.0 + mid * 6.0), 2.0) * cm;
      if (hsh < pr) {
#if TERRAIN == 3
        col = vec3(236.0, 241.0, 248.0);
        m = 1.0;
#elif TERRAIN == 5
        col = u_cG * 1.3;
        m = 0.9 + hsh * 0.4;
#else
        col = u_cD;
        m = 0.9 + hsh * 0.4;
#endif
      }
    }
    // the painted lines: one down each edge, dashes down the middle, whole but for a rare scuff
    bool worn = hash2(int(floor(al / 4.0)), d < 3.0 ? 0 : int(side), u_seed + 14) < 0.015;
    if (d > half_ - 4.4 && d < half_ - 2.4 && !worn && !(g_way > 0.5 && mod(al, 14.0) < 7.0)) {
#if TERRAIN == 5
      col = col * 0.2 + vec3(214.0, 178.0, 40.0) * 0.8;
#else
      col = col * 0.2 + vec3(236.0, 232.0, 214.0) * 0.8;
#endif
      m = 1.0;
    } else if (d < 1.1 && mod(al, 30.0) < 14.0 && !worn && !lane) {
      col = col * 0.2 + vec3(230.0, 224.0, 200.0) * 0.8;
      m = 1.0;
    }
  }
#endif
#ifndef DIRT_ROAD
  else if (side > 0.0 && (float(i) >= u_line.z || float(i) < u_line.w) && d <= half_ + 26.0) {
    // the pit apron: poured concrete in bays, a white line against the road, hazard stripes
    // along its far edge, and its own shadow where it faces away from the light
    float q = d - half_;
    if (q > 22.0) {
      col = mod(floor((al + q) / 4.0), 2.0) < 0.5 ? vec3(28.0, 28.0, 32.0) : vec3(232.0, 182.0, 30.0);
      if (q > 25.0 && lit < 0.0) m = 0.6;
    } else if (q < 1.6) col = vec3(228.0, 226.0, 214.0);
    else {
      col = vec3(138.0, 136.0, 132.0);
      m = 0.94 + hash2(int(floor(al / 22.0)), 3, u_seed + 18) * 0.12;
      if (mod(al, 22.0) < 0.6) m *= 0.7;
      else if (hsh < 0.03) m *= 0.88;
    }
  }
#if TERRAIN == 5
  else {
    // a kerbstone, then a pavement of small slabs, all the way round
    float q = d - half_;
    if (q > 15.0) return;
    if (kerbed && q <= 5.0) {
      col = kerbOf(al, q);
      if (q > 4.0) m = 0.7;
    } else if (q <= 3.0) {
      col = vec3(178.0, 176.0, 170.0);
      m = mod(al, 8.0) < 0.6 ? 0.72 : q < 1.0 ? 1.08 : 1.0;
    } else {
      col = u_cG * 1.3;
      m = 0.95 + hash2(int(floor(al / 12.0)), int(floor((q - 3.0) / 6.0) * side), u_seed + 15) * 0.1;
      if (mod(al, 12.0) < 0.6 || mod(q - 3.0, 6.0) < 0.6) m *= 0.78;
      if (q > 14.0) m *= 0.7;
    }
  }
#else
  else if (kerbed && d <= half_ + 5.5) {
    // kerb blocks, a lit lip against the road and a shadow on the far side
    col = kerbOf(al, d - half_);
    m = 0.96 + hash2(int(floor(al / 7.0)), int(side), u_seed + 16) * 0.08;
    if (d > half_ + 4.2) m *= lit < 0.0 ? 0.55 : 0.85;
    else if (d < half_ + 1.2) m *= lit < 0.0 ? 1.12 : 0.8;
  } else {
    // the verge: bare ground beside the road, widening into a run-off outside a bend
    float from = kerbed ? half_ + 5.5 : half_;
    float vw = 5.0 + mid * 13.0 + (outer ? min(1.0, abs(bend)) * 16.0 : 0.0);
    float q = (d - from) / vw;
    if (q >= 1.0) return;
    // solid by the road, thinning out into the country
    if (q > 0.5 && hsh < (q - 0.5) * 2.0) return;
#if TERRAIN == 3
    col = vec3(236.0, 241.0, 248.0);
    if (q > 0.6) col = vec3(190.0, 206.0, 228.0);
#else
    col = u_cD;
    m = 0.9 + F.a * 0.2;
    if (outer) {
      // the run-off is raked gravel: lighter, stony
      m *= 1.12;
      if (hsh < 0.18) m *= 0.8;
      else if (hsh > 0.85) m *= 1.18;
    } else if (hsh < 0.06) m *= 0.8;
    else if (hsh > 0.95) m *= 1.18;
#endif
    // the road stands a little above the ground: it throws a shadow on the verge on the side
    // away from the light, and shows a lit lip on the side towards it
    float e = d - from;
    if (lit < -0.15 && e < 4.5) m *= 0.56;
    else if (lit > 0.15 && e < 1.6) m *= 1.2;
    else if (e < 1.2) m *= 0.74;
  }
#endif
#endif
  if (lane && climb < 1.0 && off < 9.0 && mod(al + off, 30.0) < 2.6 && wide >= 30.0) {
    c = vec3(232.0, 226.0, 220.0);
    return;
  }
  c = col * m;
}
#endif
uniform sampler2D u_wm;      // the water (water.ts): its colour, and how far in from the shore
uniform vec2 u_wmSize;
uniform vec2 u_wt;           // the water's clock (s), and whether there is any water at all
// Whether this cell is water (nothing grows, lies or is ground into it).
float g_water = 0.0;
// Water laid over the ground in c: see-through where it laps the shore and plain further out, in
// flat tones that step, like the rest of the country. All that moves is here: the line of foam
// that runs up the shore and back, the rings that leave it, the wavelets that drift across open
// water and wink out, the slow swell under them, a glint here and there. The same foam gathers
// round whatever stands in the water, since the map counts its foot as shore.
float vnoise(vec2 p, int seed);
void waterOver(inout vec3 c, vec2 wp, ivec2 gc) {
  if (u_wt.y < 0.5) return;
  vec4 W = texture(u_wm, (wp / ${f(WATER_Q)} + 0.5) / u_wmSize);
  float d = W.a * 127.5 - ${f(WATER_OUT)};
  if (d < -5.0) return;
  vec4 F = fieldsAt(wp);
  float t = u_wt.x;
  // (a shore is never a line drawn with compasses)
  d += (F.a - 0.5) * 3.0;
  // the waterline runs up the shore and back, each stretch of it in its own time
  float lap = sin(t * 1.3 + F.g * 19.0);
  float dl = d + lap * 1.1;
  if (dl <= 0.0) {
    // wet sand where the last wave reached
    if (d > -1.3) c *= 0.84;
    return;
  }
  g_water = 1.0;
  vec3 w = W.rgb * 255.0;
#ifdef BRIGHT
  float wl = dot(w, vec3(0.3, 0.55, 0.15));
  w = clamp((wl + (w - wl) * 1.12) * 1.08 + 6.0, 0.0, 255.0);
#endif
  // the slow swell: broad patches a tone lighter that slide by
  float sw = sin(F.r * 15.0 + wp.x * 0.016 - wp.y * 0.011 + t * 0.45);
  if (sw > 0.5) w *= 1.045;
  else if (sw < -0.72) w *= 0.965;
#ifdef BRIGHT
  // the surface: two sheets of swell crossing each other, lit by the sun where they lean to it
  vec2 q1 = wp / 11.0 + vec2(t * 0.42, t * 0.16);
  vec2 q2 = wp / 6.5 - vec2(t * 0.2, t * 0.47) + 7.7;
  float e = 0.12;
  float s0 = vnoise(q1, u_seed + 77) + 0.55 * vnoise(q2, u_seed + 78);
  float sx = vnoise(q1 + vec2(e, 0.0), u_seed + 77) + 0.55 * vnoise(q2 + vec2(e * 1.7, 0.0), u_seed + 78);
  float sy = vnoise(q1 + vec2(0.0, e), u_seed + 77) + 0.55 * vnoise(q2 + vec2(0.0, e * 1.7), u_seed + 78);
  vec2 lean = vec2(s0 - sx, s0 - sy) / e;
  float to = dot(lean, vec2(-0.72, -0.69));
  // in a few flat tones, as the ground is
  float k = clamp(floor(to * 2.6 + 0.5) / 2.6, -0.8, 0.9);
  w *= 1.0 + k * (k > 0.0 ? 0.2 : 0.13);
  // the sun itself, in small hard glints on the steepest crests
  if (to > 1.12 + 0.5 * hash2(gc.x, gc.y, u_seed + 79)) w = vec3(255.0);
  // thin water over a pale bed: the net of light the surface throws down on it
  float net = abs(vnoise(wp / 5.0 + vec2(t * 0.35, -t * 0.2), u_seed + 80) - vnoise(wp / 5.6 - vec2(t * 0.25, t * 0.3) + 3.3, u_seed + 81));
  if (dl < 26.0 && net < 0.055) w += vec3(46.0, 52.0, 40.0) * (1.0 - dl / 26.0);
  // and it is paler and greener towards the shore
  w = mix(w * vec3(1.08, 1.12, 1.05) + vec3(10.0, 22.0, 12.0), w, smoothstep(2.0, 24.0, dl));
#else
  // wavelets: short light dashes in rows, drifting with the breeze, each there a while and gone;
  // and dark ones under them going the other way
  vec2 q = vec2(wp.x + t * 5.0 + sin(wp.y * 0.19 + t * 0.8) * 2.2, wp.y + sin(wp.x * 0.07 + t * 0.6) * 1.2);
  float ry = floor(q.y / 3.0);
  float ox = q.x + ry * 7.3;
  float rx = floor(ox / 11.0);
  float hh = hash2(int(rx), int(ry), u_seed + 77);
  if (hh > 0.62 && q.y - ry * 3.0 < 0.85 && ox - rx * 11.0 < 2.5 + hh * 5.0 && fract(hh * 13.0 + t * 0.3) < 0.62)
    w *= 1.2;
  else {
    float oy = wp.y + sin(wp.x * 0.11 - t * 0.7) * 1.6;
    float sy = floor(oy / 4.0);
    float px = wp.x - t * 3.0 + sy * 5.1;
    float sx = floor(px / 13.0);
    float h2 = hash2(int(sx), int(sy), u_seed + 78);
    if (h2 > 0.7 && oy - sy * 4.0 < 0.85 && px - sx * 13.0 < 3.0 + h2 * 6.0 && fract(h2 * 9.0 - t * 0.22) < 0.6)
      w *= 0.88;
  }
  // a glint of the sun, a cell of it, here and there for a moment
  float gh = hash2(gc.x >> 1, gc.y >> 1, u_seed + 79);
  if (gh > 0.9985 && fract(gh * 311.0 + t * 0.9) < 0.3) w = vec3(250.0, 253.0, 255.0);
#endif
  // see-through where it is thin: the bed shows in the first few px, less in the next few
  float thin = dl < 3.0 ? 0.5 : dl < 8.0 ? 0.74 : dl < 15.0 ? 0.88 : 0.95;
  c = mix(c, w * (dl < 8.0 ? 1.06 : 1.0), thin);
  // the foam: a line where the water meets the shore, and now and then a ring leaving it that
  // thins out and is gone a few px on
  vec3 foam = vec3(247.0, 252.0, 255.0);
  float lace = vnoise(wp / 2.4 + vec2(t * 0.3, 0.0), u_seed + 82);
  if (dl < 1.4 || (dl < 5.0 && lace > 0.42 + dl * 0.1)) c = mix(c, foam, dl < 1.4 ? 1.0 : 0.8);
  else {
    float ph = fract(t * 0.21 + F.g * 5.0);
    float rd = dl - (2.5 + ph * 8.0);
    if (rd > 0.0 && rd < 1.05 && ph < 0.8 && F.b + ph * 0.3 < 0.86) c = mix(c, foam, 0.8 * (1.0 - ph));
  }
}
uniform sampler2D u_pm;      // the pools with a look of their own (water.ts poolTint): which look, how far in
uniform vec3 u_pmSize;       // its size, and whether there are any
// How much of this cell gives its own light (lava: night and shade do not dim it), and the colour.
float g_glow = 0.0;
vec3 g_glowc = vec3(0.0);
// Smooth noise, 0 to 1, a cell to the unit.
float vnoise(vec2 p, int seed) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  int x = int(i.x);
  int y = int(i.y);
  return mix(mix(hash2(x, y, seed), hash2(x + 1, y, seed), f.x), mix(hash2(x, y + 1, seed), hash2(x + 1, y + 1, seed), f.x), f.y);
}
// A pool that is not water but moves all the same, laid over the ground in c in flat tones.
// Lava: sheets of crust sliding over the glow, yellow where they part, bubbles that swell and
// burst, a white-hot line against the scorched rock round it. Ice: a clean pale sheet with a rim
// of frost, a few still cracks, bars of sheen that slide across it and a sparkle now and then.
void poolOver(inout vec3 c, vec2 wp, ivec2 gc) {
  if (u_pmSize.z < 0.5) return;
  vec4 W = texture(u_pm, (wp / ${f(WATER_Q)} + 0.5) / u_pmSize.xy);
  float d = W.a * 127.5 - ${f(WATER_OUT)};
  if (d < -9.0) return;
  vec4 F = fieldsAt(wp);
  float t = u_wt.x;
  d += (F.a - 0.5) * 4.0;
  if (W.r >= W.g) {
    if (d <= 0.0) {
      // the rock round it is scorched black, and lit by it
      float k = 1.0 + d / 8.0;
      if (k <= 0.0) return;
      c = mix(c, vec3(52.0, 34.0, 36.0), k > 0.6 ? 0.78 : k > 0.3 ? 0.5 : 0.24);
      float beat = 0.8 + 0.2 * sin(t * 2.4 + F.g * 17.0);
      c += vec3(120.0, 44.0, 4.0) * k * k * beat;
      g_glow = k * k * 0.7;
      g_glowc = c / 255.0;
      return;
    }
    g_water = 1.0;
    // two sheets of noise sliding past each other: where they agree the crust has parted
    vec2 fl = vec2(t * 2.2, t * 1.3);
    float n1 = vnoise((wp + fl) / 13.0, u_seed + 88);
    float n2 = vnoise((wp - fl * 0.8) / 17.0 + 9.3, u_seed + 89);
    float v = abs(n1 - n2) + 0.02 * sin(t * 1.7 + F.r * 21.0);
    vec3 l = v < 0.035 ? vec3(255.0, 238.0, 132.0)
      : v < 0.1 ? vec3(255.0, 160.0, 34.0)
      : v < 0.27 ? vec3(244.0, 98.0, 18.0)
      : v < 0.4 ? vec3(176.0, 52.0, 22.0) : vec3(96.0, 36.0, 32.0);
    // bubbles: one to a patch, each on its own clock, swelling until it bursts in a bright ring
    vec2 bq = floor(wp / 20.0);
    float bh = hash2(int(bq.x), int(bq.y), u_seed + 91);
    if (bh > 0.7) {
      vec2 bo = (bq + 0.25 + 0.5 * vec2(hash2(int(bq.x), int(bq.y), u_seed + 92), hash2(int(bq.x), int(bq.y), u_seed + 93))) * 20.0;
      float ph = fract(t * (0.22 + bh * 0.3) + bh * 7.0);
      float bd = distance(wp, bo);
      if (ph < 0.78) {
        float br = 0.8 + ph * 3.4;
        if (bd < br) l = bd > br - 1.1 ? vec3(255.0, 240.0, 150.0) : vec3(255.0, 176.0, 44.0);
      } else {
        float rr = 4.0 + (ph - 0.78) * 18.0;
        if (abs(bd - rr) < 0.8) l = vec3(255.0, 248.0, 196.0);
      }
    }
    // a cooled shelf along the shore, and the white-hot line where it meets the rock
    if (d < 1.5) l = vec3(255.0, 232.0, 120.0);
    else if (d < 3.6 && F.b < 0.75) l = vec3(110.0, 38.0, 30.0);
    c = l;
    g_glow = 1.0;
    g_glowc = l / 255.0;
    return;
  }
  if (d <= 0.0) {
    // frost creeps a little way onto the ground
    if (d > -1.6) c = mix(c, vec3(244.0, 250.0, 255.0), 0.55);
    return;
  }
  g_water = 1.0;
  vec3 ic = F.r > 0.55 ? vec3(198.0, 234.0, 250.0) : vec3(178.0, 222.0, 246.0);
  // a few cracks, still
  if (d > 5.0 && abs(vnoise(wp / 21.0, u_seed + 96) - vnoise(wp / 29.0 + 4.1, u_seed + 97)) < 0.012) ic = vec3(128.0, 184.0, 224.0);
  // the sheen: slanted bars of light that slide slowly over the sheet
  float sb = fract((wp.x * 0.7 + wp.y) / 76.0 - t * 0.11 + F.g * 0.2);
  if (sb < 0.06 || (sb > 0.1 && sb < 0.125)) ic = mix(ic, vec3(255.0), 0.62);
  float gh = hash2(gc.x >> 1, gc.y >> 1, u_seed + 95);
  if (gh > 0.9975 && fract(gh * 311.0 + t * 1.3) < 0.35) ic = vec3(255.0);
  // a rim of frost, and the edge of the sheet under it
  if (d < 2.2) ic = vec3(247.0, 251.0, 255.0);
  else if (d < 3.4) ic = vec3(146.0, 198.0, 232.0);
  c = mix(c, ic, 0.93);
}
// ---- small things that stand up off the ground, seen the way the eye looks at them

uniform vec2 u_up;   // how far towards the eye the ground lies under a thing, per px of its height
// (under the 3D camera that is another way at every place: towards the spot the eye stands over)
vec2 upAt(vec2 wp) {
  return u_spot.w > 0.5 ? worldWay((u_spot.xy - toView(wp)) * u_spot.z) * length(u_up) : u_up;
}
// 1 where the side of something is seen, not its top
float g_side = 0.0;
uniform float u_rich;   // 0 on a phone that is falling behind: kerbs lie flat, grass is mown plain
#if defined(BRIGHT) && defined(ROAD)
const float KERB = 2.6;
// A kerb is a row of blocks: the eye's ray through ground point wp is walked down past them, and
// wp moved to where it meets one.
void kerbs(inout vec2 wp) {
  if (u_rich < 0.5) return;
  uint near = texelFetch(u_pn, ivec2(wp / ${f(NEAR_Q)}), 0).r;
  if (near == 65535u) return;
  vec4 S = sampleOf(int(near), 0);
  if (S.w >= ${f(OFF - 1)}) return;
#if TERRAIN == 5
  float wide = S.w != 0.0 ? 7.0 : 4.0;
#else
  if (S.w == 0.0) return;
  float wide = 7.0;
#endif
#ifdef DIRT_ROAD
  if (S.w == 0.0) return;
#endif
  vec2 nn = vec2(-sin(S.z), cos(S.z));
  float ac = dot(wp - S.xy, nn);
  {
    // (round a bend the edge goes over from this sample's to the next one's, as the painter has it)
    float on = dot(wp - S.xy, vec2(nn.y, -nn.x));
    int n = int(u_line.x + 0.5);
    vec4 N = sampleOf((int(near) + (on < 0.0 ? -1 : 1) + n) % n, 0);
    float to = dot(wp - N.xy, vec2(cos(N.z), sin(N.z)));
    if (N.w < ${f(OFF - 1)} && on * to < 0.0) ac = mix(ac, dot(wp - N.xy, vec2(-sin(N.z), cos(N.z))), on / (on - to));
  }
  vec2 up = upAt(wp);
  float k = dot(up, nn);
  float half_ = u_road * 0.5;
  if (abs(abs(ac) - half_ - wide * 0.5) > wide * 0.5 + KERB * 1.2) return;
#ifdef LANES
  vec4 Ln = sampleOf(int(near), 1);
  if ((ac < 0.0 ? Ln.x : Ln.z) > 0.0) return;
#endif
  for (int i = 0; i <= 6; i++) {
    float z = KERB * (1.0 - float(i) / 7.0);
    float d = abs(ac + k * z) - half_;
    if (d > 0.0 && d < wide) {
      wp += up * z;
      g_side = i == 0 ? 0.0 : 1.0;
      return;
    }
  }
}
#endif
#if defined(BRIGHT) && TERRAIN == 0
// Grass is blades, each a thin block of its own height: the ray is walked down through them. Mown
// short beside the road, with long clumps out in the country that lean in the wind. The
// colour's share: paler at a tip, darker down between.
vec3 turf(vec3 c, vec2 wp, float time) {
  vec4 F = fieldsAt(wp);
  float wild = smoothstep(0.56, 0.7, F.a) * smoothstep(0.4, 0.5, F.g);
  float most = mix(1.1, 3.6, wild);
  vec2 up = upAt(wp);
  float sway = sin(time * 1.7 + wp.x * 0.045 + wp.y * 0.03 + F.r * 6.0) * 0.32 * wild;
  // flowers in drifts, a patch of one colour here and none over there: five petals round an eye,
  // on a stalk a little over the grass, with their own dark spot down on it
  if (F.g > 0.58) {
    const float FC = 5.0;
    float dense = smoothstep(0.58, 0.8, F.g) * 0.42 * smoothstep(0.3, 0.55, F.a);
    for (int s = 0; s < 2; s++) {
      vec2 q = s == 0 ? wp + up * (2.2 + wild) : wp - vec2(0.7, 0.5);
      if (s == 0) q.x += sway * 3.0;
      vec2 fc = floor(q / FC);
      float h = hash2(int(fc.x), int(fc.y), u_seed + 61);
      if (h > dense) continue;
      float h2 = hash2(int(fc.x), int(fc.y), u_seed + 62);
      vec2 d = q - (fc + 0.3 + 0.4 * vec2(h2, fract(h2 * 7.31))) * FC;
      d.y *= 1.2;
      float r = length(d);
      float big = 0.95 + 0.4 * fract(h2 * 31.7);
      if (s == 1) {
        if (r < big * 0.8) c *= 0.72;
        break;
      }
      float petal = big * (0.72 + 0.28 * abs(cos(atan(d.y, d.x) * 2.5 + h2 * 6.0)));
      if (r > petal) continue;
      int kind = int(mod(floor(F.r * 11.0) + (h2 > 0.88 ? 1.0 : 0.0), 4.0));
      vec3 pet = kind == 1 ? vec3(255.0, 206.0, 40.0) : kind == 2 ? vec3(250.0, 98.0, 140.0) : kind == 3 ? vec3(190.0, 130.0, 246.0) : vec3(250.0, 248.0, 240.0);
      if (r < big * 0.36) return kind == 1 ? vec3(196.0, 104.0, 30.0) : vec3(252.0, 196.0, 40.0);
      return pet * (1.0 - 0.14 * smoothstep(-0.5, 1.0, dot(d, vec2(0.6, 0.7))));
    }
  }
  if (u_rich < 0.5) return c * mix(0.98, 0.94, wild);
  int steps = wild > 0.0 ? 6 : 2;
  for (int i = 0; i < steps; i++) {
    float k = 1.0 - (float(i) + 0.5) / float(steps);
    float z = most * k;
    vec2 q = wp + up * z;
    q.x += sway * z;
    vec2 g = floor(q * vec2(1.9, 1.5));
    float h = hash2(int(g.x), int(g.y), u_seed + 31);
    // (blades of long grass grow in tufts: some stand, most are low)
    float high = most * mix(0.35 + 0.65 * h, h * h * 1.1, wild);
    if (high >= z) {
      float tip = smoothstep(0.55, 1.0, z / max(high, 0.01)) * k;
      float tone = mix(0.9, 1.07, k) + (h - 0.5) * 0.07;
      vec3 t = c * mix(tone, mix(0.74, 1.16, k), wild);
      return mix(t, t * vec3(1.14, 1.06, 0.8), tip * wild);
    }
  }
  return c * mix(0.9, 0.72, wild);
}
#endif
vec3 groundPaint(vec2 wp, ivec2 gc) {
  vec2 p = wp - 0.5;
  vec4 F = fieldsAt(p);
  vec3 c = vec3(0.0);
#if defined(ROAD) && defined(BRIGHT)
  // (the road first: where it lies nothing of the country under it is seen, so none is painted)
#ifdef WAYS
  wayOver(c, wp, gc);
#endif
  roadOver(c, wp, gc, F);
  if (g_road > 0.5) return clamp(c / 255.0, 0.0, 1.0);
  g_way = 0.0;
#endif
  c = country(p, gc, F);
#ifdef ROAD
  // the wilds: the further the country is from the road, the more it sinks into the venue's
  // outside colour, so the track stands out lit and the edges of the map fall away dark
  float far = texture(u_pw, (p / ${f(WILD_Q)} + 0.5) / u_pwSize).r;
#ifdef BRIGHT
  c = mix(c, sunny(u_cOut), clamp((far - u_wild.x) / (u_wild.y - u_wild.x), 0.0, 1.0) * 0.25);
#else
  c = mix(c, u_cOut, clamp((far - u_wild.x) / (u_wild.y - u_wild.x), 0.0, 1.0) * 0.42);
#endif
#ifdef GULLY
  uint under = texelFetch(u_pn, ivec2(wp / ${f(NEAR_Q)}), 0).g;
  if (under != 65535u) {
    // under a flyover there is no road on the ground: a trampled gully of dirt
    float gd = distance(wp, sampleOf(int(under), 0).xy) - u_road * 0.5;
    float gh = hash2(gc.x, gc.y, u_seed + 21);
    if (gd <= 17.0 && !(gd > 11.0 && gh < (gd - 11.0) / 6.0))
      c = u_cD * (gd < 6.0 ? 0.62 : 1.0) * (gh < 0.06 ? 0.7 : gh > 0.94 ? 1.2 : 1.0);
  }
#endif
#ifdef WAYS
  wayOver(c, wp, gc);
#endif
#ifndef BRIGHT
  roadOver(c, wp, gc, F);
#endif
#endif
#ifdef BOWL
  // a derby bowl: dark outside the wall, a trodden rim, the floor churned in rings
  vec2 ev = (wp - u_oval.xy) / u_oval.zw;
  float q = length(ev);
  float lean = min(u_oval.z, u_oval.w);
  float boff = (q - 1.0) * lean;
  float bh = hash2(gc.x, gc.y, u_seed + 31);
  if (boff > 6.0) c = u_cOut * (0.86 + F.g * 0.28 + (bh < 0.08 ? 0.12 : 0.0));
#ifdef BRIGHT
  else if (boff > -3.0) c = sunny(u_cD) * (boff > 3.0 ? 0.8 : 0.94);
#else
  else if (boff > -3.0) c = u_cD * (boff > 3.0 ? 0.7 : 1.0) * (bh < 0.1 ? 0.8 : bh > 0.9 ? 1.15 : 1.0);
#endif
  else {
    float ang = atan(ev.y, ev.x);
    float ring = floor(q * lean * 0.5);
    float streak = hash2(int(ring), int(floor(ang * (6.0 + ring * 0.35))), u_seed + 32);
    float band = max(0.0, 1.0 - abs(q - 0.66) / 0.3);
    float bm = 1.0;
#ifdef BRIGHT
    // (the bright look: one broad worn ring, no churn)
    bm -= 0.05 * step(0.5, band);
#else
    if (streak < 0.3) bm -= 0.13 * band;
    else if (streak > 0.86) bm += 0.08 * band;
#endif
    float blit = (-ev.x - ev.y) / (q * 1.4142 + 0.0001);
#ifdef BRIGHT
    if (boff > -(5.0 + 16.0 * max(0.0, blit))) bm *= 0.82;
#else
    if (boff > -(5.0 + 16.0 * max(0.0, blit))) bm *= 0.64;
#endif
    c *= bm;
  }
#endif
  return clamp(c / 255.0, 0.0, 1.0);
}
`;
}
