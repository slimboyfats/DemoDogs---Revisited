/**
 * The road's own rules for the turning view (ROAD on the TURNING VIEW slider, render/turn.ts):
 * which way is up the screen at each point round the track, worked out once from the racing line.
 *
 * The picture does not follow the road. It holds one way, and the rules say when it lets go:
 *
 * - **Hold** while the road ahead still lies within `TURN` of the way held. A kink, a chicane, an
 *   S that comes back and a gentle curve never move the picture: the car steers across it.
 * - **Turn** when the road over the next stretch has truly gone off a new way. The new way is the
 *   one the road settles to after the bend (or, on a curve that never settles, the way it has
 *   some way on), and the picture makes one eased turn to it over the length of the bend. Since
 *   the plan goes by where the car is and not by the clock, a car that stops stops the turn.
 * - **Drift** when the turn is big and the bend is short (a hairpin, a tight corner): the picture
 *   swings round fast, a little past the new way and back, like a car's tail stepping out, and
 *   `drift` says how hard, so the edges of the screen are blurred with the swing (the post pass).
 */

/** How far off the held way the road ahead must lie before the picture turns (rad, about 37°). */
const TURN = 0.65;
/** The stretch of road ahead that is judged: from a little ahead to well ahead (samples of 4 px). */
const NEAR = 8;
const SPAN = 48;
/** The road has settled where its way changes less than `STILL` over `REST` samples. */
const REST = 18;
const STILL = 0.14;
/** The furthest on a bend's end is looked for, and the least a turn is spread over. */
const FAR = 110;
const LEAST = 16;
/** A drift: at least this much of a turn (rad), at least this fast by the road (rad a sample). */
const DRIFT_TURN = 0.95;
const DRIFT_RATE = 0.02;
/** How far past the new way a drift swings, as a share of the turn. */
const PAST = 0.1;

export interface CamPlan {
  /** The way up the screen (a heading, rad) at each sample of the line. */
  way: Float32Array;
  /** How hard the picture is drifting there, 0 to 1: the blur at the screen's edges. */
  drift: Float32Array;
  /** How many turns the lap has, and how many of them are drifts. */
  turns: number;
  drifts: number;
}

function turn(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** The plan for a closed line sampled every 4 px (the game's racing line). */
export function planCamera(x: ArrayLike<number>, y: ArrayLike<number>): CamPlan {
  const N = x.length;
  const way = new Float32Array(N);
  const drift = new Float32Array(N);
  const plan: CamPlan = { way, drift, turns: 0, drifts: 0 };
  if (N < 40) return plan;
  const at = (i: number) => ((i % N) + N) % N;
  // the way of the road, wound on from sample to sample so it never jumps a whole turn
  const u = new Float64Array(N);
  const h = (i: number) => {
    const a = at(i - 5);
    const b = at(i + 5);
    return Math.atan2(y[b]! - y[a]!, x[b]! - x[a]!);
  };
  u[0] = h(0);
  for (let i = 1; i < N; i++) u[i] = u[i - 1]! + turn(h(i - 1), h(i));
  const round = u[N - 1]! + turn(h(N - 1), h(0)) - u[0]!;
  const U = (i: number) => u[at(i)]! + Math.floor(i / N) * round;
  const mean = (from: number, n: number) => {
    let s = 0;
    for (let k = 0; k < n; k++) s += U(from + k);
    return s / n;
  };
  // begun where the road is straightest, so the first way held is a sure one
  let start = 0;
  let least = Infinity;
  for (let i = 0; i < N; i += 2) {
    const bend = Math.abs(U(i + 40) - U(i - 40)) + Math.abs(U(i + 15) - U(i - 15));
    if (bend < least) {
      least = bend;
      start = i;
    }
  }
  const first = mean(start - 12, 24);
  let held = first;
  const W = new Float64Array(N);
  let i = start;
  const end = start + N;
  const put = (j: number, v: number) => {
    if (j < end) W[j - start] = v;
  };
  while (i < end) {
    const ahead = mean(i + NEAR, SPAN);
    if (Math.abs(ahead - held) <= TURN) {
      put(i, held);
      i++;
      continue;
    }
    // the road has gone a new way: find where it settles, and the way it has there
    let j = i + NEAR;
    while (j < i + FAR && Math.abs(U(j + REST) - U(j)) > STILL) j++;
    let next = mean(j, REST);
    // (the lap closes on the way it began with)
    const closing = j + REST >= end;
    if (closing || Math.abs(next - (first + round)) < 0.2) next = first + round;
    const d = next - held;
    const len = Math.max(LEAST, j - i);
    const slide = Math.abs(d) >= DRIFT_TURN && Math.abs(d) / len >= DRIFT_RATE;
    const hard = slide ? Math.min(1, 0.6 + (Math.abs(d) / len - DRIFT_RATE) * 14) : 0;
    plan.turns++;
    if (slide) plan.drifts++;
    // (a drift takes a little longer to come back from past the new way)
    const whole = slide ? len + 10 : len;
    for (let k = 0; k < whole; k++) {
      const t = (k + 1) / (whole + 1);
      const e = t * t * t * (t * (t * 6 - 15) + 10);
      const s = Math.sin(Math.PI * t);
      // (past the new way late in the turn, and back to it by the end)
      const past = slide ? (PAST * t * t * t * t * (1 - t)) / 0.082 : 0;
      put(i + k, held + d * (e + past));
      if (slide && i + k < end) drift[at(i + k)] = hard * Math.min(1, s * 1.5);
    }
    held = next;
    i += whole;
  }
  for (let k = 0; k < N; k++) way[at(start + k)] = W[k]! - Math.floor((start + k) / N) * round;
  return plan;
}
