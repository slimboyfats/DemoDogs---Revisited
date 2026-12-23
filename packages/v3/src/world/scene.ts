import { about, grown, within } from '../engine/area';
import { sq } from '../engine/exact';
import type { Brush } from '../engine/batch';
import { mul, translation, type Mat4 } from '../engine/math';
import type { Area, Handle, Renderer, Still } from '../engine/renderer';
import { LAMPS } from '../models/pickups';
import { FLAGS, LOOKS, sizeOf, WAVES } from '../models/things';
import type { Pool } from '../work/pool';
import { thing } from '../work/shelf';
import { LEVEL, SQUARE } from './ground';
import { Gusts } from './gusts';
import { Land } from './land';
import { kindOf } from './kinds';
import type { Orders } from './orders';
import { makeModel, Solid, type Model } from './solid';
import { racingLine } from './track';
import { SURFACE, type Waters } from './water';
import { worldOf, type WorldName } from './worlds';
import type { Laid, Pole, Spot, Watcher } from './yard';
import type { Course } from './course';
import { Flocks } from './flocks';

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
/** Squares of ground about the line that are built before all others: what the grid shows. */
const FIRST = 117;

/** Seconds a ring on the water is seen for. */
const LASTS = 1.9;

/** How far a blast has to lean a tree over, for each block it is high, before its shade moves. */
const THROWN = 0.07;

/** Those who are locked up are drawn a little bigger than the rest of the crowd: one is to see them. */
const HELD = 1.4;

/** Where the jets of a fountain are, from its middle. */
const JETS = [
  [22, 0],
  [-22, 0],
  [0, 22],
  [0, -22],
] as const;

interface Fan extends Watcher {
  held?: boolean;
  /** How big it is drawn. */
  big: number;
  /** When it took to its heels, or will, and which way; `glad`: it jumps for joy until then. */
  fled?: { at: number; vx: number; vy: number; glad?: boolean };
}

/** Things kept by where they are. */
class Grid<T extends { readonly x: number; readonly y: number }> {
  private readonly cells = new Map<number, T[]>();

  private static key(x: number, y: number): number {
    return (Math.floor(x / CELL) + 512) * 1024 + Math.floor(y / CELL) + 512;
  }

  add(t: T): void {
    const k = Grid.key(t.x, t.y);
    const l = this.cells.get(k);
    if (l) l.push(t);
    else this.cells.set(k, [t]);
  }

  /** Empty it, `f` being told of each thing that was in it. */
  clear(f?: (t: T) => void): void {
    if (f) for (const l of this.cells.values()) l.forEach(f);
    this.cells.clear();
  }

  remove(t: T): void {
    const l = this.cells.get(Grid.key(t.x, t.y));
    const i = l?.indexOf(t) ?? -1;
    if (i >= 0) l!.splice(i, 1);
  }

  /** Every thing whose middle is in a stretch, or a little outside it. */
  each({ x0, y0, x1, y1 }: Area, f: (t: T) => void): void {
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++)
      for (let b = Math.floor(y0 / CELL); b <= Math.floor(y1 / CELL); b++) {
        const l = this.cells.get((a + 512) * 1024 + b + 512);
        // from the back, so that some may be taken out on the way
        if (l)
          for (let i = l.length - 1; i >= 0; i--) {
            const t = l[i];
            if (t) f(t);
          }
      }
  }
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
  private readonly things = new Grid<Solid>();
  private readonly fans = new Grid<Fan>();
  private readonly flags = new Grid<Pole>();
  private readonly made = new Map<string, Model>();
  private readonly scratch: Mat4 = new Float32Array(16);
  private readonly gusts = new Gusts();
  private readonly flocks: Flocks;
  private readonly rings: { x: number; y: number; wide: number; much: number; at: number }[] = [];
  private towers: Solid[] = [];
  readonly level = LEVEL;
  readonly high: number;
  /** All there is of it, where it is looked at from every side. */
  readonly whole?: Area;
  /** What a mission is about. */
  readonly marked: Solid[] = [];
  /** Where water comes up out of a fountain. */
  readonly springs: { x: number; y: number; z: number }[] = [];
  private now = 0;

  /** Lays the world out; the builders are at the ground about the line meanwhile. */
  constructor(
    private readonly r: Renderer,
    pool: Pool,
    readonly name: WorldName = 'forest',
  ) {
    const world = worldOf(name);
    this.flocks = new Flocks(r, (x, y) => this.surface(x, y));
    this.high = world.high;
    if (world.arena) this.whole = world.arena.whole;
    this.course = world.course();
    this.racing = racingLine(this.course);
    this.hard = new Set(world.hard);
    this.waters = world.waters ?? null;
    this.land = new Land(name, world.ground(this.course), r, pool);
    const line = this.course.stand(0);
    this.land.plan(this.along(), FIRST, line.x, line.y);
    this.laid = world.lay(this.course, this.land.untouched);
    this.seats = this.laid.spots.filter((s) => s.name === 'stand');
  }

  /** The crowd's looks, paws down and up, and the flags' as they wave. */
  private watchers: readonly (readonly Handle[])[] = [];
  private banners: readonly (readonly Handle[])[] = [];

  /** A few pictures of one thing, called by its name and their number. */
  private several(name: string, n: number): Handle[] {
    return Array.from({ length: n }, (_, i) => this.model(`${name}${i}`).h);
  }

  /** The squares of country a lap shows, from those about the line on. */
  private along(): (readonly [number, number])[] {
    const { course, whole } = this;
    if (whole) {
      const all: (readonly [number, number])[] = [];
      for (let b = whole.y0 / SQUARE; b < whole.y1 / SQUARE; b++)
        for (let a = whole.x0 / SQUARE; a < whole.x1 / SQUARE; a++) all.push([a, b]);
      return all;
    }
    const seen = new Set<number>();
    const out: (readonly [number, number])[] = [];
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
    this.things.clear((s) => {
      s.free(this.r);
    });
    this.land.leave();
    for (const { h, rough } of this.made.values())
      for (const p of [h, rough]) if (p) this.r.release(p);
    this.made.clear();
  }

  /** Stand everything up where it belongs and whole, every hole filled: for a race to begin. */
  restore(): void {
    const { day, tyres, arena } = worldOf(this.name);
    this.r.still = this;
    this.r.place(day, ...tyres);
    this.r.beyond(arena?.beyond ?? null);
    this.things.clear((s) => {
      s.free(this.r);
    });
    for (const g of [this.fans, this.flags, this.gusts]) g.clear();
    this.towers = [];
    this.springs.length = this.marked.length = this.rings.length = 0;
    for (const spot of this.laid.spots) {
      const s = new Solid(this.model(spot.name), this.stood(spot));
      s.stood = true;
      this.things.add(s);
      if (s.model.kind.spouts === 'always')
        for (const [a, b] of JETS) this.springs.push({ x: s.x + a, y: s.y + b, z: spot.z + 5 });
      if (spot.name === 'tower') this.towers.push(s);
      if (spot.tag) {
        s.tag = spot.tag;
        this.marked.push(s);
      }
    }
    if (this.laid.crowd.length)
      this.watchers = ['fan-down', 'fan-up'].map((name) => this.several(name, LOOKS));
    if (this.laid.poles.length)
      this.banners = Array.from({ length: FLAGS }, (_, k) => this.several(`flag${k}-`, WAVES));
    for (const f of this.laid.crowd) this.fans.add({ ...f, big: f.held ? HELD : 1 });
    for (const f of this.laid.poles) this.flags.add(f);
    this.flocks.settle(this.laid.flocks, (name) => this.model(name).h);
    this.land.heal();
  }

  private model(name: string): Model {
    let m = this.made.get(name);
    if (!m)
      this.made.set(name, (m = makeModel(this.r, name, thing(name), kindOf(name), sizeOf(name))));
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
    if (!n) return;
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

  /** Every thing that may touch a place or come within `r` of it. */
  near(x: number, y: number, r: number, f: (s: Solid) => void): void {
    this.things.each(about(x, y, r + FAR), (s) => {
      const far = r + s.reach;
      if (!s.gone && sq(s.x - x) + sq(s.y - y) < far * far) f(s);
    });
  }

  /** Take a thing out of the world: it is somewhere else now, or nowhere. */
  remove(s: Solid): void {
    this.things.remove(s);
    s.gone = true;
    s.spoil(this.r);
    s.free(this.r);
  }

  /** All that stands still over a stretch of the ground, and that itself where it is dug up. */
  stands(area: Area, to: Brush): void {
    this.land.holes(area, to);
    const { x0, y0, x1, y1 } = area;
    this.things.each(grown(area, FAR), (s) => {
      const { reach, x, y } = s;
      if (s.gone || x < x0 - reach || x > x1 + reach || y < y0 - reach || y > y1 + reach) return;
      s.stands(to);
    });
  }

  soil(a: number, b: number): Uint8Array | null {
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

  /** Draw what the picture shows of the world, `cheer` (0 to 1) saying how wild the crowd is. */
  draw(t: number, area: Area, cheer: number): void {
    const { r, gusts } = this;
    this.now = r.time = t;
    this.ripples(t, area);
    const blown = gusts.any(t);
    this.land.draw(area);
    this.things.each(grown(area, ROOM + FAR), (s) => {
      const far = s.reach + ROOM;
      if (s.x < area.x0 - far || s.x > area.x1 + far || s.y < area.y0 - far || s.y > area.y1 + far)
        return;
      if (s.gone) {
        this.remove(s);
        return;
      }
      const { sways, hold, mass } = s.model.kind;
      r.cut = hold !== 'loose' && hold !== 'none' && r.before(s.x, s.y, s.reach);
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
    });
    r.cut = false;
    this.fans.each(grown(area, ROOM), (f) => {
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
      // each jumps to a beat of its own, higher the nearer the cars are
      const beat = (t * (1.7 + f.own * 0.9) + f.own * 7) % 1;
      const on = f.own < 0.25 + cheer * 0.75;
      const jump = on ? Math.max(0, Math.sin(beat * Math.PI)) * (1 + cheer * 4) : 0;
      // a blast makes all of them jump, as it gets to them
      if (blown) gusts.feel(f.x, f.y, t, f.own);
      const start = blown ? gusts.hop * 16 : 0;
      const up = start > 1 || (on && beat < 0.62);
      this.watcher(f, up, f.x, f.y, f.z + Math.max(jump, start), f.a + (f.own - 0.5) * 0.7);
    });
    this.flags.each(grown(area, ROOM), (f) => {
      const n = Math.floor(t * 9 + f.own * WAVES) % WAVES;
      gusts.feel(f.x, f.y, t, f.own);
      r.draw(this.banners[f.look]![n]!, this.at(f.x, f.y, f.z, 0, 0, 0), gusts.x, gusts.y);
    });
    this.flocks.draw(t, area, (x, y) => {
      this.ripple(x, y, 13, 0.5, t);
    });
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
    const h = this.watchers[up ? 1 : 0]![f.look % LOOKS]!;
    const m = this.at(x, y, z, a, h.middle[0] * f.big, h.middle[1] * f.big);
    if (f.big !== 1) for (let i = 0; i < 12; i++) m[i]! *= f.big;
    this.r.draw(h, m);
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
