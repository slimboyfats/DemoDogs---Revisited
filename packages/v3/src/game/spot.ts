import type { Solid } from '../world/solid';
import type { Game } from './game';

/** Everything that would hide some of it is taken away: before it, to its sides and beyond what is seen
 * of it. */
const CLEARS = { before: 150, aside: 330, by: 24 } as const;

/**
 * The place in an arena where something is shown that everybody is to look at: where one's own vehicle
 * stands on the first screen, with the best there is of the arena behind it.
 */
export class Spot {
  /** Which way it looks, and where the middle of it is on the ground. */
  readonly a: number;
  readonly x: number;
  readonly y: number;

  constructor(private readonly game: Game) {
    const { x, y, a, round } = game.bout!.arena.poses;
    this.a = a + round;
    [this.x, this.y] = [x, y];
  }

  /** Where a place is that is so far before its middle, and so far to the right of the picture. */
  at(u: number, w: number): [number, number] {
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    return [this.x + c * u - s * w, this.y + s * u + c * w];
  }

  /** Nothing may stand before something `half` as wide as twice that, looked at from so `far` off, nor
   * right `behind` it. */
  clears(half: number, far: number, behind: number): void {
    const { world } = this.game;
    const { before, aside, by } = CLEARS;
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const gone: Solid[] = [];
    world.near(...this.at(far / 2, 0), far, (o) => {
      const [dx, dy] = [o.x - this.x, o.y - this.y];
      const [u, w] = [dx * c + dy * s, Math.abs(dy * c - dx * s) - o.reach];
      const near = u > -behind - o.reach * 0.5 && u < before && w < aside;
      if (near || (u >= before && u < far + by && w < half * (1 - u / (far + by)) + by))
        gone.push(o);
    });
    for (const o of gone) world.remove(o);
  }
}
