import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { sweeps, wall } from '../fx/arsenal';
import type { Solid } from '../world/solid';
import type { Hit } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';
import type { Coming } from './wonder';

/** How a wave goes out: from so near to its middle, that fast, as far as this; and how high up one
 * has to be for it to go by under them. */
const GOES = { from: 26, fast: 560, reach: 400, high: 24 } as const;
/** What part of what one carries comes off as it goes over them, and how many cubes more; how hard
 * they fly, and what part of them is for whoever struck the drum. What is left of it at the end of
 * its way. */
const HIT: Hit = { part: 0.42, least: 30, hard: 260, spoils: 0.8 };
const ENDS = 0.6;
/** How hard it throws them up and out, and what it does to their frame. */
const BLOWS = { up: 235, on: 260, harm: 0.16 } as const;
/** What is small goes to cubes under it, so far off its middle and so many things at the most; and
 * whoever strikes the drum hops with it. */
const BREAKS = { reach: 200, most: 9 } as const;
const HOPS = 105;
/** What lies about and is nobody's it drives before it, and then all of that comes to whoever struck
 * the drum: so many cubes at the most, looked for every so many steps, and how hard they fly. */
const SWEEPS = { most: 130, every: 4, on: 330, up: 130 } as const;

interface Wave {
  readonly by: Vehicle;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly at: number;
  readonly hit: Set<Vehicle>;
  /** How far out it has swept, and how many cubes it may still take along. */
  swept: number;
  left: number;
  n: number;
  /** What stands in its way that it breaks, the nearest first. */
  readonly breaks: { readonly s: Solid; readonly far: number }[];
}

/**
 * Waves that go out over the ground from whoever strikes the drum over their nose: whoever they go
 * under is thrown up and loses a good part of what they carry. One jumps over them. Missiles that
 * they meet go off.
 */
export class Waves {
  private readonly all: Wave[] = [];

  constructor(private readonly game: Game) {}

  clear(): void {
    this.all.length = 0;
  }

  lets(by: Vehicle): void {
    const { game } = this;
    const { x, y } = by;
    const z = game.world.surface(x, y);
    const breaks: { s: Solid; far: number }[] = [];
    game.world.near(x, y, BREAKS.reach, (s) => {
      const { hold, bursts, snaps, tough, launches } = s.model.kind;
      if (tough || launches || !(hold === 'loose' || snaps || bursts) || game.bout!.rim(s)) return;
      breaks.push({ s, far: Math.hypot(s.x - x, s.y - y) });
    });
    breaks.sort((a, b) => a.far - b.far).splice(BREAKS.most);
    this.all.push({
      by,
      x,
      y,
      z,
      at: game.time,
      hit: new Set(),
      breaks,
      swept: 0,
      left: SWEEPS.most,
      n: 0,
    });
    by.toss(HOPS, 0, 0);
    game.noise('shock', x, y, by === game.me ? 1 : 0.85);
    game.fx.jolt(x, y, 9);
    game.world.gust(x, y, 26, game.time);
    if (by === game.me) game.felt = 1;
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z + 14, 1.2);
  }

  private far({ at }: Wave): number {
    return GOES.from + GOES.fast * (this.game.time - at);
  }

  /** The one that is under a vehicle first: where it comes from, and in how many seconds it is
   * there. */
  comes(v: Vehicle): Coming | null {
    let first: Coming | null = null;
    for (const w of this.all) {
      if (w.hit.has(v) || !this.game.foes(w.by, v)) continue;
      const far = Math.hypot(v.x - w.x, v.y - w.y) - v.spec.hull.wide;
      const t = (far - this.far(w)) / GOES.fast;
      if (far < GOES.reach && t >= 0 && (!first || t < first.in)) first = { x: w.x, y: w.y, in: t };
    }
    return first;
  }

  step(): void {
    const { game } = this;
    for (const w of [...this.all]) {
      const r = this.far(w);
      if (r > GOES.reach) {
        this.all.splice(this.all.indexOf(w), 1);
        continue;
      }
      game.arms.missiles.shaken(w.x, w.y, w.z, r);
      while (w.breaks[0] && w.breaks[0].far < r) this.breaks(w, w.breaks.shift()!.s);
      for (const v of game.vehicles) this.goes(w, v, r);
      this.sweeps(w, r);
      if (!game.fx.seen(w.x, w.y)) continue;
      for (let i = 0; i < 5; i++) {
        const a = game.chance() * Math.PI * 2;
        const [x, y] = [w.x + Math.cos(a) * r, w.y + Math.sin(a) * r];
        sweeps(game.fx, x, y, game.world.surface(x, y), game.world.land.top(x, y), a);
      }
    }
  }

  /** What lies in its way goes along with it, and is whoever's that struck the drum. */
  private sweeps(w: Wave, r: number): void {
    if (w.n++ % SWEEPS.every || w.left <= 0) return;
    const { scrap } = this.game.bout!;
    w.left -= scrap.sweeps(w.x, w.y, w.swept, r, w.left, SWEEPS.on, SWEEPS.up, w.by);
    w.swept = r;
  }

  /** It breaks something small on its way. */
  private breaks({ x, y, by }: Wave, s: Solid): void {
    const { game } = this;
    if (s.gone) return;
    s.by = game.who(by);
    [s.blowX, s.blowY] = [(s.x - x) * 2, (s.y - y) * 2];
    if (s.model.kind.bursts) game.goUp(s, 0.05 + game.roll() * 0.1, by);
    else game.ruins.crumble(s);
  }

  /** Whether it is under somebody now, and what that does to them. */
  private goes(w: Wave, v: Vehicle, r: number): void {
    const { game } = this;
    const bout = game.bout!;
    if (w.hit.has(v) || !v.alive || v.safe > 0 || !game.foes(w.by, v)) return;
    const [dx, dy] = [v.x - w.x, v.y - w.y];
    const far = Math.hypot(dx, dy) || 1;
    if (far - v.spec.hull.wide > r) return;
    w.hit.add(v);
    if (v.z - game.world.surface(v.x, v.y) > GOES.high || bout.housed(v, v.x, v.y)) return;
    const k = 1 - (1 - ENDS) * Math.min(1, far / GOES.reach);
    bout.hits(v, w.by, HIT, v.x - (dx / far) * 20, v.y - (dy / far) * 20, v.z, k);
    const much = Math.sqrt(v.spec.mass);
    v.knock(v.x, v.y, (dx / far) * BLOWS.on * k * much, (dy / far) * BLOWS.on * k * much);
    v.toss((BLOWS.up * k) / much, (game.roll() - 0.5) * 5, (game.roll() - 0.5) * 6);
    if (game.fx.seen(v.x, v.y)) bang(game.fx, v.x, v.y, v.z + 10, 0.8);
    game.noise('punch', v.x, v.y, v === game.me || w.by === game.me ? 1 : 0.6);
    if (v === game.me) game.felt = 1;
    game.harm(v, BLOWS.harm, w.by);
  }

  draw(r: Renderer): void {
    const { game } = this;
    for (const w of this.all) {
      const far = this.far(w);
      wall(
        r,
        [w.x, w.y],
        (x, y) => game.world.surface(x, y),
        far,
        far / GOES.reach,
        game.bout!.colour(w.by),
      );
    }
  }

  *print(): Generator<number> {
    for (const { x, y, at } of this.all) for (const n of [x, y, at]) yield n;
  }
}
