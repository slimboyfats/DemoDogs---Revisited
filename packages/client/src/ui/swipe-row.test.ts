import { describe, expect, it } from 'vitest';
import { landing } from './swipe-row';

describe('where a swiped row of tracks comes to rest', () => {
  const stops = [0, 222, 444, 666, 888];

  it('goes on to the next card the way it was swiped, even slowly', () => {
    expect(landing(222, 330, 0, stops)).toBe(444);
    expect(landing(222, 132, 0, stops)).toBe(0);
    // a stop a fraction off where it started is still the card it started on
    expect(landing(222, 330, -0.006, [0, 222.16, 444.31])).toBe(444.31);
  });

  it('falls back to the card it started on for a nudge', () => {
    expect(landing(222, 236, 0, stops)).toBe(222);
    expect(landing(222, 210, 0, stops)).toBe(222);
  });

  it('a flick throws it further', () => {
    // the finger went up fast: the row slides on by its speed
    expect(landing(222, 330, -2, stops)).toBe(666);
  });

  it('stays at the end when there is nothing further', () => {
    // (the row cannot scroll past its ends, so a swipe there leaves it where it was)
    expect(landing(888, 888, -1, stops)).toBe(888);
    expect(landing(0, 0, 1, stops)).toBe(0);
  });
});
