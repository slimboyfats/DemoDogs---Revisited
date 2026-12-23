import type { Game } from './game';
import { GARAGE } from './garage';
import type { Mind } from './minds';
import type { Sight } from './rival';
import type { Controls, Vehicle } from './vehicle';

/** How much more one of them feels while it sees stars, and how much of the harm a mate does: it is
 * the driver's. */
const FEELS = { dazed: 1.9, mates: 0.35 } as const;
/** Seconds one takes to come apart, and those nothing hurts it yet when it has just come. */
const FALLS = 2.7;
const COMES = 1.6;

/**
 * The big one a mission ends with. What it does is up to each of them (king.ts, train.ts,
 * boots.ts); that it is not there until its turn has come, that it takes many hits, and that it
 * takes its time to go is the same for all.
 */
export abstract class Big implements Mind {
  /** Whether it sees stars: it takes more harm then. */
  dazed = false;
  /** Seconds until all of it goes, once it has had enough; below 0 when it is gone. */
  private falling = 0;
  private felledBy: Vehicle | null = null;

  constructor(
    protected readonly game: Game,
    readonly v: Vehicle,
  ) {}

  abstract drive(v: Vehicle, on: Sight): Controls;
  /** It has had enough: from now on it only comes apart. */
  protected abstract falls(): void;

  reset(): void {}

  /** What else belongs to it is enlisted now, after it. */
  brings(): void {}

  /** Whether that is a part of it. */
  owns(v: Vehicle): boolean {
    return v === this.v;
  }

  get name(): string {
    return GARAGE[this.v.name].name;
  }

  /** How much is left of it, 0 to 1; null for as long as it is not there. */
  get left(): number | null {
    const { v } = this;
    if (v.away) return null;
    return this.falling || !v.alive ? 0 : Math.max(0, 1 - v.strain);
  }

  /** There it is. */
  comes(): void {
    this.appears(this.v);
  }

  protected appears(v: Vehicle): void {
    v.away = v.asleep = false;
    v.dead = -1;
    v.safe = COMES;
  }

  /** How much more than another in its place a part of it feels what it is hit by. */
  feels(_v: Vehicle, by: Vehicle): number {
    const theirs = by.cat || this.game.now(by) === this.game.me ? 1 : FEELS.mates;
    return theirs * (this.dazed ? FEELS.dazed : 1);
  }

  /** Whether one that has had enough does not go up yet. */
  holds(v: Vehicle, by: Vehicle | null): boolean {
    if (v !== this.v || this.falling < 0) return false;
    if (!this.falling) {
      this.falling = FALLS;
      this.felledBy = by;
      this.falls();
      this.game.noise('roar', v.x, v.y);
      this.game.behold(0.7);
    }
    return true;
  }

  /** Once it has had enough: blast after blast, and then all of it. */
  step(dt: number, tick: number): void {
    if (this.falling <= 0) return;
    const { game, v } = this;
    this.falling -= dt;
    if (tick % 26 === 0) {
      const { long, high } = v.spec.hull;
      const [a, far] = [game.roll() * Math.PI * 2, 14 + game.roll() * long * 0.67];
      const [x, y] = [v.x + Math.cos(a) * far, v.y + Math.sin(a) * far];
      game.blast(x, y, v.z + 14 + game.roll() * high * 1.25, 11 + game.roll() * 5, v);
    }
    if (this.falling > 0) return;
    this.falling = -1;
    game.wreck(v, this.felledBy);
    game.behold(1.1);
    for (const [i, r] of [34, 26, 26].entries())
      game.later(0.1 + i * 0.22, v.x + (i - 1) * 40, v.y + i * 14, v.z + 20, r, v);
    this.bursts();
  }

  /** What comes out of it when all of it goes. */
  protected bursts(): void {}
}
