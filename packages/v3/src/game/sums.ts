import type { Game } from './game';

/** What is counted of cubes: those that come to the vehicle here, go from it, or go home. */
export type Kind = 'got' | 'lost' | 'home';

/** It goes on counting for as long as more come within so many seconds. */
export const COUNTS = 0.75;

/** Where cubes come from that were somebody's: off a vehicle, or out of what a side has at home. */
export type From = 'stolen' | 'raided';

/** One count: how many it is by now, how many of them were on somebody else or in the planet of the
 * others, when the last of them came, and the number of the count itself. */
export interface Sum {
  n: number;
  stolen: number;
  raided: number;
  at: number;
  no: number;
}

/**
 * Counts up what comes to whoever drives here and what goes, one go after another, so that the
 * picture can say so right beside their vehicle. To be looked at: no rule asks for it.
 */
export class Sums {
  readonly all: Readonly<Record<Kind, Sum>> = {
    got: { n: 0, stolen: 0, raided: 0, at: -9, no: 0 },
    lost: { n: 0, stolen: 0, raided: 0, at: -9, no: 0 },
    home: { n: 0, stolen: 0, raided: 0, at: -9, no: 0 },
  };

  constructor(private readonly game: Game) {}

  add(kind: Kind, n: number, from: From | null = null): void {
    if (n <= 0) return;
    const s = this.all[kind];
    const { time } = this.game;
    if (time > s.at + COUNTS) {
      s.n = s.stolen = s.raided = 0;
      s.no++;
    }
    s.n += n;
    if (from) s[from] += n;
    s.at = time;
  }

  /** Whether that one is still counting. */
  on(kind: Kind): boolean {
    return this.game.time <= this.all[kind].at + COUNTS;
  }
}
