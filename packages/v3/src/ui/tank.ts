import type { Clear } from './clear';
import { highOf, tint, WHITE, type Ink } from './ink';

/** The button for BOOST: how wide it is, and how far over its middle the middle of the number in it is,
 * as there is a word under that; on a screen that is high enough and on a low one. */
const SIZES = { high: [96, 6], low: [86, 5.5] } as const;
/** The ring in it that says how full the tank is: how far in from its edge, and how broad. */
const RING = { inside: 2, broad: 8.5 } as const;
/** How far down a line the letters stand that are in the middle of it, by how high they are. */
const DOWN = 0.3425;
/** So much smaller it is while a thumb is on it. */
const HELD = 0.94;
/** The glass it is of, and while it is held; how much there is in the tank, and while that fills faster
 * than by itself; and what there is room for. */
const [glass, lit, full, fills, rest, white] = [
  tint('#0b1734', 0.32),
  tint(WHITE, 0.36),
  tint('#ffb21f'),
  tint('#ffe45c'),
  tint(WHITE, 0.22),
  tint(WHITE),
] as [number, number, number, number, number, number];

/**
 * How much boost there is, on its button in an arena. The button is a part of the page, with its word and
 * its key; the ring and the number in it change all the while, so they are drawn into the picture, and
 * the glass is as well, as that lies under them.
 */
export class Tank {
  private n = 0;

  constructor(
    private readonly ink: Ink,
    private readonly tops: Clear,
    private readonly button: HTMLElement,
  ) {}

  /** What there is to be read, of a hundred. Nobody reads more than some of that a second. */
  stands(boost: number): void {
    this.n = Math.round(boost * 100);
  }

  /** Once a picture; `boost`: how much there is, 0 to 1, and whether it fills faster just now. */
  draw(boost: number, faster: boolean): void {
    const { ink, tops, button, n } = this;
    const at = tops.of('#boost');
    if (!at) return;
    const { signs, big, low } = ink;
    const held = button.classList.contains('held');
    const [wide, up] = SIZES[low ? 'low' : 'high'];
    const [out, k] = [wide / 2, big * (held ? HELD : 1)];
    signs.at((at.left + at.right) / 2, (at.top + at.bottom) / 2, k);
    signs.box(-out, -out, wide, wide, out, held ? lit : glass);
    signs.ring(0, 0, out - RING.inside, RING.broad, boost, faster ? fills : full, rest);
    const high = highOf('tank', low);
    ink.number(n, 'tank', -ink.broad(n, 'tank') / 2, DOWN * high - up, white);
  }
}
