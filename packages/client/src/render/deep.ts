/**
 * The 3D chase view (CHASE 3D on the TURNING VIEW slider, `?turn=5`): a test of a camera low
 * behind the car, with the road narrowing away into a haze.
 *
 * It is the turned picture seen again from behind: the frame is drawn as it always is, turned so
 * the car's way runs up it (turn.ts) and leaning at the least tilt, into a picture larger than the
 * screen, and the post pass lays that picture out in depth: the bottom row of the screen shows a
 * narrow strip of it close up, and each row further up shows a wider strip from further on, the
 * way the ground under a camera does. Nothing else in the frame knows: every pass draws the flat
 * turned view it always drew. What is put over the picture (words, tags, arrows) is moved to
 * where its point ended up (`deepPoint`).
 */
export const DEEP = {
  /** How much of the screen's own width, in the flat picture, the bottom row shows (close up). */
  near: 0.7,
  /** Where the horizon would be, in screen heights from the top (above the screen: not seen). */
  vh: -0.39,
  /** How far the camera stands back from the bottom row, in bottom-row widths: less is lower. */
  z0: 0.6,
  /** How much wider than the screen the flat picture is drawn, for the far rows. */
  wide: 1.85,
  /** Where the car sits, in screen heights from the top. */
  car: 0.75,
  /** The most the flat picture may be taller than the screen. */
  tall: 1.6,
  /**
   * How much smaller than the screen's own scale the flat picture is drawn. The screen shows
   * most of it from further off than it is drawn, so drawn at full scale most of its pixels were
   * never seen: this is the scale at which the car, close up, is still about as sharp.
   */
  fine: 0.75,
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
 * The size of the flat picture (px) for a screen `cw` by `ch`, the ground squashed up it by `ys`:
 * wide enough for the far rows, tall enough to reach the top row of the screen.
 */
export function deepSize(cw: number, ch: number, ys: number): [number, number] {
  const top = deepReach(cw, ys) * (deepAt(0) - 1);
  return [cw * DEEP.wide, Math.max(ch * 0.5, Math.min(ch * DEEP.tall, top))];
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
// the flat picture's px under screen px p (y down), and how hazed it is there
vec3 deepUnder(vec2 p, vec2 pic) {
  float d = (1.0 - u_deep.y) / max(1e-3, p.y / u_canvas.y - u_deep.y);
  vec2 s = vec2(pic.x * 0.5 + (p.x - u_canvas.x * 0.5) * u_deep.x * d, pic.y - u_deep.z * (d - 1.0));
  float far = (1.0 - u_deep.y) / -u_deep.y;
  float haze = smoothstep(far * 0.55, far * 1.15, d) * 0.9;
  haze = max(haze, smoothstep(0.44, 0.5, abs(s.x / pic.x - 0.5)));
  haze = max(haze, 1.0 - smoothstep(0.0, 0.05 * pic.y, s.y));
  return vec3(s, haze);
}`;
