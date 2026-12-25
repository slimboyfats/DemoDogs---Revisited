import { HEAD, UNDERFOOT } from './shaders';
import { LOWLY, ROUND, type Sky } from './skies';

/**
 * The sky where there is no air: black, with stars, and the earth in it as it is seen from the moon.
 * It is made of blocks as everything is: every star is a small square, and the earth is laid out of
 * them, each with its bit of sea, land or cloud, bright by day and dark by night.
 */

/** The map of the earth: so many points round it and from pole to pole, five degrees each. */
export const GLOBE = { round: 72, high: 36 } as const;

/** Where there is land, from the north down, a row for every five degrees: from how far east to how
 * far east, less than nothing being west. */
const LAND: readonly (readonly number[])[] = [
  [-180, 180],
  [-180, 180],
  [-125, -75, -70, -18, 10, 30, 95, 105],
  [-125, -75, -55, -22, 52, 58, 70, 140],
  [-180, -170, -168, -85, -75, -62, -53, -25, -24, -14, 12, 42, 44, 180],
  [-165, -65, -52, -42, -23, -14, 5, 18, 22, 165, 170, 180],
  [-160, -150, -135, -95, -78, -60, -6, -1, 8, 17, 22, 138, 156, 163],
  [-130, -56, -10, 1, 5, 140, 156, 160],
  [-124, -60, -58, -53, -3, 48, 53, 138, 141, 144],
  [-124, -70, -9, 4, 8, 50, 53, 131, 140, 145],
  [-122, -76, -9, 0, 15, 17, 21, 24, 27, 120, 126, 129, 136, 141],
  [-118, -81, -9, 10, 11, 33, 35, 121, 130, 135],
  [-114, -97, -82, -80, -13, 34, 35, 50, 52, 120],
  [-106, -97, -90, -87, -84, -75, -17, 37, 39, 58, 68, 90, 92, 115, 120, 122],
  [-104, -88, -74, -68, -17, 38, 42, 54, 73, 84, 94, 108, 120, 122],
  [-90, -83, -73, -62, -17, 51, 75, 80, 98, 100, 103, 109, 121, 125],
  [-83, -52, -13, 48, 80, 82, 100, 103, 115, 118, 122, 126],
  [-78, -50, 9, 46, 96, 104, 109, 118, 120, 124],
  [-80, -40, 9, 41, 101, 106, 110, 116, 120, 122, 132, 143],
  [-80, -35, 12, 39, 105, 115, 138, 148],
  [-77, -38, 14, 40, 48, 50, 131, 136, 142, 145],
  [-74, -39, 12, 38, 44, 49, 123, 146],
  [-70, -41, 14, 35, 44, 47, 114, 150],
  [-70, -48, 15, 32, 114, 153],
  [-71, -52, 18, 30, 115, 126, 134, 152],
  [-73, -57, 140, 150, 174, 178],
  [-74, -64, 145, 148, 168, 174],
  [-75, -66, 167, 169],
  [-74, -66],
  [-70, -66],
  [],
  [-68, -60, 45, 140],
  [-102, -60, -15, 170],
  [-180, 180],
  [-180, 180],
  [-180, 180],
];
/** Where that is sand: from the north to the south, from the west to the east. */
const SANDS = [
  [32, 15, -17, 37],
  [32, 15, 35, 58],
  [37, 27, 50, 62],
  [45, 37, 75, 110],
  [40, 27, -118, -103],
  [-20, -30, 118, 142],
  [-18, -30, 13, 24],
] as const;
/** From here on to the poles it is ice; Greenland is as well. */
const ICE = { north: 76, south: -60 } as const;

/** What is where, two bytes a point: sea, land, sand or ice, and how thick the clouds are there. */
export function globe(): Uint8Array {
  const { round, high } = GLOBE;
  const out = new Uint8Array(round * high * 2);
  // the clouds lie in bands along the way the earth turns, and go on at the edges of the map
  const [broad, small] = [around(9, 3, round, 1), around(4, 3, round, 2)];
  for (let j = 0; j < high; j++)
    for (let i = 0; i < round; i++) {
      const [x, y] = [-177.5 + i * 5, 87.5 - j * 5];
      const row = LAND[j]!;
      let is = 0;
      // whatever covers most of the point, so that what is narrow does not go under
      for (let k = 0; k < row.length; k += 2)
        if (row[k]! < x + 1.6 && row[k + 1]! > x - 1.6) is = 1;
      if (is && SANDS.some(([n, s, w, e]) => y < n && y > s && x > w && x < e)) is = 2;
      if (is && (y > ICE.north || y < ICE.south || (y > 60 && x > -56 && x < -24))) is = 3;
      const k = (i + j * round) * 2;
      out[k] = is;
      out[k + 1] = Math.round((broad(i, j) * 0.6 + small(i, j) * 0.4) * 255);
    }
  return out;
}

/** Something soft on a sheet that goes all the way round, `round` points of it: its spots are so long
 * and so high. */
function around(
  long: number,
  high: number,
  round: number,
  z: number,
): (x: number, y: number) => number {
  const n = Math.round(round / long);
  // the row one is in, as far as it can be known for all of it at once
  const row = new Float32Array(n + 1);
  let at = NaN;
  return (x, y) => {
    if (y !== at) {
      at = y;
      const b = Math.floor(y / high);
      const v = smooth(y / high - b);
      for (let a = 0; a <= n; a++) {
        const low = roll(a % n, b, z);
        row[a] = low + (roll(a % n, b + 1, z) - low) * v;
      }
    }
    const a = Math.floor(x / long);
    const low = row[a % n]!;
    return low + (row[(a % n) + 1]! - low) * smooth(x / long - a);
  };
}

function roll(x: number, y: number, z: number): number {
  let n =
    Math.imul(x + 11, 374761393) ^ Math.imul(y + 29, 668265263) ^ Math.imul(z + 3, 2147483629);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Clouds of light stand between the stars. They are painted once, in squares as all is out there, on a
 * sheet that goes all the way round, and up to right overhead: so many of them each way. */
export const MILK = { round: 360, high: 58 } as const;
/** Across which way the band of them lies, how broad it is, and what is nearer to the horizon. */
const BAND = { over: [0.36, -0.62, 0.7], broad: 0.2, low: 0.3 } as const;

/** What of that sheet has which colour. */
export function milk({ milk: is }: Sky): Uint8Array {
  const { round, high } = MILK;
  const out = new Uint8Array(round * high * 4);
  if (!is) return out;
  const [first, second, third] = is.of;
  const soft = (size: number, z: number): ReturnType<typeof around> => around(size, size, round, z);
  const [bends, dusty, hues, motley] = [soft(30, 21), soft(20, 25), soft(36, 27), soft(9, 28)];
  const [broad, middling, small] = [soft(24, 22), soft(12, 23), soft(5, 24)];
  const paints = (i: number, j: number): void => {
    const k = (i + j * round) * 4;
    out[k + 3] = 255;
    const az = ((i + 0.5) / 180) * Math.PI;
    const z = (j + 0.5) / high;
    const flat = Math.sqrt(1 - z * z);
    const off =
      Math.cos(az) * flat * BAND.over[0] + Math.sin(az) * flat * BAND.over[1] + z * BAND.over[2];
    const bent = off + (bends(i, j) - 0.5) * 0.22;
    const band = Math.max(0, 1 - (bent * bent) / (BAND.broad * BAND.broad));
    const low = Math.max(0, 1 - z / BAND.low);
    const thick = broad(i, j) * 0.42 + middling(i, j) * 0.32 + small(i, j) * 0.26;
    let much = (thick - 0.55 + band * 0.4 + low * 0.1) * 2.3;
    if (much <= 0) return;
    // dark dust lies before the middle of the band
    if (band) much *= 1 - Math.max(0, 1 - Math.abs(dusty(i, j) - 0.5) / 0.09) * band * 0.75;
    // in steps, so that they are made of something
    much = Math.min(1, Math.floor(much * 8 + roll(i, j, 26) * 0.9) / 8);
    const hue = smooth((hues(i, j) + (motley(i, j) - 0.5) * 0.3 - 0.38) / 0.24);
    for (let c = 0; c < 3; c++) {
      const other = second[c]! + (third[c]! - second[c]!) * hue;
      const own = other + (first[c]! - other) * band * band * much;
      out[k + c] = Math.round(own * much * is.much * 255);
    }
  };
  for (let j = 0; j < high; j++) for (let i = 0; i < round; i++) paints(i, j);
  return out;
}

const smooth = (t: number): number => {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
};

/** The earth rises over the rim: how far to the left of the way x goes, how high up its middle is and
 * how much it takes up from there to its edge, and how many of its blocks that is. */
const RISES = { aside: 0.2, up: 0.014, big: 0.103, fine: 16 } as const;
const { aside, up } = RISES;
const OUT = [Math.cos(up) * Math.cos(aside), Math.cos(up) * Math.sin(aside), Math.sin(up)] as const;
const RIGHT = [Math.sin(aside), -Math.cos(aside), 0] as const;
const UP = [RIGHT[1] * OUT[2], -RIGHT[0] * OUT[2], RIGHT[0] * OUT[1] - RIGHT[1] * OUT[0]] as const;
const vec3 = (v: readonly number[]): string => `vec3(${v.map((n) => n.toFixed(5)).join()})`;

export const SPACE_FS = `${HEAD}
uniform highp sampler2D u_things;    // the map of the earth
uniform mediump sampler2D u_clouds;    // the clouds of light between the stars
uniform highp vec3 u_sun;
uniform highp float u_time;
uniform highp vec3 u_eye;
in highp vec3 v_way;
out vec4 o_color;
${UNDERFOOT}
${LOWLY}
${ROUND}
// which way the earth is, to the right of it and up from there, and how big it is, as the tangent
// of half of what it takes up
const highp vec3 OUT = ${vec3(OUT)};
const highp vec3 RIGHT = ${vec3(RIGHT)};
const highp vec3 UP = ${vec3(UP)};
const highp float WIDE = ${Math.tan(RISES.big).toFixed(4)};
// so many of its blocks from its middle to its edge
const highp float FINE = ${RISES.fine.toFixed(1)};
highp float roll(highp vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
void main() {
  highp vec3 way = normalize(v_way);
  vec3 foot;
  if (underfoot(u_eye, way, foot)) {
    o_color = vec4(foot, 0.0);
    return;
  }
  highp vec2 sheet = vec2(turned(way.xy) + 1.0, max(way.z, 0.0)) * vec2(${MILK.round.toFixed(1)}, ${MILK.high.toFixed(1)});
  vec3 c = mix(MID, HIGH, smoothstep(0.0, RISE, way.z));
  if (sheet.y < ${MILK.high.toFixed(1)}) {
    // each of its squares is four, one a little brighter than the next
    vec3 milk = texelFetch(u_clouds, ivec2(int(sheet.x) % ${MILK.round}, int(sheet.y)), 0).rgb;
    c += milk * (0.8 + 0.4 * roll(vec3(floor(sheet * 2.0), 5.0))) * (1.0 - smoothstep(${(MILK.high * 0.7).toFixed(1)}, ${MILK.high.toFixed(1)}, sheet.y));
  }

  // the stars lie on the six sides of a box round it all, a try for each square of them
  highp vec3 a = abs(way);
  highp vec2 at;
  highp float side;
  if (a.x > a.y && a.x > a.z) { at = way.yz / a.x; side = way.x > 0.0 ? 1.0 : 2.0; }
  else if (a.y > a.z) { at = way.xz / a.y; side = way.y > 0.0 ? 3.0 : 4.0; }
  else { at = way.xy / a.z; side = way.z > 0.0 ? 5.0 : 6.0; }
  highp float off = dot(way, vec3(${BAND.over.map((v) => v.toFixed(2)).join()}));
  float band = exp(-off * off * 22.0);
  highp vec2 q = at * 46.0;
  highp vec3 cell = vec3(floor(q), side);
  float own = roll(cell);
  if (own > 0.86 - band * 0.3) {
    float bright = roll(cell + 11.0);
    bright *= bright;
    highp vec2 mid = 0.2 + 0.6 * vec2(roll(cell + 23.0), roll(cell + 37.0));
    highp vec2 d = abs(fract(q) - mid);
    float wide = 0.035 + 0.075 * bright;
    if (max(d.x, d.y) < wide)
      c += (0.35 + 0.75 * bright) * mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.86, 0.66), roll(cell + 41.0));
  }
  // the sun: there is nothing for its light to spread in, only the eye is dazzled
  highp float sun = max(dot(way, DISC_AT), 0.0);
  if (sun > 0.7) {
    highp vec2 glow = glows(sun);
    c += DISC * GLOW * (0.25 * glow.x + 0.9 * glow.y);
  }
  if (sun > 0.9) {
    highp vec3 side2 = normalize(cross(DISC_AT, vec3(0.0, 0.0, 1.0)));
    highp vec2 on = floor(vec2(dot(way, side2), dot(way, cross(side2, DISC_AT))) / (sun * BIG) * 7.0);
    on = (on + 0.5) / 7.0;
    if (dot(on, on) < 1.0) c = DISC;
  }

  highp float ahead = dot(way, OUT);
  if (ahead > 0.5) {
    highp vec2 p = vec2(dot(way, RIGHT), dot(way, UP)) / (ahead * WIDE);
    highp float d = length(p);
    // the side of it the sun is on, seen from here
    highp vec2 sunny = vec2(dot(u_sun, RIGHT), dot(u_sun, UP));
    if (d < 1.6) {
      float lit = clamp(0.62 + 0.5 * dot(p / max(d, 0.01), sunny), 0.0, 1.0);
      c += vec3(0.20, 0.48, 1.0) * lit * exp(-max(d - 0.98, 0.0) * 13.0) * 0.75 * step(0.9, d);
    }
    highp vec2 on = p * FINE;
    highp vec2 block = floor(on);
    highp vec2 mid = (block + 0.5) / FINE;
    highp float r2 = dot(mid, mid);
    if (r2 < 1.0) {
      highp float high = sqrt(1.0 - r2);
      highp vec3 n = RIGHT * mid.x + UP * mid.y - OUT * high;
      // its axis leans over, and it turns
      highp vec2 t = vec2(mid.x * 0.94 - mid.y * 0.342, mid.x * 0.342 + mid.y * 0.94);
      highp float north = asin(clamp(t.y, -1.0, 1.0)) / 3.14159265 + 0.5;
      highp float east = atan(t.x, high) / 6.2831853 + 0.56 - u_time * 0.0011;
      ivec2 size = ivec2(${GLOBE.round}, ${GLOBE.high});
      ivec2 k = ivec2(int(floor(fract(east) * float(size.x))), int(floor((1.0 - north) * float(size.y))));
      k.y = clamp(k.y, 0, size.y - 1);
      float is = texelFetch(u_things, k, 0).r * 255.0;
      ivec2 up = ivec2(int(floor(fract(east + u_time * 0.0006) * float(size.x))), k.y);
      float thick = texelFetch(u_things, up, 0).g;
      float own = roll(vec3(block, 3.0));
      vec3 seen = is < 0.5 ? mix(vec3(0.10, 0.36, 0.80), vec3(0.22, 0.56, 0.93), r2)
        : is < 1.5 ? vec3(0.34, 0.62, 0.24) : is < 2.5 ? vec3(0.90, 0.74, 0.42) : vec3(0.93, 0.97, 1.0);
      seen *= 0.92 + 0.13 * own;
      float cloud = step(0.60, thick + (own - 0.5) * 0.12);
      seen = mix(seen, vec3(0.96, 0.98, 1.0), cloud * 0.92);
      float day = smoothstep(-0.12, 0.42, dot(n, u_sun));
      vec3 night = vec3(0.02, 0.035, 0.085);
      if (is > 0.5 && is < 2.5 && cloud < 0.5 && own > 0.72) night = vec3(0.95, 0.72, 0.30) * 0.8;
      seen = mix(night, seen, day);
      // a groove about each block
      highp vec2 f = abs(fract(on) - 0.5);
      float line = smoothstep(0.40, 0.5, max(f.x, f.y));
      c = seen * (1.0 - 0.22 * line);
    }
  }
  o_color = vec4(c, 0.0);
}`;
