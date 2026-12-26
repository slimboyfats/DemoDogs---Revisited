import type { Gathering } from '../net/gathering';
import { $ } from './dom';
import { nameOf } from './lobby';

/** For how many milliseconds whoever comes by a friend's link waits for them there, until it is up to the
 * one who came. */
const PATIENCE = 5000;
/** What there is to do on it. */
type Does = 'PLAY' | 'JOINING' | 'PICK A CAR';

/**
 * The first screen of somebody who never saw the game: the world, what they drive in it with what all of it
 * is about going on there (game/lures.ts), one line, and one thing to do, wherever on it they touch. What
 * there is to pick comes once they have something to pick it by: after their first round. Whoever comes by a
 * friend's link has it as well: that one waits for them, so it goes there by itself, and it is the friend who
 * sets off.
 */
export class Poster {
  private readonly box = $('#poster');
  /** What is done once they touch it; before that is known somebody else hears of it (`Early`). */
  goes: () => void = () => undefined;
  /** What that is called. */
  does: Does = 'PLAY';
  /** Whether they were on from it to where there is something to pick. */
  past = false;
  private waits: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // (the page says that it fills up, for whoever sees it before there is any script)
    this.box.querySelector('.slab')!.classList.remove('fills');
    this.box.addEventListener('click', () => this.goes());
    addEventListener('keydown', (e) => {
      if (!this.open || e.repeat || !KEYS.includes(e.code)) return;
      // (it would be tapped by that as well if one had come to it from button to button)
      e.preventDefault();
      this.box.click();
    });
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  set open(on: boolean) {
    this.box.hidden = !on;
  }

  /** Whoever comes by a friend's link is told how it stands there: they are on their way; or they are with
   * their friend, who sets off, and may pick a car until then; or there is nobody else. */
  joins(room: Pick<Gathering, 'asking' | 'mine' | 'members' | 'start'> | null, says = ''): void {
    clearTimeout(this.waits);
    if (!room || room.asking) return this.shows('JOINING', 'Your friend waits for you');
    const boss = room.members.find((m) => m.leads);
    if (!room.mine)
      return this.shows(
        'PICK A CAR',
        boss && !room.start ? `${nameOf(boss)} starts the round` : says,
      );
    // (one has the say for a moment before one hears of whoever has it)
    const alone = room.members.length < 2;
    const why = alone ? 'Nobody else is here yet' : 'You say when it begins';
    this.waits = setTimeout(() => this.shows('PLAY', why), PATIENCE);
  }

  /** So it is called, and that is said under it. */
  shows(does: Does, says = ''): void {
    this.does = does;
    this.box.querySelector('i')!.textContent = does;
    this.box.querySelector('small')!.textContent = says;
    this.box.classList.toggle('calm', does === 'PICK A CAR');
  }
}

/** Whatever somebody with a keyboard may try first. */
const KEYS: readonly string[] = [
  ...['Enter', 'NumpadEnter', 'Space'],
  ...['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'],
];
