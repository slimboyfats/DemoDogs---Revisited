/** Of what is still to come this much is made up for in a second: the button fills evenly, however it
 * comes. */
const EVENS = 7;

/**
 * The first screen before there is a game behind it (opening.ts). PLAY fills up as that is being built, and
 * whatever is tapped before it is there is done as soon as it is: nobody has to tap it twice.
 */
export class Early {
  /** What was tapped last. */
  private tapped: HTMLElement | null = null;
  private done = 0;
  private is = 0;

  /** What is to be pressed on that screen, and `at` which buttons somebody is there already. */
  constructor(
    private readonly play: HTMLElement,
    private readonly at: string,
  ) {
    this.play.classList.add('fills');
    this.shows(0);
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
    this.tapped?.classList.remove('held');
    this.tapped = b;
    b.classList.add('held');
  }

  /** So much of it is there, 0 to 1. */
  told(done: number): void {
    this.done = done;
  }

  /** So many seconds later. */
  step(dt: number): void {
    this.shows(this.is + (this.done - this.is) * Math.min(1, dt * EVENS));
  }

  private shows(is: number): void {
    this.is = is;
    this.play.style.setProperty('--done', is.toFixed(3));
  }

  /** The game is there, and does what was asked for meanwhile. */
  ends(): void {
    document.removeEventListener('click', this.catches, true);
    this.play.classList.remove('fills');
    const { tapped } = this;
    tapped?.classList.remove('held');
    tapped?.click();
  }
}
