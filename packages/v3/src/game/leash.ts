import { sq } from '../engine/exact';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { cord, frays } from '../fx/leash';
import type { Solid } from '../world/solid';
import type { Bout, Hit } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** Whom a block was on that came along a line, as `PLANETS` is in scrap.ts, where the others under 0 are. */
export const LINES = -4;
/** Two of a side, one of whom somebody drives, are on one leash as soon as they are no further from one another than
 * `hitches`, and until they are further than `most`, or so much higher than one another. More: there is one more
 * often, and it sweeps up more. How high over the ground it is, and how much lower it catches things too. */
const LONG = { hitches: 300, most: 420, least: 52, higher: 90, up: 14, low: 8 } as const;
/** For so many seconds after it came off there is none between the same two. */
const RESTS = 1.2;
/** Whoever has it go by so far under their wheels, or that far over their roof, does not touch it: one jumps over it,
 * as one does over a wave (`Waves`), but not by hopping a little. */
const CLEARS = { under: 56, over: 14 } as const;
/** What it does to somebody of the others who runs into it, or is run into by it, or goes by it so near that it `gets`
 * them, no slower than `from` across it:
 * what part of a pile comes off, how much harm it does, how high they go up, and how much of the way of the leash
 * they go on with; and not again to the same one for so many seconds. Where the two let themselves fall straight down
 * it comes down on whoever is under it, faster than `falls`, and that is as much as if it went that fast across them. */
const TRIPS = {
  gets: 24,
  from: 60,
  falls: 300,
  harm: 0.16,
  up: 150,
  on: 0.6,
  rests: 3.2,
  stalls: 0.07,
} as const;
const HIT: Hit = { part: 0.34, least: 16, hard: 150, spoils: 0.85 };
/** Through what is big it is drawn like a wire through cheese: how thick a slice is out of it, how far apart the
 * bites are that make it, and how many seconds there are between two of them. */
const CUTS = { r: 8, every: 10, rests: 0.07 } as const;
/** What the others have brought home it saws a slice out of: how far up it gets as that hangs over it, how thick the
 * slice is, how many seconds there are between two bites of it, how many cubes each of those has at the most, and no
 * slower than that does it cut. More: it is worth more to go there with a mate. */
const SAWS = { over: 48, r: 21, rests: 0.04, most: 44, from: 110 } as const;
/** How wide a strip of what lies about it takes along, how fast that flies up, and how many of it a step, if it is no
 * higher over the ground than `low`. */
const RAKES = { wide: 12, up: 120, most: 14, low: 60 } as const;
/** All that a mate has on it whom nobody drives runs along it to whoever does, from so many seconds on: that part of
 * what it has a second, no fewer than `least` and no more than `most`. More: one gets what a mate has sooner, and it is
 * a thicker stream. */
const GIVES = { after: 0.4, part: 0.7, least: 24, most: 130 } as const;
/** There are so many times as many cubes in whatever stood there as anybody else gets out of it, and so many more times
 * the further their side is `behind`. More: the two are worth more together than each by itself, as a mate on a leash
 * gets less than one that goes where it likes; of all numbers it is this one that turns who wins. */
const WORTH = { each: 2.4, behind: 4 } as const;
/** With so many cubes in it something is as great a thump as there is. */
const HEFT = 300;
/** How long it trembles after something ran into it, in seconds. */
const TREMBLES = 0.7;

/** Between two of them. */
export interface Leash {
  /** Whoever drives, whose is all that it sweeps up; and the one at the other end: if somebody drives that one too,
   * what is nearer to them is theirs. */
  readonly by: Vehicle;
  readonly mate: Vehicle;
  /** For how many seconds it has been there; and for how many it trembles yet, and from where on. */
  t: number;
  shakes: number;
  at: number;
  /** What part of the next cube is on its way along it. */
  due: number;
  /** How far beside itself it was drawn there by whoever ran into it, up as well. */
  pull: Vec3;
  /** When it has the next bite of what the others have brought home, and where along it, 0 to 1. */
  bites: number;
  saw: number;
}

/** Whose is what it gets hold of so far along it, 0 to 1. */
const whose = ({ by, mate }: Leash, k: number): Vehicle => (mate.driven && k > 0.5 ? mate : by);

/** How far it is from the middle of one to its hull, that way. */
export function rim({ a, spec }: Vehicle, way: number): number {
  const { long, wide } = spec.hull;
  const [c, s] = [Math.abs(Math.cos(way - a)), Math.abs(Math.sin(way - a))];
  return Math.min(long / Math.max(0.01, c), wide / Math.max(0.01, s));
}

/**
 * Whoever drives and a mate who is near are on one leash. There is no button for it: whatever stands or lies between
 * the two is swept up and is for whoever drives, what is big is cut through, whoever is against them trips over it,
 * and what the mate has on it runs along it to them. So one drives for two: where one goes is where it goes.
 */
export class Leashes {
  readonly all: Leash[] = [];
  /** Until when it has nothing to do with somebody, or with something. */
  private readonly spared = new WeakMap<Vehicle | Solid, number>();
  /** When there last was one between two, by the one that nobody or somebody else drives. */
  private readonly came = new WeakMap<Vehicle, number>();

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** The one a vehicle is on, whichever end of it. */
  of(v: Vehicle): Leash | null {
    return this.all.find((l) => l.by === v || l.mate === v) ?? null;
  }

  step(dt: number): void {
    this.lets();
    if (!this.bout.over) this.hitches();
    for (const l of this.all) {
      l.t += dt;
      l.shakes = Math.max(0, l.shakes - dt);
      if (this.bout.over) continue;
      this.sweeps(l);
      this.gives(l, dt);
    }
  }

  /** What a mate gets is for whoever drives, one cube after another. */
  private gives(l: Leash, dt: number): void {
    const { game, bout } = this;
    const { by, mate } = l;
    const { load } = mate;
    if (mate.driven || !load || load.out || !load.on || by.load!.full || l.t < GIVES.after) return;
    l.due += Math.max(GIVES.least, Math.min(GIVES.most, load.n * GIVES.part)) * dt;
    if (l.due < 1) return;
    const [a, b] = this.ends(l);
    const long = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    const [c, s] = [(a[0] - b[0]) / long, (a[1] - b[1]) / long];
    for (; l.due >= 1 && load.on; l.due--) {
      const { m, own } = load.loses(load.on - 1);
      const on: Vec3 = [mate.vx + c * 200, mate.vy + s * 200, 40];
      bout.scrap.throws(b, on, m, own, 0, LINES, game.who(by));
    }
  }

  /** Whether somebody has only just gone over one. */
  spares(o: Vehicle): boolean {
    return this.game.time < (this.spared.get(o) ?? 0);
  }

  /** Whether two can be on one now: not while a road of its own blocks takes one of them up over it all (roads.ts), or
   * the line would hang down from there right before the eyes of whoever drives. */
  private can(a: Vehicle, b: Vehicle, far: number): boolean {
    if (!a.alive || !b.alive || a.taken || b.taken || a.team !== b.team) return false;
    if (a.road || b.road) return false;
    const off = Math.hypot(a.x - b.x, a.y - b.y);
    return off < far && Math.abs(a.z - b.z) < LONG.higher;
  }

  /** It comes off where they are too far from one another. */
  private lets(): void {
    const { game } = this;
    for (const l of [...this.all]) {
      const { by, mate } = l;
      if (by.driven && this.can(by, mate, LONG.most) && this.bout.wings.holds(by, mate)) continue;
      this.all.splice(this.all.indexOf(l), 1);
      this.came.set(mate, game.time);
      const [a, b] = this.ends(l);
      frays(game.fx, a, b, this.bout.colour(by));
    }
  }

  private hitches(): void {
    const { game, all } = this;
    // (whoever is new here gets it out of a present: unpacks.ts)
    if (this.bout.present?.holds('leash')) return;
    for (const by of game.people)
      for (const mate of game.vehicles) {
        if (mate === by || !this.can(by, mate, LONG.hitches)) continue;
        if (all.some((l) => (l.by === by && l.mate === mate) || (l.by === mate && l.mate === by)))
          continue;
        if (!this.bout.wings.holds(by, mate)) continue;
        if (game.time < (this.came.get(mate) ?? -9) + RESTS) continue;
        if (this.bout.housed(by, by.x, by.y) || this.bout.housed(mate, mate.x, mate.y)) continue;
        const pull: Vec3 = [0, 0, 0];
        all.push({ by, mate, t: 0, shakes: TREMBLES, at: 1, due: 0, pull, bites: 0, saw: 0 });
        // (`voice` 0 is as good as none: it snaps tight)
        game.noise('leash', mate.x, mate.y, by === game.me ? 0.6 : 0.2, 0.01);
      }
  }

  /** Where it begins and ends: at the hulls of the two; `shown`: where the picture has them. */
  ends({ by, mate }: Leash, shown = false): [Vec3, Vec3] {
    const [p, q] = shown ? [this.game.shown(by), this.game.shown(mate)] : [by, mate];
    const way = Math.atan2(q.y - p.y, q.x - p.x);
    const [c, s] = [Math.cos(way), Math.sin(way)];
    const [m, n] = [rim(p, way), rim(q, way)];
    return [
      [p.x + c * m, p.y + s * m, p.z + LONG.up],
      [q.x - c * n, q.y - s * n, q.z + LONG.up],
    ];
  }

  /** All that is in its way there, or runs into it. */
  private sweeps(l: Leash): void {
    const { game, bout } = this;
    const { by, mate } = l;
    const [a, b] = this.ends(l);
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const long = Math.hypot(dx, dy);
    if (long < LONG.least) return;
    /** How fast it goes there. */
    const goes = (k: number): readonly [number, number] => [
      by.vx + (mate.vx - by.vx) * k,
      by.vy + (mate.vy - by.vy) * k,
    ];
    const things: [Solid, number][] = [];
    game.world.near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, long / 2, (s) => {
      const { hold, launches, tough } = s.model.kind;
      if (hold === 'none' || hold === 'soft' || launches || tough || bout.rim(s)) return;
      if (game.time < (this.spared.get(s) ?? 0)) return;
      const met =
        s.way(...a, ...b) ?? s.way(a[0], a[1], a[2] - LONG.low, b[0], b[1], b[2] - LONG.low);
      if (met) things.push([s, met.t]);
    });
    for (const [s, k] of things) this.catches(l, s, k, a, b, goes(k));
    this.rakes(l, a, b, goes(0.5));
    if (game.time >= l.bites && Math.hypot(...goes(0.5)) > SAWS.from) this.saws(l, a, b);
    for (const o of game.vehicles) {
      if (!o.alive || o.safe > 0 || !bout.foes(by, o)) continue;
      if (bout.housed(o, o.x, o.y) || this.spares(o)) continue;
      const k = ((o.x - a[0]) * dx + (o.y - a[1]) * dy) / sq(long);
      if (k < 0.04 || k > 0.96) continue;
      const z = a[2] + (b[2] - a[2]) * k - o.z;
      if (z < o.spec.hull.low - CLEARS.under || z > o.spec.hull.high + CLEARS.over) continue;
      const [nx, ny] = [-dy / long, dx / long];
      const off = (o.x - a[0]) * nx + (o.y - a[1]) * ny;
      if (Math.abs(off) > rim(o, Math.atan2(ny, nx)) + TRIPS.gets) continue;
      const [vx, vy] = goes(k);
      const across = (vx - o.vx) * nx + (vy - o.vy) * ny;
      const falls = -by.vz - (mate.vz - by.vz) * k > TRIPS.falls ? TRIPS.falls : 0;
      const fast = Math.max(Math.abs(across), falls);
      if (fast < TRIPS.from) continue;
      this.trips(l, o, k, [nx * Math.sign(across), ny * Math.sign(across)], fast);
    }
  }

  /** What lies there loose goes along with it. */
  private rakes(l: Leash, a: Vec3, b: Vec3, on: readonly [number, number]): void {
    const { scrap } = this.bout;
    const { wide, most, up, low } = RAKES;
    const mid = this.game.world.surface((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    if ((a[2] + b[2]) / 2 - mid > low) return;
    const parts = l.mate.driven ? 2 : 1;
    for (let i = 0; i < parts; i++) {
      const at = (k: number): readonly [number, number] => [
        a[0] + ((b[0] - a[0]) * k) / parts,
        a[1] + ((b[1] - a[1]) * k) / parts,
      ];
      scrap.rakes(...at(i), ...at(i + 1), wide, most, ...on, up, whose(l, (i + 0.5) / parts));
    }
  }

  /** What the others have brought home, wherever it goes through that or close under it. */
  private saws(l: Leash, a: Vec3, b: Vec3): void {
    const { game, bout } = this;
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const long = Math.hypot(dx, dy);
    for (const p of bout.planets) {
      if (p.k === l.by.team || !p.n) continue;
      const mid = ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / sq(long);
      const off = Math.hypot(a[0] + dx * mid - p.x, a[1] + dy * mid - p.y);
      if (off > p.r) continue;
      const half = Math.sqrt(sq(p.r) - sq(off)) / long;
      const [from, till] = [Math.max(0, mid - half), Math.min(1, mid + half)];
      if (from >= till) continue;
      // now here, now there, all along it and up into it
      l.bites = game.time + SAWS.rests;
      l.saw = (l.saw + 0.618) % 1;
      const k = from + (till - from) * l.saw;
      const up = SAWS.over * ((l.saw * 7.3) % 1);
      const [x, y, z] = [a[0] + dx * k, a[1] + dy * k, a[2] + dz * k + up];
      const by = whose(l, k);
      const n = bout.scrap.grabs(x, y, z, SAWS.r, SAWS.most, by);
      if (!n) continue;
      if (l.shakes < TREMBLES * 0.8) {
        game.noise('cut', x, y, by === game.me ? 0.9 : 0.4);
        game.noise('spill', x, y, by === game.me ? 0.8 : 0.4);
      }
      game.fx.jolt(x, y, 1 + n * 0.03);
      // it is caught in there, and bent up by that
      [l.shakes, l.at, l.pull] = [TREMBLES, (from + till) / 2, [0, 0, SAWS.over * 0.7]];
    }
  }

  /** Something that stands there. */
  private catches(
    l: Leash,
    s: Solid,
    k: number,
    a: Vec3,
    b: Vec3,
    [vx, vy]: readonly [number, number],
  ): void {
    const { game, bout } = this;
    const by = whose(l, k);
    const { hold, bursts, snaps } = s.model.kind;
    const at: Vec3 = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    s.by = game.who(by);
    const worth = WORTH.each + WORTH.behind * bout.evens.behind(by);
    const heft = Math.min(1, bout.chains.swept(by, s, worth) / HEFT);
    [s.blowX, s.blowY] = [vx * 0.8, vy * 0.8];
    this.plucks(l, k, 0.4 + heft * 0.6);
    // nobody feels it who drives but by the thump of it: what it takes hold of never holds them back
    if (heft > 0.2 && game.fx.seen(at[0], at[1])) bang(game.fx, ...at, 0.35 + heft * 0.45);
    game.fx.jolt(at[0], at[1], 1 + heft * 3);
    if (by === game.me) game.felt = Math.max(game.felt, 0.2 + heft * 0.4);
    if (bursts) return game.goUp(s, 0.03, by);
    if (hold === 'loose' || snaps) {
      game.noise('crash', at[0], at[1], by === game.me ? 0.6 : 0.3);
      if (snaps) game.noise('leaves', at[0], at[1], 0.6);
      return game.ruins.crumble(s);
    }
    // from where it gets in to where it comes out again
    this.spared.set(s, game.time + CUTS.rests);
    const back = s.way(...b, ...a);
    const till = back ? 1 - back.t : k;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(((till - k) * long) / CUTS.every));
    const told = bout.scrap.along(s, vx * 0.7, vy * 0.7);
    let lost = false;
    for (let i = 0; i <= n; i++) {
      const on = k + ((till - k) * i) / n;
      const [x, y] = [a[0] + (b[0] - a[0]) * on, a[1] + (b[1] - a[1]) * on];
      if (s.bite(x, y, at[2], CUTS.r, told)) lost = true;
    }
    if (!lost) return;
    game.noise('cut', at[0], at[1], by === game.me ? 0.9 : 0.5);
    game.mender.mend(s, 'floor');
  }

  /** Somebody who is against them: over it they go. */
  private trips(l: Leash, o: Vehicle, k: number, [cx, cy]: [number, number], fast: number): void {
    const { game, bout } = this;
    const by = whose(l, k);
    this.spared.set(o, game.time + TRIPS.rests);
    const { x, y, z } = o;
    const had = Math.max(1, o.load!.n);
    const hard = Math.min(1.4, 0.6 + fast / 500);
    bout.hits(o, by, HIT, x + cx * 10, y + cy * 10, z, hard);
    bout.pays(by, o, Math.floor(had * HIT.part * hard));
    const { mass } = o.spec;
    // on with it, as far as that goes the other way
    o.knock(x, y, cx * fast * TRIPS.on * mass, cy * fast * TRIPS.on * mass);
    o.trips(Math.atan2(-cy, -cx), TRIPS.up / Math.sqrt(Math.sqrt(mass)));
    game.harm(o, TRIPS.harm * hard, by);
    this.plucks(l, k, 1);
    // it has hold of them for a moment, wherever they are: one sees what tripped them
    const [a, b] = this.ends(l);
    l.pull = [
      x - a[0] - (b[0] - a[0]) * k,
      y - a[1] - (b[1] - a[1]) * k,
      z + 12 - a[2] - (b[2] - a[2]) * k,
    ];
    game.noise('leash', x, y, by === game.me ? 1 : 0.5, 1);
    game.noise('punch', x, y, by === game.me ? 0.8 : 0.4);
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z + 10, 0.9);
    game.fx.jolt(x, y, 4);
    if (l.by !== game.me && l.mate !== game.me) return;
    game.felt = 1;
    game.stalls(TRIPS.stalls);
    // one hears that it went well, also where one does not see it
    game.crows(by, 0.9);
  }

  private plucks(l: Leash, k: number, much: number): void {
    if (l.shakes >= TREMBLES * much) return;
    [l.shakes, l.at, l.pull] = [TREMBLES * much, k, [0, 0, 0]];
  }

  draw(r: Renderer): void {
    const { game, bout } = this;
    for (const l of this.all) {
      const [a, b] = this.ends(l, true);
      cord(r, a, b, {
        m: bout.colour(l.by),
        out: Math.min(1, l.t / 0.22),
        shakes: l.shakes / TREMBLES,
        at: l.at,
        pull: l.pull,
        time: game.time,
        floor: (x, y) => game.world.surface(x, y),
      });
    }
  }

  *print(): Generator<number> {
    yield this.all.length;
    for (const { t, by, mate, saw } of this.all)
      for (const n of [t, this.game.who(by), this.game.who(mate), saw]) yield n;
  }
}
