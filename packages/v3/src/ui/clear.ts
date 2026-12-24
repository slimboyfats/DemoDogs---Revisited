import { $ } from './dom';

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** After so many pictures it is asked again where they are: that has the page lay itself out. */
const EVERY = 30;

/**
 * What stands at the top of the page all the while: what one carries, the board, the map and the
 * button beside it. What goes about over the picture keeps clear of those, or neither can be read.
 */
export class Clear {
  private readonly all = ['#haul', '#score', '#map', '#gear'].map((q) => $(q));
  private boxes: readonly Box[] = [];
  private n = 0;

  /** Once a picture. */
  looks(): void {
    if (this.n++ % EVERY) return;
    this.boxes = this.all.map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0);
  }

  /** Which of them something would lie over that is so wide to both sides of a place, and so high
   * over it. */
  over(x: number, y: number, wide: number, high: number): Box | null {
    return (
      this.boxes.find(
        (b) => x + wide > b.left && x - wide < b.right && y > b.top && y - high < b.bottom,
      ) ?? null
    );
  }
}
