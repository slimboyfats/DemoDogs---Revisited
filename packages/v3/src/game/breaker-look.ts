import { about } from '../engine/area';
import { chain, rotation, scaling, translation } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { smokes } from '../fx/breaker';
import { CHIMNEYS, HELM, HULL } from '../models/breaker';
import { sizeOf } from '../models/things';
import { WAY } from '../models/wheel';
import type { Game } from './game';
import type { Ship } from './ship';
import { ownerOf } from './wheel-look';

/** How far it reaches from its middle, and how high. */
const R = 200;
const HIGH = 150;
/** The arrows on the ice before it: how far apart, how many, how far before its bow the first one is,
 * and how big beside those of the giant wheel. */
const WAYS = { apart: 110, n: 6, first: 50, big: 0.8 } as const;
/** So many seconds from one puff to the next; and how hard it is seen to work, 0 to 1: hardly by whoever
 * steers it, who has to see where they go. */
const PUFFS = { waits: 0.5, sails: 0.07, hard: 1, own: 0.05, lies: 0.1 } as const;

/** What there is to be seen of the icebreakers. */
export class Look {
  private readonly quiet = new WeakMap<Ship, number>();

  constructor(private readonly game: Game) {}

  draw(r: Renderer, ship: Ship): void {
    const { does, by, z } = ship;
    if (does === 'away') return;
    const { game } = this;
    const { world, me } = game;
    let { x, y, a } = ship;
    const steers = by === me && does === 'sails';
    if (steers) {
      // one's own goes along with what is shown of whoever steers it
      const v = game.shown();
      a = v.a;
      [x, y] = [v.x + Math.cos(a) * HELM.back, v.y + Math.sin(a) * HELM.back];
    }
    if (does !== 'waits') {
      const near = r.knows(about(x, y, R), HIGH);
      if (r.sees(x, y, 40, R * 1.1)) {
        r.cut = near && by !== me && r.before(x, y, R);
        // what of it is under the ice is not to be seen over it as well, upside down
        r.sunk = z < 0;
        const { h } = world.model('icebreaker');
        const m = ship.frame(x, y, a);
        if (near) r.draw(h, m);
        else world.afar(world.model('icebreaker'), h, m, x, y);
        r.cut = r.sunk = false;
      }
      if (does === 'sails') this.arrows(r, ship, x, y, a);
    }
    if (z > -40 && does !== 'rises') this.smokes(ship, x, y, a);
  }

  /** Arrows on the ice: this is where it goes. */
  private arrows(r: Renderer, ship: Ship, x: number, y: number, a: number): void {
    const { game } = this;
    const { world, bout } = game;
    const { apart, n, first, big } = WAYS;
    const look = world.model(`wheel-way${ownerOf(game, ship.who)}`).h;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const size = sizeOf('wheel-way') * big;
    // they lie still, and it goes over them
    const on = (HULL.bow + first) / apart;
    const late = (ship.v * game.time * 0.4) % apart;
    for (let i = 0; i < n; i++) {
      const far = (Math.ceil(on) + i) * apart - late;
      const [px, py] = [x + c * far, y + s * far];
      if (far < HULL.bow + 20 || bout!.arena.inside(px, py) < 30) continue;
      const k = size * Math.min(1, (HULL.bow + first + n * apart - far) / (apart * 2.4));
      r.draw(
        look,
        chain(
          translation(px, py, world.height(px, py) + 0.7),
          rotation(2, a),
          scaling(k, k, 1),
          translation(-WAY.long / 2, -WAY.wide / 2, 0),
        ),
      );
    }
  }

  private smokes(ship: Ship, x: number, y: number, a: number): void {
    const { fx, time } = this.game;
    if (time < (this.quiet.get(ship) ?? 0) || !fx.seen(x, y)) return;
    const sails = ship.does === 'sails';
    const hard = !sails ? PUFFS.lies : ship.by === this.game.me ? PUFFS.own : PUFFS.hard;
    this.quiet.set(ship, time + (sails ? PUFFS.sails : PUFFS.waits));
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const { back, aside, high } = CHIMNEYS;
    for (const q of [-1, 1])
      smokes(
        fx,
        x - c * back - s * aside * q,
        y - s * back + c * aside * q,
        ship.z + high,
        hard,
        c * ship.v,
        s * ship.v,
      );
  }
}
