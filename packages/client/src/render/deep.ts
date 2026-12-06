/**
 * The 3D chase view (CHASE 3D on the TURNING VIEW slider, `?turn=5`): a camera high up behind
 * the car looking well down, as over a table-top racer, so a lot of the road ahead and to the
 * sides is seen and the cars are small. (It was first a camera low behind the car with a horizon
 * and a sky; Joel saw too little of the road in it. The sky is still drawn if `vh` is on screen.)
 *
 * It is the turned picture seen again from behind: the frame is drawn as it always is, turned so
 * the car's own way runs up it (turn.ts) and leaning at the least tilt, into a picture larger than
 * the screen, and the post pass lays that picture out in depth: the bottom row of the screen shows
 * a narrow strip of it close up, and each row further up shows a wider strip from further on, the
 * way the ground under a camera does, the top row some twice as far off as the bottom one; past where the
 * picture ends the ground fades into haze. What stands up is drawn so that it comes out upright and as tall as
 * it is (`stood` in turn.ts). What is put over the picture (words, tags, arrows) is moved to where
 * its point ended up (`deepPoint`).
 */
export const DEEP = {
  /**
   * How much of the screen's own width, in the flat picture, the bottom row shows (close up).
   * With the horizon it says how high the eye is: less is lower and nearer the car.
   */
  near: 0.95,
  /**
   * Where the horizon is, in screen heights from the top: over it is sky. Under 0 it is off the
   * top of the screen: the further, the more the eye looks down and the less the rows close in.
   */
  vh: -1,
  /** How long the camera's lens is, in screen widths: less sees wider and the road closes in faster. */
  z0: 0.75,
  /** How much wider than the screen the flat picture is drawn, for the far rows. */
  wide: 2,
  /** Where the car sits, in screen heights from the top. */
  car: 0.6,
  /** How much taller than it is wide a thing is drawn, laid out in depth (1: as it is). */
  high: 1.15,
  /** How many times further off than the bottom row the flat picture reaches: past it is haze. */
  far: 2.2,
  /**
   * How much smaller than the screen's own scale the flat picture is drawn. The screen shows
   * most of it from further off than it is drawn, so drawn at full scale most of its pixels were
   * never seen: this is the scale at which the car, close up, is still about as sharp.
   */
  fine: 0.65,
};

/** How many times further than the bottom row the row at `v` (screen heights from the top) is. */
export function deepAt(v: number): number {
  return (1 - DEEP.vh) / Math.max(1e-3, v - DEEP.vh);
}

/** Flat-picture px up from its bottom edge per unit of depth past the bottom row. */
export function deepReach(cw: number, ys: number): number {
  return DEEP.z0 * DEEP.near * cw * ys;
}

/**
 * The size of the flat picture (px) for a screen `cw` wide, the ground squashed up it by `ys`:
 * as wide as `DEEP.wide` says and reaching `DEEP.far` times as far off as the bottom row.
 */
export function deepSize(cw: number, _ch: number, ys: number): [number, number] {
  return [cw * DEEP.wide, deepReach(cw, ys) * (DEEP.far - 1)];
}

/**
 * Where a point of the flat picture (`x`, `y` px, the picture `ws` by `hs`) is on the screen
 * (`cw` by `ch`), written into `out` with how many times further off than the bottom row it is
 * (under 1: nearer than the screen shows).
 */
export function deepPoint(
  x: number,
  y: number,
  cw: number,
  ch: number,
  ws: number,
  hs: number,
  ys: number,
  out: number[] = [0, 0, 1],
): number[] {
  const d = Math.max(0.05, 1 + (hs - y) / deepReach(cw, ys));
  out[0] = cw / 2 + (x - ws / 2) / (DEEP.near * d);
  out[1] = (DEEP.vh + (1 - DEEP.vh) / d) * ch;
  out[2] = d;
  return out;
}

/** The same the other way: the point of the flat picture under screen point (`x`, `y`). */
export function deepUnder(
  x: number,
  y: number,
  cw: number,
  ch: number,
  ws: number,
  hs: number,
  ys: number,
  out: number[] = [0, 0, 1],
): number[] {
  const d = deepAt(y / ch);
  out[0] = ws / 2 + (x - cw / 2) * DEEP.near * d;
  out[1] = hs - deepReach(cw, ys) * (d - 1);
  out[2] = d;
  return out;
}

/**
 * How far ahead of the car (world units, up the turned picture) the camera's point is held so
 * the car sits at `DEEP.car` down the screen: the view is `vw` by `vh` world units at the screen's
 * own scale, the ground squashed by `ys`.
 */
export function deepLead(vw: number, vh: number, ys: number): number {
  const hs = deepSize(vw, vh, ys)[1];
  const car = deepReach(vw, ys) * (deepAt(DEEP.car) - 1);
  return (hs / 2 - car) / ys;
}

/**
 * GLSL for the post pass: `deepUnder` and the haze the far rows and the picture's edges fade
 * into. `u_deep` is near, vh, reach in px, and 1 when the view is on; `u_canvas` the screen.
 */
export const DEEP_GLSL = `
uniform vec4 u_deep;
uniform vec2 u_canvas;
uniform vec3 u_haze;
uniform vec3 u_sky;
float skyHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float skyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), f.x),
    mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// the sky over the horizon at p (x across from the middle in screens, y up it, 0 to 1): pale at
// its foot, where the ground fades into it, deeper up, with clouds that go round
// as the view turns, so a turn is seen in the sky too
vec3 deepSky(vec2 p) {
  float ang = p.x * u_sky.y - u_sky.x;
  vec3 sky = mix(u_haze, u_haze * vec3(0.42, 0.62, 0.98), smoothstep(0.0, 1.0, p.y));
  float cl = skyNoise(vec2(ang * 3.2 + u_sky.z, p.y * 5.0)) * 0.65 + skyNoise(vec2(ang * 7.9 - u_sky.z, p.y * 11.0 + 3.0)) * 0.35;
  sky = mix(sky, u_haze * 1.22, smoothstep(0.56, 0.62, cl) * smoothstep(0.12, 0.3, p.y) * 0.85);
  return sky;
}
// the flat picture's px under screen px p (y down), and how hazed it is there
vec3 deepUnder(vec2 p, vec2 pic) {
  float d = (1.0 - u_deep.y) / max(1e-3, p.y / u_canvas.y - u_deep.y);
  vec2 s = vec2(pic.x * 0.5 + (p.x - u_canvas.x * 0.5) * u_deep.x * d, pic.y - u_deep.z * (d - 1.0));
  // (the ground fades into the sky's foot where the flat picture runs out)
  float end = 1.0 + pic.y / u_deep.z;
  float haze = smoothstep(end * 0.86, end * 0.99, d);
  haze = max(haze, smoothstep(0.44, 0.5, abs(s.x / pic.x - 0.5)));
  haze = max(haze, 1.0 - smoothstep(0.0, 0.05 * pic.y, s.y));
  return vec3(s, haze);
}`;
