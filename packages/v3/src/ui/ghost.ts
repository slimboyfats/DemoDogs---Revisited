import { $, el, PAW, shows, sign } from './dom';

/** The keys one drives with, as they lie. */
const KEYS = ['W', 'A', 'S', 'D'] as const;

/**
 * What hands are to do there, seen instead of read: a paw pushes the ring where the thumb goes to and fro, or
 * the keys one drives with go down by themselves, for as long as somebody has not driven yet. It is moved by
 * the browser alone (first.css).
 */
export class Ghost {
  private readonly hud = $('#hud');
  /** Whether somebody has to be shown. */
  readonly shows = shows<boolean>((on) => {
    if (on) this.lays();
    this.hud.classList.toggle('shown', on);
  });

  private lays(): void {
    if ($('#keys')) return;
    $('#rest').append(sign(PAW));
    const keys = el('div');
    keys.id = 'keys';
    keys.append(...KEYS.map((k) => el('kbd', k)));
    this.hud.append(keys);
  }
}
