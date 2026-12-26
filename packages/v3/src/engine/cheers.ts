import { M } from './materials';

/**
 * What the crowd does. Each of them hops to a beat of its own, more of them and higher the more there
 * is to be seen, and every so often a wave goes once round an arena: they rise as it gets to them and
 * sit down behind it. All of it is worked out from the clock and where somebody sits, here for those
 * who are drawn one by one and in the shader (`CROWD`) for whole stands of them, both alike.
 */
export const HOPS = {
  /** How many of them hop when there is nothing to be seen, and how many more at the most. */
  few: 0.25,
  more: 0.75,
  /** How often one hops in a second, the slowest and how much faster the quickest. */
  beat: 1.7,
  quicker: 0.9,
  /** How high, and how much higher at the most. */
  high: 1,
  higher: 4,
} as const;

/** What they wear: teal, mint and white, which are nobody's and go together, so that a stand is one band
 * behind whatever goes on before it, but a rich one: pale ones went under in the haze from afar. Only
 * those behind a home are all in its colour. Whoever is in a `jersey` is told by their number which of the first it is elsewhere. */
export const SHIRTS = [
  M.teal,
  M.white,
  M.mint,
  M.teal,
  M.cream,
  M.teal,
  M.white,
  M.mint,
  M.teal,
] as const;
export const HOLDS = [M.blue, M.orange] as const;
/** What they sit on: along the sides, and behind the one home and the other. */
export const BENCHES = [M.teal, M.navy, M.orangeDark] as const;
/** So far along an arena from its middle, or further, they sit behind a home: at its ends, and in the
 * corners there. */
export const ENDS = 1890;

/** The wave: when the first one starts, how often there is one, and how long it is on its way; how
 * far to both sides of its middle they rise, in parts of the way round, and how high; what part of
 * its way it takes to grow, and to die down; and how far round from the last one the next starts. */
export const OLA = {
  first: 7,
  every: 24,
  takes: 9,
  wide: 0.07,
  high: 15,
  grows: 0.08,
  apart: 0.37,
} as const;

/** No two of a crowd are quite of one mind: how far apart they are in the wave. */
export const LOOSE = 0.02;

const TAU = Math.PI * 2;
const turn = (x: number): number => x - Math.floor(x);

export class Cheers {
  /** What the shader is told: the time, how wild they are, where the wave is, how high it goes. */
  readonly told = new Float32Array(4);
  /** How high the one last asked about is off its seat, and whether its paws are up. */
  z = 0;
  up = false;

  /** `t`: the clock, `cheer`: how much there is to be seen, 0 to 1, `ring`: whether they sit all
   * round, so that a wave has somewhere to go. */
  now(t: number, cheer: number, ring: boolean): void {
    const n = Math.floor((t - OLA.first) / OLA.every);
    const on = (t - OLA.first - n * OLA.every) / OLA.takes;
    const there = ring && n >= 0 && on < 1;
    const { told } = this;
    told[0] = t;
    told[1] = cheer;
    told[2] = there ? turn(n * OLA.apart + on) : 0;
    told[3] = there ? OLA.high * Math.min(1, on / OLA.grows, (1 - on) / OLA.grows) : 0;
  }

  /** Somebody who sits at a place, `own` their own number, 0 to 1. */
  of(x: number, y: number, own: number): void {
    const { told } = this;
    const t = told[0]!;
    const cheer = told[1]!;
    const at = told[2]!;
    const high = told[3]!;
    const beat = turn(t * (HOPS.beat + own * HOPS.quicker) + own * 7);
    const hops = own < HOPS.few + cheer * HOPS.more;
    this.z = hops ? Math.max(0, Math.sin(beat * Math.PI)) * (HOPS.high + cheer * HOPS.higher) : 0;
    this.up = hops && beat < 0.62;
    if (!high) return;
    const off = Math.atan2(y, x) / TAU - at + (own - 0.5) * LOOSE;
    const d = Math.abs(turn(off + 0.5) - 0.5) / OLA.wide;
    if (d >= 1) return;
    const rises = high * (0.5 + 0.5 * Math.cos(d * Math.PI));
    this.z = Math.max(this.z, rises);
    this.up ||= rises > 3;
  }
}
