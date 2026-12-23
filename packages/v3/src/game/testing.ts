import { Marks } from '../engine/marks';
import type { Area, Camera, Handle, Renderer } from '../engine/renderer';
import type { Mesh } from '../engine/mesher';
import { Pool } from '../work/pool';
import { Scene } from '../world/scene';
import type { WorldName } from '../world/worlds';
import { DT, Game } from './game';
import type { Make } from './garage';
import type { Mission } from './mission';
import { idle, type Vehicle } from './vehicle';

/** A renderer that draws nothing but keeps count, so that the game can run without a picture. */
export class Blank {
  /** Meshes handed over and not taken back. */
  held = 0;
  drawn = 0;
  private readonly list = { add: (): number => this.drawn++ };
  readonly cubes = this.list;
  readonly softs = this.list;
  readonly halos = this.list;
  readonly marks = new Marks();
  readonly hole = { x: 0, y: 0, z: 0, r: 0 };

  upload(mesh: Mesh): Handle {
    this.held++;
    const [x, y, z] = mesh.size;
    const middle = [x / 2, y / 2, z / 2];
    return { middle, reach: Math.hypot(x, y, z) / 2, passes: 7 } as unknown as Handle;
  }

  release(): void {
    this.held--;
  }

  draw(): void {
    this.drawn++;
  }

  place(): void {
    // it has no light
  }

  before(): boolean {
    return false;
  }

  far(): void {
    // nobody looks from there
  }

  shows({ at }: Camera): Area {
    return { x0: at[0] - 380, x1: at[0] + 380, y0: at[1] - 210, y1: at[1] + 260 };
  }

  frame(): void {
    this.drawn = 0;
  }
}

/** A game with no picture, everything that is built built on the spot. */
export function blankGame(
  make: Make = 'bruiser',
  others?: readonly Make[],
  world: WorldName = 'forest',
): { game: Game; r: Blank } {
  const r = new Blank();
  const to = r as unknown as Renderer;
  const pool = new Pool();
  return { game: new Game(to, pool, make, others, new Scene(to, pool, world)), r };
}

/** The driver down on the road in the middle of the straight, the lights just green; others stand
 * where they are put. */
export function onTheRoad(make?: Make, others: readonly Make[] = []): { game: Game; r: Blank } {
  const made = blankGame(make, others);
  const { game } = made;
  game.begin(9);
  game.race.clock = -0.001;
  Object.assign(game.me, { y: 0, z: 0 });
  // nobody drives them
  Object.assign(game, { drivers: [] });
  return made;
}

/** So many seconds on, the driver's hands in the lap. */
export function run(game: Game, seconds: number): void {
  for (let i = 0; i < seconds / DT; i++) game.step(idle());
}

// ---- on a mission

/** Whoever is on the driver's side, and not the driver. */
export const mates = (game: Game): Vehicle[] =>
  game.vehicles.filter((v) => !v.cat && v !== game.me);

/** The first there is of a kind. */
export const called = (game: Game, name: string): Vehicle =>
  game.vehicles.find((v) => v.name === name)!;

/** The driver stands so far along the road, the others behind, and nobody is safe any more. */
export function stand(game: Game, s: number, d = 0): void {
  for (const [i, v] of [game.me, ...mates(game)].entries()) {
    const p = game.world.course.stand(s - i * 70, d);
    const z = game.world.height(p.x, p.y);
    Object.assign(v, { x: p.x, y: p.y, z, a: p.a, vx: 0, vy: 0, safe: 0 });
    Object.assign(game.entry(v), { s: s - i * 70, run: s });
  }
}

/** Every cat at its post again and the dogs off. */
export function setOut(game: Game, s?: number): Mission {
  game.lineUp('bruiser');
  game.begin(1);
  game.race.clock = 0.5;
  if (s !== undefined) stand(game, s);
  run(game, 0.3);
  return game.mission!;
}

/** Whatever is to go for what is asked now is gone, by the driver's own hand. */
export function does(game: Game, tag: string): void {
  for (const t of [...game.mission!.targets(tag)]) {
    const s = game.world.marked.find((o) => o.x === t.x && o.y === t.y && o.tag === tag);
    if (s) game.ruins.batter(s, 1e6, game.me);
    else game.wreck(t as unknown as Vehicle, game.me);
  }
}

/** All that is asked for before that is done, and it is asked for now. */
export function onward(game: Game, tag: string): void {
  const m = game.mission!;
  for (let i = 0; i < 60 && m.task?.tag !== tag; i++) {
    if (m.task) does(game, m.task.tag);
    Object.assign(game.me, { strain: 0, safe: 1 });
    run(game, 0.5);
  }
}
