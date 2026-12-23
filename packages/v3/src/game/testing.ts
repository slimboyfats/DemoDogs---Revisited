import { Marks } from '../engine/marks';
import type { Area, Camera, Handle, Renderer } from '../engine/renderer';
import type { Mesh } from '../engine/mesher';
import { Pool } from '../work/pool';
import { Scene } from '../world/scene';
import type { WorldName } from '../world/worlds';
import { Game } from './game';
import type { Make } from './garage';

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
