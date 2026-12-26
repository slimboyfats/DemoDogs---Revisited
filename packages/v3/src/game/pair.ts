import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { Kind } from '../world/kinds';
import { Solid } from '../world/solid';
import type { Bout } from './bout';
import type { Game } from './game';
import { Breakers } from './breakers';
import { Burglar } from './burglar';
import { Heist } from './heist';
import { Horses } from './horses';
import type { Deed } from './prizes';
import type { Vehicle } from './vehicle';
import type { Coming, Hoard, Mark, Moving, Offer, WayOut, Wonder } from './wonder';

/** What a carousel is whose horses stay on it: a thing like any other, one drives right through it. */
const STILL: Kind = { hold: 'fixed', hollow: true, frail: 0.3, brittle: true, turns: 0.55 };

/** Two great things in one arena, for all who ask about them: the one it is known for, and one that
 * goes through it. */
export class Pair implements Wonder {
  constructor(
    readonly first: Wonder,
    readonly second: Wonder,
  ) {}

  get parts(): readonly [Wonder, Wonder] {
    return [this.first, this.second];
  }

  get deed(): Deed {
    return this.first.deed;
  }

  get tips(): readonly string[] {
    return this.parts.flatMap((w) => w.tips);
  }
  get urges(): string | null {
    return this.first.urges ?? this.second.urges ?? null;
  }
  get rain(): Wonder['rain'] {
    return this.first.rain ?? this.second.rain;
  }
  get bound(): number | null {
    return this.first.bound ?? this.second.bound;
  }
  get hoard(): Hoard | null {
    return this.first.hoard ?? this.second.hoard ?? null;
  }
  get going(): boolean {
    return this.parts.some((w) => w.going);
  }
  get calls(): boolean {
    return this.parts.some((w) => w.calls);
  }
  get movers(): readonly object[] {
    return this.parts.flatMap((w) => w.movers ?? []);
  }

  *marks(): Generator<Mark> {
    for (const w of this.parts) yield* w.marks();
  }

  *moving(): Generator<Moving> {
    for (const w of this.parts) if (w.moving) yield* w.moving();
  }

  overhead(v: Vehicle): boolean {
    return this.parts.some((w) => w.overhead?.(v));
  }

  /** They take turns: while one is on its way nobody sets off the other whom nobody drives. If both are,
   * both go on. */
  offers(v: Vehicle): Offer | null {
    const [a, b] = this.parts;
    const first = b.going && !a.going ? null : a.offers(v);
    const second = a.going && !b.going ? null : b.offers(v);
    if (!first || !second) return first ?? second;
    const worth = ({ x, y, cubes }: Offer): number =>
      cubes / (1 + Math.hypot(x - v.x, y - v.y) / 400);
    return worth(first) >= worth(second) ? first : second;
  }

  still(x: number, y: number): boolean {
    return this.parts.some((w) => w.still(x, y));
  }

  keeps(x: number, y: number): boolean {
    return this.parts.some((w) => w.keeps?.(x, y));
  }

  comes(v: Vehicle): Coming | null {
    const [a, b] = [this.first.comes(v), this.second.comes(v)];
    return a && b ? (a.in < b.in ? a : b) : (a ?? b);
  }

  dodges(v: Vehicle, brave: boolean): WayOut | null {
    return this.first.dodges(v, brave) ?? this.second.dodges(v, brave);
  }

  bars(from: Vec3, to: Vec3): boolean {
    return this.parts.some((w) => w.bars(from, to));
  }

  rammed(v: Vehicle, speed: number, s: Solid): boolean {
    return this.parts.some((w) => w.rammed(v, speed, s));
  }

  hit(by: Vehicle | null, s: Solid): void {
    for (const w of this.parts) w.hit(by, s);
  }

  blown(x: number, y: number, z: number, r: number, by: Vehicle | null): void {
    for (const w of this.parts) w.blown?.(x, y, z, r, by);
  }

  step(dt: number): void {
    for (const w of this.parts) w.step(dt);
  }

  draw(r: Renderer): void {
    for (const w of this.parts) w.draw(r);
  }

  *print(): Generator<number> {
    for (const w of this.parts) yield* w.print();
  }
}

/** All that is great about an arena, as one: `wonder`, and what goes through it or lies there to be
 * taken if there is that. */
export function allOf(game: Game, bout: Bout, wonder: Wonder | null): Wonder | null {
  const second = secondIn(game, bout);
  return wonder && second ? new Pair(wonder, second) : (wonder ?? second);
}

function secondIn(game: Game, bout: Bout): Wonder | null {
  const { changing, world } = game;
  const { rails, burgled } = bout.arena;
  if (rails) return changing ? new Heist(game, bout, rails) : null;
  if (burgled) return changing ? new Burglar(game, bout) : null;
  const ships: Solid[] = [];
  const rides: Solid[] = [];
  world.near(0, 0, 1e4, (s) => {
    const { launches } = s.model.kind;
    if (launches === 'helm') ships.push(s);
    else if (launches === 'herd') rides.push(s);
    else if (!changing && s.model.name === 'breaker-ice') world.remove(s);
  });
  if (changing) {
    if (rides.length) return new Horses(game, bout, rides);
    return ships.length ? new Breakers(game, bout, ships) : null;
  }
  for (const s of ships) world.remove(s);
  for (const s of rides) {
    world.remove(s);
    world.adds(new Solid({ ...s.model, kind: STILL }, s.m));
  }
  return null;
}
