/**
 * Wind runs up a tall thing as a wave: the foot moves first and the top a beat after it, so a
 * tree in a gale bends like a whip instead of tipping over stiff as a post. (After the wind toy in
 * danielwh2/sprite-stacking: a shear per slice whose phase falls behind with height.)
 */

/** How far behind the foot the top of a swaying thing is, radians of its rocking. */
export const WHIP = 1.7;

/**
 * How far slice `k` of a swaying thing (0 its foot, 1 its top) is pushed off, into `out`. `W` is
 * the thing's sway (see `sway` in stacks.ts): its whole push (x, y), the rocking part of that
 * (x, y), and the rocking a quarter beat on (x, y). The steady lean downwind does not wave.
 */
export function bend(W: readonly number[], k: number, out: [number, number]): [number, number] {
  const o = k * k * 1.8;
  const l = WHIP * k;
  const c = Math.cos(l) - 1;
  const s = Math.sin(l);
  out[0] = o * (W[0]! + c * W[2]! - s * W[4]!);
  out[1] = o * (W[1]! + c * W[3]! - s * W[5]!);
  return out;
}
