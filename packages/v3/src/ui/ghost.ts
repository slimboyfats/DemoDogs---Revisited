import type { Press } from '../game/coach';
import { $, el, PAW, shows, sign } from './dom';

/** The keys one drives with, as they lie. */
const KEYS = ['W', 'A', 'S', 'D'] as const;
/** Which buttons are pressed, one after the other. */
const PRESS = {
  twice: ['#mine', '#mine'],
  holds: ['#mine', '#boost'],
  on: ['#boost', '#boost'],
  ring: ['#big', '#big'],
} as const satisfies Record<Press, readonly [string, string]>;

/** The middle of a button. */
function middle(button: string): readonly [number, number] {
  const { left, top, width, height } = $(button).getBoundingClientRect();
  return [left + width / 2, top + height / 2];
}

/**
 * What hands are to do there, seen instead of read: a paw pushes the ring where the thumb goes to and fro, or
 * the keys one drives with go down by themselves, for as long as somebody has not driven yet. And what they
 * press for something they are told right now, a paw presses there. It is moved by the browser alone
 * (first.css).
 */
export class Ghost {
  private readonly hud = $('#hud');
  private paw: HTMLElement | null = null;
  /** Whether somebody has to be shown. */
  readonly shows = shows<boolean>((on) => {
    if (on) this.lays();
    this.hud.classList.toggle('shown', on);
  });
  /** What is pressed for what they are told, null: nothing. */
  readonly presses = shows<Press | null>((what) => {
    if (what) this.leads(what);
    else if (this.paw) this.paw.hidden = true;
  });

  private leads(what: Press): void {
    if (!this.paw) {
      this.paw = el('div');
      this.paw.id = 'press';
      this.paw.append(sign(PAW));
      this.hud.append(this.paw);
    }
    const { paw } = this;
    const [x, y] = middle(PRESS[what][0]);
    const [then, down] = middle(PRESS[what][1]);
    paw.style.cssText = `left:${x}px;top:${y}px;--x:${then - x}px;--y:${down - y}px`;
    paw.className = what;
    // (a button that is not there is nowhere)
    paw.hidden = !x || !then;
  }

  private lays(): void {
    if ($('#keys')) return;
    $('#rest').append(sign(PAW));
    const keys = el('div');
    keys.id = 'keys';
    keys.append(...KEYS.map((k) => el('kbd', k)));
    this.hud.append(keys);
  }
}
