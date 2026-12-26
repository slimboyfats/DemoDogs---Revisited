import { sq } from '../engine/exact';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { spills } from '../fx/heist';
import { Solid } from '../world/solid';
import type { Bout } from './bout';
import { crushes } from './crushes';
import type { Game } from './game';
import { Look } from './heist-look';
import { Car, GAP, Train, WIDE } from './rails';
import { spares } from './turns';
import type { Vehicle } from './vehicle';
import type { Coming, Mark, Moving, Offer, WayOut, Wonder } from './wonder';

/** Of what a train is made up behind its engine. */
const HAS = ['tender', 'wagon', 'wagon', 'wagon', 'wagon', 'wagon'] as const;
/** How far out of the tunnel its nose is as it stands there: two of the wagons are out with it. */
const STANDS = 520;
/** It whistles and its wheels spin for so many seconds, then it is so much faster each second, up to
 * `fast`: no faster than most drive without a boost, so that one can keep beside it. */
const RUNS = { spins: 0.55, gains: 210, fast: 290 } as const;
/** What is left behind another that burst closes up, so much faster than the train is. */
const CLOSES = 130;
/** Whoever drives into a wagon that fast has it burst, if they come at least that much faster than it
 * gets away from them; and on goes the train, if it stood there. */
const ROBS = { from: 70, over: 34 } as const;
/** Whoever is that fast on a boost and hits the engine in its side has it come off the rails. */
const DERAILS = { from: 190 } as const;
/** How it comes off them: aside, so fast; how soon it is slower, how far it turns and leans in a
 * second, how high it leaps and for how long; and after how many seconds its boiler goes up. */
const LEAPS = {
  ...{ aside: 150, slows: 1.1, turns: 0.85, leans: 1.25, up: 34, takes: 0.55 },
  ...{ for: 1.15, blast: 34 },
} as const;
/** From how fast on the engine flattens whoever it hits, if they are not of the side that set it off;
 * how fast those are shoved out of its way, and for how many seconds they are left alone by it. */
const FLATTENS = { from: 110, shoves: 260, spares: 0.6 } as const;
/** How much of its speed comes back to whoever only bumps into it. */
const BUMPS = 0.35;
/** So many seconds after all of it is gone the next one comes, so fast, and slows down so much. */
const COMES = { after: 15, fast: 190, slows: 90 } as const;
/** How big a bite the engine takes out of a house in its way, how high up, and how many rounds that is
 * worth to what is built to last. */
const CUTS = { r: 44, high: 34, hard: 1000 } as const;
/** What those nobody drives see in it: how much of what is in a wagon; for how many seconds they leave
 * a new one, and the first of a round, to whoever drives, and how long after one of them set one off
 * none of them does so again; how many of a side go for one at a time; how many wagons one has before
 * it leaves them to the others, and for how many seconds; how fast they think they get there; and how
 * far before the tunnel it is too late. */
const SEEMS = {
  ...{ part: 1.5, waits: 7, first: 26, again: 16 },
  ...{ each: 2, has: 2, rests: 22, fast: 330, late: 260 },
} as const;
/** So far beside the rails nothing else comes down. */
const KEEPS = 110;
/** From how many seconds away one gets out of its way, and how much room one leaves. */
const SHUNS = { from: 1.1, room: 22 } as const;
/** For how many seconds there is gold to be had where one came off the rails. */
const LIES = 5;

const DOES = ['waits', 'runs', 'leaps', 'away', 'comes'] as const;

const TIPS = ['Rob the gold train: ram its wagons'] as const;

/** Where a vehicle is in one of them: which way out that is, and how far. */
interface Touch {
  readonly nx: number;
  readonly ny: number;
  readonly deep: number;
}

/**
 * The gold trains of the canyon. One stands in each half, its engine steaming, just out of the tunnel.
 * Whoever rams it has it run for the other tunnel, right across the arena, and until it is in there
 * everybody is after its wagons: each that is rammed bursts, and the gold in it is whoever's that did.
 * The engine runs over those who are not on the side of whoever set it off; hit hard in its side it
 * comes off the rails, and all that is behind it goes to pieces there. Some time later the next one
 * comes out.
 */
export class Heist implements Wonder {
  readonly deed = 'rob';
  readonly tips = TIPS;
  readonly all: readonly Train[];
  private readonly look: Look;
  /** Until when each is not hit once more. */
  private readonly rests: number[] = [];
  /** Which train each of those nobody drives is after, in the order of the game's vehicles; how many
   * wagons it has had of late, and until when it leaves them to others. */
  private readonly after: (Train | null)[] = [];
  private readonly had: number[] = [];
  private readonly sated: number[] = [];
  /** Until when none of those sets one off. */
  private calm: number = SEEMS.first;
  /** How many cubes there are in a wagon. */
  private readonly holds: number;
  private clock = 0;
  private tick = 0;
  private spilt: { readonly x: number; readonly y: number; readonly till: number } | null = null;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    { x, y }: { readonly x: number; readonly y: number },
  ) {
    this.all = [new Train(x, -y, 1, y * 2), new Train(-x, y, -1, y * 2)];
    for (const t of this.all) {
      this.makes(t);
      t.cars[0]!.s = STANDS - t.cars[0]!.half;
      t.does = 'waits';
      this.lines(t);
    }
    this.look = new Look(game);
    const wagon = this.all[0]!.cars[2]!;
    this.holds = bout.scrap.worth(new Solid(game.world.model('gold-wagon'), wagon.frame));
  }

  // ---- how it is with them

  /** All that is there of them, for a picture between two steps. */
  get movers(): readonly object[] {
    return this.all.flatMap((t) => t.cars);
  }

  get bound(): number | null {
    return this.all.some((t) => t.does === 'runs' || t.does === 'leaps') ? -1 : null;
  }

  get rain(): { readonly x: number; readonly y: number } | null {
    const { spilt } = this;
    return spilt && this.game.time < spilt.till ? spilt : null;
  }

  get going(): boolean {
    return this.bound !== null;
  }

  get calls(): boolean {
    return this.going || this.rain !== null;
  }

  *marks(): Generator<Mark> {
    for (const { does, cars, whose, long } of this.all) {
      if (does === 'away' || does === 'comes') continue;
      for (const { kind, x, y, s } of cars) {
        if (s < 0 || s > long) continue;
        if (kind === 'wagon') yield { x, y, r: 1.7, whose: -1, does: 'gold' };
        if (kind !== 'engine') continue;
        if (does === 'waits') yield { x, y, r: 3, whose: -1, does };
        else yield { x, y, r: 4.6, whose, does: 'loose' };
      }
    }
  }

  /** Whether somebody has to look out for one. */
  private threatens({ whose }: Train, v: Vehicle): boolean {
    const by = this.game.vehicles[whose];
    return !by || this.bout.foes(by, v);
  }

  // ---- what those make of it whom nobody drives

  offers(v: Vehicle): Offer | null {
    const { game, bout, after } = this;
    const who = game.vehicles.indexOf(v);
    after[who] = null;
    if (this.clock < (this.sated[who] ?? 0)) return null;
    // there is enough going on
    const quiet =
      this.clock > this.calm && !bout.twists.on && !bout.drops.prize && bout.stage.opens;
    let best: { readonly t: Train; readonly x: number; readonly y: number } | null = null;
    let least = Infinity;
    for (const t of this.all) {
      if (t.does !== 'runs' && !(quiet && this.stands(t))) continue;
      const mates = after.filter((o, i) => o === t && !bout.foes(v, game.vehicles[i]!)).length;
      if (mates >= SEEMS.each) continue;
      for (const c of t.cars) {
        if (c.kind !== 'wagon') continue;
        const at = this.meeting(t, c, v);
        if (at && at.in < least) [best, least] = [{ t, ...at }, at.in];
      }
    }
    if (!best) return null;
    after[who] = best.t;
    // whoever is behind is the keener on it
    const cubes = this.holds * SEEMS.part * bout.evens.raids(v);
    return { x: best.x, y: best.y, cubes, lit: false };
  }

  /** Whether one that stands there is theirs to set off by now. */
  private stands({ does, t, cars }: Train): boolean {
    if (does !== 'waits' || t < SEEMS.waits) return false;
    const { x, y } = cars[0]!;
    return !spares(this.game, x, y, t);
  }

  /** Where somebody who drives there gets to one of its wagons, and in how many seconds; null if that
   * is in the tunnel by then. */
  private meeting(t: Train, c: Car, v: Vehicle): { x: number; y: number; in: number } | null {
    const fast = t.does === 'runs' ? RUNS.fast : 0;
    // how far along the line and beside it one is
    const [on, off] = t.sees(v.x, v.y);
    const ahead = c.s - on;
    // on + ... : both are there after as many seconds
    const [a, b, d] = [sq(SEEMS.fast) - sq(fast), -2 * ahead * fast, -(sq(ahead) + sq(off))];
    const secs = (-b + Math.sqrt(b * b - 4 * a * d)) / (2 * a);
    const s = c.s + fast * secs;
    if (s < c.half * 0.5 || s > t.long - SEEMS.late) return null;
    const [x, y] = t.at(s);
    return { x, y, in: secs };
  }

  still(x: number, y: number): boolean {
    return this.all.some((t) => {
      const [on, off] = t.sees(x, y);
      if (Math.abs(off) > 1 || (t.does !== 'runs' && t.does !== 'waits')) return false;
      return t.cars.some((c) => c.kind === 'wagon' && c.s < on + c.half && c.s > on - 1100);
    });
  }

  keeps(x: number, y: number): boolean {
    return this.all.some((t) => Math.abs(t.sees(x, y)[1]) < KEEPS);
  }

  /** The train whose engine gets to where somebody is, if one does: in how many seconds, and how far
   * off to the side of its way they are. */
  private before(v: Vehicle, room: number): { t: Train; in: number; off: number } | null {
    for (const t of this.all) {
      if (t.does !== 'runs' || !this.threatens(t, v)) continue;
      const [on, off] = t.sees(v.x, v.y);
      const e = t.cars[0]!;
      const far = on - e.s - e.half;
      if (far < 0 || Math.abs(off) > WIDE + v.spec.hull.long + room) continue;
      return { t, in: far / Math.max(60, t.v), off };
    }
    return null;
  }

  comes(v: Vehicle): Coming | null {
    const at = this.before(v, 0);
    return at && { x: at.t.cars[0]!.x, y: at.t.cars[0]!.y, in: at.in };
  }

  dodges(v: Vehicle): WayOut | null {
    const at = this.before(v, SHUNS.room);
    if (!at || at.in > SHUNS.from) return null;
    const { t, off } = at;
    // off the line, to the side one is on, and on with it a little
    return { a: Math.atan2(t.dy, t.dx) + (off < 0 ? -1 : 1) * 1.15 };
  }

  *moving(): Generator<Moving> {
    for (const t of this.all) {
      if (t.does !== 'runs' && t.does !== 'waits') continue;
      for (const c of t.cars)
        if (c.kind === 'wagon' && c.s > 0 && c.s < t.long)
          yield { x: c.x, y: c.y, vx: c.vx, vy: c.vy };
    }
  }

  bars([x, y, z]: Vec3, [tx, ty, tz]: Vec3): boolean {
    for (const t of this.all) {
      if (t.does === 'away') continue;
      for (const c of t.cars) {
        if (Math.hypot(c.x - x, c.y - y) > c.half + 300) continue;
        const n = 10;
        for (let i = 1; i <= n; i++) {
          const k = i / n;
          const [on, off] = c.sees(x + (tx - x) * k, y + (ty - y) * k);
          const pz = z + (tz - z) * k - c.z;
          if (Math.abs(on) < c.half && Math.abs(off) < WIDE && pz < c.high) return true;
        }
      }
    }
    return false;
  }

  // ---- who sets one off

  /** None of them is a thing that stands there. */
  rammed(): boolean {
    return false;
  }
  hit(): void {
    // none of them is a thing that stands there
  }

  /** There was a blast: what of them is near enough to it goes up with it. */
  blown(x: number, y: number, z: number, r: number, by: Vehicle | null): void {
    for (const t of this.all) {
      if (t.does !== 'runs' && !(t.does === 'waits' && this.bout.stage.yields(by))) continue;
      for (const c of [...t.cars]) {
        const [on, off] = c.sees(x, y);
        const far = Math.hypot(
          Math.max(0, Math.abs(on) - c.half),
          Math.max(0, Math.abs(off) - WIDE),
          Math.max(0, z - c.z - c.high),
        );
        if (far > r * 0.8 || c.s < 0 || c.s > t.long) continue;
        if (t.does === 'waits') this.starts(t, by);
        if (c.kind === 'wagon') this.bursts(t, c, by, c.vx, c.vy);
        else if (t.v > FLATTENS.from) {
          this.derails(t, by, off < 0 ? 1 : -1);
          break;
        }
      }
    }
  }

  /** Off it goes, and is theirs from now on. */
  private starts(t: Train, by: Vehicle | null): void {
    const { game } = this;
    const { me, news } = game;
    [t.does, t.t, t.v, t.whose] = ['runs', 0, 0, game.who(by)];
    if (!by?.driven) this.calm = Math.max(this.calm, this.clock + SEEMS.again);
    const { x, y } = t.cars[0]!;
    game.noise('toot', x, y);
    game.fx.jolt(x, y, 3);
    if (by === me) news.push({ text: 'ROB THE TRAIN!', big: true, tone: 'good', extra: true });
  }

  // ---- so many seconds on

  /** The next one: it is not out of its tunnel yet. */
  private makes(t: Train): void {
    t.cars = [new Car('engine'), ...HAS.map((kind) => new Car(kind))];
    [t.v, t.whose] = [0, -1];
    t.cars[0]!.s = -t.cars[0]!.half;
    this.lines(t);
  }

  /** All of it is right behind its engine. */
  private lines(t: Train): void {
    let end = 0;
    for (const [i, c] of t.cars.entries()) {
      if (i) c.s = end - GAP - c.half;
      end = c.s - c.half;
      t.places(c);
    }
  }

  step(dt: number): void {
    this.clock += dt;
    this.tick++;
    for (const t of this.all) {
      t.t += dt;
      if (t.does === 'runs') this.goes(t, dt);
      else if (t.does === 'leaps') this.leaps(t, dt);
      else if (t.does === 'away') {
        if (t.t < COMES.after) continue;
        this.makes(t);
        [t.does, t.t] = ['comes', 0];
        this.game.noise('toot', ...t.at(0), 0.5);
      } else if (t.does === 'comes') this.arrives(t, dt);
      this.touches(t);
    }
  }

  /** It comes out of the tunnel, slower and slower, and stands. */
  private arrives(t: Train, dt: number): void {
    const [e] = t.cars;
    const left = STANDS - e!.half - e!.s;
    t.v = Math.min(COMES.fast, Math.sqrt(2 * COMES.slows * Math.max(0, left)) + 4);
    e!.s = Math.min(STANDS - e!.half, e!.s + t.v * dt);
    e!.spin += (t.v * dt) / Car.wheel;
    this.follows(t, dt);
    if (e!.s < STANDS - e!.half) return;
    [t.does, t.t, t.v] = ['waits', 0, 0];
    for (const c of t.cars) [c.vx, c.vy] = [0, 0];
    this.game.noise('hiss', e!.x, e!.y);
  }

  /** On it goes, and each behind the one before it. */
  private goes(t: Train, dt: number): void {
    const { game } = this;
    const [e] = t.cars;
    const { spins, gains, fast } = RUNS;
    if (t.t > spins) t.v = Math.min(fast, t.v + gains * dt);
    e!.s += t.v * dt;
    const was = e!.spin;
    // they slip before it moves
    e!.spin += (Math.max(t.v, fast * (t.t < spins + 0.4 ? 0.8 : 0)) * dt) / Car.wheel;
    this.follows(t, dt);
    if (Math.floor(was / 2.4) !== Math.floor(e!.spin / 2.4) && e!.s < t.long)
      game.noise('chuff', e!.x, e!.y, Math.min(1, 0.45 + t.v / 700));
    if (this.tick % 4 === 0) this.ploughs(t);
    const last = t.cars[t.cars.length - 1]!;
    if (last.s - last.half > t.long + 20) [t.does, t.t] = ['away', 0];
  }

  /** Each is as near behind the one before it as it gets. */
  private follows(t: Train, dt: number): void {
    let end = Infinity;
    for (const [i, c] of t.cars.entries()) {
      if (i) {
        const to = end - GAP - c.half;
        const next = c.s + (t.v + CLOSES) * dt;
        if (next >= to && c.late) {
          c.late = false;
          this.game.noise('clang', c.x, c.y, 0.5);
        }
        const s = Math.min(to, next);
        c.spin += (s - c.s) / Car.wheel;
        c.s = s;
      }
      end = c.s - c.half;
      t.places(c);
      const v = c.late ? t.v + CLOSES : t.v;
      [c.vx, c.vy] = [t.dx * v, t.dy * v];
    }
  }

  /** It is off the rails: it slides, turns and leans over, and its boiler goes up; what comes behind
   * it goes to pieces where that happened. */
  private leaps(t: Train, dt: number): void {
    const { game } = this;
    const by = game.vehicles[t.whose] ?? null;
    const e = t.cars[0]!;
    if (e.kind === 'engine') {
      const { slows, turns, leans, up, takes } = LEAPS;
      const keep = 1 - slows * dt;
      [e.vx, e.vy] = [e.vx * keep, e.vy * keep];
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.a += t.side * turns * dt;
      e.lean -= t.side * leans * dt;
      const k = t.t / takes;
      e.z = k < 1 ? 4 * up * k * (1 - k) : 0;
      if (t.t > LEAPS.for || this.bout.arena.inside(e.x, e.y) < 60) this.explodes(t, e, by);
    }
    for (const c of [...t.cars]) {
      if (c.kind === 'engine') continue;
      c.s += t.v * dt;
      t.places(c);
      [c.vx, c.vy] = [t.dx * t.v, t.dy * t.v];
      if (c.s + c.half < t.off) continue;
      const aside = (game.roll() - 0.5) * 300;
      this.bursts(t, c, by, c.vx * 0.5 - t.dy * aside, c.vy * 0.5 + t.dx * aside);
    }
    if (!t.cars.length) [t.does, t.t] = ['away', 0];
  }

  // ---- it and those who drive about

  private touches(t: Train): void {
    const { vehicles } = this.game;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i]!;
      if (!v.alive || v.away || v.taken || v.safe > 0) continue;
      const [on, off] = t.sees(v.x, v.y);
      // far off all of it, which most of them are
      if (Math.abs(off) > 260 || on < -60 || on > t.long + 60) continue;
      for (const c of t.cars) if (this.meets(t, c, v, i)) break;
    }
  }

  private touch(c: Car, v: Vehicle): Touch | null {
    const { long, wide, low, high } = v.spec.hull;
    if (Math.abs(v.x - c.x) > c.half + 60 || Math.abs(v.y - c.y) > c.half + 60) return null;
    if (v.z + low > c.z + c.high || v.z + high < c.z) return null;
    const [cc, cs] = [Math.cos(c.a), Math.sin(c.a)];
    const [cv, sv] = [Math.cos(v.a), Math.sin(v.a)];
    const d = Math.max(0, long - wide);
    let best: Touch | null = null;
    for (const k of [-d, 0, d]) {
      const [on, off] = c.sees(v.x + cv * k, v.y + sv * k);
      let [ex, ey] = [
        on - Math.max(-c.half, Math.min(c.half, on)),
        off - Math.max(-WIDE, Math.min(WIDE, off)),
      ];
      let l = Math.hypot(ex, ey);
      let deep = wide - l;
      if (!l) {
        const [ends, sides] = [c.half - Math.abs(on), WIDE - Math.abs(off)];
        [ex, ey] = ends < sides ? [on < 0 ? -1 : 1, 0] : [0, off < 0 ? -1 : 1];
        [l, deep] = [1, wide + Math.min(ends, sides)];
      }
      if (deep <= (best?.deep ?? 0)) continue;
      best = { nx: (ex * cc - ey * cs) / l, ny: (ex * cs + ey * cc) / l, deep };
    }
    return best;
  }

  /** One of them and a vehicle: whether they touch, and what comes of that. */
  private meets(t: Train, c: Car, v: Vehicle, who: number): boolean {
    const { game, bout } = this;
    const k = this.touch(c, v);
    if (!k) return false;
    // how fast it comes at it by itself, and how fast they come at each other
    const own = -(v.vx * k.nx + v.vy * k.ny);
    const into = own + c.vx * k.nx + c.vy * k.ny;
    const rams =
      ((own > ROBS.from && into > ROBS.over) || v.slams || (v.vz < -90 && v.up > 20)) &&
      (t.does !== 'waits' || bout.stage.yields(v));
    const before = k.nx * t.dx + k.ny * t.dy > 0.6;
    if (rams && c.kind === 'wagon' && t.does !== 'leaps' && !(before && t.v > own)) {
      if (t.does === 'waits') this.starts(t, v);
      this.robs(t, c, v);
      return true;
    }
    if (game.time < (this.rests[who] ?? 0)) return true;
    if (into - own > FLATTENS.from) {
      if (c.kind !== 'wagon' && this.threatens(t, v)) this.flattens(c, v, t);
      else this.shoves(t, c, v, who);
      return true;
    }
    if (rams) {
      if (t.does === 'waits') this.starts(t, v);
      else if (t.does === 'runs' && own > DERAILS.from && bout.smash.hot(v)) {
        this.derails(t, v, k.nx * -t.dy + k.ny * t.dx < 0 ? 1 : -1);
        return true;
      }
      game.noise('clang', v.x, v.y, v === game.me ? 1 : 0.6);
      game.fx.jolt(v.x, v.y, 3);
      if (game.fx.seen(v.x, v.y)) game.fx.sparks(v.x - k.nx * 10, v.y - k.ny * 10, 20, 12, 0, 0);
      if (v === game.me) game.felt = Math.max(game.felt, 0.7);
    }
    v.x += k.nx * k.deep * 0.7;
    v.y += k.ny * k.deep * 0.7;
    if (into > 0) {
      const back = into * (1 + (rams ? BUMPS : 0));
      v.vx += k.nx * back;
      v.vy += k.ny * back;
    }
    return true;
  }

  /** A wagon bursts, and what was in it is theirs who rammed it. */
  private robs(t: Train, c: Car, v: Vehicle): void {
    const { game } = this;
    this.bursts(t, c, v, v.vx * 0.55 + c.vx * 0.3, v.vy * 0.55 + c.vy * 0.3);
    game.did(v, 'rob');
    if (v === game.me) game.felt = 1;
  }

  private bursts(t: Train, c: Car, by: Vehicle | null, vx: number, vy: number): void {
    const { game, bout } = this;
    const { fx, ruins, world } = game;
    const { x, y, z } = c;
    const i = t.cars.indexOf(c);
    t.cars.splice(i, 1);
    // what comes behind it closes up
    for (const o of t.cars.slice(i)) o.late = true;
    const s = new Solid(world.model(`gold-${c.kind}`), c.frame);
    s.by = game.who(by);
    if (by && c.kind === 'wagon') {
      bout.smash.breaks(by, s, { x, y, z: z + 40 });
      this.shares(s.by);
    }
    ruins.bits(s, vx, vy, 1.2);
    bout.scrap.all(s, vx, vy);
    s.gone = true;
    fx.jolt(x, y, 4);
    if (fx.seen(x, y)) {
      bang(fx, x, y, 44, 1.2);
      if (c.kind === 'wagon') spills(fx, x, y, 40, vx, vy);
    }
    world.scare(x, y, 120);
    game.noise('crash', x, y);
    if (c.kind === 'wagon') game.noise('coins', x, y);
  }

  /** One had another wagon: of those nobody drives none is to have most of them. */
  private shares(who: number): void {
    const { had, sated } = this;
    had[who] = (had[who] ?? 0) + 1;
    if (had[who] < SEEMS.has) return;
    [had[who], sated[who]] = [0, this.clock + SEEMS.rests];
  }

  private derails(t: Train, by: Vehicle | null, side: number): void {
    const { game } = this;
    const e = t.cars[0]!;
    if (by) t.whose = game.who(by);
    [t.does, t.t, t.off, t.side] = ['leaps', 0, e.s + e.half, side];
    [e.vx, e.vy] = [e.vx - t.dy * side * LEAPS.aside, e.vy + t.dx * side * LEAPS.aside];
    if (game.fx.seen(e.x, e.y)) bang(game.fx, e.x, e.y, 40, 1.8);
    game.fx.jolt(e.x, e.y, 8);
    game.noise('punch', e.x, e.y);
    game.noise('toot', e.x, e.y, 0.8);
    this.spilt = { x: t.at(t.off)[0], y: t.at(t.off)[1], till: game.time + LIES };
    if (!by) return;
    const ours = !this.bout.foes(by, game.me);
    const tone = ours ? 'good' : 'bad';
    game.news.push({ text: 'DERAILED!', big: true, tone, extra: true });
    if (by !== game.me) return;
    game.felt = 1;
    game.behold(0.6);
  }

  /** The end of an engine. */
  private explodes(t: Train, e: Car, by: Vehicle | null): void {
    const { game } = this;
    t.cars.splice(t.cars.indexOf(e), 1);
    const s = new Solid(game.world.model('gold-engine'), e.frame);
    game.goUp(s, 0.01, by);
    game.later(0.02, e.x, e.y, 30, LEAPS.blast, by);
  }

  private flattens(c: Car, v: Vehicle, t: Train): void {
    const { game } = this;
    const by = game.vehicles[t.whose] ?? null;
    if (game.fx.seen(v.x, v.y)) bang(game.fx, v.x, v.y, v.z + 10, 1.4);
    game.noise('punch', v.x, v.y);
    [v.vx, v.vy] = [c.vx * 0.9, c.vy * 0.9];
    game.wreck(v, by, 'RUN OVER');
    if (by === game.me) game.felt = 1;
  }

  /** Whoever it does not run over is thrown out of its way. */
  private shoves(t: Train, c: Car, v: Vehicle, who: number): void {
    const { game } = this;
    const [, off] = c.sees(v.x, v.y);
    const side = off < 0 ? -1 : 1;
    v.vx = c.vx * 0.6 - t.dy * side * FLATTENS.shoves;
    v.vy = c.vy * 0.6 + t.dx * side * FLATTENS.shoves;
    v.toss(70, 0, side * 1.2);
    this.rests[who] = game.time + FLATTENS.spares;
    game.noise('crash', v.x, v.y, 0.6);
    if (v === game.me) game.felt = Math.max(game.felt, 0.6);
  }

  /** Whatever stands or lies on the line goes to pieces. */
  private ploughs(t: Train): void {
    const { game } = this;
    const e = t.cars[0]!;
    const s = e.s + e.half;
    if (s < 0 || s > t.long) return;
    const [x, y] = t.at(s);
    const is = (px: number, py: number, half: number): boolean => {
      const [on, off] = e.sees(px, py);
      return Math.abs(on - e.half) < 26 + half && Math.abs(off) < WIDE + half * 0.6;
    };
    crushes(game, t.whose, { x, y, r: 60, is }, CUTS, [e.vx, e.vy], () => [x, y]);
    if (this.tick % 12 === 0) this.bout.scrap.blast(x, y, 0, 16, game.vehicles[t.whose] ?? null);
  }

  draw(r: Renderer): void {
    for (const t of this.all) if (t.does !== 'away') this.look.draw(r, t);
  }

  *print(): Generator<number> {
    yield this.calm + this.sated.reduce((sum, until) => sum + until, 0);
    for (const t of this.all) {
      yield DOES.indexOf(t.does);
      yield t.t;
      yield t.v;
      for (const c of t.cars) {
        yield c.x;
        yield c.y;
      }
    }
  }
}
