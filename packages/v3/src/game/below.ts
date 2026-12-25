import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { thing } from '../work/shelf';
import type { Bout } from './bout';
import type { Game } from './game';
import { ring } from './lobs';
import { SLAM } from './vehicle';

/** How high up one has to be to be shown the ground under them. */
const LEAST = 26;
/** How big the ring is: under oneself, about whom one would come down on, and about oneself while
 * somebody could come down there. */
const BIG = { own: 1.5, target: 1.9, warns: 2.1 } as const;

/**
 * What one who is up in the air is shown of the ground: a ring where they would come down, red and
 * about whoever or whatever a slam would take them to. And whoever has somebody up there who could
 * come down on them has a red ring about them too, so that it is seen coming.
 */
export class Below {
  private readonly own: Handle;
  private readonly target: Handle;

  constructor(
    r: Renderer,
    private readonly game: Game,
    private readonly bout: Bout,
  ) {
    this.own = r.upload(thing('arms-below').mesh, PASS.picture);
    this.target = r.upload(thing('arms-target').mesh, PASS.picture);
  }

  draw(r: Renderer): void {
    const { game, bout } = this;
    const { me, time, world } = game;
    if (!me.alive || bout.over) return;
    const shows = (look: Handle, x: number, y: number, big: number): void =>
      ring(r, look, [x, y, world.height(x, y)], 1, time, big);
    const is = game.shown();
    if (is.flying && is.up > LEAST && !me.taken) {
      const to = me.up > SLAM.least ? bout.smash.below(me) : null;
      if (to) shows(this.target, to.x, to.y, BIG.target);
      else shows(this.own, is.x, is.y, BIG.own);
    }
    if (!world.air.slams || me.safe > 0) return;
    for (const v of game.vehicles) {
      if (v === me || !v.alive || !v.flying || v.up < LEAST || !bout.foes(v, me)) continue;
      if (bout.smash.below(v)?.who === me) shows(this.target, is.x, is.y, BIG.warns);
    }
  }
}
