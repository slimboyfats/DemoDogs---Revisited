import { $ } from './dom';

/** What a gamepad has, by the numbers its makers give it. */
const HAS = {
  ...{ goes: 0, back: 1, before: 4, after: 5, start: 9 },
  ...{ up: 12, down: 13, left: 14, right: 15 },
} as const;
type Does = keyof typeof HAS;
const ALL = Object.keys(HAS) as Does[];
/** The ways one can go, across and down. */
const WAYS: Partial<Record<Does, readonly [number, number]>> = {
  ...{ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] },
};
/** How far the stick is over for it to be meant; milliseconds until it goes on by itself, and then. */
const STICK = 0.6;
const AGAIN = { first: 380, then: 130 } as const;
/** A step to the side is so much dearer than one straight on. */
const ASIDE = 2.5;
/** What is the way out of each screen that has no other. */
const OUT = '#on, #other, #leaves, #home, #leave';
/** What those buttons are called on it that do something in a round. */
const CALLED = { mine: 'A', boost: 'B', big: 'Y' } as const;

/** Where something is on the screen. */
export type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

/** Which of them is the next one that way, -1: there is none. The nearest is, and whatever lies in the same
 * row, or the same column, is straight on. */
export function next(from: Box, all: readonly Box[], [dx, dy]: readonly [number, number]): number {
  let best = -1;
  let least = Infinity;
  for (const [i, b] of all.entries()) {
    const x = (b.left + b.right - from.left - from.right) / 2;
    const y = (b.top + b.bottom - from.top - from.bottom) / 2;
    const along = x * dx + y * dy;
    const beside = dx
      ? b.top < from.bottom && from.top < b.bottom
      : b.left < from.right && from.left < b.right;
    const far = along + (beside ? 0 : ASIDE * Math.abs(dx ? y : x));
    if (along > 4 && far < least) [best, least] = [i, far];
  }
  return best;
}

/**
 * The menus by gamepad. A does what is yellow, which is the way on, so nobody has to look for anything;
 * the stick goes from button to button and moves the sliders, B is the way out, the shoulder buttons go
 * through the vehicles, and START stops a round and goes on with it. It finds what there is to press by
 * itself, whatever screen is there: a new one needs nothing for it.
 */
export class Pads {
  private there = false;
  /** What is marked. */
  private at: HTMLElement | null = null;
  /** What is down, and when that is to do something again. */
  private readonly down = new Map<Does, number>();

  /** `drives`: whether a round is on and the buttons are for that; `comes`: as one is first used. */
  constructor(
    private readonly drives: () => boolean,
    private readonly comes: () => void,
  ) {
    addEventListener('gamepadconnected', () => (this.there = true));
    // whoever touches the screen has no use for a mark
    addEventListener('pointerdown', () => this.marks(null), true);
  }

  /** Once a picture: `now` in milliseconds. */
  step(now: number): void {
    if (!this.there) return;
    const g = navigator.getGamepads().find((p) => p?.mapping === 'standard');
    if (!g) return;
    const drives = this.drives();
    for (const does of ALL) {
      if (!this.is(g, does)) {
        this.down.delete(does);
        continue;
      }
      const due = this.down.get(does);
      if (due !== undefined && (!WAYS[does] || now < due)) continue;
      this.down.set(does, now + (due === undefined ? AGAIN.first : AGAIN.then));
      this.does(does, drives);
    }
  }

  private is({ buttons, axes }: Gamepad, does: Does): boolean {
    if (buttons[HAS[does]]?.pressed) return true;
    const way = WAYS[does];
    return way !== undefined && way[0] * (axes[0] ?? 0) + way[1] * (axes[1] ?? 0) > STICK;
  }

  private does(does: Does, drives: boolean): void {
    this.names();
    // (it counts as a key: what waits for any is told, and there is sound from then on)
    const key = (code: string): boolean => dispatchEvent(new KeyboardEvent('keydown', { code }));
    if (drives) {
      if (does === 'start') key('Escape');
      else if (!$('#stacks').hidden) key('Gamepad');
      return;
    }
    key('Gamepad');
    const all = this.finds();
    if (this.at && !all.includes(this.at)) this.marks(null);
    const is = (what: string): HTMLElement | undefined => all.find((e) => e.matches(what));
    const on = this.at ?? is('.go') ?? is('.on') ?? all[0];
    if (!on) return;
    const way = WAYS[does];
    if (way) this.goes(on, all, way);
    else if (does === 'goes') on.click();
    else if (does === 'start') (is('.go') ?? on).click();
    else if (does === 'back') {
      if (document.querySelector('.sheet:not([hidden]), #wardrobe:not([hidden])')) key('Escape');
      else is(OUT)?.click();
    } else is(`.step[data-by='${does === 'after' ? 1 : -1}']`)?.click();
  }

  private goes(on: HTMLElement, all: readonly HTMLElement[], way: readonly [number, number]): void {
    // the first time one sees where one is
    if (!this.at) return this.marks(on);
    if (on instanceof HTMLInputElement && way[0]) {
      const { min, max, step, value } = on;
      const by = Math.max(Number(step) || 1, (Number(max) - Number(min)) / 20);
      on.value = String(Number(value) + way[0] * by);
      on.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const others = all.filter((e) => e !== on);
    const boxes = others.map((e) => e.getBoundingClientRect());
    const i = next(on.getBoundingClientRect(), boxes, way);
    if (i >= 0) this.marks(others[i]!);
  }

  private marks(e: HTMLElement | null): void {
    if (e === this.at) return;
    this.at?.classList.remove('aimed');
    this.at = e;
    e?.classList.add('aimed');
    e?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  /** All there is to press now: what nothing lies over, or is only out of sight in a row that goes on. */
  private finds(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('button, input')].filter((e) => {
      if (!e.offsetWidth || (e as HTMLButtonElement).disabled) return false;
      const { left, right, top, bottom } = e.getBoundingClientRect();
      const [x, y] = [(left + right) / 2, (top + bottom) / 2];
      const row = e.closest('.sheet, .shelf')?.getBoundingClientRect();
      if (row && (x < row.left || x > row.right || y < row.top || y > row.bottom)) return true;
      const on = document.elementFromPoint(x, y);
      return on !== null && (e.contains(on) || on.closest('label')?.contains(e) === true);
    });
  }

  /** What is written beside the buttons one drives with is what they are on it. */
  private named = false;
  private names(): void {
    if (this.named) return;
    this.named = true;
    document.body.classList.add('pads');
    for (const [id, name] of Object.entries(CALLED)) $(`#${id} kbd`).textContent = name;
    this.comes();
  }
}
