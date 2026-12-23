import { GARAGE } from './garage';
import { DT, type Game } from './game';
import { bump, type Touch } from './touching';
import type { Floor, Vehicle } from './vehicle';

/** How much of its height is left of one that is driven over. */
const FLAT = 0.86;
/** How fast one must go, and come at the other, to get up on it, and how nearly nose first. */
const CLIMB = { goes: 45, comes: 9, straight: 0.6 } as const;
/** What it does to the one below: at once, and how hard each wheel holds it down and back. */
const LOAD = { harm: 0.2, down: 260, back: 0.5 } as const;
/** How often blocks are ground out of it, and how big a bite; less out of one that somebody drives. */
const GRIND = { every: 0.09, bite: 4.4, driver: 2.9 } as const;
/** Seconds before somebody who drives is driven over again. */
const MERCY = 10;

/** How high a wheel that is so big stands on a vehicle at a place: on its roof, or on its way up
 * over the edge, round as it is. */
function roof(o: Vehicle, wheel: number, x: number, y: number): number {
  const [c, s] = [Math.cos(o.a), Math.sin(o.a)];
  const [dx, dy] = [x - o.x, y - o.y];
  const { long, wide, high } = o.spec.hull;
  const off = Math.hypot(
    Math.max(0, Math.abs(dx * c + dy * s) - long),
    Math.max(0, Math.abs(dy * c - dx * s) - wide),
  );
  if (off >= wheel) return -Infinity;
  return o.z + high * FLAT - wheel + Math.sqrt(wheel * wheel - off * off);
}

/**
 * One on wheels as high as a car does not bump into what is lower and lighter: it climbs up on it,
 * squashes it and comes down on the other side.
 */
export class Rolling {
  /** When whoever drives in it was last driven over, by what it is called; and when a vehicle last
   * lost blocks to a wheel. */
  private readonly last = new Map<Vehicle['name'], number>();
  private readonly cool = new Map<Vehicle, number>();

  constructor(private readonly game: Game) {}

  clear(): void {
    this.last.clear();
    this.cool.clear();
  }

  /** What the wheels of one stand on: the ground, or whoever is under them. */
  under(v: Vehicle, floor: Floor): Floor {
    const { over, spec } = v;
    if (!over) return floor;
    return (x, y) => Math.max(floor(x, y), roof(over, spec.wheel, x, y));
  }

  /** Whether one goes up on another that it ran into (`t`, as it felt it) and not just bumps it. */
  begins(v: Vehicle, o: Vehicle, { nx, ny, v: speed }: Touch): boolean {
    const { game } = this;
    const { climbs, mass } = v.spec;
    if (o.spec.hull.high > climbs || o.spec.mass >= mass || v.over || o.safe > 0) return false;
    if (!game.foes(v, o)) return false;
    if (v.ahead < CLIMB.goes || speed < CLIMB.comes) return false;
    if (-(nx * Math.cos(v.a) + ny * Math.sin(v.a)) < CLIMB.straight) return false;
    if (o.driven) {
      if (game.time - (this.last.get(o.name) ?? -MERCY) < MERCY) return false;
      this.last.set(o.name, game.time);
    }
    v.over = o;
    const mine = v === game.me;
    if (mine || o === game.me) {
      const [up, low] = [GARAGE[v.name].dog, GARAGE[o.name].dog];
      game.news.push(
        mine
          ? { text: `${low} SQUASHED`, tone: 'good' }
          : { text: `SQUASHED BY ${up}`, tone: 'bad' },
      );
      game.felt = Math.max(game.felt, 0.8);
    }
    game.noise('crash', o.x, o.y);
    game.fx.jolt(o.x, o.y, 4);
    game.harm(o, LOAD.harm, v);
    return true;
  }

  /** One on top of another, for a step: whether it still is. */
  goes(v: Vehicle, o: Vehicle): boolean {
    if (v.over !== o) return false;
    if (!v.alive || !o.alive || !bump(v, o, Infinity)) {
      v.over = null;
      return false;
    }
    const { game } = this;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    let on = 0;
    let least = Infinity;
    let [px, py, pz] = [0, 0, 0];
    for (const f of v.spec.feet) {
      const [x, y] = [v.x + c * f.x - s * f.y, v.y + s * f.x + c * f.y];
      const z = roof(o, v.spec.wheel, x, y);
      if (z < o.z + 4 || v.z > z + 3) continue;
      on++;
      // where it bites: the wheel that is most nearly over the middle
      const far = Math.hypot(x - o.x, y - o.y);
      if (far < least) [least, px, py, pz] = [far, x, y, z];
    }
    if (!on) return true;
    const keep = Math.exp(-LOAD.back * on * DT);
    o.vx *= keep;
    o.vy *= keep;
    o.vz -= LOAD.down * on * DT;
    if (game.time < (this.cool.get(o) ?? 0)) return true;
    this.cool.set(o, game.time + GRIND.every);
    const { fx } = game;
    if (fx.seen(px, py)) fx.sparks(px, py, pz, 5, v.vx * 0.4, v.vy * 0.4);
    fx.jolt(px, py, 1.2);
    game.noise('crash', px, py, 0.45);
    // between the wheel and the middle: that is where there is something to grind
    game.scrape(
      o,
      px + (o.x - px) * 0.3,
      py + (o.y - py) * 0.3,
      pz,
      o.driven ? GRIND.driver : GRIND.bite,
      v.vx * 0.35,
      v.vy * 0.35,
      v,
    );
    return true;
  }
}
