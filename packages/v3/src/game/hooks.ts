import { chain, rotation, translation, type Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { chainOf } from '../fx/arsenal';
import { MAGNET } from '../models/gadgets';
import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import type { Hit } from './bout';
import type { Game } from './game';
import type { Looks } from './sides';
import type { Prey, Vehicle } from './vehicle';
import type { Coming } from './wonder';

/** How one flies: how fast out, how far, and back; how hard it comes round after whoever it was thrown
 * at, in radians a second; how big what it gets hold of may lie beside it;
 * and for how many seconds it holds on before it comes back. */
const FLIES = { out: 1250, reach: 600, back: 1400, turns: 1.9, r: 26, holds: 0.1 } as const;
/** What part of what one carries it rips off, and how many cubes more: all of that is whoever's that
 * threw it. */
const HIT: Hit = { part: 0.45, least: 40, hard: 120, spoils: 1 };
/** How hard whoever it has got hold of is pulled that way, and up, and what their frame has of it. */
const PULLS = { on: 430, up: 95, harm: 0.1 } as const;
/** How big a lump it has out of what stands there, and out of what others have brought home, and how
 * many cubes that is at the most. */
const LUMP = { thing: 22, planet: 27, most: 170 } as const;

interface Flight {
  readonly by: Vehicle;
  /** Whom it was thrown at. */
  readonly on: Prey | null;
  /** Which way it goes, and where it is. */
  a: number;
  x: number;
  y: number;
  z: number;
  /** How far it still goes, until when it holds on to something, and whether it is on its way back. */
  left: number;
  held: number;
  back: boolean;
}

/**
 * Magnets on a chain: out one flies, and whoever it gets hold of has a good part of what they carry
 * ripped off, all of it for whoever threw it, and is pulled over there. What stands there loses a
 * lump, and so does what others have brought home.
 */
export class Hooks {
  private readonly all: Flight[] = [];

  constructor(
    private readonly game: Game,
    private readonly looks: Looks,
    /** Where it is bolted on: a place over a vehicle's nose, as it is now or as it is shown. */
    private readonly nose: (v: Vehicle, shown: boolean) => Vec3,
  ) {}

  clear(): void {
    this.all.length = 0;
  }

  throws(by: Vehicle, a: number): void {
    const { game } = this;
    const [x, y, z] = this.nose(by, false);
    this.all.push({ by, on: by.prey, a, x, y, z, left: FLIES.reach, held: 0, back: false });
    game.noise('hook', x, y, by === game.me ? 1 : 0.7);
  }

  /** The one that is on its way to a vehicle: where it is, and in how many seconds it has got hold of that.
   * There is no jumping over it. */
  comes(v: Vehicle): Coming | null {
    const f = this.all.find((o) => o.on === v && !o.back && this.game.foes(o.by, v));
    if (!f) return null;
    return { x: f.x, y: f.y, in: Math.hypot(v.x - f.x, v.y - f.y) / FLIES.out, stays: true };
  }

  /** Whether one of a vehicle's is out just now. */
  out(v: Vehicle): boolean {
    return this.all.some((f) => f.by === v);
  }

  step(dt: number): void {
    const { game } = this;
    for (const f of [...this.all]) {
      if (f.by.alive && this.flies(f, dt)) continue;
      this.all.splice(this.all.indexOf(f), 1);
      if (f.by === game.me) game.noise('clang', f.x, f.y, 0.5);
    }
  }

  private flies(f: Flight, dt: number): boolean {
    const { game } = this;
    if (game.time < f.held) return true;
    if (f.back) {
      const to = this.nose(f.by, false);
      const [dx, dy, dz] = [to[0] - f.x, to[1] - f.y, to[2] - f.z];
      const far = Math.hypot(dx, dy, dz);
      const on = (FLIES.back + f.by.speed) * dt;
      if (far <= on) return false;
      [f.x, f.y, f.z] = [f.x + (dx / far) * on, f.y + (dy / far) * on, f.z + (dz / far) * on];
      return true;
    }
    const on = FLIES.out * dt;
    const o = f.on;
    if (o?.alive) {
      // where they will be as it is there, seen from whoever threw it
      const t = Math.hypot(o.x - f.x, o.y - f.y) / FLIES.out;
      const [dx, dy] = [o.x + (o.vx - f.by.vx) * t - f.x, o.y + (o.vy - f.by.vy) * t - f.y];
      const off = turn(f.a, Math.atan2(dy, dx));
      const most = FLIES.turns * dt;
      if (Math.abs(off) < 1) f.a += Math.max(-most, Math.min(most, off));
    }
    const [c, s] = [Math.cos(f.a), Math.sin(f.a)];
    // it goes along with whoever threw it, and down to where those are that it is for
    f.x += c * on + f.by.vx * dt;
    f.y += s * on + f.by.vy * dt;
    const to = (o?.alive ? o.z + o.spec.mid : game.world.surface(f.x, f.y) + 16) + 2;
    f.z += Math.max(-260 * dt, Math.min(260 * dt, to - f.z));
    f.left -= on;
    if (this.gets(f)) [f.back, f.held] = [true, game.time + FLIES.holds];
    else if (f.left <= 0 || game.bout!.arena.inside(f.x, f.y) < 6) f.back = true;
    return true;
  }

  /** Whether it has got hold of something there, and what comes of that. */
  private gets(f: Flight): boolean {
    const { game } = this;
    const { by, x, y, z } = f;
    const bout = game.bout!;
    for (const v of game.vehicles) {
      if (!v.alive || v.safe > 0 || !game.foes(by, v)) continue;
      const { long, wide, high } = v.spec.hull;
      const room = FLIES.r + (long + wide) / 2 + v.load!.reach * 0.6;
      if (Math.hypot(v.x - x, v.y - y) > room) continue;
      if (z < v.z - 20 || z > v.z + Math.max(high, v.load!.box[3]) + 20) continue;
      this.rips(f, v);
      return true;
    }
    const n = bout.scrap.grabs(x, y, z, LUMP.planet, LUMP.most, by);
    if (n) {
      this.clamps(f, 1);
      return true;
    }
    let got: Solid | null = null;
    game.world.near(x, y, FLIES.r * 0.6, (s) => {
      const { hold } = s.model.kind;
      if (got || hold === 'none' || hold === 'soft' || bout.rim(s) || s.top < z - 14) return;
      got = s;
    });
    if (got) this.lumps(f, got);
    return got !== null;
  }

  private rips(f: Flight, v: Vehicle): void {
    const { game } = this;
    const { by } = f;
    const bout = game.bout!;
    this.clamps(f, 1);
    if (bout.housed(v, v.x, v.y)) return;
    bout.hits(v, by, HIT, f.x, f.y, f.z);
    // that fast over there and no faster, whichever way it went before
    const [dx, dy] = [by.x - v.x, by.y - v.y];
    const far = Math.hypot(dx, dy) || 1;
    const [c, s] = [dx / far, dy / far];
    const { mass } = v.spec;
    const hard = Math.max(0, PULLS.on / Math.sqrt(mass) - v.vx * c - v.vy * s) * mass;
    v.knock(v.x, v.y, c * hard, s * hard);
    v.toss(PULLS.up / Math.sqrt(mass), 0, (game.roll() - 0.5) * 3);
    if (v === game.me) {
      game.felt = 1;
      game.fx.shake += 7;
      game.news.push({ text: `HOOKED BY ${game.called(by)}`, tone: 'bad', who: by });
    }
    game.harm(v, PULLS.harm, by);
  }

  /** Out of something that stands there. */
  private lumps(f: Flight, s: Solid): void {
    const { game } = this;
    const { x, y, z, by } = f;
    const { hold, bursts, tough, launches, snaps } = s.model.kind;
    this.clamps(f, 0.8);
    s.by = game.who(by);
    if (launches || tough) game.ruins.batter(s, launches ? 1 : tough! / 8, by);
    else if (bursts) game.goUp(s, 0.05, by);
    else if (hold === 'loose' || snaps) {
      [s.blowX, s.blowY] = [-Math.cos(f.a) * 160, -Math.sin(f.a) * 160];
      game.ruins.crumble(s);
    } else {
      const told = game.bout!.scrap.from(s, x + Math.cos(f.a) * 20, y + Math.sin(f.a) * 20, z, 200);
      if (s.bite(x, y, z, LUMP.thing, told)) game.mender.mend(s, 'floor');
    }
  }

  private clamps({ x, y, z, by }: Flight, loud: number): void {
    const { game } = this;
    game.noise('clang', x, y, loud);
    game.noise('punch', x, y, by === game.me ? loud : loud * 0.6);
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z, 0.75);
    game.fx.jolt(x, y, 4);
  }

  draw(r: Renderer): void {
    const { game } = this;
    for (const { by, x, y, z, a, back } of this.all) {
      const nose = this.nose(by, true);
      const way = back ? Math.atan2(y - nose[1], x - nose[0]) : a;
      const at: Vec3 = [x - Math.cos(way) * 16, y - Math.sin(way) * 16, z];
      chainOf(r, [nose[0], nose[1], nose[2] + 10], at);
      r.draw(game.sides.look(this.looks, by), lies(...at, way));
      r.halos.add(x, y, z, 44, 0, 0, game.bout!.colour(by), 0.28);
    }
  }

  *print(): Generator<number> {
    for (const { x, y, z } of this.all) for (const n of [x, y, z]) yield n;
  }
}

/** The horseshoe lying at a place with both its ends ahead: that is where it holds on. */
export function lies(x: number, y: number, z: number, a: number): ReturnType<typeof chain> {
  return chain(
    translation(x, y, z),
    rotation(2, a),
    rotation(1, Math.PI / 2),
    translation(-MAGNET.thick / 2, -MAGNET.wide / 2, 0),
  );
}
