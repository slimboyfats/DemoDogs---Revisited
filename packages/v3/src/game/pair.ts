import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { Solid } from '../world/solid';
import type { Bout } from './bout';
import type { Game } from './game';
import { Breakers } from './breakers';
import { Heist } from './heist';
import type { Vehicle } from './vehicle';
import type { Coming, Mark, Moving, Offer, WayOut, Wonder } from './wonder';

/** Two great things in one arena, for all who ask about them: the one it is known for, and one that
 * goes through it. */
export class Pair implements Wonder {
  constructor(
    readonly first: Wonder,
    readonly second: Wonder,
  ) {}

  private get both(): readonly [Wonder, Wonder] {
    return [this.first, this.second];
  }

  /** Of the second one only what it is there for: there is enough to read. */
  get tips(): readonly string[] {
    const [most, ...rest] = this.first.tips;
    return [most!, this.second.tips[0]!, ...rest];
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
  get movers(): readonly object[] {
    return this.both.flatMap((w) => w.movers ?? []);
  }

  *marks(): Generator<Mark> {
    for (const w of this.both) yield* w.marks();
  }

  *moving(): Generator<Moving> {
    for (const w of this.both) if (w.moving) yield* w.moving();
  }

  /** They take turns: while one is on its way nobody sets off the other whom nobody drives. */
  offers(v: Vehicle): Offer | null {
    const [a, b] = this.both;
    const first = b.going ? null : a.offers(v);
    const second = a.going ? null : b.offers(v);
    if (!first || !second) return first ?? second;
    const worth = ({ x, y, cubes }: Offer): number =>
      cubes / (1 + Math.hypot(x - v.x, y - v.y) / 400);
    return worth(first) >= worth(second) ? first : second;
  }

  still(x: number, y: number): boolean {
    return this.both.some((w) => w.still(x, y));
  }

  keeps(x: number, y: number): boolean {
    return this.both.some((w) => w.keeps?.(x, y));
  }

  comes(v: Vehicle): Coming | null {
    const [a, b] = [this.first.comes(v), this.second.comes(v)];
    return a && b ? (a.in < b.in ? a : b) : (a ?? b);
  }

  dodges(v: Vehicle, brave: boolean): WayOut | null {
    return this.first.dodges(v, brave) ?? this.second.dodges(v, brave);
  }

  bars(from: Vec3, to: Vec3): boolean {
    return this.both.some((w) => w.bars(from, to));
  }

  rammed(v: Vehicle, speed: number, s: Solid): boolean {
    return this.both.some((w) => w.rammed(v, speed, s));
  }

  hit(by: Vehicle | null, s: Solid): void {
    for (const w of this.both) w.hit(by, s);
  }

  blown(x: number, y: number, z: number, r: number, by: Vehicle | null): void {
    for (const w of this.both) w.blown?.(x, y, z, r, by);
  }

  step(dt: number): void {
    for (const w of this.both) w.step(dt);
  }

  draw(r: Renderer): void {
    for (const w of this.both) w.draw(r);
  }

  *print(): Generator<number> {
    for (const w of this.both) yield* w.print();
  }
}

/** All that is great about an arena, as one: `wonder`, and what goes through it or lies there to be
 * taken if there is that. */
export function allOf(game: Game, bout: Bout, wonder: Wonder | null): Wonder | null {
  const second = secondIn(game, bout);
  return wonder && second ? new Pair(wonder, second) : (wonder ?? second);
}

function secondIn(game: Game, bout: Bout): Wonder | null {
  const { changes, world } = game;
  const { rails } = bout.arena;
  if (rails) return changes ? new Heist(game, bout, rails) : null;
  const ships: Solid[] = [];
  world.near(0, 0, 1e4, (s) => {
    if (s.model.kind.launches === 'helm') ships.push(s);
    else if (!changes && s.model.name === 'breaker-ice') world.remove(s);
  });
  if (changes) return ships.length ? new Breakers(game, bout, ships) : null;
  for (const s of ships) world.remove(s);
  return null;
}
