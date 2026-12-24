import { $ } from './dom';

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * What stands at the top of the page all the while: what one carries, the board, the map and the
 * button beside it. What goes about over the picture keeps clear of those, or neither can be read.
 * Where they are is asked when one of them has got another size, and the page has just been laid out
 * for that: to ask in the middle of a picture has it laid out once more.
 */
export class Clear {
  private readonly all = ['#haul', '#score', '#map', '#gear'].map((q) => $(q));
  private readonly words = ['#tip', '#tells'].map((q) => $(q));
  private boxes: readonly Box[] = [];
  /** How far down the page there are words now. */
  low = 0;
  private asked = false;

  constructor() {
    const sees = new ResizeObserver(() => this.asks());
    for (const e of [...this.all, ...this.words]) sees.observe(e);
    addEventListener('resize', () => (this.asked = false));
  }

  /** Once a picture. */
  looks(): void {
    if (!this.asked) this.asks();
  }

  private asks(): void {
    this.asked = true;
    this.boxes = this.all.map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0);
    this.low = Math.max(
      ...this.words.map((e) => (e.textContent ? e.offsetTop + e.offsetHeight : 0)),
    );
  }

  /** Which of them something would lie over that is so wide to both sides of a place, and so high
   * over it. */
  over(x: number, y: number, wide: number, high: number): Box | null {
    for (const b of this.boxes)
      if (x + wide > b.left && x - wide < b.right && y > b.top && y - high < b.bottom) return b;
    return null;
  }
}
