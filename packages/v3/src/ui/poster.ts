import { $, cube } from './dom';

/**
 * The first screen of somebody who never saw the game: the world, what they drive in it with what all of it
 * is about going on there (game/lures.ts), one line, and one thing to do, wherever on it they touch. What
 * there is to pick comes once they have something to pick it by: after their first round.
 */
export class Poster {
  private readonly box = $('#poster');

  constructor(goes: () => void) {
    this.box.querySelector('.slab')!.prepend(cube());
    this.box.addEventListener('click', goes);
    addEventListener('keydown', (e) => {
      if (this.open && !e.repeat && KEYS.includes(e.code)) {
        // (it would be tapped by that as well if one had come to it from button to button)
        e.preventDefault();
        goes();
      }
    });
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  set open(on: boolean) {
    this.box.hidden = !on;
  }
}

/** Whatever somebody with a keyboard may try first. */
const KEYS: readonly string[] = [
  ...['Enter', 'NumpadEnter', 'Space'],
  ...['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'],
];
