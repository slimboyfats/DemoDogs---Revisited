import type { Renderer } from '../engine/renderer';
import type { Bout } from '../game/bout';
import type { Game } from '../game/game';
import type { Make } from '../game/garage';
import { idle, type Controls, type Vehicle } from '../game/vehicle';
import type { Coming } from '../game/wonder';
import { turn } from '../world/course';
import { open } from './blow';
import { Bubble } from './bubble';
import { Darts } from './darts';
import { gearIn, type Gear } from './gear';
import { Grab } from './grab';
import { Gun } from './gun';
import { Kick } from './kick';
import { Plough } from './plough';
import { Rush } from './rush';
import { Spring } from './spring';
import { Squash } from './squash';
import { before, type Spot } from './seeks';
import { TRICKS, type Kind, type Row, type Use } from './table';
import { Trail } from './trail';
import type { Trick } from './trick';

/** How much longer it takes until a trick is there again where everybody is on their own, as seven others
 * have one there; and how much less for whoever drives and is behind, a part of it if they are all of that. */
const FILLS = { teams: 1, solo: 1.35, behind: 0.45 } as const;
/** How far to both sides what stands before one is in its way. */
const LANE = 80;
/** Two of them touch when their middles are as far apart as that. */
const NEAR = 50;
/** Keys and wheels point that far to the side of the nose, in radians. */
const KEYS = 0.7;

/** Whether a trick of one gets to a place that moves, no further off than that. */
function reaches(v: Vehicle, o: Spot, use: Use, most: number): boolean {
  const { least = 0, off, back, in: soon = 0, fast, lasts = 0 } = use;
  const way = v.a + (back ? Math.PI : 0);
  const there = (t: number): number => {
    const [dx, dy] = [o.x + (o.vx - v.vx) * t - v.x, o.y + (o.vy - v.vy) * t - v.y];
    const far = Math.hypot(dx, dy);
    return far < most && Math.abs(turn(way, Math.atan2(dy, dx))) < off ? far : Infinity;
  };
  const far = there(0);
  if (far < least || far === Infinity || (soon && there(soon) === Infinity)) return false;
  if (!fast) return true;
  // how much nearer it gets each second
  const nearer = fast - (o.vx * (o.x - v.x) + o.vy * (o.y - v.y)) / (far || 1);
  return far - NEAR < Math.max(0, nearer) * lasts;
}

/**
 * Every make has a trick of its own, and there is no other button for it: it is what the one for things
 * out of crates does while there is nothing on the nose. It is there as a round begins and as one is back,
 * and once it was let go it fills up again by itself. What there is to know of each is a row in table.ts,
 * and what it does is a file of its own.
 */
export class Tricks {
  /** How far each of them is on its way to have its trick again, 0 to 1. */
  private readonly fills: number[] = [];
  /** Which way the hands of each point. */
  private readonly ways = new Map<Vehicle, number>();
  /** Those who let theirs go in this step, and what their hands were like. */
  private readonly pressed = new Map<Vehicle, Controls>();
  private readonly by: Readonly<Record<Kind, Trick>>;
  private readonly all: readonly Trick[];
  private readonly gear: Gear;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {
    const gear = (this.gear = gearIn(game.r));
    this.by = {
      rush: new Rush(game, gear),
      darts: new Darts(game, gear),
      spring: new Spring(game, bout, gear),
      kick: new Kick(game, gear),
      trail: new Trail(game),
      plough: new Plough(game, gear),
      gun: new Gun(game, gear),
      throw: new Grab(game, gear),
      roll: new Squash(game, gear),
      bubble: new Bubble(game),
    };
    this.all = Object.values(this.by);
  }

  /** What one has for a trick, if its make has one and they are not switched off. */
  row({ name }: Vehicle): Row | null {
    return (this.game.tricks && TRICKS[name as Make]) || null;
  }

  private of(v: Vehicle): Trick | null {
    const row = this.row(v);
    return row && this.by[row.kind];
  }

  /** Somebody new sits there, or is back: their trick is there at once. */
  joins(i: number): void {
    this.fills[i] = 1;
  }

  /** How much there is left of it while one is at it, else how far it is on its way back, 0 to 1. */
  full(v: Vehicle): number {
    return this.of(v)?.left(v) || (this.fills[this.game.who(v)] ?? 1);
  }

  /** Whether one is at it now. */
  on(v: Vehicle): boolean {
    return (this.of(v)?.left(v) ?? 0) > 0;
  }

  /** Whether one can let it go now. */
  ready(v: Vehicle): boolean {
    const there = v.alive && this.row(v) !== null && !this.on(v);
    return there && (this.fills[this.game.who(v)] ?? 1) >= 1;
  }

  /** The button is down: whether that lets it go. */
  press(v: Vehicle, c: Controls): boolean {
    if (!this.ready(v) || this.bout.over) return false;
    this.pressed.set(v, { ...c });
    return true;
  }

  step(dt: number): void {
    const { game, pressed } = this;
    // in the order they stood on the grid
    for (const [i, v] of game.vehicles.entries()) {
      const c = pressed.get(v);
      if (!c || !this.ready(v)) continue;
      this.fills[i] = 0;
      // whoever strikes can be struck
      v.safe = 0;
      this.of(v)!.lets(v, c);
    }
    pressed.clear();
    this.comeBack(dt);
    for (const t of this.all) t.step(dt);
  }

  private comeBack(dt: number): void {
    const { game, fills } = this;
    const { evens, finish, rules } = this.bout;
    for (const [i, v] of game.vehicles.entries()) {
      const row = this.row(v);
      const was = fills[i] ?? 1;
      if (!row || was >= 1 || !v.alive || this.on(v)) continue;
      const less = v.driven ? 1 - FILLS.behind * evens.behind(v) : evens.waits(v);
      fills[i] = Math.min(1, was + dt / (row.fills * FILLS[rules] * finish.loads * less));
      if (fills[i] >= 1 && v === game.me) game.noise('lock', v.x, v.y, 0.8, 0.9);
    }
  }

  /** So much of one's trick is there again at once: it came to nothing. */
  gives(v: Vehicle, part: number): void {
    this.fills[this.game.who(v)] = part;
  }

  // ---- what others ask

  /** What the hands of one come to in this step of the rules. */
  drives(v: Vehicle, c: Controls): Controls {
    this.ways.set(v, c.want ?? v.a + c.steer * KEYS);
    return this.hands(v, c);
  }

  /** The shells of the big guns, on their way. */
  get shells(): Gun['shells'] {
    return (this.by.gun as Gun).shells;
  }

  /** Which way whoever drives one points. */
  way(v: Vehicle): number {
    return this.ways.get(v) ?? v.a;
  }

  /** The same for the picture, which may ask what will be, as often as it likes. */
  hands(v: Vehicle, c: Controls): Controls {
    for (const t of this.all) if (t.has?.(v)) return { ...idle(), jump: c.jump };
    return this.of(v)?.hands?.(v, c) ?? c;
  }

  meets(a: Vehicle, b: Vehicle): boolean {
    return this.all.some((t) => t.meets?.(a, b));
  }

  lands(v: Vehicle, o: Vehicle): boolean {
    return this.of(v)?.lands?.(v, o) ?? false;
  }

  /** Whether one does something of its own to whoever it meets now: then it does not blow them up, however
   * fast it is. */
  minds(v: Vehicle): boolean {
    const t = this.of(v);
    return t !== null && (t.meets ?? t.lands) !== undefined && t.left(v) > 0;
  }

  pace(v: Vehicle): number {
    return this.of(v)?.pace?.(v) ?? 1;
  }

  shields(v: Vehicle): boolean {
    return this.of(v)?.shields?.(v) ?? false;
  }

  digs(v: Vehicle): number {
    return this.of(v)?.digs?.(v) ?? 1;
  }

  weighs(v: Vehicle): number {
    return this.of(v)?.weighs?.(v) ?? 1;
  }

  /** What of all that is there first for somebody. */
  comes(v: Vehicle): Coming | null {
    let first: Coming | null = null;
    for (const t of this.all) {
      const c = t.comes?.(v);
      if (c && (!first || c.in < first.in)) first = c;
    }
    return first;
  }

  /** How far off one finds somebody to aim its trick at, if it is one that is aimed. */
  finds(v: Vehicle): number {
    const row = this.row(v);
    return row?.kind === 'gun' ? row.use.far : 0;
  }

  /** Whether there is somebody it would strike if it was let go now, with so much of what makes them
   * worth it on them. */
  apt(v: Vehicle, part = 0): boolean {
    const row = this.row(v);
    if (!row) return false;
    if (this.of(v)!.apt?.(v)) return true;
    const { far, has, planet = 0, things } = row.use;
    const { game, bout } = this;
    if (things && before(game, v, things.far, LANE) > things.cubes) return true;
    return (
      game.vehicles.some(
        (o) => open(game, v, o) && o.load!.n >= has * part && reaches(v, o, row.use, far),
      ) || bout.planets.some((p) => p.k !== v.team && p.alive && reaches(v, p, row.use, planet))
    );
  }

  // ---- the picture

  draw(r: Renderer): void {
    const { game } = this;
    for (const v of game.vehicles)
      if (!v.special && this.ready(v) && !game.flickers(v) && game.fx.seen(v.x, v.y))
        this.gear.wears(r, this.row(v)!.kind, game.shown(v), game.time);
    for (const t of this.all) t.draw(r);
  }

  *print(): Generator<number> {
    yield* this.fills;
    for (const t of this.all) yield* t.print();
  }
}
