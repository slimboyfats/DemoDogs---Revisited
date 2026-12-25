import { STEP } from './game/game';

/** One step of the rules, in milliseconds. */
const EACH = STEP * 1000;
/** How far from a whole number of the screen's pictures a gap may be to be taken for that many, as a
 * part of one; and how far from a whole number of steps a picture of the screen may be. */
const NEAR = 0.25;
const WHOLE = 0.006;
/** By how many milliseconds the screen's own clock may be off before that is made good, and how much
 * of it at a time. */
const OFF = { from: 3, by: 0.05 } as const;
/** Where others say how many steps there are, it may be not as many as were due: as long as that is no
 * more than this it is made good bit by bit, so much of it with each picture, and nobody sees it. */
const MOST = 1.6;
const BACK = 0.06;
/** Where each picture has its whole steps they had better be shown just as they are: how much nearer to
 * that it gets with each. */
const EASES = 0.01;

/**
 * How many steps of the rules there are to be from one picture to the next, and how far those are
 * ahead of what is to be shown then. The rules go in whole steps; screens show 60, 90, 120 or 144
 * pictures a second, and some of them come late: so there are now more steps to a picture and now
 * fewer, and what is shown lies between the last two (`Between`), just where the clock says.
 */
export class Beat {
  /** How far the steps that were asked for are ahead of the clock, and how many more than those there
   * have been. */
  private rest = 0;
  private more = 0;
  /** How many were asked for last. */
  private n = 0;
  /** How far the screen's own clock is ahead of the pictures that were counted, in milliseconds. */
  private off = 0;

  /** How far the rules are ahead of what is to be shown, in steps. */
  get ahead(): number {
    return this.rest + this.more;
  }

  /** So many milliseconds went by on a screen that shows a picture each `period`: how many steps are
   * due, at the most `most` of them. One that was away for longer does not catch up. */
  due(ms: number, period: number, most: number): number {
    const gone = this.gone(ms, period) / EACH;
    const to = this.rest - gone;
    const n = Math.max(0, Math.ceil(-to - 1e-6));
    this.n = Math.min(n, most);
    this.rest = n > most ? 0 : Math.max(0, to + n);
    return this.n;
  }

  /** So many steps were taken. */
  took(n: number): void {
    const more = (this.more + n - this.n) * (1 - BACK);
    this.more = Math.abs(more) > MOST || Math.abs(more) < 0.01 ? 0 : more;
  }

  /** How much time goes by in what is shown. Screens keep time, but what they say of it is rounded
   * off by some, to a whole millisecond even: so pictures are counted instead. */
  private gone(ms: number, period: number): number {
    const n = Math.round(ms / period);
    if (n < 1 || n > 8 || Math.abs(ms - n * period) > NEAR * period) {
      this.off = 0;
      return ms;
    }
    // one that shows 59.94 a second is one of 60: no more than that and all lies on whole steps
    const steps = period / EACH;
    const whole = Math.round(steps);
    if (whole > 0 && Math.abs(steps - whole) < WHOLE * whole) {
      this.rest = Math.max(0, this.rest - EASES);
      return n * whole * EACH;
    }
    this.off += ms - n * period;
    const more = Math.abs(this.off) > OFF.from ? this.off * OFF.by : 0;
    this.off -= more;
    return n * period + more;
  }
}
