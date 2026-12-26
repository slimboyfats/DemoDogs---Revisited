import { about, grown, within } from '../engine/area';
import { sq } from '../engine/exact';
import type { Brush } from '../engine/batch';
import { ENDS } from '../engine/cheers';
import type { Ice, Tufts } from '../engine/kept';
import { chain, mul, rotation, translation, type Mat4 } from '../engine/math';
import type { Area, Handle, Renderer, Site, Still } from '../engine/renderer';
import type { Soil } from '../engine/soil';
import { sent } from '../engine/spent';
import { LAMPS } from '../models/pickups';
import { DRESSED, holding, LOOKS } from '../models/crowd';
import { BANNERS, FLAGS, sizeOf, WAVES } from '../models/things';
import type { Pool } from '../work/pool';
import { isMade, soon, thing } from '../work/shelf';
import { LEVEL, SQUARE } from './ground';
import { Gusts } from './gusts';
import { Land } from './land';
import { kindOf } from './kinds';
import { hourOf, type Mood } from './moods';
import type { Orders } from './orders';
import { farOff, letGo, makeModel, Solid, type Afar, type Model } from './solid';
import { racingLine } from './track';
import { SURFACE, type Waters } from './water';
import type { Air } from './air';
import { airOf, worldOf, type World, type WorldName } from './worlds';
import type { Laid, Pole, Spot, Watcher } from './yard';
import type { Course } from './course';
import { Flashes } from './flashes';
import { Flocks } from './flocks';
import { Layout } from './layout';
import { looksAt } from './pitch';
import { Rising } from './rising';
import { Vista } from './vista';

/**
 * The world as it is raced in: the ground, and all that stands on it, each thing blocks that can be
 * shot out of it. Where things stand is laid out by the forest (forest.ts); here they are stood up,
 * found, drawn, and put back for the next race.
 */

/** How far outside the picture a thing may stand and still throw a shadow into it. */
const ROOM = 80;
/** The squares things are sorted into, to find those about a place. */
const CELL = 128;
/** The furthest any thing reaches from its middle. */
const FAR = 152;
/** How far one of the crowd reaches from their feet, paws up, and a flag from the foot of its pole. */
const FAN = 24;
/** They throw a shadow while the blocks of what stands there may be no bigger than this. */
const SHADES = 0.35;
const FLAG = 60;
/** How far off its place anything is drawn as it is thrown about, or its shadow falls. */
const STIRS = 48;
/** How high over the ground one stands to see what is in all that shines: over the boards, under the
 * roofs of the stands. */
const MIRROR = 44;
/** In how many frames all of the world is looked over for what is gone, out of the picture too. */
const SWEEP = 8;
/** Squares of ground about the line that are built before all others: what the grid shows. */
const FIRST = 117;

/** How well tyres hold on ice. */
const SLICK = 0.18;

/** Seconds a ring on the water is seen for. */
const LASTS = 1.9;

/** How far a blast has to lean a tree over, for each block it is high, before its shade moves. */
const THROWN = 0.07;

/** Those who are locked up are drawn a little bigger than the rest of the crowd: one is to see them. */
const HELD = 1.4;

/** How far from one's vehicle the eye is while that is picked, about: the ground one sees from there
 * is built before the game itself is there. */
const POSES = 130;

/** What a round takes away before it begins (`wonderIn` in game/wonder.ts). */
const LEAVES: ReadonlySet<string> = new Set(['bait-poles']);
/** Where the jets of a fountain are, from its middle. */
const JETS = [
  [22, 0],
  [-22, 0],
  [0, 22],
  [0, -22],
] as const;

/** Those who watch, with their paws down and up. */
const CROWD = ['fan-down', 'fan-up'] as const;
/** What a few pictures of one thing are called. */
const called = (name: string, n: number): string[] =>
  Array.from({ length: n }, (_, i) => `${name}${i}`);

/** Something that is only looked at. */
interface Sight extends Placed {
  readonly model: Model;
  readonly m: Mat4;
  readonly reach: number;
  site: Site | null;
}

interface Fan extends Watcher {
  held?: boolean;
  /** How big it is drawn. */
  big: number;
  /** When it took to its heels, or will, and which way; `glad`: it jumps for joy until then. */
  fled?: { at: number; vx: number; vy: number; glad?: boolean };
}

/** Something that stands somewhere, its middle at `z` or its foot. */
interface Placed {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The things in one square of the grid, and which it is among all there are. */
interface Cell<T> {
  readonly i: number;
  readonly l: T[];
}

/** Things kept by where they are. */
class Grid<T extends Placed> {
  private readonly cells = new Map<number, Cell<T>>();
  private readonly all: Cell<T>[] = [];
  /** Of each of those where its middle is and how far what is in it reaches from there: three numbers side by
   * side, as all of them are looked over in every picture. */
  private at = new Float64Array(3 * 64);
  /** Which of them are in the picture. */
  private found = new Int32Array(64);

  /** `reach`: how far a thing reaches from the place it is said to be at. */
  constructor(private readonly reach: (t: T) => number) {}

  private static key(x: number, y: number): number {
    return (Math.floor(x / CELL) + 512) * 1024 + Math.floor(y / CELL) + 512;
  }

  add(t: T): void {
    const k = Grid.key(t.x, t.y);
    let c = this.cells.get(k);
    if (!c) {
      c = { i: this.all.length, l: [] };
      this.cells.set(k, c);
      this.all.push(c);
      if (c.i === this.found.length) {
        const more = new Float64Array(c.i * 6);
        more.set(this.at);
        this.at = more;
        this.found = new Int32Array(c.i * 2);
      }
      const middle = (v: number): number => (Math.floor(v / CELL) + 0.5) * CELL;
      this.at.set([middle(t.x), middle(t.y), 0], c.i * 3);
    }
    c.l.push(t);
    const { at } = this;
    const o = c.i * 3;
    const far = Math.hypot(t.x - at[o]!, t.y - at[o + 1]!, t.z) + this.reach(t);
    at[o + 2] = Math.max(at[o + 2]!, far);
  }

  /** Empty it, `f` being told of each thing that was in it. */
  clear(f?: (t: T) => void): void {
    if (f) for (const { l } of this.all) l.forEach(f);
    this.cells.clear();
    this.all.length = 0;
  }

  remove(t: T): void {
    const l = this.cells.get(Grid.key(t.x, t.y))?.l;
    const i = l?.indexOf(t) ?? -1;
    if (i >= 0) l!.splice(i, 1);
  }

  /** Every thing in the squares of which something may be seen, `room` more about them; `close`:
   * only where anything is kept. */
  seen(r: Renderer, room: number, f: (t: T) => void, close = false): void {
    const { all, at, found } = this;
    const n = r.among(at, all.length, room, found, close ? CELL : undefined);
    for (let k = 0; k < n; k++) {
      const { l } = all[found[k]!]!;
      for (let i = l.length - 1; i >= 0; i--) f(l[i]!);
    }
  }

  /** Every thing in a few of the squares, others each time `k` is one more: all of them in `turns`. */
  some(k: number, turns: number, f: (t: T) => void): void {
    for (let i = k % turns; i < this.all.length; i += turns) {
      const { l } = this.all[i]!;
      for (let j = l.length - 1; j >= 0; j--) f(l[j]!);
    }
  }

  /** Every thing whose middle is in a stretch, or a little outside it. */
  each({ x0, y0, x1, y1 }: Area, f: (t: T) => void): void {
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++)
      for (let b = Math.floor(y0 / CELL); b <= Math.floor(y1 / CELL); b++) {
        const l = this.cells.get((a + 512) * 1024 + b + 512)?.l;
        // from the back, so that some may be taken out on the way
        if (l)
          for (let i = l.length - 1; i >= 0; i--) {
            const t = l[i];
            if (t) f(t);
          }
      }
  }
}

/** How fast something goes round and round, 0 for what does not, or no more. */
const turning = (s: Solid): number => (s.own ? 0 : (s.model.kind.turns ?? 0));
/** How it stands when it has gone round so far. */
const turned = (s: Solid, a: number): Mat4 =>
  chain(translation(s.x, s.y, 0), rotation(2, a), translation(-s.x, -s.y, 0), s.m);

/** The same place so much higher. */
function translated(m: Mat4, up: number): Mat4 {
  const out = m.slice();
  out[14]! += up;
  return out;
}

/** A number of its own for a thing that stands, 0 to 1, by where it does. */
const ownOf = (s: Solid): number => (((s.x * 0.37 + s.y * 0.71) % 1) + 1) % 1;

export class Scene implements Still {
  readonly course: Course;
  readonly racing: (s: number) => number;
  readonly land: Land;
  private readonly hard: ReadonlySet<number>;
  private readonly waters: Waters | null;
  /** Where everything stands, for each race anew. */
  private readonly laid: Laid;
  private readonly seats: readonly Spot[];
  private readonly things = new Grid<Solid>((s) => s.reach);
  private readonly fans = new Grid<Fan>(() => FAN);
  private readonly flags = new Grid<Pole>(() => FLAG);
  private readonly made = new Map<string, Model>();
  private readonly scratch: Mat4 = new Float32Array(16);
  private readonly gusts = new Gusts();
  private readonly flocks: Flocks;
  private readonly flashes: Flashes;
  private readonly rings: { x: number; y: number; wide: number; much: number; at: number }[] = [];
  private towers: Solid[] = [];
  /** What goes round and round. */
  readonly rides: Solid[] = [];
  readonly level = LEVEL;
  readonly high: number;
  /** What it is like off the ground. */
  air: Air;
  /** What hour it is there once it is restored, where it has several: its sunny day, unless somebody
   * has said so before. */
  mood: Mood | undefined;
  /** All there is of it, where it is looked at from every side, and how far off anything is kept of
   * it where that is too much. */
  readonly whole?: Area;
  readonly sees?: number;
  readonly ice?: Ice;
  /** How good those are in it whom nobody drives, against people. */
  readonly rivals: NonNullable<World['rivals']>;
  readonly tufts?: Tufts;
  readonly sides: boolean;
  /** What its ground is made of where tyres find no hold. */
  private readonly slick: ReadonlySet<number> | null;
  /** After how many seconds a hole in it is frozen over again, where that is ice. */
  readonly freezes: number;
  /** What a big one looks like from afar, and where shadows on that are to be seen to. */
  private readonly vista: Vista | null;
  private readonly dim: Area[] = [];
  /** What is only looked at: which model, and where. */
  private readonly scenery = new Grid<Sight>((s) => s.reach);
  /** Counts the pictures drawn. */
  private turn = 0;
  private readonly bigger: Mat4 = new Float32Array(16);
  /** What a mission is about. */
  readonly marked: Solid[] = [];
  /** Where water comes up out of a fountain. */
  readonly springs: { x: number; y: number; z: number }[] = [];
  private now = 0;

  readonly name: WorldName;

  /** What is still to come up out of the ground, if one looks on while it is being built; and what is made
   * of it before any is to come. */
  private rising: Rising<Solid | Sight> | null = null;
  private held: Set<string> | null = null;
  private paused = false;
  /** Whether all is laid out as it is to be. */
  up = false;

  /** The builders are at the ground one sees first from now on. `grows`: one is there before all of it is
   * made, and what is not comes up as it is. */
  constructor(
    private readonly r: Renderer,
    private readonly pool: Pool,
    readonly layout = new Layout('forest'),
    private readonly grows = false,
  ) {
    const { name, course, ground, laid } = layout;
    const world = worldOf(name);
    this.name = name;
    this.flocks = new Flocks(r, (x, y) => this.surface(x, y));
    this.high = world.high;
    this.air = airOf(name);
    if (world.arena) this.whole = world.arena.whole;
    if (world.arena?.sees) this.sees = world.arena.sees;
    this.sides = world.rules === 'teams';
    if (world.ice) this.ice = world.ice;
    this.rivals = world.rivals ?? {};
    if (world.tufts) this.tufts = world.tufts;
    this.course = course;
    this.racing = racingLine(course);
    this.hard = new Set(world.hard);
    this.slick = world.slick ? new Set(world.slick) : null;
    this.waters = world.waters ?? null;
    const { lies, freezes } = world;
    this.land = new Land(name, ground, r, pool, this.sees, lies, freezes !== undefined);
    this.freezes = freezes ?? 0;
    const line = course.stand(0);
    this.land.plan(this.along(), FIRST, line.x, line.y);
    this.laid = laid;
    this.flashes = new Flashes(laid);
    this.seats = laid.spots.filter((s) => s.name.endsWith('stand'));
    const { arena } = world;
    this.vista =
      arena && this.sees
        ? new Vista(r, pool, name, arena, (area) => this.shade(area), grows)
        : null;
    // where whoever drives stands while a vehicle is picked
    if (this.vista && pool.many) {
      const { x, y, a, round } = arena!.poses;
      const from = { at: [x, y, 0], away: POSES, heading: looksAt(a, round) } as const;
      this.land.brings();
      this.land.want(about(x, y, this.sees!), x, y, from);
    }
    // what stands there goes to the graphics chip as it comes, and not all of it at once at the end
    if (pool.many)
      for (const thing of [...layout.names, ...(grows ? this.watching : [])])
        void soon(thing, !!this.sees).then(() => {
          if (this.left) return;
          this.model(thing);
          this.comes(thing);
        });
  }

  /** Whether all of it is known from afar, where it is ever seen from there. */
  get seen(): boolean {
    return this.vista?.there ?? true;
  }

  /** Whether one can look at it: of what lies far off its ground will do. */
  get opens(): boolean {
    return this.vista?.flat ?? true;
  }

  /** Work out the shadows on a stretch of the ground as it is from afar. */
  private shade(area: Area): void {
    this.r.plain.shade(this.r.kept.slope, area, (on, to) => {
      this.things.each(grown(on, FAR + this.high), (s) => {
        if (s.gone || s.rises) return;
        const casts = (s.distant ?? s.model.distant)?.casts;
        if (casts) to(casts, s.m);
      });
    });
  }

  /** It stands there now and did not before, so there is one more shadow. */
  private shades(s: Solid): void {
    const { plain, kept } = this.r;
    const casts = this.sees && (s.distant ?? s.model.distant)?.casts;
    if (casts) plain.darkens(kept.slope, kept.falls(s.floor, s.top), casts, s.m);
  }

  /** What stood there throws another shadow now, or none. */
  private dims(s: Solid): void {
    if (!this.sees) return;
    const f = this.r.kept.falls(s.floor, s.top);
    const last = this.dim.at(-1);
    // one shot after another at the same thing
    if (last && last.x0 <= f.x0 && last.y0 <= f.y0 && last.x1 >= f.x1 && last.y1 >= f.y1) return;
    this.dim.push(f);
  }

  /** Whether the crowd is there. */
  private full = false;
  /** The crowd's looks, paws down and up, and the flags' as they wave. */
  private watchers: readonly (readonly Handle[])[] = [];
  private banners: readonly (readonly Model[])[] = [];

  /** A few pictures of one thing, called by its name and their number. */
  private several(name: string, n: number): Model[] {
    return called(name, n).map((l) => this.model(l));
  }

  /** What the crowd and the flags are called, if there are any. */
  private get watching(): readonly string[] {
    const { crowd, poles } = this.laid;
    const looks = this.sides ? DRESSED : LOOKS;
    return [
      ...(crowd.length ? CROWD.flatMap((name) => called(name, looks)) : []),
      ...(poles.length ? this.cloths.flatMap((name) => called(name, WAVES)) : []),
    ];
  }

  private get cloths(): readonly string[] {
    return Array.from({ length: this.sides ? BANNERS : FLAGS }, (_, k) => `flag${k}-`);
  }

  /** Whether something is still to be made while one is there already. */
  private lacks(name: string): boolean {
    return this.grows && !isMade(name, !!this.sees);
  }

  /** The squares of country a lap shows, from those about the line on. */
  private along(): (readonly [number, number])[] {
    const { course, whole, sees } = this;
    if (whole && !sees) {
      const all: (readonly [number, number])[] = [];
      for (let b = whole.y0 / SQUARE; b < whole.y1 / SQUARE; b++)
        for (let a = whole.x0 / SQUARE; a < whole.x1 / SQUARE; a++) all.push([a, b]);
      return all;
    }
    const seen = new Set<number>();
    const out: (readonly [number, number])[] = [];
    // in a big world whatever one comes to is built as one does
    if (sees) return out;
    for (let s = 0; s < course.length; s += SQUARE) {
      const p = course.stand(s);
      const [a, b] = [Math.floor(p.x / SQUARE), Math.floor(p.y / SQUARE)];
      for (let j = b - 4; j <= b + 4; j++)
        for (let i = a - 6; i <= a + 6; i++) {
          const k = (i + 2048) * 4096 + j + 2048;
          if (seen.has(k)) continue;
          seen.add(k);
          out.push([i, j]);
        }
    }
    return out;
  }

  /** Everything in it back to the renderer: the race goes on somewhere else. */
  leave(): void {
    if (this.left) return;
    this.left = true;
    this.bares();
    this.vista?.leave();
    this.things.clear((s) => {
      s.free(this.r);
    });
    this.land.leave();
    for (const { h, rough, distant, crowd } of this.made.values()) {
      for (const p of [h, rough]) if (p) this.r.release(p);
      letGo(this.r, distant);
      for (const c of crowd ?? []) this.r.release(c.h);
    }
    this.made.clear();
  }

  private left = false;

  /** All that is only looked at is taken away. */
  private bares(): void {
    this.scenery.clear(({ site }) => {
      if (site) this.r.sites.gives(site);
    });
  }

  /** Stand everything up where it belongs and whole, every hole filled: for a race to begin. */
  restore(): void {
    const { day, tyres, hours } = worldOf(this.name);
    const { mood = hours?.all[0] } = this;
    this.r.still = this;
    this.r.place(mood?.day ?? day, ...tyres);
    this.r.hour(hours && mood && hourOf(hours, mood));
    this.things.clear((s) => {
      s.free(this.r);
    });
    this.bares();
    for (const g of [this.fans, this.flags, this.gusts]) g.clear();
    this.towers = [];
    this.springs.length = this.marked.length = this.rings.length = this.rides.length = 0;
    this.dim.length = 0;
    const first = this.grows && !this.up;
    this.up = true;
    // the first one sees is the bare ground, and all that is made by then comes up at one go
    if (first) this.held = new Set();
    // what one can touch stands there from now on, however far it was on its way
    this.rising?.yields();
    // (what a round takes away before it begins nobody has to see come)
    const spots = first ? this.laid.spots.filter((s) => !LEAVES.has(s.name)) : this.laid.spots;
    const late = ({ name }: Spot): boolean => {
      if (!this.lacks(name)) {
        if (!first) return false;
        this.held!.add(name);
      }
      return true;
    };
    for (const spot of spots)
      if (late(spot)) this.later.waits(spot, false);
      else this.spouts(this.puts(spot));
    this.full = this.nested = false;
    this.seated();
    this.nests();
    this.land.heal();
    for (const spot of this.laid.scenery ?? []) {
      if (this.rising?.holds(spot)) continue;
      if (late(spot)) this.later.waits(spot, true);
      else this.scenery.add(this.sight(spot));
    }
    this.lights();
    if (this.vista) this.vista.shows();
    else {
      this.r.beyond(null, null);
      this.r.plain.lay(null);
    }
  }

  /** Something is in its place, as it was laid out. */
  private puts(spot: Spot): Solid {
    const s = new Solid(this.model(spot.name), this.stood(spot));
    s.stood = true;
    this.things.add(s);
    if (spot.name === 'tower') this.towers.push(s);
    if (s.model.kind.turns) this.rides.push(s);
    if (spot.tag) {
      s.tag = spot.tag;
      this.marked.push(s);
    }
    return s;
  }

  /** Something stands there: if it is a fountain it plays. */
  private spouts({ model, x, y, m }: Solid): void {
    if (model.kind.spouts !== 'always') return;
    for (const [a, b] of JETS) this.springs.push({ x: x + a, y: y + b, z: m[14]! + 5 });
  }

  /** All birds are at home, once there are pictures of them. */
  private nests(): void {
    const { flocks } = this.laid;
    if (this.nested || this.flocks.names(flocks).some((name) => this.lacks(name))) return;
    this.nested = true;
    this.flocks.settle(flocks, (name) => this.model(name).h);
  }
  private nested = false;

  /** Something that is only looked at, in its place. */
  private sight(spot: Spot): Sight {
    const made = this.model(spot.name);
    const model = spot.bare ? { ...made, crowd: null } : made;
    const reach = model.h.reach * model.scale;
    const z = spot.z + model.h.middle[2] * model.scale;
    return { model, m: this.stood(spot), x: spot.x, y: spot.y, z, reach, site: null };
  }

  /** The crowd takes its seats and the flags go up, once there are pictures of all of them. */
  private seated(): void {
    const { crowd, poles } = this.laid;
    if (this.full || this.watching.some((name) => this.lacks(name))) return;
    this.full = true;
    if (crowd.length)
      this.watchers = CROWD.map((name) =>
        this.several(name, this.sides ? DRESSED : LOOKS).map((m) => m.h),
      );
    if (poles.length) this.banners = this.cloths.map((name) => this.several(name, WAVES));
    // whoever holds with a home is in its colours, and so are its flags
    const own = (f: Watcher | Pole): boolean => this.sides && !!f.home && Math.abs(f.x) >= ENDS;
    const side = (f: Pole): 0 | 1 => (f.x < 0 ? 0 : 1);
    for (const f of crowd) {
      const look = own(f) ? holding(f.look, side(f)) : f.look;
      this.fans.add({ ...f, look, big: f.held ? HELD : 1 });
    }
    for (const f of poles) this.flags.add(own(f) ? { ...f, look: FLAGS + side(f) } : f);
  }

  /** The big screens go on once all stands there that is only to be looked at. */
  private lights(): void {
    this.r.screens.all = this.rising?.over === false ? [] : (this.laid.screens ?? []);
  }

  /** What is not there yet, and comes up as it is made: about where one's own vehicle stands. */
  private get later(): Rising<Solid | Sight> {
    if (!this.rising) {
      const { x, y } = worldOf(this.name).arena!.poses;
      this.rising = new Rising(x, y);
    }
    return this.rising;
  }

  /** What is made comes up from now on. */
  grow(): void {
    const { held } = this;
    this.held = null;
    for (const name of held ?? []) this.comes(name);
    if (this.paused) this.held = new Set();
  }

  /** Whatever has not set off yet waits from now on; or it need not wait any more. */
  pauses(on = true): void {
    this.paused = on;
    if (on) this.held ??= new Set();
    else this.grow();
  }

  /** Whether nothing one sees is on its way up. */
  get calm(): boolean {
    return !this.rising?.moves(this.comesUp);
  }
  private readonly comesUp = (o: Solid | Sight): boolean =>
    !(o instanceof Solid && o.gone) && this.r.sees(o.x, o.y, o.z, o.reach + STIRS);

  /** A thing is made: all of those there are to be of it come up out of the ground. */
  private comes(name: string): void {
    if (this.held) {
      this.held.add(name);
      return;
    }
    this.rising?.made(name, ({ spot, seen }) => {
      const { h, scale } = this.model(name);
      const high = h.middle[2] * 2 * scale;
      if (seen) return { what: this.sight(spot), high };
      const what = this.puts(spot);
      what.rises = true;
      return { what, high };
    });
    if (!this.up) return;
    this.seated();
    this.nests();
  }

  /** One is there that was on its way up. */
  private readonly lands = ({ what }: { readonly what: Solid | Sight }): void => {
    if (!(what instanceof Solid)) {
      this.scenery.add(what);
      return;
    }
    what.rises = false;
    if (what.gone) return;
    this.spouts(what);
    what.spoil(this.r);
    this.shades(what);
  };

  /** Whatever is still on its way up is there now: something stands before it, or a round begins. */
  settles(): void {
    this.pauses(false);
    this.rising?.ends(this.lands);
  }

  /** Draw what is on its way up, and stand up what is there. */
  private rises(t: number): void {
    const { rising, r } = this;
    if (!rising) return;
    rising.at(
      t,
      (o, down, size) => {
        if (!this.comesUp(o)) return;
        const m = translated(o.m, -down);
        const looks = o.model.distant?.looks;
        // (as big as its blocks are while it comes, or as they may be so far off)
        if (size && looks?.length) this.as(looks, Math.max(size, this.least(o.model, o.x, o.y)), m);
        else if (r.close(o.x, o.y, o.reach + CELL)) r.draw(o.model.h, m);
        else this.afar(o.model, o.model.h, m, o.x, o.y);
      },
      this.lands,
    );
    if (!rising.over) return;
    this.rising = null;
    this.lights();
    r.mirror.clear();
  }

  model(name: string): Model {
    let m = this.made.get(name);
    if (!m)
      this.made.set(
        name,
        (m = makeModel(this.r, name, thing(name, !!this.sees), kindOf(name), sizeOf(name))),
      );
    return m;
  }

  /** What there is to do where nobody races, and who holds the land. */
  get orders(): Orders | undefined {
    return worldOf(this.name).orders;
  }

  get cats(): Laid['cats'] {
    return this.laid.cats;
  }

  /** The grandstand nearest to a place. */
  stand(x: number, y: number): Spot | null {
    let best: Spot | null = null;
    let least = Infinity;
    for (const s of this.seats) {
      const far = Math.hypot(s.x - x, s.y - y);
      if (far < least) [best, least] = [s, far];
    }
    return best;
  }

  /** Light so many of the towers' lamps. */
  lamps(n: number, go: boolean): void {
    if (!n || !this.towers.length) return;
    const lit = this.model(go ? 'lamp-green' : 'lamp-red').h;
    for (const t of this.towers) {
      // one that was shot to pieces lights nothing
      if (t.gone || t.left < t.model.count * 0.7) continue;
      for (let i = 0; i < (go ? 3 : n); i++)
        this.r.draw(lit, mul(t.m, translation(LAMPS.x, LAMPS.y, LAMPS.z[i]!)));
    }
  }

  height(x: number, y: number): number {
    return this.land.height(x, y);
  }

  /** How high what one comes upon first stands at a place: the ground, or the water over it. */
  surface(x: number, y: number): number {
    return this.wet(x, y) ? SURFACE : this.land.height(x, y);
  }

  /** How deep the water is at a place, 0 where there is none. */
  wet(x: number, y: number): number {
    const { waters } = this;
    if (!waters) return 0;
    const deep = SURFACE - this.land.height(x, y);
    return deep > 0 && waters.wet(waters.inside(x, y)) ? deep : 0;
  }

  /** Whether the ground there is as good to drive on as the road, though it is none. */
  paved(x: number, y: number): boolean {
    return this.hard.size > 0 && this.hard.has(this.land.top(x, y));
  }

  /** How well tyres hold on the ground there, 1 being as well as on a road. */
  holds(x: number, y: number): number {
    return this.slick?.has(this.land.top(x, y)) ? SLICK : 1;
  }

  /** Every thing that may touch a place or come within `r` of it. */
  near(x: number, y: number, r: number, f: (s: Solid) => void): void {
    this.things.each(about(x, y, r + FAR), (s) => {
      const far = r + s.reach;
      if (!s.gone && sq(s.x - x) + sq(s.y - y) < far * far) f(s);
    });
  }

  /** Whether such a thing belongs there, also while it is gone. */
  has(name: string): boolean {
    return this.laid.spots.some((s) => s.name === name);
  }

  /** Take a thing out of the world: it is somewhere else now, or nowhere. */
  remove(s: Solid): void {
    this.things.remove(s);
    s.gone = true;
    s.spoil(this.r);
    this.dims(s);
    s.free(this.r);
  }

  /** Something stands there from now on that did not before. */
  adds(s: Solid): void {
    s.stood = true;
    this.things.add(s);
    s.spoil(this.r);
    this.shades(s);
  }

  /** All that stands still over a stretch of the ground, and that itself where it is dug up. */
  stands(area: Area, to: Brush): void {
    this.land.holes(area, to);
    const { x0, y0, x1, y1 } = area;
    this.things.each(grown(area, FAR), (s) => {
      const { reach, x, y } = s;
      if (s.gone || s.rises || x < x0 - reach || x > x1 + reach || y < y0 - reach || y > y1 + reach)
        return;
      if (!turning(s)) s.stands(to);
    });
  }

  soil(a: number, b: number): Soil | null {
    return this.land.soil(a, b);
  }

  /** The crowd near a blast leaps out of the way, and flags near it come down. */
  scare(x: number, y: number, r: number): void {
    this.fans.each(about(x, y, r), (f) => {
      const [dx, dy] = [f.x - x, f.y - y];
      const far = Math.hypot(dx, dy) || 1;
      if (far > r || f.fled || f.held) return;
      f.fled = {
        at: this.now + f.own * 0.12,
        vx: (dx / far) * (60 + f.own * 70),
        vy: (dy / far) * (60 + f.own * 70) + 30,
      };
    });
    this.flags.each(about(x, y, r * 0.8), (f) => {
      if (Math.hypot(f.x - x, f.y - y) < r * 0.8) this.flags.remove(f);
    });
  }

  /** Whoever is locked up within so far of a place is let out: they jump for joy, all of them, and
   * then they are off home. It says how many they are. */
  free(x: number, y: number, r: number): number {
    let n = 0;
    this.fans.each(about(x, y, r), (f) => {
      if (!f.held || Math.hypot(f.x - x, f.y - y) > r) return;
      n++;
      f.held = false;
      const a = Math.atan2(f.y - y, f.x - x) + (f.own - 0.5);
      const fast = 90 + f.own * 60;
      f.fled = {
        at: this.now + 1.5 + f.own * 1.4,
        vx: Math.cos(a) * fast,
        vy: Math.sin(a) * fast,
        glad: true,
      };
    });
    return n;
  }

  /** Birds within `r` of a place fly up at the time `t`; where from, if any did. */
  startle(x: number, y: number, r: number, t: number): { x: number; y: number } | null {
    return this.flocks.startle(x, y, r, t);
  }

  /** A wave of air goes out from a place at the time `t`: all that stands about feels it. */
  gust(x: number, y: number, r: number, t: number): void {
    this.gusts.add(x, y, r, t);
  }

  /** A ring goes out over the water from a place at the time `t`, so wide in the end and so bold,
   * 0 to 1. */
  ripple(x: number, y: number, wide: number, much: number, t: number): void {
    if (this.rings.length < 200) this.rings.push({ x, y, wide, much, at: t });
  }

  /** The rings there are now: quick at first, slower and fainter as they get wide. */
  private ripples(t: number, area: Area): void {
    const { rings, r } = this;
    let k = 0;
    for (const g of rings) {
      const on = (t - g.at) / LASTS;
      if (on >= 1 || on < 0) continue;
      rings[k++] = g;
      if (within(grown(area, g.wide), g.x, g.y))
        r.rings.add(g.x, g.y, 3 + g.wide * (1 - sq(1 - on)), g.much * (1 - on));
    }
    rings.length = k;
  }

  /** Have what lies all round where one's own vehicle is picked in whatever shines. */
  mirrors(): void {
    const { r } = this;
    const { x, y } = worldOf(this.name).arena!.poses;
    r.mirrors([x, y, this.height(x, y) + MIRROR], () => {
      this.scenery.seen(r, 0, ({ model, m, x, y, z, reach }) => {
        if (r.sees(x, y, z, reach)) this.afar(model, model.h, m, x, y);
      });
      this.things.seen(r, STIRS, (s) => {
        if (!s.gone && !s.rises && r.sees(s.x, s.y, s.z, s.reach))
          this.afar(s.model, s.h, s.m, s.x, s.y, s);
      });
    });
  }

  /** Draw what the picture shows of the world, `cheer` (0 to 1) saying how wild the crowd is. */
  draw(t: number, area: Area, cheer: number): void {
    const { r, gusts } = this;
    const { cheers } = r;
    this.vista?.step(Math.max(0, Math.min(0.1, t - this.now)));
    this.now = r.time = t;
    cheers.now(t, cheer, this.sees !== undefined);
    this.ripples(t, area);
    const blown = gusts.any(t);
    const { blades } = r;
    blades.blows = blown ? gusts.tell(t, blades.blown, blades.far) : 0;
    this.land.draw(area);
    this.rises(t);
    const { sees } = this;
    if (sees) {
      const dim = this.dim.pop();
      if (dim) this.shade(dim);
      this.scenery.seen(r, 0, (s) => {
        if (r.sees(s.x, s.y, s.z, s.reach)) this.off(s, s.model.h, s.model.distant);
      });
      // (what goes round it all goes over land and rails that have to be there)
      if (!this.rising && this.seen)
        worldOf(this.name).runs?.(t, (name, m) => {
          const model = this.model(name);
          this.afar(model, model.h, m, m[12]!, m[13]!);
        });
    }
    const thing = (s: Solid): void => {
      if (s.gone) {
        this.remove(s);
        return;
      }
      if (s.rises) return;
      const goes = turning(s);
      const far = s.reach + ROOM;
      if (
        sees
          ? !r.sees(s.x, s.y, s.z, blown || goes ? s.reach * 1.5 + STIRS : s.reach + 2)
          : s.x < area.x0 - far || s.x > area.x1 + far || s.y < area.y0 - far || s.y > area.y1 + far
      )
        return;
      const m = goes ? turned(s, goes * t) : s.m;
      if (sees && !(r.close(s.x, s.y, s.reach + CELL) && r.knows(s.floor, s.top))) {
        if (goes) this.afar(s.model, s.h, m, s.x, s.y, s);
        else this.off(s, s.h, this.asOff(s));
        return;
      }
      const { sways, hold, mass } = s.model.kind;
      r.cut = hold !== 'loose' && hold !== 'none' && r.before(s.x, s.y, s.reach);
      if (goes) {
        r.draw(s.h, m);
        return;
      }
      if (sways) {
        const own = ownOf(s);
        gusts.feel(s.x, s.y, t, own);
        // the shade of one that is thrown about by a blast goes along with it
        const thrown = sq(gusts.x) + sq(gusts.y) > sq(THROWN);
        gusts.wind(s.x, s.y, t, own);
        r.stand(s, s.h, s.m, gusts.x * sways, gusts.y * sways, thrown);
        return;
      }
      if (s.weak) {
        // it trembles before it comes down
        r.stand(s, s.h, s.m, Math.sin(t * 53) * 0.012, Math.cos(t * 41) * 0.012);
        return;
      }
      if (!blown || hold !== 'loose') {
        r.stand(s, s.h, s.m);
        return;
      }
      // what lies loose hops, the lighter the higher
      gusts.feel(s.x, s.y, t, 0.5);
      const foot = s.m[14]!;
      s.m[14] = foot + (gusts.hop * 13) / (1 + (mass ?? 1) * 7);
      r.stand(s, s.h, s.m, gusts.x * 0.3, gusts.y * 0.3);
      s.m[14] = foot;
    };
    if (sees) {
      this.things.seen(r, STIRS, thing);
      this.things.some(this.turn++, SWEEP, (s) => {
        if (s.gone) this.remove(s);
      });
    } else this.things.each(grown(area, ROOM + FAR), thing);
    r.cut = false;
    const fan = (f: Fan): void => {
      if (sees && !f.fled) {
        if (!r.sees(f.x, f.y, f.z + 10, FAN)) return;
        // those in a stand that is seen from afar are part of it
        if (!r.sure(f.x - 1, f.y - 1, f.x + 1, f.y + 1, f.z)) return;
      }
      if (f.fled) {
        this.flee(f, t - f.fled.at);
        return;
      }
      if (f.held) {
        // they shake their paws at whoever comes, and hop
        const k = t * (1.5 + f.own * 0.5) + f.own * 9;
        const turned = Math.sin(t * 0.9 + f.own * 20) * 0.8;
        const hop = Math.max(0, Math.sin(k * Math.PI * 2)) * 5;
        this.watcher(f, Math.sin(k * 2.2) > -0.4, f.x, f.y, f.z + hop, f.a + turned);
        return;
      }
      cheers.of(f.x, f.y, f.own);
      // a blast makes all of them jump, as it gets to them
      if (blown) gusts.feel(f.x, f.y, t, f.own);
      const start = blown ? gusts.hop * 16 : 0;
      const z = f.z + Math.max(cheers.z, start);
      const up = cheers.up || start > 1;
      this.watcher(f, up, f.x, f.y, z, f.a + (f.own - 0.5) * 0.7);
    };
    const flag = (f: Pole): void => {
      if (sees && !r.sees(f.x, f.y, f.z, FLAG)) return;
      const n = Math.floor(t * 9 + f.own * WAVES) % WAVES;
      gusts.feel(f.x, f.y, t, f.own);
      const { h, distant, scale } = this.banners[f.look]![n]!;
      const m = this.at(f.x, f.y, f.z, 0, 0, 0);
      // (a bone is thinner than a check, so it stays for longer what it is)
      const least = sees ? r.size(f.x, f.y) * (f.look < FLAGS ? 1 : 0.5) : 0;
      if (distant && least > scale && !r.about(h, m))
        this.as(distant.looks, least, m, gusts.x, gusts.y);
      else r.draw(h, m, gusts.x, gusts.y);
    };
    if (sees) {
      this.fans.seen(r, STIRS, fan, true);
      this.flags.seen(r, 0, flag);
    } else {
      this.fans.each(grown(area, ROOM), fan);
      this.flags.each(grown(area, ROOM), flag);
    }
    const [ex, ey] = r.from;
    this.flashes.draw(r, t, cheer, ex, ey);
    this.flocks.draw(t, area, (x, y) => {
      this.ripple(x, y, 13, 0.5, t);
    });
  }

  /** Draw something as it is from afar: in blocks as big as they may be there without one noticing.
   * `s`: it may be hurt. */
  afar(model: Model, h: Handle, m: Mat4, x: number, y: number, s?: Solid): void {
    const { r } = this;
    const least = this.least(model, x, y);
    const looks = (s ? this.asOff(s) : model.distant)?.looks;
    if (looks?.length && least > model.scale) this.as(looks, least, m);
    else r.far(h, m);
    // who sits there is gone once anything happened to it
    if (model.crowd && h === model.h) this.as(model.crowd, least, m);
  }

  /** How big the blocks of something may be that stands there. */
  private least({ kind }: Model, x: number, y: number): number {
    return this.r.size(x, y) * (kind.reads ? 0.5 : 1);
  }

  /** What something is from afar as it is by now: once it was hurt that is its own. */
  private asOff(s: Solid): Afar | null | undefined {
    if (s.h === s.model.h) return s.model.distant;
    if (s.asOf !== s.h) this.asks(s);
    return s.distant;
  }

  /** The same as `afar` for what stands still: what there is to draw of that is worked out again only when
   * it is something else (engine/sites.ts). */
  private off(s: Sight | Solid, h: Handle, distant: Afar | null | undefined): void {
    const { r } = this;
    const { model, m, x, y, z } = s;
    const site = (s.site ??= r.sites.of(m));
    if (!site) return this.afar(model, h, m, x, y, s instanceof Solid ? s : undefined);
    const looks = distant?.looks ?? null;
    const least = this.least(model, x, y);
    if (!site.holds(h, looks, least, r.from)) {
      site.begins(h, looks, x, y, z, r.from);
      if (looks?.length && least > model.scale) {
        site.within(model.scale, Infinity);
        site.as(looks, least);
      } else {
        site.shows(h, 1);
        if (looks?.length) site.within(-1, model.scale);
      }
      if (model.crowd && h === model.h) site.as(model.crowd, least);
    }
    r.sites.put(site);
    if (site.glass) r.glazes(site.glass.h, this.blown(m, site.glass.n));
  }

  /** Draw that one of its looks whose blocks are as big as they may be. */
  private as(looks: Afar['looks'], least: number, m: Mat4, lx = 0, ly = 0): void {
    let k = 0;
    while (k < looks.length - 1 && looks[k]!.size < least) k++;
    const { h, n } = looks[k]!;
    this.r.far(h, this.blown(m, n), lx, ly);
  }

  /** Where a picture in blocks `n` times as big goes: it holds until the next is asked for. */
  private blown(m: Mat4, n: number): Mat4 {
    const { bigger } = this;
    for (let i = 0; i < 12; i++) bigger[i] = m[i]! * n;
    for (let i = 12; i < 16; i++) bigger[i] = m[i]!;
    return bigger;
  }

  /** Have a builder work out what something that was hurt is from afar. */
  private asks(s: Solid): void {
    if (s.asked) return;
    s.asked = true;
    const { h, vol, model, open } = s;
    const cells = vol.cells.slice();
    if (open) cells.fill(0, vol.index(0, 0, open));
    this.pool.do(
      {
        kind: 'distant',
        cells,
        size: [vol.sx, vol.sy, vol.sz],
        scale: model.scale,
      },
      (done) => {
        s.asked = false;
        if (s.gone || this.left || s.h === model.h) return;
        letGo(this.r, s.distant);
        s.distant = farOff(this.r, done);
        sent(...done.looks.map((l) => l.mesh));
        s.asOf = h;
        this.dims(s);
      },
      () => (this.left ? Infinity : 5),
      () => {
        s.asked = false;
      },
    );
  }

  /** One of the crowd on its way: a leap, then off through the grass and out of the story. */
  private flee(f: Fan, t: number): void {
    const { vx, vy, glad } = f.fled!;
    if (t > 2.6) {
      this.fans.remove(f);
      return;
    }
    if (glad && t < 0) {
      const high = Math.abs(Math.sin(t * 6 + f.own * 6)) * 17;
      this.watcher(f, true, f.x, f.y, this.height(f.x, f.y) + high, f.a + t * (3 + f.own * 4));
      return;
    }
    const s = Math.max(0, t);
    const x = f.x + vx * s;
    const y = f.y + vy * s;
    const floor = this.height(x, y);
    const leap = f.z + 110 * s - 130 * s * s;
    const hop = Math.abs(Math.sin(s * 11 + f.own * 6)) * 6;
    const z = Math.max(leap, floor + hop) - Math.max(0, s - 2.2) * 50;
    this.watcher(f, Math.floor(s * 8 + f.own * 4) % 2 === 0, x, y, z, Math.atan2(vy, vx));
  }

  /** One of the crowd at a place, its paws up in the air or not. */
  private watcher(f: Fan, up: boolean, x: number, y: number, z: number, a: number): void {
    const h = this.watchers[up ? 1 : 0]![f.look]!;
    const m = this.at(x, y, z, a, h.middle[0] * f.big, h.middle[1] * f.big);
    if (f.big !== 1) for (let i = 0; i < 12; i++) m[i]! *= f.big;
    if (f.fled) this.r.draw(h, m);
    // nobody sees the shadow on the seats of one who is only so high in the picture
    else this.r.put(h, m, 0, 0, f.held || !this.sees || this.r.size(x, y) < SHADES);
  }

  /** Where a thing's blocks go when its middle stands on a spot. */
  private stood({ name, x, y, z, a }: Spot): Mat4 {
    const { h, scale } = this.model(name);
    const m = this.at(x, y, z, a, h.middle[0] * scale, h.middle[1] * scale).slice();
    for (let i = 0; i < 12; i++) m[i]! *= scale;
    return m;
  }

  /** Turned by `a` about the point `px`, `py` of its own, which stands at `x`, `y`, `z`. The matrix
   * given back is used again by the next call. */
  private at(x: number, y: number, z: number, a: number, px: number, py: number): Mat4 {
    const m = this.scratch;
    const c = Math.cos(a);
    const s = Math.sin(a);
    m[0] = m[5] = c;
    m[1] = s;
    m[4] = -s;
    m[10] = m[15] = 1;
    m[12] = x - c * px + s * py;
    m[13] = y - s * px - c * py;
    m[14] = z;
    return m;
  }
}
