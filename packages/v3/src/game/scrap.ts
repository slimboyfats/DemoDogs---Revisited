import { cube, pow, sq } from '../engine/exact';
import type { Vec3 } from '../engine/math';
import type { Camera, Renderer } from '../engine/renderer';
import { List, Swarm } from '../engine/swarm';
import { AS_IT_IS, lootOn, type Loot } from '../fx/loot';
import { pulled } from '../fx/pulls';
import type { Arena, Home } from '../world/pitch';
import { EARTH, type Air } from '../world/air';
import { HIGHEST } from '../world/ground';
import type { Solid, Told } from '../world/solid';
import { worldOf } from '../world/worlds';
import type { Game } from './game';
import { LIGHTS, Planet } from './planet';
import { EDGE } from './seats';
import { tinted, type Dye } from './sides';
import type { Vehicle } from './vehicle';

export { EDGE };
/** How many there may be at once, those in the domes among them. */
const MOST = 12000;
/** How many cubes there are in a thing goes by how much of it one sees: by its blocks to the two
 * thirds, so many of that. A crate has 30 of them, a house about 240. More of it, and fewer things
 * are enough: there were twice as many, each worth less, and one came down again every other second. */
const WORTH = 0.068;
/** Seconds one lies about outside the domes until it is gone, and for how many at the end of that it
 * gets smaller; and how many are looked at in a step. */
const STAYS = { for: 28, fades: 2.5, looks: 200 } as const;
/** From so far off to so far off all of those that lie there but one in so many get small, and that one
 * gets so much bigger: from afar one sees where there are some, and no field of specks. */
const SPECKS = { from: 520, to: 980, of: 3, big: 1.6 } as const;
/** How far off a magnet reaches, how much further for each block that the pile on it does, and how
 * much further up and down; and how far off one that is on its way is let go again. */
export const MAGNET = { reach: 150, grows: 0.9, over: 40, lets: 330 } as const;
/** Whoever drives into that, or no more than `over` blocks under it, has a bite of it: as big as `r`
 * as fast as `fast`, less the slower one is, and none under `least`; `near` is near enough. */
const RAIDS = { over: 16, near: 7, r: 25, fast: 600, least: 150, most: 260 } as const;
/** What a blast has of it, in its own size and as many cubes at the most; and a whirlwind, a step. */
const BLASTS = { r: 1.15, most: 170 } as const;
const WHIRLS = 5;
/** How fast that flies which something great knocks out of it, and what something gets hold of. */
const BOWLED = { least: 200, more: 380 } as const;
const GRABBED = { least: 140, more: 260 } as const;
/** Seconds no magnet gets hold of one that was just knocked off: it is seen to fly first. */
const SHY = 0.42;
/** And seconds until one that somebody lost can come back to that vehicle: others have it first. */
const LOST = 2.6;
/** What somebody knocks loose is theirs: it comes to them after `shy` seconds, or up to `late` more,
 * one after another, from so far off, and nobody else's magnet has it for so many seconds. */
const OWED = { shy: 0.1, late: 0.22, reach: 1100, for: 3.4 } as const;
/** What stands up to whoever runs into it is for all of them: so many of its cubes are nobody's. */
const SHARED = 0.5;
/** How fast one comes to a vehicle that pulls it, on top of how fast that goes itself, and how much
 * faster for each block that it is further off, up to `most`: so it is there within a second from
 * wherever it was. How soon it has turned that way; how near is there; and how far behind one it
 * keeps that is not out of the others' dome yet. */
const COMES = { by: 460, more: 2, most: 1300, turns: 16, there: 21, trails: 70 } as const;
/** Whom one of them was on, if that was no vehicle: it was in what a side has brought home. */
export const PLANETS = -2;
/** Or it was in the ground, that somebody tore up (game/tears.ts). */
export const TORN = -3;
/** What is left of its speed when it strikes the ground, up and along; slower than that it lies. */
const BOUNCE = { up: 0.34, on: 0.62, least: 62 } as const;
/** How fast one hops that rolls off a heap that is too steep, and how much higher one may lie than what
 * is beside it, in cubes. */
const ROLLS = { up: 30, steep: 2.4 } as const;
/** How fast one that got into a heap comes up out of it again. */
const LIFTS = 220;
/** The squares in which it is known how many lie about: for those who look for a good many. */
export const LOT = 64;
/** The cells by so many to a side, as a power of two: where nothing lies in any of those, none of them
 * has to be looked at. */
const HEAP = 4;

/** What one of them does. */
const enum Is {
  Gone,
  Flying,
  Lying,
  Pulled,
}

/**
 * The cubes everybody is after in an arena: whatever loses blocks loses them as cubes, which fly,
 * bounce and come to lie on one another in heaps. They are part of the rules and the same on every
 * phone. Those that lie are kept by the cell they lie in, one on top of the other, so that nothing is
 * done for them until something happens to them.
 */
export class Scrap {
  readonly x = new Float32Array(MOST);
  readonly y = new Float32Array(MOST);
  readonly z = new Float32Array(MOST);
  readonly vx = new Float32Array(MOST);
  readonly vy = new Float32Array(MOST);
  readonly vz = new Float32Array(MOST);
  /** What it is made of, and a number of its own: how it lies and how light it is. */
  readonly m = new Uint8Array(MOST);
  readonly own = new Uint8Array(MOST);
  private readonly is = new Uint8Array(MOST);
  /** Which vehicle pulls it, in the order of the game's; when one may; and in whose dome it is. */
  private readonly by = new Int8Array(MOST);
  private readonly shy = new Float32Array(MOST);
  private readonly home = new Int8Array(MOST);
  /** Whose it was, and until when it does not go back there; and since when it lies where it does. */
  private readonly whose = new Int8Array(MOST);
  private readonly until = new Float32Array(MOST);
  private readonly since = new Float32Array(MOST);
  /** Whoever has the first call on it, or -1, and until when. */
  private readonly owed = new Int8Array(MOST);
  private readonly due = new Float32Array(MOST);
  private look = 0;
  /** For those that lie: where, and the one under it. */
  private readonly cell = new Int32Array(MOST);
  private readonly under = new Int16Array(MOST);
  /** Those there is room for, and those that do not lie. */
  private readonly spare: number[] = [];
  private readonly awake: number[] = [];

  /** The cells of the arena: the one on top in each, and how many lie in it. */
  private readonly wide: number;
  private readonly deep: number;
  private readonly top: Int16Array;
  private readonly tall: Uint8Array;
  /** How many that anybody may take lie in each lot. */
  readonly lots: Uint16Array;
  readonly lotsWide: number;
  /** How many lie in each lump of cells (`HEAP`). */
  private readonly lumps: Uint16Array;
  private readonly lumpsWide: number;

  /** What it is like up there where they fly, and how much more slowly all of it falls. */
  private get air(): Air {
    return this.game.world.air;
  }
  private get slow(): number {
    return this.air.fall / EARTH.fall;
  }
  /** What has been brought home into each of the domes. */
  readonly planets: readonly Planet[];
  /** What loose ones look like here. */
  private readonly sweet: Loot;
  /** How many there are, but for those. */
  n = 0;

  constructor(
    private readonly game: Game,
    readonly arena: Arena,
    /** The domes: there are none where everyone is for themselves. */
    private readonly homes: readonly Home[],
  ) {
    const { x0, y0, x1, y1 } = arena.whole;
    this.wide = Math.ceil((x1 - x0) / EDGE);
    this.deep = Math.ceil((y1 - y0) / EDGE);
    this.top = new Int16Array(this.wide * this.deep);
    this.tall = new Uint8Array(this.wide * this.deep);
    this.lotsWide = Math.ceil((x1 - x0) / LOT);
    this.lots = new Uint16Array(this.lotsWide * Math.ceil((y1 - y0) / LOT));
    this.lumpsWide = (this.wide >> HEAP) + 1;
    this.lumps = new Uint16Array(this.lumpsWide * ((this.deep >> HEAP) + 1));
    this.planets = homes.map((h, k) => new Planet(game, h, k, LIGHTS[k]!));
    const { loot } = worldOf(game.world.name);
    this.sweet = loot ? lootOn(loot) : AS_IT_IS;
    this.clear();
  }

  clear(): void {
    this.n = this.awake.length = this.spare.length = 0;
    for (let i = MOST - 1; i >= 0; i--) this.spare.push(i);
    this.is.fill(Is.Gone);
    this.top.fill(-1);
    this.tall.fill(0);
    this.lots.fill(0);
    this.lumps.fill(0);
    for (const p of this.planets) p.clear();
  }

  // ---- where they come from

  /** How many blocks of a thing, of the usual size, are worth a cube. */
  private per(s: Solid): number {
    if (!s.per) {
      const { count, scale, kind } = s.model;
      const bulk = count * cube(scale);
      const cubes = Math.min(bulk / cube(EDGE), WORTH * pow(bulk, 2 / 3)) * (kind.pays ?? 1);
      s.per = bulk / cubes;
    }
    return s.per;
  }

  /** How many cubes there still are in a thing. */
  worth(s: Solid): number {
    return (s.left * cube(s.model.scale)) / this.per(s);
  }

  /** There are so many times as many cubes in a thing from now on. */
  enriches(s: Solid, much: number): void {
    s.per = this.per(s) / much;
  }

  /** Told of every block that a thing loses: every so many of them are a cube, that flies off as
   * `way` says. `looks` is told of all of them too; `much`: how much more than usual each counts. */
  off(s: Solid, way: (x: number, y: number, z: number) => Vec3, looks?: Told, much = 1): Told {
    const { game } = this;
    const each = cube(s.model.scale) * much;
    const per = this.per(s);
    return (x, y, z, m) => {
      looks?.(x, y, z, m);
      s.due += each;
      if (s.due < per) return;
      s.due -= per;
      const to = s.model.kind.tough && game.roll() < SHARED ? -1 : s.by;
      const shy = to < 0 ? SHY : this.shies();
      this.throws([x, y, z], way(x, y, z), m, undefined, shy, s.whose, to);
    };
  }

  /** Seconds until one is on its way to whoever it is owed to. */
  shies(): number {
    return OWED.shy + this.game.roll() * OWED.late;
  }

  /** The same for blocks that are knocked away from a place, so hard. */
  from(s: Solid, x: number, y: number, z: number, hard: number, looks?: Told): Told {
    const { game } = this;
    return this.off(
      s,
      (px, py, pz) => {
        const [dx, dy, dz] = [px - x, py - y, pz - z];
        const l = Math.hypot(dx, dy, dz) || 1;
        const v = hard * (0.45 + game.roll() * 0.75);
        const side = hard * 0.35;
        return [
          (dx / l) * v + (game.roll() - 0.5) * side,
          (dy / l) * v + (game.roll() - 0.5) * side,
          Math.abs(dz / l) * v * 0.5 + hard * (0.45 + game.roll() * 0.6),
        ];
      },
      looks,
    );
  }

  /** And for those that something drives out of it: on with that, and a little any way. */
  along(s: Solid, vx: number, vy: number, looks?: Told, much?: number): Told {
    const { game } = this;
    const v = Math.hypot(vx, vy);
    return this.off(
      s,
      () => {
        const on = 0.25 + game.roll() * 0.75;
        const wild = 24 + v * 0.35;
        return [
          vx * on + (game.roll() - 0.5) * wild,
          vy * on + (game.roll() - 0.5) * wild,
          50 + game.roll() * (50 + v * 0.35),
        ];
      },
      looks,
      much,
    );
  }

  /** A block came off it by itself, and only falls. */
  drops(s: Solid, x: number, y: number, z: number, m: number): void {
    const { game } = this;
    const beside = (): number => (game.roll() - 0.5) * 50;
    this.off(s, () => [beside(), beside(), 20])(x, y, z, m);
  }

  /** All that is left of a thing goes to cubes where it is. */
  all(s: Solid, vx: number, vy: number): void {
    const { cells } = s.vol;
    const told = this.along(s, vx, vy);
    const each = cube(s.model.scale);
    const per = this.per(s);
    let { due } = s;
    for (let i = 0; i < cells.length; i++) {
      const m = cells[i]!;
      if (!m) continue;
      // where it was only matters to one that is worth a cube
      if (due + each < per) {
        due += each;
        continue;
      }
      s.due = due;
      const at = s.place(i);
      told(at[0], at[1], at[2], m);
      ({ due } = s);
    }
    s.due = due;
  }

  /** One flies off that way, as high as it does in this world. */
  throws(
    [x, y, z]: Vec3,
    [vx, vy, vz]: Vec3,
    m: number,
    own?: number,
    shy?: number,
    whose?: number,
    to?: number,
  ): void {
    this.add(x, y, z, vx, vy, vz * this.air.tall, m, own, shy, whose, to);
  }

  /** One is sent to a place, and is there after `t` seconds. */
  sent([x, y, z]: Vec3, [tx, ty, tz]: Vec3, t: number, m: number, own: number): void {
    const { fall, drag } = this.air;
    // what the air takes of its speed it has more of as it sets out
    const by = drag ? drag / (1 - Math.exp(-drag * t)) : 1 / t;
    this.add(x, y, z, (tx - x) * by, (ty - y) * by, (tz - z) / t + (fall / 2) * t, m, own);
  }

  /** `shy`: seconds until a magnet may have it; `whose`: who lost it; `to`: whom it is owed to. */
  add(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    m: number,
    own = Math.floor(this.game.roll() * 256),
    shy = SHY,
    whose = -1,
    to = -1,
  ): void {
    const i = this.spare.pop() ?? this.oldest();
    if (i < 0) return;
    this.n++;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.m[i] = m;
    this.own[i] = own;
    this.shy[i] = this.game.time + shy;
    this.whose[i] = whose;
    this.until[i] = this.game.time + LOST;
    this.is[i] = Is.Flying;
    this.by[i] = this.home[i] = -1;
    this.owes(i, to);
    this.awake.push(i);
    this.dwells(i);
  }

  /** Somebody has the first call on it for a while. */
  private owes(i: number, to: number): void {
    this.owed[i] = to;
    this.due[i] = this.game.time + OWED.for;
  }

  /** There is no room: one that lies about and that nobody has a dome over goes. */
  private oldest(): number {
    for (let k = 0; k < 60; k++) {
      const i = Math.floor(this.game.roll() * MOST);
      if (this.is[i] !== Is.Lying) continue;
      this.lift(i);
      this.gone(i);
      return this.spare.pop()!;
    }
    return -1;
  }

  private gone(i: number): void {
    this.is[i] = Is.Gone;
    const at = this.awake.indexOf(i);
    if (at >= 0) this.awake.splice(at, 1);
    this.spare.push(i);
    this.n--;
  }

  /** Whose dome it is in now, if anybody's. */
  private dwells(i: number): void {
    const { homes } = this;
    const was = this.home[i]!;
    let now = -1;
    for (let k = 0; k < homes.length; k++) {
      const { x, y, r } = homes[k]!;
      const far = sq(this.x[i]! - x) + sq(this.y[i]! - y) + sq(this.z[i]!);
      // one that is in is so to the last bit of it, or it would be in and out at the rim
      if (far < sq(was === k ? r : r - EDGE)) now = k;
    }
    if (now === was) return;
    this.home[i] = now;
    this.game.bout?.crossed(Math.max(was, now), this.x[i]!, this.y[i]!, this.z[i]!);
  }

  // ---- how they lie

  private at(x: number, y: number): number {
    const { x0, y0 } = this.arena.whole;
    const a = Math.floor((x - x0) / EDGE);
    const b = Math.floor((y - y0) / EDGE);
    return a < 0 || b < 0 || a >= this.wide || b >= this.deep ? -1 : b * this.wide + a;
  }

  /** The lump of cells that one is in, by where it is across and up. */
  private lump(a: number, b: number): number {
    return (b >> HEAP) * this.lumpsWide + (a >> HEAP);
  }

  private lot(x: number, y: number): number {
    const { x0, y0 } = this.arena.whole;
    return Math.floor((y - y0) / LOT) * this.lotsWide + Math.floor((x - x0) / LOT);
  }

  /** How high what lies in a cell comes: its uppermost cube, or the ground. */
  private roof(c: number): number {
    const i = this.top[c]!;
    if (i >= 0) return this.z[i]! + EDGE / 2;
    const { x0, y0 } = this.arena.whole;
    const [a, b] = [c % this.wide, Math.floor(c / this.wide)];
    return this.game.world.surface(x0 + (a + 0.5) * EDGE, y0 + (b + 0.5) * EDGE);
  }

  /** How high the cubes come that lie at a place, over nothing: 0 where there are none. */
  heap(x: number, y: number): number {
    const c = this.at(x, y);
    const i = c < 0 ? -1 : this.top[c]!;
    return i < 0 ? 0 : this.z[i]! + EDGE / 2;
  }

  private lies(i: number, c: number, roof: number): void {
    const { x0, y0 } = this.arena.whole;
    const [a, b] = [c % this.wide, Math.floor(c / this.wide)];
    // not quite in the middle of its cell: they were not laid there by hand
    const own = this.own[i]!;
    this.x[i] = x0 + (a + 0.5) * EDGE + ((own & 7) - 3.5) * 0.09;
    this.y[i] = y0 + (b + 0.5) * EDGE + (((own >> 3) & 7) - 3.5) * 0.09;
    this.z[i] = roof + EDGE / 2;
    this.is[i] = Is.Lying;
    this.since[i] = this.game.time;
    this.cell[i] = c;
    this.under[i] = this.top[c]!;
    this.top[c] = i;
    this.tall[c]!++;
    this.lumps[this.lump(a, b)]!++;
    this.dwells(i);
    this.lots[this.lot(this.x[i]!, this.y[i]!)]!++;
  }

  /** One that lay is loose again, and all that lay on it. */
  private lift(i: number): void {
    const c = this.cell[i]!;
    const lump = this.lump(c % this.wide, Math.floor(c / this.wide));
    for (;;) {
      const k = this.top[c]!;
      this.top[c] = this.under[k]!;
      this.tall[c]!--;
      this.lumps[lump]!--;
      this.lots[this.lot(this.x[k]!, this.y[k]!)]!--;
      this.is[k] = Is.Flying;
      this.vx[k] = this.vy[k] = this.vz[k] = 0;
      this.awake.push(k);
      if (k === i) break;
    }
    this.slumps(c);
  }

  /** What lay beside it higher than it can now rolls down there. */
  private slumps(c: number): void {
    const roof = this.roof(c);
    for (const [dx, dy] of BESIDE) {
      const n = c + dy * this.wide + dx;
      const i = this.top[n] ?? -1;
      if (i < 0 || this.z[i]! + EDGE / 2 < roof + EDGE * ROLLS.steep) continue;
      this.lift(i);
      this.hops(i, c);
    }
  }

  /** One hops down into a cell beside the one it is on, and not over it. */
  private hops(i: number, c: number): void {
    const { x0, y0 } = this.arena.whole;
    const { fall } = this.air;
    const up = ROLLS.up * this.slow;
    const down = Math.max(0, this.z[i]! - EDGE / 2 - this.roof(c));
    const t = (up + Math.sqrt(up * up + 2 * fall * down)) / fall;
    this.vx[i] = (x0 + ((c % this.wide) + 0.5) * EDGE - this.x[i]!) / t;
    this.vy[i] = (y0 + (Math.floor(c / this.wide) + 0.5) * EDGE - this.y[i]!) / t;
    this.vz[i] = up;
  }

  // ---- so many seconds on

  step(dt: number): void {
    const { awake } = this;
    this.fades();
    for (const p of this.planets) p.step();
    // some come to lie and leave the list, some that they set rolling join it
    for (let k = awake.length - 1; k >= 0; k--) {
      const i = awake[k]!;
      const stays = this.is[i] === Is.Pulled ? this.comes(i, dt) : this.flies(i, dt);
      if (stays) continue;
      const last = awake.pop()!;
      if (k < awake.length) awake[k] = last;
    }
  }

  /** What nobody came for is gone after a while. */
  private fades(): void {
    const old = this.game.time - STAYS.for;
    for (let k = 0; k < STAYS.looks; k++) {
      const i = (this.look = (this.look + 1) % MOST);
      if (this.is[i] !== Is.Lying || this.since[i]! > old) continue;
      this.lift(i);
      this.gone(i);
    }
  }

  /** Through the air, and down. Gives back whether it goes on. */
  private flies(i: number, dt: number): boolean {
    const { inside } = this.arena;
    const { fall, drag } = this.air;
    this.vz[i]! -= fall * dt;
    if (drag) {
      this.vx[i]! *= 1 - drag * dt;
      this.vy[i]! *= 1 - drag * dt;
    }
    let x = this.x[i]! + this.vx[i]! * dt;
    let y = this.y[i]! + this.vy[i]! * dt;
    const z = (this.z[i]! += this.vz[i]! * dt);
    if (inside(x, y) < EDGE) {
      // off the wall that shuts the arena in, however high it flies: or nobody would get it again
      const [c, s] = inward(inside, x, y);
      const out = this.vx[i]! * c + this.vy[i]! * s;
      if (out < 0) {
        this.vx[i]! -= c * out * 1.5;
        this.vy[i]! -= s * out * 1.5;
      }
      const deep = EDGE - inside(x, y);
      x += c * deep;
      y += s * deep;
    }
    this.x[i] = x;
    this.y[i] = y;
    this.dwells(i);
    if (this.rises(i)) return false;
    const c = this.at(x, y);
    if (c < 0) return true;
    // (most fly over bare ground, higher than any of it: nobody has to look up how high it is there)
    if (z - EDGE / 2 > HIGHEST && this.top[c]! < 0) return true;
    const roof = this.roof(c);
    if (z - EDGE / 2 > roof) return true;
    if (this.vz[i]! > 0 && roof - z < EDGE) return true;
    // up against the side of a heap, not down on it: it stays before it, or goes over it where that
    // is low
    if (roof - z > EDGE * 1.6 && roof - z + this.vz[i]! * dt > EDGE * 1.6) {
      const [px, py] = [x - this.vx[i]! * dt, y - this.vy[i]! * dt];
      const b = this.at(px, py);
      if (b !== c && b >= 0 && this.roof(b) - z < EDGE * 1.6) {
        [this.x[i], this.y[i]] = [px, py];
        this.vx[i]! *= -0.3;
        this.vy[i]! *= -0.3;
        return true;
      }
      // it is in there: it comes up
      this.z[i] = z + (LIFTS - this.vz[i]!) * dt;
      this.vz[i] = 0;
      return true;
    }
    this.z[i] = roof + EDGE / 2;
    const down = -this.vz[i]!;
    if (down > BOUNCE.least || sq(this.vx[i]!) + sq(this.vy[i]!) > sq(BOUNCE.least)) {
      this.vz[i] = Math.max(24 * this.slow, down * BOUNCE.up);
      this.vx[i]! *= BOUNCE.on;
      this.vy[i]! *= BOUNCE.on;
      return true;
    }
    const way = this.lower(c, roof, this.own[i]!);
    if (way >= 0) {
      this.hops(i, way);
      return true;
    }
    this.lies(i, c, roof);
    return false;
  }

  /** What is in a dome flies up to what is there already, but for what somebody who is not of that side
   * has just knocked off it, and has a moment to get it out. */
  private rises(i: number): boolean {
    const { time } = this.game;
    const k = this.home[i]!;
    if (k < 0 || this.shy[i]! > time) return false;
    const by = this.owed[i]!;
    if (by >= 0 && this.due[i]! > time && this.game.vehicles[by]!.team !== k) return false;
    this.planets[k]!.takes(this.x[i]!, this.y[i]!, this.z[i]!, this.m[i]!, this.own[i]!);
    this.leaves(i);
    return true;
  }

  /** One is somewhere else now, and no longer on the list of those that fly. */
  private leaves(i: number): void {
    this.is[i] = Is.Gone;
    this.spare.push(i);
    this.n--;
  }

  /** The cell beside one that is that much lower, or -1. */
  private lower(c: number, roof: number, own: number): number {
    if (!this.tall[c]) return -1;
    for (let k = 0; k < 4; k++) {
      const [dx, dy] = BESIDE[(k + own) & 3]!;
      const n = c + dy * this.wide + dx;
      if (n >= 0 && n < this.tall.length && this.roof(n) < roof - EDGE * 1.5) return n;
    }
    return -1;
  }

  /** It flies on by itself from there on, and is still on its way. */
  private lets(i: number): boolean {
    this.is[i] = Is.Flying;
    return true;
  }

  /** To whoever pulls it. Gives back whether it is still on its way. */
  private comes(i: number, dt: number): boolean {
    const { game } = this;
    const v = game.vehicles[this.by[i]!];
    if (!v?.alive || v.load?.full || v.away) return this.lets(i);
    const dx = v.x - this.x[i]!;
    const dy = v.y - this.y[i]!;
    const dz = v.z + v.spec.mid + 4 - this.z[i]!;
    const far = Math.hypot(dx, dy, dz) || 1;
    const mine = this.owed[i] === this.by[i];
    if (far > (mine ? OWED.reach * 1.3 : MAGNET.lets) + v.load!.reach) return this.lets(i);
    // out of the others' dome it has to get first: until then it flies along behind
    const out = this.home[i]! < 0;
    if (!out && this.due[i]! < game.time) return this.lets(i);
    if (out && far < COMES.there + v.load!.reach * 0.7) {
      v.load!.takes(v, this.m[i]!, this.own[i]!, this.x[i]!, this.y[i]!, this.z[i]!);
      game.bout?.got(v, this.by[i]!, this.whose[i]!);
      this.leaves(i);
      return false;
    }
    const pulls = COMES.by + Math.min(COMES.most, far * COMES.more);
    const fast = out ? pulls : (far - COMES.trails) * COMES.more * 2;
    const k = Math.min(1, dt * COMES.turns);
    this.vx[i]! += (v.vx + (dx / far) * fast - this.vx[i]!) * k;
    this.vy[i]! += (v.vy + (dy / far) * fast - this.vy[i]!) * k;
    this.vz[i]! += ((dz / far) * fast - this.vz[i]!) * k;
    this.x[i]! += this.vx[i]! * dt;
    this.y[i]! += this.vy[i]! * dt;
    const z = this.z[i]! + this.vz[i]! * dt;
    this.z[i] =
      z - EDGE / 2 > HIGHEST
        ? z
        : Math.max(z, game.world.surface(this.x[i]!, this.y[i]!) + EDGE / 2);
    this.dwells(i);
    // what gets into its own side's dome on its way is home; through the others' it only goes
    return this.home[i]! >= 0 && this.home[i] === v.team ? this.lets(i) : true;
  }

  // ---- what is done to them

  /** The magnet of a vehicle gets hold of all it reaches that is nobody's, and of what is owed to it
   * wherever that is. */
  pull(v: Vehicle, who: number): void {
    const { load } = v;
    if (!load || load.full) return;
    const { time } = this.game;
    const r = MAGNET.reach + load.reach * MAGNET.grows;
    let { room } = load;
    const mine = (i: number): boolean => this.owed[i] === who && this.due[i]! > time;
    const take = (i: number): boolean => {
      const home = this.home[i]!;
      if (home >= 0 && (home === v.team || !mine(i))) return false;
      if (this.shy[i]! > time || (this.whose[i] === who && this.until[i]! > time)) return false;
      if (this.owed[i]! >= 0 && this.due[i]! > time && !mine(i)) return false;
      if (this.is[i] === Is.Lying) this.lift(i);
      this.is[i] = Is.Pulled;
      this.by[i] = who;
      room--;
      return true;
    };
    // what flies far over it, or lies far under one that flies, is out of its reach
    const high = r + MAGNET.over;
    for (const i of this.awake) {
      if (this.is[i] !== Is.Flying) continue;
      const far = sq(this.x[i]! - v.x) + sq(this.y[i]! - v.y);
      if (far < r * r ? Math.abs(this.z[i]! - v.z) < high || mine(i) : far < REACH && mine(i))
        take(i);
    }
    if (v.up > high) return;
    this.each(v.x, v.y, r, (c) => {
      // all of a heap that lies there, from the top down
      while (room > 0 && this.top[c]! >= 0 && take(this.top[c]!));
    });
  }

  /** One comes off what others have brought home: it is whoever's that did that, once it is outside. */
  private torn(at: Vec3, v: Vec3, m: number, own: number, who: number): void {
    this.throws(at, v, m, own, this.shies(), PLANETS, who);
  }

  /** A vehicle goes into what is not its own side's, or close under it: pieces of that fly on ahead,
   * and after it. Gives back how many cubes that were. */
  raids(v: Vehicle, who: number, times = 1, wide = 1): number {
    const { game } = this;
    let n = 0;
    if (v.speed < RAIDS.least) return 0;
    for (const p of this.planets) {
      if (p.k === v.team || !p.n) continue;
      const top = v.z + Math.max(v.spec.hull.high, v.load?.box[3] ?? 0) + RAIDS.over;
      const z = Math.max(v.z, Math.min(top, p.high));
      const [dx, dy, dz] = [v.x - p.x, v.y - p.y, z - p.high];
      const far = Math.hypot(dx, dy, dz) || 1;
      if (far > p.r + RAIDS.near) continue;
      // not deeper than to its skin from below, wherever it goes in from in the air
      const k = Math.min(1, p.r / far);
      const r = RAIDS.r * wide * Math.min(1, v.speed / RAIDS.fast);
      n += p.bite(
        p.x + dx * k,
        p.y + dy * k,
        p.high + dz * k,
        r,
        RAIDS.most * times * wide,
        (at, m, own) => {
          const on = 0.7 + game.roll() * 0.6;
          const wild = (): number => (game.roll() - 0.5) * 160;
          const up = 40 + game.roll() * 140;
          this.torn(at, [v.vx * on + wild(), v.vy * on + wild(), up], m, own, who);
        },
      );
    }
    return n;
  }

  /** Something of somebody's has got to a place: all that others have brought home within `r` of that,
   * and no more than `most`, flies out of there and is theirs. Gives back how many cubes that were. */
  grabs(x: number, y: number, z: number, r: number, most: number, by: Vehicle): number {
    const { game } = this;
    let n = 0;
    for (const p of this.planets) {
      if (p.k === by.team || !p.n) continue;
      n += p.bite(x, y, z, r, most, (at, m, own) => {
        const [dx, dy] = [at[0] - p.x, at[1] - p.y];
        const far = Math.hypot(dx, dy) || 1;
        const v = GRABBED.least + game.roll() * GRABBED.more;
        const up = 60 + game.roll() * 150;
        this.torn(at, [(dx / far) * v, (dy / far) * v, up], m, own, game.who(by));
      });
    }
    return n;
  }

  /** Something as big as a house goes right through what a side has brought home, that way and that
   * fast: no more than so many cubes of it fly, on with that and all about, far enough to be out of
   * the dome, and are whoever's that sent it. Gives back how many that were. */
  bowls(p: Planet, vx: number, vy: number, most: number, who: number): number {
    const { game } = this;
    const fast = Math.hypot(vx, vy) || 1;
    const [c, s] = [vx / fast, vy / fast];
    const [x, y] = [p.x - c * p.r * 0.7, p.y - s * p.r * 0.7];
    return p.bite(x, y, p.high, p.r * 1.6, most, (at, m, own) => {
      const [dx, dy] = [at[0] - x, at[1] - y];
      const far = Math.hypot(dx, dy) || 1;
      const v = BOWLED.least + game.roll() * BOWLED.more;
      const [on, out] = [0.35 + game.roll() * 0.5, 0.5 + game.roll() * 0.6];
      const up = 90 + game.roll() * 260;
      this.torn(
        at,
        [(c * on + (dx / far) * out) * v, (s * on + (dy / far) * out) * v, up],
        m,
        own,
        who,
      );
    });
  }

  /** A whirlwind has got hold of all about a place: round it goes and up, and out at the top. Nobody's
   * magnet has any of it as long as it does. */
  whirl(x: number, y: number, r: number, high: number, dt: number, by: Vehicle): void {
    const { game } = this;
    const k = Math.min(1, dt * 7);
    for (const i of this.awake) {
      const [dx, dy] = [this.x[i]! - x, this.y[i]! - y];
      const far = Math.hypot(dx, dy) || 1;
      if (far > r * 1.3 || this.z[i]! > high + 30) continue;
      const up = this.z[i]! / high;
      this.is[i] = Is.Flying;
      if (this.owed[i]! >= 0) this.owes(i, this.owed[i]!);
      this.shy[i] = Math.max(this.shy[i]!, game.time + 0.12);
      const [c, s] = [dx / far, dy / far];
      if (up > 0.86) {
        this.vx[i] = c * 170 - s * 200;
        this.vy[i] = s * 170 + c * 200;
        this.vz[i] = (60 + game.roll() * 90) * this.air.tall;
        this.shy[i] = game.time + 0.7;
        continue;
      }
      // it is as wide as it is high up there
      const out = (r * (0.14 + 0.8 * up) - far) * 3.4;
      this.vx[i]! += (c * out - s * 330 - this.vx[i]!) * k;
      this.vy[i]! += (s * out + c * 330 - this.vy[i]!) * k;
      this.vz[i]! += (170 + 130 * up - this.vz[i]!) * k + this.air.fall * dt;
    }
    let n = 12;
    this.each(x, y, r * 0.8, (c) => {
      if (n > 0 && this.own[this.top[c]!]! % 3 === n % 3) {
        n--;
        this.lift(this.top[c]!);
      }
    });
    for (const p of this.planets)
      if (p.k !== by.team && Math.hypot(p.x - x, p.y - y) < p.r + r)
        p.peels(x, y, high * 0.6, WHIRLS, (at, m, own) =>
          this.torn(at, [0, 0, 80], m, own, game.who(by)),
        );
  }

  /** Every cell within `r` of a place in which something lies. */
  private each(x: number, y: number, r: number, f: (c: number) => void): void {
    const { x0, y0 } = this.arena.whole;
    const a0 = Math.max(0, Math.floor((x - r - x0) / EDGE));
    const a1 = Math.min(this.wide - 1, Math.floor((x + r - x0) / EDGE));
    const b0 = Math.max(0, Math.floor((y - r - y0) / EDGE));
    const b1 = Math.min(this.deep - 1, Math.floor((y + r - y0) / EDGE));
    const { top, wide, lumps } = this;
    for (let b = b0; b <= b1; b++) {
      const up = sq(y0 + (b + 0.5) * EDGE - y);
      if (up >= r * r) continue;
      for (let a = a0; a <= a1;) {
        // on to the next lump as long as there is nothing in this one
        const end = ((a >> HEAP) + 1) << HEAP;
        if (!lumps[this.lump(a, b)]) {
          a = end;
          continue;
        }
        for (const to = Math.min(end, a1 + 1); a < to; a++) {
          const c = b * wide + a;
          if (top[c]! < 0) continue;
          if (sq(x0 + (a + 0.5) * EDGE - x) + up < r * r) f(c);
        }
      }
    }
  }

  /** What lies about between so near and so far of a place flies on from there, and then to whoever
   * swept it up; not what is in a dome, nor what somebody has the first call on. No more than `most`
   * of them: it gives back how many. */
  sweeps(
    x: number,
    y: number,
    from: number,
    to: number,
    most: number,
    on: number,
    up: number,
    by: Vehicle,
  ): number {
    const { game } = this;
    const who = game.who(by);
    let n = 0;
    this.each(x, y, to, (c) => {
      const i = this.top[c]!;
      if (n >= most || i < 0 || this.home[i]! >= 0) return;
      if (this.owed[i]! >= 0 && this.due[i]! > game.time) return;
      const [dx, dy] = [this.x[i]! - x, this.y[i]! - y];
      const far = Math.hypot(dx, dy) || 1;
      if (far < from) return;
      n++;
      this.lift(i);
      const v = on * (0.7 + game.roll() * 0.6);
      this.vx[i] = (dx / far) * v;
      this.vy[i] = (dy / far) * v;
      this.vz[i] = up * (0.7 + game.roll() * 0.6) * this.air.tall;
      this.shy[i] = game.time + 0.25 + this.shies();
      this.owes(i, who);
    });
    return n;
  }

  /** The same for what lies along the way from one place to another, no more than `wide` beside that: it goes on
   * that fast. */
  rakes(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    wide: number,
    most: number,
    vx: number,
    vy: number,
    up: number,
    to: Vehicle,
  ): number {
    const { game } = this;
    const who = game.who(to);
    const long = Math.hypot(bx - ax, by - ay);
    const steps = Math.ceil(long / (wide * 1.6));
    let n = 0;
    for (let k = 0; k <= steps && n < most; k++)
      this.each(ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps, wide, (c) => {
        const i = this.top[c]!;
        if (n >= most || i < 0 || this.home[i]! >= 0) return;
        if (this.owed[i]! >= 0 && this.due[i]! > game.time) return;
        n++;
        this.lift(i);
        const v = 0.6 + game.roll() * 0.5;
        this.vx[i] = vx * v + (game.roll() - 0.5) * 60;
        this.vy[i] = vy * v + (game.roll() - 0.5) * 60;
        this.vz[i] = up * (0.7 + game.roll() * 0.6) * this.air.tall;
        this.shy[i] = game.time + this.shies();
        this.owes(i, who);
      });
    return n;
  }

  /** A blast sends all that lies near it flying, but for what is in a dome and on its way up there,
   * and nobody blows up what is their own side's. */
  blast(x: number, y: number, z: number, r: number, by: Vehicle | null): void {
    const { game } = this;
    const reach = r * 2.1;
    const throws = (i: number): void => {
      const [dx, dy, dz] = [this.x[i]! - x, this.y[i]! - y, this.z[i]! - z];
      const far = Math.hypot(dx, dy, dz) || 1;
      const k = Math.max(0.12, 1 - far / (reach * 1.15)) * (0.7 + game.roll() * 0.6);
      const v = 330 * k;
      this.vx[i]! += (dx / far) * v + (game.roll() - 0.5) * 50;
      this.vy[i]! += (dy / far) * v + (game.roll() - 0.5) * 50;
      const up = Math.max(0, dz / far) * v * 0.5 + 70 + 190 * k;
      this.vz[i] = Math.max(this.vz[i]!, 0) + up * this.air.tall;
      if (this.is[i] === Is.Pulled) this.is[i] = Is.Flying;
      this.shy[i] = Math.max(this.shy[i]!, game.time + SHY);
    };
    const safe = (i: number): boolean =>
      this.home[i]! >= 0 && (this.owed[i]! < 0 || by?.team === this.home[i]);
    const near = (i: number): number =>
      sq(this.x[i]! - x) + sq(this.y[i]! - y) + sq(this.z[i]! - z);
    for (const i of this.awake) if (near(i) < reach * reach && !safe(i)) throws(i);
    this.each(x, y, reach, (c) => {
      // from the top down, as far as the blast gets
      while (this.top[c]! >= 0) {
        const i = this.top[c]!;
        if (near(i) > reach * reach && this.z[i]! < z) return;
        this.lift(i);
        if (near(i) < reach * reach) throws(i);
      }
    });
    for (const p of this.planets) {
      if (p.k === by?.team) continue;
      p.bite(x, y, z, r * BLASTS.r, BLASTS.most, (at, m, own) => {
        const [dx, dy, dz] = [at[0] - p.x, at[1] - p.y, at[2] - p.high];
        const far = Math.hypot(dx, dy, dz) || 1;
        const v = 300 + game.roll() * 380;
        this.torn(
          at,
          [(dx / far) * v, (dy / far) * v, (dz / far) * v * 0.5 + 90],
          m,
          own,
          game.who(by),
        );
      });
    }
  }

  /** What a vehicle drives into and has no use for flies off before it. Gives back how many. */
  plough(v: Vehicle): number {
    const { game } = this;
    const { long, wide, high } = v.spec.hull;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    let n = 0;
    this.each(v.x, v.y, Math.hypot(long, wide) + 2, (k) => {
      const first = this.top[k]!;
      const [dx, dy] = [this.x[first]! - v.x, this.y[first]! - v.y];
      const on = dx * c + dy * s;
      const side = dy * c - dx * s;
      if (Math.abs(on) > long + 2 || Math.abs(side) > wide + 2) return;
      while (this.top[k]! >= 0) {
        const i = this.top[k]!;
        if (this.z[i]! < v.z - 1) return;
        const over = this.z[i]! > v.z + high + EDGE;
        this.lift(i);
        n++;
        const hard = 0.55 + game.roll() * 0.55;
        this.vx[i] = v.vx * hard - s * side * 2.5 + (game.roll() - 0.5) * 40;
        this.vy[i] = v.vy * hard + c * side * 2.5 + (game.roll() - 0.5) * 40;
        this.vz[i] = (80 + game.roll() * (over ? 30 : 40 + v.speed * 0.45)) * this.air.tall;
      }
    });
    return n;
  }

  /** The ground is not what it was there. */
  wake(x: number, y: number, r: number): void {
    this.each(x, y, r, (c) => {
      let i = this.top[c]!;
      while (this.under[i]! >= 0) i = this.under[i]!;
      this.lift(i);
    });
  }

  /** The lot with the most in it that is worth the way there from a place, and how good that is: the
   * smaller `near` is, the less one with a great many counts that is further off. */
  best(x: number, y: number, near = 90): { x: number; y: number; n: number; worth: number } | null {
    const { x0, y0 } = this.arena.whole;
    let best: { x: number; y: number; n: number; worth: number } | null = null;
    for (let i = 0; i < this.lots.length; i++) {
      const n = this.lots[i]!;
      if (n < 6) continue;
      const u = x0 + ((i % this.lotsWide) + 0.5) * LOT;
      const v = y0 + (Math.floor(i / this.lotsWide) + 0.5) * LOT;
      const worth = Math.min(n, 90) / (near + Math.hypot(u - x, v - y));
      if (!best || worth > best.worth) best = { x: u, y: v, n, worth };
    }
    return best;
  }

  /** A few numbers that say how it all lies. */
  *print(): Generator<number> {
    yield this.n;
    yield this.awake.length;
    for (const p of this.planets) yield* p.print();
    for (const i of this.awake) yield this.x[i]! + this.z[i]!;
  }

  // ---- the picture

  draw(r: Renderer, { at, heading = 0, away, tilt }: Camera): void {
    const { time, vehicles, sides, clearer } = this.game;
    DYES.length = 0;
    for (const v of vehicles) DYES.push(sides.of(v));
    const ex = at[0];
    const ey = at[1];
    const fx = Math.sin(heading);
    const fy = Math.cos(heading);
    // what is behind the eye need not be sent
    const back = -away * Math.cos(tilt) - 12;
    const loot = clearer ? this.sweet : AS_IT_IS;
    const { of, tones } = loot;
    const glows = Math.floor(loot.shines * 255) << 24;
    const { floats: f, bytes: b } = ROWS.empties(this.n);
    const { x: xs, y: ys, z: zs, is: does, own: owns, m, since } = this;
    let left = this.n;
    for (let i = 0; i < MOST && left; i++) {
      const is = does[i]!;
      if (is === Is.Gone) continue;
      left--;
      const x = xs[i]!;
      const y = ys[i]!;
      const far = (x - ex) * fx + (y - ey) * fy - back;
      if (far < 0) continue;
      const own = owns[i]!;
      const lies = is === Is.Lying;
      let big = sizeOf(own);
      if (lies) {
        const stays = (since[i]! + STAYS.for - time) / STAYS.fades;
        big *= Math.max(0.1, Math.min(loot.lies, stays));
        if (clearer && far > SPECKS.from) {
          const t = Math.min(1, (far - SPECKS.from) / (SPECKS.to - SPECKS.from));
          big *= own % SPECKS.of ? 1 - t : 1 + t * (SPECKS.big - 1);
          if (big < 0.5) continue;
        }
      }
      const o = ROWS.n++ * 8;
      f[o] = x;
      f[o + 1] = y;
      f[o + 2] = zs[i]!;
      f[o + 3] = big;
      f[o + 4] = lies ? (own - 128) * 0.0022 : own + time * (3 + (own & 3));
      f[o + 5] = lies ? 0 : own + time * (4 + ((own >> 2) & 3));
      f[o + 6] = 0;
      // what is somebody's is in their colour, and all else in those of what is to be had
      const dye = this.dyed(i, is);
      b[o + 7] = dye
        ? Swarm.paint(tinted(dye, m[i]!), own & 3)
        : is === Is.Flying && this.whose[i] === TORN
          ? Swarm.paint(m[i]!, own & 3)
          : Swarm.paint(of[m[i]!]!, tones[own & 3]!) | glows;
      if (is === Is.Pulled) pulled(ROWS, this, i, far);
    }
    r.cubes.takes(ROWS);
  }

  /** In whose colour one is: of whoever pulls it, of the side in whose dome it is, or yet of whoever
   * has just lost it, as long as it flies. What lies about is nobody's. */
  private dyed(i: number, is: Is): Dye | null {
    if (is === Is.Pulled) return DYES[this.by[i]!]!;
    const { game } = this;
    if (this.home[i]! >= 0) return game.sides.home(this.home[i]!);
    if (is === Is.Lying || this.until[i]! < game.time) return null;
    const whose = this.whose[i]!;
    if (whose >= 0) return DYES[whose] ?? null;
    // out of a planet it was the other side's than whoever's it is now
    const by = game.vehicles[this.owed[i]!];
    return whose === PLANETS && by ? game.sides.home(1 - by.team) : null;
  }
}

/** What they are to be drawn as, laid down here one after another, and in whose colour what each of the
 * vehicles has is. */
const ROWS = new List();
const DYES: (Dye | null)[] = [];

const REACH = sq(OWED.reach);

const BESIDE = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/** How big each is, by its own number: a few of them are lumps, and no two others quite the same. */
const SIZES = [
  0.86, 0.9, 0.94, 0.98, 1.02, 0.88, 0.92, 0.96, 1, 1.04, 0.9, 0.95, 1.18, 1.3, 1.5, 1.8,
];
export const sizeOf = (own: number): number => EDGE * SIZES[own >> 4]!;

/** Which way the arena lies from a place at its rim. */
function inward(inside: Arena['inside'], x: number, y: number): readonly [number, number] {
  const [dx, dy] = [inside(x + 1, y) - inside(x - 1, y), inside(x, y + 1) - inside(x, y - 1)];
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}
