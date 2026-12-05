/**
 * The road's own plan for the turning view (render/turn.ts): which way is up the screen at each
 * point round the track, worked out once from the racing line, so the road decides when the
 * picture turns and how fast.
 *
 * A straight holds one way for its whole length, so the picture is dead still down it. Through a
 * bend the picture goes the way the road goes, eased along the road so it starts and ends at no
 * speed, and a little ahead of the car so the road beyond comes into view. Since the plan goes by where the
 * car is and not by the clock, a hairpin, which is short, swings round quickly as the car goes
 * through it, a long sweeper turns slowly all the way round, and a car that stops stops the turn.
 * A kink too slight to count as a bend is part of its straight, and never turns the picture.
 */

/** How far either side of a sample the road's way is compared to tell a straight (samples). */
const SPAN = 12;
/** The most the way may change over that for the road to be straight there (rad). */
const BENT = 0.13;
/** The most a straight's way may differ from its one end to its other (rad). */
const DRIFT = 0.22;
/** A straight shorter than this is part of the bends round it (samples). */
const SHORT = 30;
/** How far either side a turn is eased over, and how far ahead of the car it runs (samples). */
const EASE = 12;
const EARLY = 8;

function turn(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * The way up the screen (a heading, rad) at each sample of a closed line.
 */
export function planCamera(x: ArrayLike<number>, y: ArrayLike<number>): Float32Array {
  const N = x.length;
  const out = new Float32Array(N);
  if (N < 8) return out;
  const at = (i: number) => ((i % N) + N) % N;
  const h = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = at(i - 6);
    const b = at(i + 6);
    h[i] = Math.atan2(y[b]! - y[a]!, x[b]! - x[a]!);
  }
  // where the road is straight: its way hardly changes from a little behind to a little ahead
  const flat = new Uint8Array(N);
  let any = false;
  for (let i = 0; i < N; i++) {
    let far = 0;
    for (let k = 1; k <= SPAN; k += 3)
      far = Math.max(far, Math.abs(turn(h[at(i - k)]!, h[at(i + k)]!)));
    flat[i] = far < BENT ? 1 : 0;
    any ||= flat[i] === 1;
  }
  const runs = (): { from: number; len: number; flat: boolean }[] => {
    // (begun at a change, so no run is split over the line's end)
    let s = 0;
    while (s < N && flat[at(s - 1)] === flat[s]) s++;
    if (s === N) return [{ from: 0, len: N, flat: flat[0] === 1 }];
    const list: { from: number; len: number; flat: boolean }[] = [];
    let i = 0;
    while (i < N) {
      const from = at(s + i);
      let len = 1;
      while (i + len < N && flat[at(s + i + len)] === flat[from]) len++;
      list.push({ from, len, flat: flat[from] === 1 });
      i += len;
    }
    return list;
  };
  // a breath of straight between two bends is part of them; a blip of bend is part of its straight
  for (const r of runs())
    if (!r.flat && r.len < 4) for (let k = 0; k < r.len; k++) flat[at(r.from + k)] = 1;
  for (const r of runs())
    if (r.flat && r.len < SHORT) for (let k = 0; k < r.len; k++) flat[at(r.from + k)] = 0;
  // the way of the road, wound on from sample to sample so it never jumps a whole turn
  const u = new Float64Array(N);
  u[0] = h[0]!;
  for (let i = 1; i < N; i++) u[i] = u[i - 1]! + turn(h[i - 1]!, h[i]!);
  const round = u[N - 1]! + turn(h[N - 1]!, h[0]!) - u[0]!;
  const wound = (a: Float64Array, i: number) => a[at(i)]! + Math.floor(i / N) * round;
  // a straight holds its one way, the mean of it; a bend goes the way the road goes
  const p = Float64Array.from(u);
  for (const r of runs()) {
    if (!r.flat || !any) continue;
    // (a long gentle curve is no straight, however gentle: it goes the way the road goes)
    if (Math.abs(wound(u, r.from + r.len - 1) - wound(u, r.from)) > DRIFT) continue;
    let sum = 0;
    for (let k = 0; k < r.len; k++) sum += wound(u, r.from + k);
    const way = sum / r.len;
    for (let k = 0; k < r.len; k++) {
      const j = r.from + k;
      p[at(j)] = way - Math.floor(j / N) * round;
    }
  }
  // eased along the road, twice, so a turn starts and ends at no speed and a hairpin's half turn
  // is spread over the run into it and out of it; and a little early, to show the road beyond
  const ease = (a: Float64Array): Float64Array => {
    const b = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let sum = 0;
      for (let k = -EASE; k <= EASE; k++) sum += wound(a, i + k);
      b[i] = sum / (EASE * 2 + 1);
    }
    return b;
  };
  const e = ease(ease(p));
  for (let i = 0; i < N; i++) out[i] = wound(e, i + EARLY);
  return out;
}
