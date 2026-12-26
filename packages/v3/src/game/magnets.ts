import type { Bit } from '../engine/breaking';
import { cube, sq } from '../engine/exact';
import { hung, identity, moved, mul, type Mat4, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { sent } from '../engine/spent';
import type { Volume } from '../engine/volume';
import { eyeOf } from './chase';
import { DT, STEP, type Game } from './game';
import { MAKES } from './garage';
import type { RigPart, Stock } from './rig';
import type { Vehicle } from './vehicle';

/** A part with more blocks than `from` is cut up, into cubes about `edge` blocks wide and one more for
 * so many it has. Smaller ones are more to look at, and more for the page to move. */
const CUTS = { from: 4000, edge: 8, more: 9000 } as const;
/** So many vehicles' worth of them are kept: beyond that those go that nobody asked for the longest. */
const KEEPS = 14;
/** One that is not cut up yet as it is to be put together is waited for so many seconds; then it is
 * just there. */
const LATE = 0.3;

/** How one is put together. Seconds until the first of its blocks sets off, on the way of each, and
 * from when the first is home until the last is, whoever drives it coming after that; how far off they
 * lie or come from; and how high they go on the way. */
interface Way {
  readonly waits: number;
  readonly takes: number;
  readonly over: number;
  readonly near: number;
  readonly far: number;
  readonly bow: number;
  /** They lie on the ground until they are drawn in; else they come out of nowhere, all the smaller
   * the further off they are. */
  readonly lies: boolean;
}
/** At the start of a round, and each of the others so much after one's own. */
const START: Way = { waits: 0.4, takes: 0.42, over: 0.62, near: 26, far: 96, bow: 16, lies: true };
const NEXT = 0.13;
/** As another one is picked. */
const PICKED: Way = {
  waits: 0.03,
  takes: 0.37,
  over: 0.34,
  near: 120,
  far: 230,
  bow: 14,
  lies: false,
};
/** Whoever picks yet another one so soon, in seconds, runs through all there are, and wants to know each
 * at a glance: its blocks come from right beside it. */
const HURRY = 1;
const HURRIED: Way = { waits: 0, takes: 0.2, over: 0.1, near: 6, far: 34, bow: 5, lies: false };
/** Nobody sees any of it further off than this. */
const FAR = 620;
/** Whoever drives comes down from so high, so long after the last block. */
const DRIVER = { up: 70, after: 0.16 } as const;
/** As it is whole it gives a little, by such a part of its height, and is itself again after so long. */
const GIVES = { much: 0.16, takes: 0.24 } as const;
/** What goes, as another takes its place: how fast, outwards and up, what pulls it down, and for how
 * many seconds it is to be seen, getting smaller at the end of that. */
const GOES = { out: 150, up: 120, fall: 330, takes: 0.5 } as const;

/** One piece of a part: a cube cut out of it, or all of a small one. */
export interface Cut {
  readonly h: Handle;
  /** Where it sits in the part, and its own middle, both in blocks; and how big it is. */
  readonly at: Vec3;
  readonly mid: Vec3;
  readonly size: Vec3;
}
/** All that a vehicle is cut into, by the volumes of its parts. */
type Cuts = Map<Volume, readonly Cut[]>;

/** One of them on its way. */
interface Flies {
  readonly part: RigPart;
  readonly cut: Cut;
  /** From where, how far round it is turned there, and which side of it is up. */
  readonly x: number;
  readonly y: number;
  readonly up: number;
  readonly ax: number;
  readonly ay: number;
  readonly az: number;
  readonly bow: number;
  /** When it is home. */
  readonly home: number;
  heard: boolean;
}
/** A vehicle that is being put together. */
interface Makes {
  readonly v: Vehicle;
  readonly way: Way;
  readonly all: Flies[];
  /** When it was begun, by the game's own clock, and how long after that it is whole. */
  readonly began: number;
  readonly whole: number;
  done: boolean;
}
/** One that is to be put together once it is cut up. */
interface Due {
  readonly v: Vehicle;
  readonly way: Way;
  readonly wait: number;
  readonly began: number;
}
/** What is left of one that was there before. */
interface Left {
  readonly h: Handle;
  readonly mid: Vec3;
  readonly m: Mat4;
  readonly v: Vec3;
  readonly spin: Vec3;
}

const WORLD = identity();
const keyOf = ({ rig }: Vehicle): Volume => rig.parts[0]!.model.vol;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * A vehicle is put together before one's eyes: it lies about in blocks, and all of them fly together
 * as if it were a magnet, from the ground up, the wheels too, and whoever drives it at last. It is
 * there all the while as far as the rules know, and stands where it is to be; this is only what one
 * sees of it instead.
 */
export class Magnets {
  private readonly cuts = new Map<Volume, Cuts>();
  private makes: Makes[] = [];
  private due: Due[] = [];
  private left: Left[] = [];
  private gone = 0;
  private readonly rests = identity();
  private readonly turns = identity();
  private readonly puts = identity();

  constructor(private readonly game: Game) {}

  clear(): void {
    this.makes.length = this.due.length = this.left.length = 0;
  }

  /** Whether there is nothing to be seen of one yet but its blocks. */
  holds(v: Vehicle): boolean {
    return this.makes.some((m) => m.v === v && !m.done) || this.due.some((d) => d.v === v);
  }

  /** For how many seconds something has gone on: that goes by the game's clock, which a picture may
   * show between two of its steps. */
  private since(began: number): number {
    return ((this.game.time - began) * STEP) / DT;
  }

  /** Have the builders cut these up, the first of them first, when they have nothing better to do: as
   * they are to begin with, and then as they stand there. */
  readies(all: readonly Vehicle[]): void {
    const { game } = this;
    const { pool, r } = game;
    if (!pool.many) return;
    for (const { models } of [...all.map((v) => game.painted(v)), ...all.map((v) => v.stock)])
      this.asks(models.map((m) => m.vol));
    // one of them is drawn at most a moment longer: nobody but the last ones is asked for then
    while (this.cuts.size > KEEPS) {
      const [first] = this.cuts.keys();
      for (const l of this.cuts.get(first!)!.values()) for (const c of l) r.release(c.h);
      this.cuts.delete(first!);
    }
  }

  /** While one picks, those that sit out are cut up too, as one of them may be the next to be picked. */
  private spares(): void {
    const { pool, stocks, vehicles } = this.game;
    if (!pool.many) return;
    for (const make of MAKES) {
      if (vehicles.some((v) => v.name === make)) continue;
      const models = stocks.there(make)?.models;
      if (models && !this.cuts.has(models[0]!.vol)) this.asks(models.map((m) => m.vol));
    }
  }

  /** The blocks of all the parts of one. */
  private asks(vols: readonly Volume[]): void {
    const { pool, r } = this.game;
    const key = vols[0]!;
    const had = this.cuts.get(key);
    if (had) {
      // whatever was asked for last is let go of last
      this.cuts.delete(key);
      this.cuts.set(key, had);
      return;
    }
    const cuts: Cuts = new Map();
    this.cuts.set(key, cuts);
    for (const vol of new Set(vols)) {
      const { cells, sx, sy, sz } = vol;
      const n = vol.count();
      const edge = n < CUTS.from ? Infinity : CUTS.edge + n / CUTS.more;
      pool.do(
        // a builder has what it is sent for good, and these blocks are the vehicle's own
        { kind: 'cut', cells: cells.slice(), size: [sx, sy, sz], edge },
        ({ bits }) => {
          if (this.cuts.get(key) === cuts)
            cuts.set(
              vol,
              bits.map((b) => made(r, b)),
            );
        },
        () => {
          if (this.cuts.get(key) !== cuts) return Infinity;
          return this.due.some((d) => keyOf(d.v) === key) ? -1 : 1;
        },
      );
    }
  }

  /** What one that is whole is cut into in these colours, if that is there. */
  cut({ models }: Stock): Cuts | null {
    const cuts = this.cuts.get(models[0]!.vol);
    return cuts && models.every((m) => cuts.has(m.vol)) ? cuts : null;
  }

  /** What one is cut into, if all of that is there. */
  private of(v: Vehicle): Cuts | null {
    const cuts = this.cuts.get(keyOf(v));
    return cuts && v.rig.parts.every((p) => cuts.has(p.model.vol)) ? cuts : null;
  }

  /** A round begins: whoever is near enough to be seen is put together, one's own first. */
  starts(): void {
    const { me, vehicles } = this.game;
    const far = (v: Vehicle): number => Math.hypot(v.x - me.x, v.y - me.y);
    const l = vehicles.filter((v) => far(v) < FAR).sort((a, b) => far(a) - far(b));
    for (const [i, v] of l.entries()) this.calls(v, START, i * NEXT);
  }

  /** Another vehicle takes the place of the one that is driven here: that flies apart, and the new one
   * together. */
  swaps(does: () => void): void {
    const was = this.game.me;
    const hurry = this.since(this.gone) < HURRY;
    const cuts = this.holds(was) ? null : this.of(was);
    const left = cuts ? this.leaves(was, cuts) : [];
    does();
    const { me } = this.game;
    if (me === was) return;
    this.left = left;
    this.gone = this.game.time;
    if (left.length) this.game.noise('pins', me.x, me.y, 0.2);
    // whoever is in a hurry does not wait for a builder either
    if (!hurry || this.of(me)) this.calls(me, hurry ? HURRIED : PICKED, 0);
  }

  private leaves(v: Vehicle, cuts: Cuts): Left[] {
    const { game } = this;
    const roll = (): number => game.chance() - 0.5;
    v.settle();
    return v.rig.parts.flatMap((p) => {
      if (p.gone) return [];
      return cuts.get(p.model.vol)!.map(({ h, at, mid }): Left => {
        const m = moved(p.m, at[0] + mid[0], at[1] + mid[1], at[2] + mid[2], identity());
        const [dx, dy] = [m[12]! - v.x, m[13]! - v.y];
        const far = Math.hypot(dx, dy) + 6;
        const fast = GOES.out * (0.6 + game.chance() * 0.8);
        return {
          h,
          mid,
          m,
          v: [(dx / far) * fast, (dy / far) * fast, GOES.up * (0.4 + game.chance())],
          spin: [roll() * 14, roll() * 14, roll() * 14],
        };
      });
    });
  }

  private calls(v: Vehicle, way: Way, wait: number, began = this.game.time): void {
    const { game } = this;
    const cuts = this.of(v);
    if (!cuts) {
      if (this.cuts.has(keyOf(v))) this.due.push({ v, way, wait, began });
      return;
    }
    const all: { part: RigPart; cut: Cut; low: number }[] = [];
    const drives: typeof all = [];
    v.settle();
    for (const part of v.rig.parts) {
      if (part.gone) continue;
      for (const cut of cuts.get(part.model.vol)!) {
        const { at, mid } = cut;
        const low =
          part.m[2]! * (at[0] + mid[0]) +
          part.m[6]! * (at[1] + mid[1]) +
          part.m[10]! * (at[2] + mid[2]) +
          part.m[14]!;
        // from the ground up, but not as if it were laid in rows
        (part.part.name === 'dog' ? drives : all).push({ part, cut, low: low + game.chance() * 7 });
      }
    }
    all.sort((a, b) => a.low - b.low);
    // none comes from where one looks at it from: it would be as big as the picture
    const eye = eyeOf(game.view.camera());
    const from = Math.atan2(eye[1] - v.y, eye[0] - v.x);
    const first = wait + way.waits + way.takes;
    const last = first + way.over;
    const quarter = Math.PI / 2;
    const flies = all.map(({ part, cut }, i): Flies => {
      const a = way.lies
        ? game.chance() * Math.PI * 2
        : from + Math.PI * lerp(0.36, 1.64, game.chance());
      const far = lerp(way.near, way.far, Math.sqrt(game.chance()));
      // which of its sides is up
      const side = Math.floor(game.chance() * 3);
      return {
        part,
        cut,
        x: Math.cos(a) * far,
        y: Math.sin(a) * far,
        up: cut.size[side === 1 ? 1 : side === 2 ? 0 : 2] / 2,
        ax: side === 1 ? quarter : 0,
        ay: side === 2 ? quarter : 0,
        az: game.chance() * Math.PI * 2 - Math.PI,
        bow: way.bow * (0.3 + game.chance()),
        home: lerp(first, last, i / all.length),
        heard: false,
      };
    });
    const whole = last + DRIVER.after;
    for (const { part, cut } of drives)
      flies.push({
        ...{ part, cut, x: 0, y: 0, up: DRIVER.up, ax: 0, ay: 0, az: 0, bow: 0 },
        ...{ home: whole, heard: false },
      });
    this.makes.push({ v, way, all: flies, began, whole, done: false });
  }

  step(): void {
    const { game } = this;
    if (this.left.length && this.since(this.gone) > GOES.takes) this.left.length = 0;
    if (this.due.length)
      for (const { v, way, wait, began } of this.due.splice(0))
        if (this.since(began) < LATE) this.calls(v, way, wait, began);
    if (!this.makes.length) {
      if (game.waiting) this.spares();
      return;
    }
    for (const m of this.makes) {
      const { v, all, whole } = m;
      const t = this.since(m.began);
      for (const [i, f] of all.entries()) {
        if (f.heard || f.home > t) continue;
        f.heard = true;
        game.noise('snap', v.x, v.y, m.way.lies ? 0.5 : 0.9, (i + 1) / all.length);
      }
      if (m.done || t < whole) continue;
      // there it is
      m.done = true;
      game.fx.thump(v.x, v.y, v.z, 150, game.world.land.top(v.x, v.y));
      game.fx.jolt(v.x, v.y, 1.4);
      game.noise('land', v.x, v.y, 0.4);
      if (game.waiting) game.bark(v);
    }
    this.makes = this.makes.filter((m) => this.since(m.began) < m.whole + GIVES.takes);
  }

  /** What there is of one that is not whole yet, or has been for a moment only, if it is one of
   * those: it is not to be drawn by itself then. */
  draws(r: Renderer, v: Vehicle): boolean {
    const m = this.makes.find((o) => o.v === v);
    if (!m) return false;
    v.settle();
    const { way, whole } = m;
    const t = this.since(m.began);
    const floor = this.game.world.height(v.x, v.y);
    // one that is still coming down on its springs is put together where it will stand
    const up = v.z - floor > 2 ? floor - v.z : 0;
    const gives = t > whole ? (t - whole) / GIVES.takes : 0;
    const low = GIVES.much * Math.sin(gives * Math.PI) * (1 - gives);
    for (const { part, cut, ...f } of m.all) {
      const u = clamp(1 - (f.home - t) / way.takes);
      const lies = way.lies && f.bow > 0;
      if (!lies && u <= 0) continue;
      const { at, mid, h } = cut;
      const o = moved(part.m, at[0] + mid[0], at[1] + mid[1], at[2] + mid[2], this.rests);
      const [x, y, z] = [o[12]!, o[13]!, o[14]! + up];
      o[12] = o[13] = o[14] = 0;
      moved(o, -mid[0], -mid[1], -mid[2], o);
      // slowly at first, and then all at once
      const e = cube(u);
      const [fx, fy] = [v.x + f.x, v.y + f.y];
      const from = lies ? this.game.world.height(fx, fy) + f.up : z + (f.bow || f.up);
      const turned = 1 - sq(u);
      // it is drawn at already, and holds on for a moment
      const holds = lies && u <= 0 && f.home - t < way.takes + 0.16;
      hung(
        WORLD,
        lerp(fx, x, e) + (holds ? Math.sin(t * 90) * 0.5 : 0),
        lerp(fy, y, e),
        (lerp(from, z, e) + f.bow * 4 * e * (1 - e) - floor) * (1 - low) + floor,
        f.ax * turned,
        f.ay * turned,
        f.az * turned,
        this.turns,
      );
      if (low) this.turns[10]! *= 1 - low;
      const big = lies ? 1 : clamp(u * 3);
      if (big < 1) for (let k = 0; k < 12; k++) this.turns[k]! *= big;
      r.draw(h, mul(this.turns, o, this.puts));
    }
    return true;
  }

  /** What is left of the last one. */
  leftovers(r: Renderer): void {
    if (!this.left.length) return;
    const t = this.since(this.gone);
    const big = clamp((1 - t / GOES.takes) * 2.2);
    for (const { h, mid, m, v, spin } of this.left) {
      const o = this.rests;
      o.set(m);
      o[12] = o[13] = o[14] = 0;
      moved(o, -mid[0], -mid[1], -mid[2], o);
      const [x, y] = [m[12]! + v[0] * t, m[13]! + v[1] * t];
      const z = Math.max(
        this.game.world.height(x, y) + 3,
        m[14]! + v[2] * t - (GOES.fall * sq(t)) / 2,
      );
      hung(WORLD, x, y, z, spin[0] * t, spin[1] * t, spin[2] * t, this.turns);
      for (let k = 0; k < 12; k++) this.turns[k]! *= big;
      r.draw(h, mul(this.turns, o, this.puts));
    }
  }
}

function made(r: Renderer, { mesh, at, middle, size }: Bit): Cut {
  const h = r.upload(mesh, PASS.all);
  sent(mesh);
  return { h, at, mid: middle, size };
}
