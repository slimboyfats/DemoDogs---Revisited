import type { Area, Camera, Handle, Renderer } from '../engine/renderer';
import type { Mesh } from '../engine/mesher';
import { Pool } from '../work/pool';
import { Game, type Kind } from './game';

/** A renderer that draws nothing but keeps count, so that the game can run without a picture. */
export class Blank {
  /** Meshes handed over and not taken back. */
  held = 0;
  drawn = 0;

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

  soft(): void {
    this.drawn++;
  }

  shows({ at }: Camera): Area {
    return { x0: at[0] - 380, x1: at[0] + 380, y0: at[1] - 210, y1: at[1] + 260 };
  }

  frame(): void {
    this.drawn = 0;
  }
}

/** A game with no picture, everything that is built built on the spot. */
export function blankGame(kind: Kind = 'car'): { game: Game; r: Blank } {
  const r = new Blank();
  return { game: new Game(r as unknown as Renderer, new Pool(), kind), r };
}
