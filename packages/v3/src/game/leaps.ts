import { turn } from '../world/course';
import type { Bout } from './bout';
import type { Game } from './game';
import { SLAM, type Controls, type Vehicle } from './vehicle';

/** One takes a leap if what it is after is at least so far off and about straight ahead of the way it
 * goes, and it goes as fast; at somebody from nearer, if it will be there within so many seconds. */
const LEAPS = { from: 520, fast: 250, beside: 0.14, at: 300, within: 3.2 } as const;
/** Seconds from one to the next: so many, and up to so many more. */
const RESTS = { least: 3, more: 9 } as const;
/** From how high up on it looks down, how often, in seconds, and for how many somebody has to be under
 * it before it comes down on them: whoever drives has a moment to see it coming. */
const LOOKS = { from: 48, every: 0.07, driver: 0.25, other: 0.1 } as const;
/** Over what it was after, and so near to it or past it, it comes straight down as well. */
const THERE = 26;

/** Where one is going, and whether that is somebody. */
export interface Aim {
  readonly x: number;
  readonly y: number;
  readonly who?: Vehicle;
}

/**
 * How those get about whom nobody drives where one jumps over half of the arena: whoever has a long
 * way to go takes a leap, and comes straight down once it is there, or once there is somebody under
 * it. So one looks up now and then, too.
 */
export class Leaps {
  /** From when on it takes another. */
  private next: number;
  private look = 0;
  /** Who is under it, and since when. */
  private under: { readonly who: Vehicle; readonly since: number } | null = null;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {
    this.next = game.time + game.roll() * RESTS.more;
  }

  /** What it does with the button, on its way there. */
  hands(v: Vehicle, c: Controls, to: Aim | null): void {
    if (v.flying && v.up > LOOKS.from) c.jump = !v.slams && this.falls(v, to);
    else if (to && !c.brake && (this.bout.great?.overhead?.(v) || this.leaps(v, to))) c.jump = true;
  }

  /** Whether now is the time for another leap. */
  private leaps(v: Vehicle, to: Aim): boolean {
    const { game } = this;
    if (game.time < this.next || v.flying || v.ahead < LEAPS.fast) return false;
    let [dx, dy] = [to.x - v.x, to.y - v.y];
    let off = Math.hypot(dx, dy);
    if (to.who) {
      // to where that one will be by then
      const t = off / v.speed;
      if (t > LEAPS.within) return false;
      [dx, dy] = [dx + to.who.vx * t, dy + to.who.vy * t];
      off = Math.hypot(dx, dy);
    }
    if (off < (to.who ? LEAPS.at : LEAPS.from)) return false;
    if (Math.abs(turn(Math.atan2(v.vy, v.vx), Math.atan2(dy, dx))) > LEAPS.beside) return false;
    this.next = game.time + RESTS.least + game.roll() * RESTS.more;
    return true;
  }

  /** Whether to come straight down now. */
  private falls(v: Vehicle, to: Aim | null): boolean {
    const { time } = this.game;
    if (time < this.look) return false;
    this.look = time + LOOKS.every;
    const who = this.bout.smash.below(v)?.who;
    if (who) {
      if (this.under?.who !== who) this.under = { who, since: time };
      return time >= this.under.since + (who.driven ? LOOKS.driver : LOOKS.other);
    }
    this.under = null;
    if (!to || to.who) return false;
    const far = ((to.x - v.x) * v.vx + (to.y - v.y) * v.vy) / (v.speed || 1);
    // it goes on as fast as before while it comes down
    return far < THERE + (v.speed * v.up) / SLAM.down;
  }
}
