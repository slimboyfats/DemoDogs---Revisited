import { turn } from '../world/course';
import type { Bout } from './bout';
import type { Game } from './game';
import { FLIES, Throws, type Throw } from './throws';
import type { Controls, Vehicle } from './vehicle';

/** How the button is worked for it, in seconds: down for so long, and down again so long after it first was. */
const PRESS = { for: 0.05, again: 0.17, gives: 0.4 } as const;
/** At somebody: from how far to how far, how far beside its nose they may be, with how many on them at the
 * least; and how often it thinks of it, as many times a second as all that is so. */
const FOE = { near: 130, far: 600, off: 0.3, has: 60, often: 1.3 } as const;
/** At what the others have at home: with so many on it, that near to the skin of it. */
const PLANET = { least: 110, part: 0.85, off: 0.3, often: 0.9 } as const;
/** Home: only if somebody is that near to it, or there are no more than so many seconds left. The way home is
 * where rounds are won and lost, so it is not to become a safe one. */
const HOME = { near: 330, late: 6, part: 0.9, off: 0.3, often: 1.2 } as const;
/** Seconds until it does it again, and up to so many more. */
const RESTS = { least: 5, more: 6 } as const;
/** How far beside the way it means one goes that has no idea of aiming, in radians. */
const WRONG = 0.35;
/** What comes back to one of the others it goes for, such a part of those that go by near enough: no further
 * off its nose than that, in radians. It leaps for what is over it so many seconds before that is there. */
const CATCH = { sees: 0.6, off: 1.1, fast: 420, leaps: 0.3 } as const;

interface Spot {
  readonly x: number;
  readonly y: number;
}

/** When one that nobody drives turns itself over and its pile goes (throws.ts): by the same two presses of the
 * same button as anybody else. */
export class Flings {
  /** When it began with it, and at what it goes. */
  private since = -1;
  private to: (() => Spot) | null = null;
  private wrong = 0;
  private ready = 0;
  /** What came back last, and whether it goes for that. */
  private eye: { readonly t: Throw; readonly on: boolean } | null = null;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    /** How well it aims, 0 to 1. */
    private readonly aims: number,
  ) {}

  reset(): void {
    this.since = -1;
    this.to = null;
  }

  hands(v: Vehicle, c: Controls, dt: number): void {
    const { game, bout, to } = this;
    if (to) {
      const t = game.time - this.since;
      if (t > PRESS.gives || (t > PRESS.again && !v.flying)) return this.reset();
      const { x, y } = to();
      [c.gas, c.brake, c.boost] = [1, false, false];
      c.jump = t < PRESS.for || t >= PRESS.again;
      if (t < PRESS.again) return;
      c.want = Math.atan2(y - v.y, x - v.x) + this.wrong;
      if (bout.throws.may(v)) return;
      this.reset();
      return;
    }
    if (this.catches(v, c)) return;
    if (game.time < this.ready || v.flying || c.jump || !bout.throws.may(v)) return;
    const on = this.finds(v, dt);
    if (!on) return;
    this.to = on;
    this.since = game.time;
    this.wrong = (game.roll() - 0.5) * 2 * WRONG * (1 - this.aims);
    this.ready = game.time + RESTS.least + game.roll() * RESTS.more;
    c.jump = true;
  }

  /** Something of somebody's comes back right by it: it goes and gets hold of that. */
  private catches(v: Vehicle, c: Controls): boolean {
    const { game, bout } = this;
    const pass = bout.throws.passes(v, Math.max(v.speed, CATCH.fast));
    if (!pass) return false;
    const { t, at } = pass;
    if (this.eye?.t !== t) this.eye = { t, on: game.roll() < CATCH.sees };
    const way = Math.atan2(at[1] - v.y, at[0] - v.x);
    if (!this.eye.on || Math.abs(turn(v.a, way)) > CATCH.off) return false;
    [c.want, c.gas, c.brake, c.boost] = [way, 1, false, true];
    if (!v.flying && pass.in < CATCH.leaps && at[2] - t.r > v.z + v.spec.hull.high) c.jump = true;
    return true;
  }

  /** What it goes at now, if it feels like it. */
  private finds(v: Vehicle, dt: number): (() => Spot) | null {
    const { game, bout } = this;
    const { n } = v.load!;
    const far = Throws.far(n);
    const off = (p: Spot): number => Math.abs(turn(v.a, Math.atan2(p.y - v.y, p.x - v.x)));
    const away = (p: Spot): number => Math.hypot(p.x - v.x, p.y - v.y);
    const often = (much: number): boolean => game.roll() < much * dt;
    const home = bout.home(v);
    if (home && off(home) < HOME.off && away(home) - home.r * 0.7 < far * HOME.part) {
      const chased = game.vehicles.some((o) => bout.foes(v, o) && o.alive && away(o) < HOME.near);
      if ((chased || bout.left < HOME.late) && often(HOME.often)) return () => home;
      // whoever is that near to home brings it there, and does nothing else
      return null;
    }
    for (const p of bout.planets)
      if (p.k !== v.team && p.alive && n >= PLANET.least && off(p) < PLANET.off)
        if (away(p) - p.r < far * PLANET.part && often(PLANET.often)) return () => p;
    for (const o of game.vehicles) {
      if (!bout.foes(v, o) || !o.alive || o.safe > 0 || o.load!.n < FOE.has) continue;
      const is = away(o);
      if (is < FOE.near || is > Math.min(far, FOE.far) || off(o) > FOE.off) continue;
      if (bout.housed(o, o.x, o.y, -20) || !bout.throws.spares(o) || !often(FOE.often)) continue;
      // where they will be as it gets there
      const at = (): Spot => {
        const t = away(o) / FLIES.fast;
        return { x: o.x + o.vx * t, y: o.y + o.vy * t };
      };
      return at;
    }
    return null;
  }
}
