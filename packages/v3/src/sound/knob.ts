/** So near to where it is to stand anyway, as a part of that, a knob is left alone. */
const SAME = 0.003;

/** Where each of them was last told to stand. */
const stands = new WeakMap<AudioParam, number>();

/**
 * Turn a knob of something that sounds all the while: from `t` on it glides there, two thirds of the
 * way in `lag` seconds. One that is to stay where it is is not touched: each touch costs the page, and
 * goes on a list that the thread which makes the sound has to go through.
 */
export function turn(knob: AudioParam, to: number, t: number, lag: number): void {
  if (Math.abs(to - (stands.get(knob) ?? NaN)) <= SAME * Math.abs(to)) return;
  stands.set(knob, to);
  knob.setTargetAtTime(to, t, lag);
}

/** Let go of one for a moment: it falls towards `low`, and comes back to where it is to stand. */
export function dips(knob: AudioParam, low: number, to: number, t: number): void {
  stands.set(knob, to);
  knob.setTargetAtTime(low, t, 0.012);
  knob.setTargetAtTime(to, t + 0.017, 0.09);
}
