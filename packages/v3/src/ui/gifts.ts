import type { Make } from '../game/garage';
import { NEWS, type New } from '../game/unpacks';
import { SIGNS } from '../models/pickups';
import { TRICKS } from '../tricks/table';
import type { Pool } from '../work/pool';
import { $, BONE, el, sign } from './dom';
import { Portraits } from './portraits';

/** All one has, on its way. */
const FLUNG = [
  '......######',
  '.###..######',
  '......######',
  '####..######',
  '......######',
  '.###..######',
] as const;
/** Two on one leash. */
const LEASH = [
  '####....####',
  '####....####',
  '############',
  '############',
  '####....####',
  '####....####',
] as const;
/** A road, on to where one is off to. */
const ROAD = [
  '....####....',
  '....#..#....',
  '...######...',
  '...##..##...',
  '..########..',
  '..###..###..',
  '.##########.',
  '.####..####.',
  '############',
] as const;
/** How big the pictures of the presents are, in points of the page: of the one that is next, and of those
 * that come after it. */
const SIZE = { next: 140, later: 30 } as const;

/** What was in one, once it is open. */
const inside = (what: New, make: Make): readonly string[] =>
  ({
    bone: BONE,
    leash: LEASH,
    road: ROAD,
    trick: TRICKS[make].sign,
    arms: SIGNS.missile,
    throw: FLUNG,
    change: SIGNS.boost,
  })[what];

/**
 * What stands on the board after each of somebody's first rounds, in the place of all there is to be read
 * there otherwise: the presents they have opened by now, and as big as there is room for the one that stands
 * before their nose in the next round. It is what they go on for.
 */
export class Gifts {
  private readonly box = $('#board .gifts');
  private readonly portraits: Portraits;

  constructor(pool: Pool) {
    this.portraits = new Portraits(pool);
  }

  /** `rounds`: how many rounds of theirs are over; once all of them are open it says so. */
  show(rounds: number, make: Make): void {
    const next = rounds - 1;
    this.box.replaceChildren(
      ...NEWS.map((what, i) => {
        const one = el('span', '', i < next ? 'open' : i === next ? 'next' : '');
        if (i < next) one.append(sign(inside(what, make)));
        else {
          const canvas = el('canvas');
          const side = i === next ? SIZE.next : SIZE.later;
          this.portraits.put(canvas, { of: 'gift', make }, side, side);
          one.append(canvas);
        }
        return one;
      }),
      ...(next < NEWS.length ? [] : [el('b', 'ALL UNPACKED!')]),
    );
  }
}
