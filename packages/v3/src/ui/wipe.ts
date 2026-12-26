import type { WorldName } from '../world/worlds';
import { $, el } from './dom';
import { pictured, SHOT } from './where';

/** How many blocks there are along the longer side of the screen. */
const ACROSS = 10;
/** Milliseconds each of them is on its way, and by how much the last of them sets off later than the
 * first. All of it is twice that: more of it is more to look at, and longer to wait. */
const TIMES = { flies: 150, spread: 75 } as const;
/** From how far off they come, in parts of the screen, and how far round they are turned then. */
const FAR = { x: 0.5, y: 0.35, turns: 75 } as const;
/** What they are painted in, the more often the more often it is there. */
const PAINTS = [
  '#14264f',
  '#1b3368',
  '#1f56c9',
  '#14264f',
  '#1b3368',
  '#10203f',
  '#ffd21f',
  '#1b3368',
  '#14264f',
  '#2f86ff',
  '#10203f',
] as const;

/** One block of the wall: how far along the screen it is, 0 to 1, and its own dice. */
interface Block {
  readonly e: HTMLElement;
  readonly u: number;
  readonly d: number;
}

/** Until the next picture is there; and until it `is` so. */
const frame = (): Promise<unknown> => new Promise(requestAnimationFrame);
export const until = async (is: () => boolean): Promise<void> => {
  while (!is()) await frame();
};

/**
 * On the way from one screen to another: blocks fly together until they are a wall, what is behind it
 * is swapped, and they fly apart again. They are moved by the browser alone, so they go on while the
 * page is busy making what is next, and they wait for that.
 */
export class Wipe {
  private readonly box = $('#wipe');
  private blocks: readonly Block[] = [];
  private size = '';
  private busy = false;
  /** Nobody looks at it: a script goes from screen to screen, or one does not want things to fly. */
  private readonly still =
    matchMedia('(prefers-reduced-motion: reduce)').matches ||
    (navigator.webdriver && !new URLSearchParams(location.search).has('wipe'));

  /** `heard`: what is to be heard as they come, and as they go. */
  constructor(private readonly heard: (comes: boolean) => void) {}

  /** How many seconds it takes until nothing is to be seen but them. */
  get comes(): number {
    return this.still ? 0 : (TIMES.flies + TIMES.spread) / 1000;
  }

  /** They come, `does` is done behind them, and they go on their way; `back`: from the other side.
   * Whatever is tapped meanwhile is not. */
  async over(does: () => unknown, back = false): Promise<void> {
    if (this.busy) return;
    if (this.still || document.hidden) return void (await does());
    await this.shows(async () => {
      this.heard(true);
      await this.flies(back ? -1 : 1, true);
      await does();
      await this.goes(back ? -1 : 1);
    });
  }

  /** They are there at once, and fly apart: nobody waits for what is behind them. With a picture of
   * a place it is that which goes to pieces. */
  async off(of: WorldName | null = null): Promise<void> {
    if (this.still || this.busy || document.hidden) return;
    await this.shows(async () => {
      if (of) pictured(this.box, of);
      this.box.classList.toggle('shot', of !== null);
      await this.goes(1);
    });
    this.box.classList.remove('shot');
  }

  private async shows(does: () => Promise<void>): Promise<void> {
    this.busy = true;
    this.lays();
    this.box.hidden = false;
    try {
      await does();
    } finally {
      this.box.hidden = true;
      this.busy = false;
    }
  }

  /** They go once what has taken the place of the last screen is there to be seen. */
  private async goes(way: number): Promise<void> {
    await frame();
    await frame();
    this.heard(false);
    await this.flies(way, false);
  }

  /** One row and one column more than there is room for: a phone may go full screen behind them. */
  private lays(): void {
    const [w, h] = [innerWidth, innerHeight];
    if (this.size === `${w} ${h}`) return;
    this.size = `${w} ${h}`;
    const side = Math.max(w, h) / ACROSS;
    const [nx, ny] = [Math.ceil(w / side - 0.01) + 1, Math.ceil(h / side - 0.01) + 1];
    const wide = Math.max(w, h * SHOT);
    const { style } = this.box;
    style.setProperty('--side', `${side}px`);
    style.setProperty('--wide', `${wide}px`);
    style.setProperty('--room', `${w - wide}px`);
    style.setProperty('--spare', `${h - wide / SHOT}px`);
    this.blocks = Array.from({ length: nx * ny }, (_, k) => {
      const [i, j] = [k % nx, Math.floor(k / nx)];
      const e = el('i');
      e.style.left = `${i * side}px`;
      e.style.top = `${j * side}px`;
      e.style.backgroundColor = PAINTS[(k * 5 + j * 3) % PAINTS.length]!;
      // which part of the picture it has, as that would cover the screen
      e.style.setProperty('--x', `${-i * side}px`);
      e.style.setProperty('--y', `${-j * side}px`);
      // any will do that is not the same for its neighbours
      return { e, u: (i + 0.5) / nx, d: ((k * 7 + j * 5) % 13) / 13 };
    });
    this.box.replaceChildren(...this.blocks.map((b) => b.e));
  }

  /** All of them come from one side, those that are to be furthest from there first, and go off to the
   * other one. */
  private async flies(way: number, here: boolean): Promise<void> {
    const { flies, spread } = TIMES;
    const [w, h] = [innerWidth * FAR.x, innerHeight * FAR.y];
    const all = this.blocks.map(({ e, u, d }) => {
      const side = here ? way : -way;
      const away = `translate(${side * w * (0.5 + d)}px, ${(d - 0.5) * 2 * h}px)`;
      const off = `${away} rotate(${(d - 0.5) * 2 * FAR.turns}deg) scale(0)`;
      return e.animate(
        { transform: here ? [off, 'none'] : ['none', off] },
        {
          duration: flies,
          delay: spread * (0.75 * (way > 0 ? u : 1 - u) + 0.25 * d),
          fill: 'both',
          easing: here ? 'cubic-bezier(0.2, 0.9, 0.4, 1.1)' : 'cubic-bezier(0.6, -0.1, 0.8, 0.4)',
        },
      );
    });
    await Promise.all(all.map((a) => a.finished));
    if (!here) for (const { e } of this.blocks) for (const a of e.getAnimations()) a.cancel();
  }
}
