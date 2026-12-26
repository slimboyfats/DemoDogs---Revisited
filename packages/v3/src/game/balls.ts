import { chain, rotation, translation, type Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { chainOf, trails } from '../fx/arsenal';
import { BALL } from '../models/arsenal';
import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import { FLUNG } from './arms';
import type { Hit } from './bout';
import type { Game } from './game';
import type { Looks } from './sides';
import type { Prey, Vehicle } from './vehicle';
import type { Coming } from './wonder';

/** How one swings: how far off the middle of whoever has it, how many seconds it takes to get out
 * there, how fast it goes round, in radians a second, and how high over what that one drives on. */
const SWINGS = { far: 92, out: 0.45, turns: 5.6, high: 17 } as const;
/** What part of what one carries comes off, and how many cubes more, if it strikes them; how hard they
 * fly, and what part of them is for whoever swings it. */
const HIT: Hit = { part: 0.36, least: 35, hard: 320, spoils: 0.8 };
/** How hard whoever it strikes is thrown on and up, what their frame has of it, and for how many
 * seconds after that it goes by them, and by anything else. */
const BLOWS = { on: 520, up: 140, harm: 0.3, again: 0.9, thing: 0.22 } as const;
/** How big a lump it has out of what stands there, and out of what others have brought home, and how
 * many cubes that is at the most. */
const LUMP = { thing: 17, planet: 21, most: 70 } as const;
/** At the end of its time, or as the button is pressed once more, it is let fly at somebody: how fast,
 * for how many seconds, how much it comes round after them, in radians a second, and how high it
 * flies: one jumps over it. A thing that stands in its way slows it down to that part of its speed,
 * and it is done once it is slower than `least`. */
const FLIES = {
  fast: 760,
  for: 1.15,
  turns: 1.3,
  high: 17,
  up: 260,
  slows: 0.8,
  least: 330,
} as const;

/** One that is swung. */
interface Swing {
  readonly by: Vehicle;
  readonly at: number;
  /** Which way it hung when that began. */
  readonly a: number;
  /** Until when it goes by each that it has struck. */
  readonly spares: Map<Vehicle | Solid | 'planet', number>;
  /** Whether the button was let go since it swings, and whom it would be let fly at now. */
  up: boolean;
  on: Prey | null;
  /** Once it flies: where it is, which way and how fast it goes, and for how long it has. */
  flies: { x: number; y: number; z: number; a: number; fast: number; age: number } | null;
}

/** Balls of iron on a chain that swing round whoever has one, and go through what is in their way; and
 * then are let go, chain and all, at somebody further off. */
export class Balls {
  private readonly all: Swing[] = [];

  constructor(
    private readonly game: Game,
    private readonly looks: Looks,
  ) {}

  clear(): void {
    this.all.length = 0;
  }

  /** One is let go: it swings for as long as there is something of its time left. */
  starts(by: Vehicle): void {
    const { game } = this;
    this.all.push({
      by,
      at: game.time,
      a: by.a,
      spares: new Map(),
      up: false,
      on: null,
      flies: null,
    });
    game.noise('hook', by.x, by.y, by === game.me ? 1 : 0.7);
  }

  /** Whether whoever swings one lets it fly now: the button is down once more. */
  lets(by: Vehicle, down: boolean, after: number): boolean {
    const w = this.all.find((o) => o.by === by && !o.flies);
    if (!w) return false;
    w.up ||= !down;
    return down && w.up && this.game.time - w.at > after;
  }

  /** The one that flies at a vehicle: where it is, and in how many seconds it is there. */
  comes(v: Vehicle): Coming | null {
    for (const { flies: f, on, spares } of this.all) {
      if (!f || on !== v || spares.has(v)) continue;
      const far = Math.hypot(v.x - f.x, v.y - f.y);
      return { x: f.x, y: f.y, in: Math.max(0, far - v.spec.hull.long) / f.fast };
    }
    return null;
  }

  /** Where one is, seen from the middle of whoever swings it. */
  private round({ at, a }: Swing): Vec3 {
    const t = this.game.time - at;
    const far = SWINGS.far * Math.min(1, t / SWINGS.out);
    const on = a + t * SWINGS.turns;
    return [Math.cos(on) * far, Math.sin(on) * far, SWINGS.high];
  }

  step(dt: number): void {
    const { game } = this;
    for (const w of [...this.all]) {
      const { by } = w;
      if (w.flies) {
        if (!this.flown(w, w.flies, dt)) this.all.splice(this.all.indexOf(w), 1);
        continue;
      }
      const s = by.special;
      if (!by.alive || s?.kind !== 'ball' || !s.on) {
        if (by.alive && !s) this.flings(w);
        else this.all.splice(this.all.indexOf(w), 1);
        continue;
      }
      w.on = by.prey?.alive ? by.prey : null;
      const t = game.time - w.at;
      const [dx, dy, dz] = this.round(w);
      const at: Vec3 = [by.x + dx, by.y + dy, by.z + dz];
      const on = w.a + t * SWINGS.turns + Math.PI / 2;
      this.meets(w, at, Math.cos(on), Math.sin(on));
      // it is heard once each time round
      const turns = (time: number): number =>
        Math.floor((time * SWINGS.turns) / Math.PI / 2 + 0.25);
      if (turns(t) !== turns(t - 1 / 60))
        game.noise('swing', at[0], at[1], by === game.me ? 0.8 : 0.6);
    }
  }

  /** Off it goes: at somebody, or straight ahead. */
  private flings(w: Swing): void {
    const { game } = this;
    const { by } = w;
    const on = (w.on ??= this.nearest(by));
    const [dx, dy, dz] = this.round(w);
    const [x, y] = [by.x + dx, by.y + dy];
    const a = on ? Math.atan2(on.y - y, on.x - x) : by.a;
    w.flies = { x, y, z: by.z + dz, a, fast: FLIES.fast, age: 0 };
    // whoever it went by just now it does not go by again
    w.spares.clear();
    game.noise('swing', x, y, 1);
    game.noise('spring', x, y, by === game.me ? 1 : 0.7);
    if (by === game.me) [game.fx.shake, game.felt] = [game.fx.shake + 4, 1];
  }

  /** Whoever is nearest, all about: it swings round anyway. */
  private nearest(by: Vehicle): Prey | null {
    const { game } = this;
    let best: Vehicle | null = null;
    let least: number = FLUNG;
    for (const v of game.vehicles) {
      if (!v.alive || v.safe > 0 || !game.foes(by, v) || game.bout!.housed(v, v.x, v.y)) continue;
      const far = Math.hypot(v.x - by.x, v.y - by.y);
      if (far < least) [best, least] = [v, far];
    }
    return best;
  }

  /** So many seconds on for one that flies; whether it still does after that. */
  private flown(w: Swing, f: NonNullable<Swing['flies']>, dt: number): boolean {
    const { game } = this;
    const { on } = w;
    f.age += dt;
    if (on?.alive && !w.spares.has(on as Vehicle)) {
      const t = Math.hypot(on.x - f.x, on.y - f.y) / f.fast;
      const off = turn(f.a, Math.atan2(on.y + on.vy * t - f.y, on.x + on.vx * t - f.x));
      if (Math.abs(off) < 1.2) f.a += Math.max(-FLIES.turns * dt, Math.min(FLIES.turns * dt, off));
    }
    const [c, s] = [Math.cos(f.a), Math.sin(f.a)];
    f.x += c * f.fast * dt;
    f.y += s * f.fast * dt;
    // what hangs in a dome is higher up
    const planet = on && !('load' in on) ? on.z + on.spec.mid : 0;
    const to = Math.max(planet, game.world.surface(f.x, f.y) + FLIES.high);
    f.z += Math.max(-FLIES.up * dt, Math.min(FLIES.up * dt, to - f.z));
    this.meets(w, [f.x, f.y, f.z], c, s);
    const seen = game.fx.seen(f.x, f.y);
    if (seen) trails(game.fx, f.x - c * 34, f.y - s * 34, f.z, game.bout!.colour(w.by));
    if (f.age < FLIES.for && f.fast > FLIES.least && game.bout!.arena.inside(f.x, f.y) > 20)
      return true;
    // there it lies, and is iron cubes
    if (seen) bang(game.fx, f.x, f.y, f.z, 1);
    game.noise('clang', f.x, f.y, 0.8);
    game.fx.jolt(f.x, f.y, 5);
    return false;
  }

  /** Whether it goes by somebody or something for now; if not it does from now on. */
  private spares(w: Swing, o: Vehicle | Solid | 'planet', secs: number): boolean {
    const { time } = this.game;
    if ((w.spares.get(o) ?? 0) > time) return true;
    w.spares.set(o, time + secs);
    return false;
  }

  private meets(w: Swing, at: Vec3, c: number, s: number): void {
    const { game } = this;
    const { by } = w;
    const [x, y, z] = at;
    const bout = game.bout!;
    for (const v of game.vehicles) {
      if (!v.alive || v.safe > 0 || !game.foes(by, v)) continue;
      const { long, wide, high } = v.spec.hull;
      const room = BALL / 2 + (long + wide) / 2 + v.load!.reach * 0.4;
      if (Math.hypot(v.x - x, v.y - y) > room) continue;
      if (z < v.z - BALL / 2 || z > v.z + Math.max(high, v.load!.box[3]) + BALL / 2) continue;
      if (this.spares(w, v, BLOWS.again)) continue;
      this.strikes(w, v, at, c, s);
    }
    game.arms.missiles.shaken(x, y, z, 34);
    // what runs, sails or flies about is nothing that stands there
    bout.great?.blown?.(x, y, z, BALL * 0.45, by);
    game.world.near(x, y, BALL * 0.45, (o) => this.breaks(w, o, at, c, s));
    if (
      !((w.spares.get('planet') ?? 0) > game.time) &&
      bout.scrap.grabs(x, y, z, LUMP.planet, LUMP.most, by)
    ) {
      this.spares(w, 'planet', BLOWS.thing);
      this.thuds(w, at, 0.8);
    }
  }

  private strikes(w: Swing, v: Vehicle, at: Vec3, c: number, s: number): void {
    const { game } = this;
    const { by } = w;
    game.bout!.hits(v, by, HIT, ...at);
    const much = Math.sqrt(v.spec.mass);
    v.knock(at[0], at[1], c * BLOWS.on * much, s * BLOWS.on * much);
    v.toss(BLOWS.up / much, (game.roll() - 0.5) * 4, (game.roll() - 0.5) * 6);
    game.scrape(v, ...at, 6, c * 120, s * 120);
    this.thuds(w, [v.x, v.y, at[2]], 1);
    if (v === game.me) {
      game.felt = 1;
      game.fx.shake += 8;
    }
    game.harm(v, BLOWS.harm, by);
  }

  /** Something that stands in its way. */
  private breaks(w: Swing, o: Solid, at: Vec3, c: number, s: number): void {
    const { game } = this;
    const { hold, bursts, snaps, tough, launches } = o.model.kind;
    if (hold === 'none' || o.gone || game.bout!.rim(o) || o.top < at[2] - BALL / 2) return;
    if (this.spares(w, o, tough || launches ? 1 : BLOWS.thing)) return;
    const [x, y, z] = at;
    o.by = game.who(w.by);
    [o.blowX, o.blowY] = [c * 420, s * 420];
    this.thuds(w, at, 0.5);
    if (w.flies) w.flies.fast *= FLIES.slows;
    if (launches || tough) game.ruins.batter(o, launches ? 1 : tough! / 8, w.by);
    else if (bursts) game.goUp(o, 0.03, w.by);
    else if (hold === 'loose' || hold === 'soft' || snaps) game.ruins.crumble(o);
    else {
      const told = game.bout!.scrap.from(o, x - c * 14, y - s * 14, z, 240);
      if (o.bite(x, y, z, LUMP.thing, told)) game.mender.mend(o, 'floor');
    }
  }

  private thuds({ by }: Swing, [x, y, z]: Vec3, loud: number): void {
    const { game } = this;
    game.noise('punch', x, y, by === game.me ? loud : loud * 0.7);
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z, 0.6 + loud * 0.4);
    game.fx.jolt(x, y, 5 * loud);
  }

  draw(r: Renderer): void {
    const { game } = this;
    for (const w of this.all) {
      if (w.flies) {
        this.drawn(r, w.by, w.flies);
        continue;
      }
      const v = game.shown(w.by);
      const [dx, dy, dz] = this.round(w);
      const [x, y, z] = [v.x + dx, v.y + dy, v.z + dz];
      const roof = v.z + Math.max(v.spec.hull.high, v.load?.box[3] ?? 0) * 0.6;
      const k = 1 - BALL / 2 / Math.max(BALL, Math.hypot(dx, dy));
      chainOf(r, [v.x, v.y, roof], [v.x + dx * k, v.y + dy * k, roof + (z - roof) * k], 7);
      const look = game.sides.look(this.looks, w.by);
      r.draw(look, hangs(x, y, z, Math.atan2(dy, dx), game.time * 3));
      r.pools.shade(x, y, game.world.surface(x, y) + 0.15, 0, 20, 20, 10, 0.5);
    }
  }

  /** One that flies, with its chain behind it. */
  private drawn(r: Renderer, by: Vehicle, { x, y, z, a, age }: NonNullable<Swing['flies']>): void {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const wags = Math.sin(age * 22) * 14;
    chainOf(
      r,
      [x - c * 86 - s * wags, y - s * 86 + c * wags, z + 8],
      [x - c * 14, y - s * 14, z],
      7,
    );
    r.draw(this.game.sides.look(this.looks, by), hangs(x, y, z, a, age * 13));
    r.pools.shade(x, y, this.game.world.surface(x, y) + 0.15, 0, 20, 20, 10, 0.5);
  }

  *print(): Generator<number> {
    for (const { a, at, flies: f } of this.all)
      for (const n of f ? [f.x, f.y, f.z, f.a] : [a, at]) yield n;
  }
}

/** The ball with its middle at a place, turned so far about, and rolled over so far. */
export function hangs(
  x: number,
  y: number,
  z: number,
  a: number,
  over: number,
  k = 1,
): ReturnType<typeof chain> {
  const h = (-BALL / 2) * k;
  const m = chain(translation(x, y, z), rotation(2, a), rotation(1, over), translation(h, h, h));
  for (let i = 0; i < 12; i++) m[i]! *= k;
  return m;
}
