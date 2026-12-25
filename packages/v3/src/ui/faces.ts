import { coloursOf, face, FACE, ink, INK, Paper, type Mood } from '../fx/paper';
import { GARAGE, type Make } from '../game/garage';
import { DOGS } from '../models/dog';
import type { Hat } from '../game/prizes';
import type { Sign } from '../models/signs';
import { el } from './dom';

/** The faces of the dogs on the page, dot by dot, as the big screens of an arena show them. */

/** How many dots one of them is wide and high with what it has on its head, and where in that its face
 * begins. */
const SIZE = 38;
const AT = { x: (SIZE - FACE) / 2, y: 9 } as const;
/** Pictures a second of one that moves. */
const FAST = 7;

const [RED, SKY, PALE] = [ink('#ff2a1e'), ink('#2f7df0'), ink('#d5e0f2')];
/** The left one of its horns, from its tip down to the helmet: `o` gold, `#` red. */
const HORN = [
  'o......',
  'oo.....',
  'oo#....',
  '.o##...',
  '.####..',
  '..####.',
  '..#####',
  '...####',
];
/** Where that has its upper left corner, counted from the face's. */
const GROWS = { x: 1, y: -6 } as const;
/** How far a cone goes round a face, and how broad its rim is. */
const CONE = { r: 18.4, rim: 2 } as const;

/** What one of them is drawn on: nothing but its dots. */
class Sketch extends Paper {
  readonly dots = new Uint32Array(SIZE * SIZE);

  constructor() {
    super(new Uint32Array(0), 0);
  }

  override dot(x: number, y: number, c: number): void {
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) this.dots[y * SIZE + x] = c;
  }
}

/** One of them on a canvas of its own. */
export class Face {
  readonly box = el('canvas', '', 'face');
  private was = '';

  constructor(
    private readonly make: Make,
    /** What it has on its head: of the hats only a crown is to be seen. */
    private readonly has: Hat | Sign | null = null,
  ) {
    this.box.width = this.box.height = SIZE;
    this.box.title = GARAGE[make].dog;
  }

  /** What it does, `t` being what time it is, in seconds. */
  draw(mood: Mood, t = 1): void {
    const now = `${mood} ${Math.floor(t * FAST)}`;
    if (now === this.was) return;
    this.was = now;
    const { make, has } = this;
    const p = new Sketch();
    const [mx, my] = [AT.x + FACE / 2, AT.y + 13];
    if (has === 'cone')
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          const r = Math.hypot(x + 0.5 - mx, y + 0.5 - my);
          if (r < CONE.r) p.dot(x, y, r > CONE.r - CONE.rim ? SKY : r > 14 ? INK.white : PALE);
        }
    const look = DOGS[GARAGE[make].dog] ?? DOGS.REX;
    face(p, AT.x, AT.y, coloursOf(look, GARAGE[make].color), mood, t, has === 'crown');
    if (has === 'horns') horns(p);
    this.box
      .getContext('2d')!
      .putImageData(new ImageData(new Uint8ClampedArray(p.dots.buffer), SIZE, SIZE), 0, 0);
  }
}

/** Two of them, with a white line round each. */
function horns(p: Paper): void {
  const both = (x: number, y: number, c: number): void => {
    p.dot(AT.x + GROWS.x + x, AT.y + GROWS.y + y, c);
    p.dot(AT.x + FACE - 1 - GROWS.x - x, AT.y + GROWS.y + y, c);
  };
  const each = (put: (x: number, y: number, is: string) => void): void => {
    for (const [y, row] of HORN.entries())
      for (const [x, is] of [...row].entries()) if (is !== '.') put(x, y, is);
  };
  each((x, y) => {
    if (y > 5) return;
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      both(x + a, y + b, INK.white);
  });
  each((x, y, is) => both(x, y, is === 'o' ? INK.gold : RED));
}
