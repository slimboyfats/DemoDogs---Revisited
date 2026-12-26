import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Bout } from './bout';
import { eyeOf } from './chase';
import type { Game } from './game';
import { EDGE } from './seats';

/** How many blocks there are, and what they came off: loose they wear the colours of all that is to be had.
 * More of them, and the dog on top of all that gets up into the name of the game on a phone. */
const BLOCKS = 130;
const MADE = [M.red, M.white, M.yellow, M.sky, M.gold] as const;
/** Seconds until the first of them comes, until the last one has set out after that, and for how long all
 * of it stays on there before it is blown off again. */
const TIMES = { waits: 1.1, comes: 1.7, holds: 1.5 } as const;
/** How far off they lie at first; how fast they are blown off, and up; and how far round to both sides of
 * the way to the eye there are none of them: they would be as big as the picture there. */
const LIES = { near: 50, far: 150 } as const;
const BLOWN = { least: 50, more: 170, up: 150, higher: 130 } as const;
const CLEAR = 0.9;
/** How fast what they were on hops as that happens. */
const HOPS = 105;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * What all of it is about, seen before the first round of somebody who never saw it: what they drive stands
 * there, the blocks that lie about it fly to it and pile up on it, are blown off, and come back. It is what
 * its magnet does all the while once they drive, so no word has to say so. Nothing is left of it when they
 * set out.
 */
export class Lure {
  /** Seconds until they are blown off, and whether there are any yet. */
  private left = 0;
  private there = false;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** So many seconds on. */
  step(dt: number): void {
    const { game, bout } = this;
    const { me } = game;
    // (one that was picked comes down first)
    if (!me.load || game.swaps.on) return;
    this.left -= dt;
    if (this.left <= 0) {
      if (this.there) this.blows();
      else this.lies();
      this.there = true;
      this.left = TIMES.waits + TIMES.comes + TIMES.holds;
    }
    bout.scrap.pull(me, game.vehicles.indexOf(me));
  }

  /** One of the ways there are but for that to the eye. */
  private way(): number {
    const { game } = this;
    const { me } = game;
    const eye = eyeOf(game.view.camera());
    const to = Math.atan2(eye[1] - me.y, eye[0] - me.x);
    return to + lerp(CLEAR, Math.PI * 2 - CLEAR, game.chance());
  }

  /** Seconds until one of them comes. */
  private shies(): number {
    return TIMES.waits + this.game.chance() * TIMES.comes;
  }

  /** There they are. */
  private lies(): void {
    const { game, bout } = this;
    const { me } = game;
    for (let k = 0; k < BLOCKS; k++) {
      const a = this.way();
      const far = lerp(LIES.near, LIES.far, Math.sqrt(game.chance()));
      const [x, y] = [me.x + Math.cos(a) * far, me.y + Math.sin(a) * far];
      const at: Vec3 = [x, y, game.world.height(x, y) + EDGE];
      const own = Math.floor(game.chance() * 256);
      bout.scrap.throws(at, [0, 0, 0], MADE[k % MADE.length]!, own, this.shies());
    }
  }

  /** All that is on it flies off. */
  private blows(): void {
    const { game, bout } = this;
    const { me } = game;
    const load = me.load!;
    for (let k = load.n - 1; k >= 0; k--) {
      const [x, y, z] = load.place(me, k);
      const { m, own } = load.loses(k);
      const a = this.way();
      const fast = BLOWN.least + game.chance() * BLOWN.more;
      const up = BLOWN.up + game.chance() * BLOWN.higher;
      const v: Vec3 = [Math.cos(a) * fast, Math.sin(a) * fast, up];
      bout.scrap.throws([x, y, z], v, m, own, this.shies());
    }
    me.vz = HOPS;
    game.fx.thump(me.x, me.y, me.z, 150, game.world.land.top(me.x, me.y));
    game.bark(me);
  }
}
