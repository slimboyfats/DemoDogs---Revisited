import type { Clear } from './clear';

/** One that would lie over what stands at the top of the page goes down for it, but not further than that
 * (`down`). One that was not there has to have so much more room first (`again`), or it would come and go.
 * The edges of two may touch (`laps`). Words in the middle at the top are as wide as that to both sides. */
export const APART = { down: 28, again: 1.4, laps: 2, words: 140 } as const;

/** What a mark takes on the page, to both sides and up. */
interface Mark {
  readonly wide: number;
  readonly high: number;
}

/** Has every mark over the pitch find a place of its own on the page: nothing that is to be read lies over
 * anything else that is. Whoever is told of first comes first. */
export class Room {
  /** Those that have theirs by now, one after another: its middle and its foot, how wide it is to both
   * sides, and how high. */
  private readonly there: number[] = [];
  private middle = 0;

  constructor(private readonly tops: Pick<Clear, 'over' | 'low'>) {}

  /** Another picture, on a page so wide. */
  clears(w: number): void {
    this.there.length = 0;
    this.middle = w / 2;
  }

  takes(x: number, foot: number, { wide, high }: Mark): void {
    this.there.push(x, foot, wide, high);
  }

  /** How far down the page a mark has its foot, by where it would be best; under 0: there is no room for
   * it. `more`: how much more of that it has to have than it takes; `first`: that one is there whatever
   * else is, under what stands at the top. */
  foot({ wide, high }: Mark, x: number, best: number, more = 1, first = false): number {
    const { tops, there, middle } = this;
    const [out, up] = [wide * more, high * more];
    let y = Math.max(best, high);
    const lies = tops.over(x, y, out, up);
    if (lies) y = Math.max(y, lies.bottom + high);
    if (Math.abs(x - middle) < APART.words + out && y - up < tops.low)
      y = Math.max(y, tops.low + high);
    if (first) return y;
    if ((y - best) * more > APART.down) return -1;
    for (let i = 0; i < there.length; i += 4) {
      const foot = there[i + 1]!;
      if (Math.abs(x - there[i]!) >= out + there[i + 2]! - APART.laps) continue;
      if (y - up < foot - APART.laps && y > foot - there[i + 3]! + APART.laps) return -1;
    }
    return y;
  }
}
