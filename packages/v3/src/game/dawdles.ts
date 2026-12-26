import { M } from '../engine/materials';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Mind } from './minds';
import type { Sight } from './rival';
import type { Controls, Vehicle } from './vehicle';
import { Way } from './way';

/** How much it has on it. More: a bigger prize, and it looks less as if one could take it on. */
const HAS = 260;
/** It drives to and fro so far before the nose of whoever drives, by so much to each side and once in so
 * many seconds, and no faster than that, so that it shows them its side and they are soon there; from
 * further off than `far` it comes as fast as it can. Nearer to a dome than `out` it does not go. */
const BEFORE = { nose: 390, side: 210, every: 4.2, slow: 190, far: 560, out: 170 } as const;
/** It is as good as any of them after so many seconds, or once such a part of that is off it. */
const UNTIL = { secs: 34, off: 0.25 } as const;
/** What it has on it: whatever flies about there. */
const JUNK = [M.prize, M.sweetPink, M.white, M.prizeLight, M.pink] as const;

/**
 * One of the others in the very first round of somebody: it comes with a heap on it, dawdles before their
 * nose and is easy to hit. So they learn within the first quarter of a minute, by doing it, that whatever
 * somebody has on them can be had. From then on it is a rival like any other.
 */
export class Dawdler implements Mind {
  private readonly way: Way;
  private on = false;
  private over = false;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    /** What it is like after that. */
    private readonly mind: Mind,
  ) {
    this.way = new Way(game);
  }

  reset(): void {
    this.way.reset();
    this.mind.reset();
  }

  drive(v: Vehicle, on: Sight): Controls {
    const { game, bout } = this;
    // (whatever it has at home is home)
    if (!this.on && !bout.housed(v, v.x, v.y)) this.fills(v);
    // (somebody else is in its place once it was blown up)
    if (this.on) this.over ||= v.load!.n < HAS * (1 - UNTIL.off) || game.race.clock > UNTIL.secs;
    const who = game.people[0];
    if (this.over || !who?.alive) return this.mind.drive(v, on);
    // (the mates of whoever drives leave it to them)
    bout.thieves.meets(v, game.time);
    const [x, y] = this.place(who);
    const far = Math.hypot(x - v.x, y - v.y);
    const comes = far > BEFORE.far;
    const c = this.way.go(v, x, y, comes ? v.spec.top * 1.5 : BEFORE.slow, on.dt);
    return { ...c, boost: comes && !c.brake };
  }

  private fills(v: Vehicle): void {
    this.on = true;
    for (let k = 0; k < HAS; k++) v.load!.takes(v, JUNK[k % JUNK.length]!, -1, v.x, v.y, v.z + 40);
  }

  /** Where it goes now: before the nose of somebody, and out of their dome. */
  private place(who: Vehicle): readonly [number, number] {
    const { nose, side, every, out } = BEFORE;
    const [c, s] = [Math.cos(who.a), Math.sin(who.a)];
    const off = Math.sin((this.game.time / every) * Math.PI * 2) * side;
    let [x, y] = [who.x + c * nose - s * off, who.y + s * nose + c * off];
    for (const h of this.bout.arena.homes) {
      const [dx, dy] = [x - h.x, y - h.y];
      const far = Math.hypot(dx, dy) || 1;
      const least = h.r + out;
      if (far < least) [x, y] = [h.x + (dx / far) * least, h.y + (dy / far) * least];
    }
    return [x, y];
  }
}
