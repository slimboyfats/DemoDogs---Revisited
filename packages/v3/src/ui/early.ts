import { $ } from './dom';

/** Of what is still to come this much is made up for in a second: the button fills evenly, however it
 * comes. */
const EVENS = 7;

/**
 * The first screen before there is a game behind it (opening.ts). PLAY fills up as that is being built, and
 * whatever is tapped before it is there is done as soon as it is: nobody has to tap it twice.
 */
export class Early {
  /** What was tapped last, and until something was. */
  private tapped: HTMLElement | null = null;
  readonly asked: Promise<void>;
  private hears: () => void = () => undefined;
  private done = 0;
  private is = 0;
  /** How much of it there was before what it is told of now began. */
  private from = 0;

  constructor(
    /** At which buttons somebody is there already. */
    private readonly at: string,
    /** What is tapped by itself, whatever else is: whoever comes by a friend's link goes there. */
    private readonly to: HTMLElement | null = null,
    /** What fills up, and is pressed by a key. */
    private readonly play = $('#play'),
  ) {
    this.asked = new Promise((hears) => (this.hears = hears));
    this.play.classList.add('fills');
    this.shows(0);
    if (to) this.taps(to);
    document.addEventListener('click', this.catches, true);
  }

  private readonly catches = (e: Event): void => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b || b.matches(this.at)) return;
    e.stopImmediatePropagation();
    this.taps(b);
  };

  /** That one is to be tapped once somebody hears it. */
  taps(b = this.play): void {
    if (this.to && b !== this.to) return;
    this.tapped?.classList.remove('held');
    this.tapped = b;
    b.classList.add('held');
    this.hears();
  }

  /** So much of it is there, 0 to 1. */
  told(done: number): void {
    this.done = this.from + (1 - this.from) * done;
  }

  /** From now on it is told of what comes after all that. */
  goes(): void {
    this.from = this.is;
  }

  /** So many seconds later. */
  step(dt: number): void {
    this.shows(this.is + (this.done - this.is) * Math.min(1, dt * EVENS));
  }

  private shows(is: number): void {
    this.is = is;
    this.play.style.setProperty('--done', is.toFixed(3));
  }

  /** There is all that a round has need of: with a tap the game is there at once. */
  full(): void {
    this.play.classList.remove('fills');
  }

  /** The game is there, and does what was asked for meanwhile. */
  ends(): void {
    document.removeEventListener('click', this.catches, true);
    this.full();
    const { tapped } = this;
    tapped?.classList.remove('held');
    tapped?.click();
  }
}
