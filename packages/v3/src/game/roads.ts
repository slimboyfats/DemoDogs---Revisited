import type { Renderer } from '../engine/renderer';
import { Paving } from '../fx/roads';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Controls, Floor, Vehicle } from './vehicle';

/**
 * What a road out of one's own blocks is like. It takes `least` of them, and one has to be `from.up`
 * over the ground and as fast as `from.fast`, with so much in the tank, for it to begin; slower than
 * `slow` nothing holds it up.
 */
const ROADS = {
  least: 30,
  from: { up: 9, fast: 130, tank: 0.1 },
  slow: 70,
  /** How far over the ground it goes on level, here and where a jump goes over half of the arena. Higher:
   * one sees more and nobody gets there, but it takes longer to be down again. */
  high: { earth: 100, moon: 150 },
  /** How much it goes up with each block of way, and down once BOOST is let go. As it begins it goes on
   * the way one flies, up or down, but no steeper than `most`. More of `sinks`: more of a slide. */
  climbs: 0.18,
  sinks: 0.33,
  most: 0.55,
  /** How much its slope may change in a second, and how soon it does: less is a longer curve. */
  bends: 1.5,
  soon: 7,
  /** So many blocks before it is as high as it goes it begins to be level, and so far over the ground
   * it begins to lie down on that. */
  levels: 70,
  flares: 60,
  /** It ends as low as this; and before one's own dome it leads down by so much for each block of way, to
   * be there so many blocks before that. */
  ends: 3,
  home: { sinks: 0.27, before: 60 },
} as const;

/** A road that somebody has under them. */
export interface Road {
  /** Where it is right under whoever drives on it, which way it goes there, and how much it goes up
   * with each block of that way. */
  x: number;
  y: number;
  z: number;
  c: number;
  s: number;
  way: number;
  /** How fast that takes them up, and how far over the ground it is there. */
  lifts: number;
  high: number;
  /** Whether it is to go on. */
  on: boolean;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/**
 * Whoever holds BOOST after a jump and has blocks on has those lay a road under their wheels: it goes up
 * and on over all that is in the way, wherever they steer, for as long as there is boost, and leads down
 * to the ground again once they let go. The blocks stay theirs all the while: they come back from behind
 * as one has gone over them, and are laid down again ahead. A blow breaks it, and one falls. Only who
 * drives has that, so nobody has more to look at because of it; and nobody else drives on it.
 */
export class Roads {
  private readonly paving: Paving;
  /** What the wheels stand on that were asked for last. */
  private road: Road | null = null;
  private floor: Floor = () => 0;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {
    this.paving = new Paving(game, this);
  }

  /** `?drive=none` is for whoever plays by themselves: friends have to have one and the same round. */
  get none(): boolean {
    const { game } = this;
    return (!game.roads || game.lacks('road')) && !game.party;
  }

  /** What the wheels of one on a road stand on: that goes on as it does right under them. */
  under(road: Road, floor: Floor): Floor {
    [this.road, this.floor] = [road, floor];
    return this.plane;
  }

  private readonly plane: Floor = (x, y) => {
    const { x: px, y: py, z, c, s, way } = this.road!;
    return Math.max(this.floor(x, y), z + ((x - px) * c + (y - py) * s) * way);
  };

  /** Whether one could have a road under them now, if they asked for it. */
  may(v: Vehicle): boolean {
    const { up, fast, tank } = ROADS.from;
    if (this.none || !this.holds(v) || !v.flying || v.hops > 1) return false;
    return v.up > up && v.ahead > fast && (v.boost > tank || v.surge > 0);
  }

  /** Whether there is what it takes to have one. */
  private holds(v: Vehicle): boolean {
    const { load } = v;
    if (!v.driven || !load || load.out || load.on < ROADS.least) return false;
    if (v.slams || v.springs || v.flips > 0 || v.reels > 0 || v.taken || v.hook || v.over)
      return false;
    return this.bout.bone?.holder !== v;
  }

  /** Before each step of one that drives. */
  step(v: Vehicle, c: Controls, dt: number): void {
    const { road } = v;
    const { bout } = this;
    const has = c.boost && c.gas > 0 && (v.boost > 0 || v.surge > 0);
    const asks = has && !bout.over && !bout.domed(v, v.x, v.y);
    if (road) this.goes(v, road, c, asks, dt);
    else if (asks && this.may(v)) this.begins(v);
  }

  private begins(v: Vehicle): void {
    const { speed: fast } = v;
    const [c, s] = [v.vx / fast, v.vy / fast];
    const way = clamp(v.vz / fast, -ROADS.most, ROADS.most);
    const { x, y, z } = v;
    v.road = { x, y, z, c, s, way, lifts: way * fast, high: v.up, on: true };
    this.paving.begins(v, v.road);
  }

  private goes(v: Vehicle, road: Road, c: Controls, asks: boolean, dt: number): void {
    const { speed: fast } = v;
    const slams = this.game.world.air.slams;
    // JUMP is what it is in the air: over, or straight down
    const leaps = v.leaps(c) && (!slams || v.up > ROADS.least);
    if (leaps || fast < ROADS.slow || !this.holds(v)) {
      this.paving.ends(v, true);
      v.drops();
      return;
    }
    const far = Math.hypot(v.x - road.x, v.y - road.y);
    [road.x, road.y] = [v.x, v.y];
    [road.c, road.s] = [v.vx / fast, v.vy / fast];
    road.z += road.way * far;
    const ground = this.game.world.height(v.x, v.y);
    road.high = road.z - ground;
    road.on = asks;
    if (road.high < ROADS.ends) {
      if (!asks) {
        // it lies on the ground by now, and one just goes on
        this.paving.ends(v, false);
        v.road = null;
        return;
      }
      road.z = ground + ROADS.ends;
      road.high = ROADS.ends;
      road.way = Math.max(0, road.way);
    }
    road.way = this.leads(v, road.way, road.high, v.x, v.y, road.c, road.s, asks, dt);
    road.lifts = road.way * fast;
    this.paving.goes(v, road);
  }

  /** How much it goes up `dt` seconds further on, that high over a place and going that way, if it is to go
   * on or not: the looks of what is still ahead go by that too. */
  leads(
    v: Vehicle,
    way: number,
    high: number,
    x: number,
    y: number,
    c: number,
    s: number,
    on: boolean,
    dt: number,
  ): number {
    const { climbs, sinks, levels, flares, bends, soon, home } = ROADS;
    let to = -clamp(high / flares, 0.12, 1) * sinks;
    if (on) {
      let most: number = this.game.world.air.slams ? ROADS.high.moon : ROADS.high.earth;
      let goes = 0;
      const h = this.bout.home(v);
      if (h) {
        // lower and lower before one's own dome, to be down as one is home
        const [dx, dy] = [x - h.x, y - h.y];
        const far = Math.hypot(dx, dy);
        const there = Math.max(0, far - h.r - home.before) * home.sinks;
        if (there < most) {
          most = there;
          if (there) goes = ((dx * c + dy * s) / far) * home.sinks;
        }
      }
      to = clamp(goes + ((most - high) / levels) * climbs, -sinks, climbs);
    }
    return way + clamp((to - way) * soon, -bends, bends) * dt;
  }

  draw(r: Renderer): void {
    this.paving.draw(r);
  }

  *print(): Generator<number> {
    for (const { road } of this.game.vehicles)
      if (road) for (const n of [road.z, road.way]) yield n;
  }
}
