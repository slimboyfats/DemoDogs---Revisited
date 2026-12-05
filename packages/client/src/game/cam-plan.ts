/**
 * The road's own rules for the turning view (ROAD on the TURNING VIEW slider, render/turn.ts):
 * which way is up the screen round the track, worked out once from the racing line, and when the
 * picture goes from one way to the next, which the car's own driving decides.
 *
 * The picture does not follow the road. It holds one way, and the rules say when it lets go:
 *
 * - **Hold** while the road ahead still lies within `TURN` of the way held. A kink, a chicane, an
 *   S that comes back and a gentle curve never move the picture: the car steers across it.
 * - **Turn** when the road over the next stretch has truly gone off a new way. The new way is the
 *   one the road settles to after the bend (or, on a curve that never settles, the way it has
 *   some way on). The plan (`planCamera`) only says where each bend begins and ends and the way
 *   held after it: a lap is a few sections, each with one way.
 * - **The car starts it** (`RoadCam`): inside a bend the picture waits until the car itself has
 *   come round more than half way to the new way (or the bend is over), then makes the whole turn
 *   in one short eased move on the clock, so a turn costs about a second whatever the bend's
 *   length, and the picture is still the rest of the lap.
 * - **Drift** when the turn is big and the bend is short (a hairpin, a tight corner): the picture
 *   swings round faster, a little past the new way and back, like a car's tail stepping out, and
 *   the edges of the screen are blurred with the swing (`blur`, the post pass).
 * - **At a pace** (`pace`, the TURN PACE slider): QUICK is the turn above. MEDIUM and SLOW take
 *   longer over it, SLOW with no swing past and no blur, for a driver the turning makes queasy.
 *   CUT does not turn the picture at all: it keeps the frame it has (`hold`), goes to the new way
 *   at once and dissolves from the kept frame to the new one (`mix`).
 * - **Pull back** (`out`): as the car goes into a bend the picture zooms out a little, so more
 *   of the road is seen while it turns, and comes back in once it is still again.
 */

/** How far off the held way the road ahead must lie before the picture turns (rad, about 54°). */
const TURN = 0.95;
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
  /** At each sample of the line: the section whose bend has begun by there (it may be turned to). */
  sec: Uint16Array;
  /** At each sample: the section the picture must be in by there (its bend is over). */
  due: Uint16Array;
  /** Each section's way up the screen (a heading, rad). */
  ways: number[];
  /** The turn that leads into each section (rad, signed), and how hard a drift it is (0: none). */
  by: number[];
  hard: number[];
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
  const plan: CamPlan = {
    sec: new Uint16Array(N),
    due: new Uint16Array(N),
    ways: [0],
    by: [0],
    hard: [0],
    turns: 0,
    drifts: 0,
  };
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
  plan.ways[0] = first;
  let held = first;
  // each turn: where its bend begins and ends (samples on from `start`), the way after it
  const turns: { i: number; j: number; way: number; d: number; hard: number }[] = [];
  const add = (i: number, j: number, next: number) => {
    const d = next - held;
    const len = Math.max(LEAST, j - i);
    const slide = Math.abs(d) >= DRIFT_TURN && Math.abs(d) / len >= DRIFT_RATE;
    const hard = slide ? Math.min(1, 0.6 + (Math.abs(d) / len - DRIFT_RATE) * 14) : 0;
    turns.push({ i: i - start, j: i - start + len, way: next, d, hard });
    held = next;
    return len;
  };
  let i = start;
  const end = start + N;
  while (i < end) {
    const ahead = mean(i + NEAR, SPAN);
    if (Math.abs(ahead - held) <= TURN) {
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
    i += add(i, j, next);
  }
  // (a lap that did not come back to the way it began with turns to it at its end)
  if (Math.abs(held - (first + round)) > 1e-6) add(end - LEAST, end, first + round);
  const S = turns.length;
  if (!S) return plan;
  plan.turns = S;
  for (let t = 0; t < S; t++) {
    const T = turns[t]!;
    const s = (t + 1) % S;
    plan.ways[s] = T.way;
    plan.by[s] = T.d;
    plan.hard[s] = T.hard;
    if (T.hard) plan.drifts++;
  }
  plan.ways[0] = first;
  let late = 0;
  for (const T of turns) if (T.j >= N) late++;
  for (let k = 0; k < N; k++) {
    let begun = 0;
    let over = -late;
    for (const T of turns) {
      if (T.i <= k) begun++;
      if (T.j >= N ? T.j - N <= k : T.j <= k) over++;
    }
    plan.sec[at(start + k)] = begun % S;
    plan.due[at(start + k)] = (over + S) % S;
  }
  return plan;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** How many times longer a turn takes at each pace, and how much of a drift's swing is left. */
const LONGER = [1, 2.4, 1.6, 1];
const SWING = [0, 0, 0.5, 1];
/** A cut: how long the old frame is waited for (s, a frame or two), and the dissolve after it. */
const CUT_HOLD = 0.05;
const CUT_FADE = 0.35;

/** A car slower than this (px/s) is not driving: its way says nothing. */
const DRIVING = 40;

/**
 * The picture's way up the screen as a race is driven: the plan's sections, with the car's own
 * driving saying when the picture goes from one to the next. Stepped once a tick.
 */
export class RoadCam {
  /** The way up the screen now (a heading, rad). */
  way = 0;
  /** How hard the edges of the picture are blurred round, 0 to 1 (a drift turn). */
  blur = 0;
  /** How far the picture is pulled back, 0 to 1 (into a bend and through its turn). */
  out = 0;
  /** Whether the picture is turning now. */
  moving = false;
  /** How it turns (render/turn.ts `TURN_PACES`): 0 a cut, 1 slow, 2 medium, 3 quick. */
  pace = 3;
  /** A cut: the frame now drawn is to be kept, and how much of the kept frame lies over the new. */
  hold = false;
  mix = 0;
  private cut = false;
  private cur = 0;
  private from = 0;
  private d = 0;
  private t = 1;
  private len = 1;
  private slide = 0;

  constructor(readonly plan: CamPlan) {}

  /** On the way held at sample `idx`, at once (a race's start, a replay's cut). */
  snap(idx: number): number {
    const P = this.plan;
    this.cur = P.due[idx % P.due.length] ?? 0;
    this.moving = false;
    this.t = 1;
    this.blur = this.out = this.mix = 0;
    this.hold = this.cut = false;
    return (this.way = P.ways[this.cur]!);
  }

  /** One tick: the car is at sample `idx`, going (`vx`, `vy`). */
  step(idx: number, vx: number, vy: number, dt: number): number {
    const P = this.plan;
    const N = P.sec.length;
    const S = P.ways.length;
    const may = P.sec[idx % N] ?? 0;
    const must = P.due[idx % N] ?? 0;
    // (in the section whose bend has begun the picture has turned early, and stays)
    if (!this.moving && may !== this.cur) {
      let to = -1;
      if (must !== this.cur) to = must;
      else if (Math.hypot(vx, vy) > DRIVING) {
        // (the car has come round more than half way to the new way)
        const next = turn(P.ways[this.cur]!, P.ways[may]!);
        const car = turn(P.ways[this.cur]!, Math.atan2(vy, vx));
        if (car * Math.sign(next) > Math.abs(next) * 0.5) to = may;
      }
      if (to >= 0) {
        // (the next section is turned to the way the road winds; any other the short way)
        const next = to === (this.cur + 1) % S;
        this.d = next ? P.by[to]! : turn(this.way, P.ways[to]!);
        this.slide = next ? P.hard[to]! : 0;
        this.from = this.way;
        this.cur = to;
        const size = Math.abs(this.d);
        this.len = this.slide ? clamp(size / 2.4, 0.55, 1) : clamp(size / 1.5, 0.75, 1.3);
        // (slower by the pace picked, and then with no swing past and no blur)
        this.len *= LONGER[this.pace] ?? 1;
        this.slide *= SWING[this.pace] ?? 1;
        this.cut = this.pace === 0;
        if (this.cut) this.len = CUT_HOLD + CUT_FADE;
        this.t = 0;
        this.moving = size > 1e-4;
      }
    }
    if (this.moving && this.cut) {
      // a cut: a moment for the frame to be kept, then the new way at once, dissolved into
      this.t = Math.min(1, this.t + dt / this.len);
      const s = this.t * this.len;
      this.hold = s <= CUT_HOLD;
      if (!this.hold) this.way = this.from + this.d;
      this.mix = this.hold ? 0 : Math.max(0, 1 - ease((s - CUT_HOLD) / CUT_FADE));
      if (this.t >= 1) {
        this.moving = this.cut = false;
        this.mix = 0;
        this.way = P.ways[this.cur]!;
      }
    } else if (this.moving) {
      const t = (this.t = Math.min(1, this.t + dt / this.len));
      // (a drift goes past the new way late in the turn, and is back on it by the end)
      const past = this.slide ? (PAST * t * t * t * t * (1 - t)) / 0.082 : 0;
      this.way = this.from + this.d * (ease(t) + past);
      this.blur = this.slide * Math.min(1, Math.sin(Math.PI * t) * 1.5);
      if (t >= 1) {
        this.moving = false;
        this.blur = 0;
        this.way = P.ways[this.cur]!;
      }
    }
    // pulled back from the bend's start until the picture is still again
    // (never for a cut: there the picture moves as little as can be)
    const bend = this.moving || (may !== this.cur && Math.hypot(vx, vy) > DRIVING);
    const far = bend && this.pace > 0 ? 1 : 0;
    this.out += (far - this.out) * Math.min(1, (far ? 3.5 : 1.8) * dt);
    if (this.out < 0.002) this.out = 0;
    return this.way;
  }
}
