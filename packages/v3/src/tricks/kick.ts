import type { Renderer } from '../engine/renderer';
import type { Game } from '../game/game';
import type { Vehicle } from '../game/vehicle';
import { whips } from '../fx/tricks';
import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import { blow, type Blow } from './blow';
import type { Gear } from './gear';
import { Lasting, type Run } from './trick';

/** Seconds its tail takes to go up before it kicks, which whoever is behind it sees; until the hooves are
 * out, and until they are back; and how fast its tail goes up. */
const GOES = { winds: 0.12, out: 0.07, back: 0.24, tips: 4.2 } as const;
/** How far its hooves reach out behind it, how far round to both sides (from straight back), and how much
 * higher up or lower down somebody may be. And how hard it kicks itself off, in seconds as on a boost. */
const REACH = { far: 124, side: 1.85, high: 52, off: 0.5 } as const;
/** What comes of it for whoever is there. */
const BLOW: Blow = { part: 0.36, least: 24, hard: 330, spoils: 0.8, off: 500, up: 185, harm: 0.24 };
/** Of what stands behind it so many small things go to cubes; and out of what the others have at home so
 * many, if that is as near. */
const TAKES = { things: 4, planet: 135, most: 170 } as const;

interface Kicks extends Run {
  done: boolean;
}

/** A mule's kick: whoever is after it gets two hooves. */
export class Kick extends Lasting<Kicks> {
  constructor(
    game: Game,
    private readonly gear: Gear,
  ) {
    super(game);
  }

  lets(v: Vehicle): void {
    const { game } = this;
    this.all.push({
      v,
      at: game.time,
      till: game.time + GOES.winds + GOES.out + GOES.back,
      done: false,
    });
    v.toss(0, GOES.tips, 0);
    game.noise('spring', v.x, v.y, v === game.me ? 1 : 0.7);
  }

  protected goes(r: Kicks): void {
    if (r.done || this.age(r) < GOES.winds) return;
    r.done = true;
    this.kicks(r.v);
  }

  private kicks(v: Vehicle): void {
    const { game } = this;
    const back = v.a + Math.PI;
    const [c, s] = [Math.cos(back), Math.sin(back)];
    const foot = v.spec.hull.long;
    let hit = 0;
    for (const o of game.vehicles) {
      const [dx, dy] = [o.x - v.x, o.y - v.y];
      const way = Math.atan2(dy, dx);
      const far = Math.hypot(dx, dy) - o.spec.hull.wide;
      if (far > REACH.far || Math.abs(o.z - v.z) > REACH.high) continue;
      if (Math.abs(turn(back, way)) < REACH.side && blow(game, v, o, BLOW, way)) hit++;
    }
    const [x, y] = [v.x + c * (foot + 40), v.y + s * (foot + 40)];
    game.arms.missiles.shaken(x, y, v.z + 14, REACH.far * 0.8);
    this.breaks(v, x, y);
    const got = game.bout!.scrap.grabs(x, y, v.z + 30, TAKES.planet, TAKES.most, v);
    if (v.gas > 0) v.surge = Math.max(v.surge, REACH.off);
    game.fx.jolt(v.x, v.y, hit || got ? 7 : 3);
    game.noise(hit || got ? 'punch' : 'thump', v.x, v.y, v === game.me ? 1 : 0.6);
    whips(game.fx, v.x + c * foot, v.y + s * foot, v.z, back, REACH.side, REACH.far);
  }

  /** What stands right behind it and is small goes to cubes. */
  private breaks(v: Vehicle, x: number, y: number): void {
    const { game } = this;
    const small: Solid[] = [];
    game.world.near(x, y, 46, (s) => {
      const { hold, bursts, snaps, tough, launches } = s.model.kind;
      if (tough || launches || !(hold === 'loose' || snaps || bursts) || game.bout!.rim(s)) return;
      small.push(s);
    });
    for (const s of small.slice(0, TAKES.things)) {
      s.by = game.who(v);
      [s.blowX, s.blowY] = [(s.x - v.x) * 3, (s.y - v.y) * 3];
      if (s.model.kind.bursts) game.goUp(s, 0.05, v);
      else game.ruins.crumble(s);
    }
  }

  /** How far out its hooves are, 0 to 1. */
  private out(r: Kicks): number {
    const t = this.age(r) - GOES.winds;
    if (t < 0) return 0;
    return t < GOES.out ? t / GOES.out : Math.max(0, 1 - (t - GOES.out) / GOES.back);
  }

  draw(r: Renderer): void {
    const { game, gear } = this;
    for (const k of this.all) gear.hooves(r, game.shown(k.v), this.out(k));
  }
}
