import { expect, test } from 'vitest';
import type { Volume } from '../engine/volume';
import { Layout } from '../world/layout';
import { RIM, STADIUM, TIER, TIERS } from './stadium';
import { TIFO, TIFO_AT, TIFOS } from './tifo';
import { STAND } from './trackside';

/** How high up the highest block of it is in one of its columns, in blocks of its own. */
function top(v: Volume, x: number, y: number): number {
  let z = v.sz;
  while (z && !v.get(x, y, z - 1)) z--;
  return z;
}

test('a cloth lies over all the seats, and none of them comes through', () => {
  const seats = STADIUM['tier-low-blue']!();
  for (const make of Object.values(TIFOS)) {
    const cloth = make();
    const front = TIFO_AT - TIERS.low.at - (cloth.sy * TIFO.size) / 2;
    expect(front).toBeLessThan(0);
    // (the last of them has the wall behind it, with a stripe on that)
    for (let y = 0; y < RIM.front + TIERS.low.rows * TIERS.low.deep - 1; y++) {
      const over = top(cloth, 80, Math.floor((y * TIER - front) / TIFO.size)) * TIFO.size;
      for (const x of [27, 50]) expect(over).toBeGreaterThan(top(seats, x, y) * TIER);
    }
  }
});

test('nobody is seen under one, and everybody beside it is', () => {
  const { scenery = [] } = new Layout('arena').laid;
  const cloths = scenery.filter((s) => s.name in TIFOS);
  const low = scenery.filter((s) => /^tier-low-\w+$/.test(s.name));
  expect(cloths.length).toBe(6);
  for (const c of cloths) {
    // with the words of those who sit there, and the same at the other end; along the sides, where cars of
    // both are seen before it, in the colour of neither
    const [mine, theirs] = c.x < 0 ? ['blue', 'orange'] : ['orange', 'blue'];
    const own = Math.abs(c.y) > Math.abs(c.x) ? 'plain-' : '';
    expect(c.name).toBe(`tifo-${own}${mine}`);
    const other = cloths.find((o) => Math.hypot(o.x + c.x, o.y + c.y) < 1);
    expect(other?.name).toBe(`tifo-${own}${theirs}`);
  }
  for (const s of low) {
    const under = cloths.some(
      (c) => Math.hypot(c.x - s.x, c.y - s.y) < (STAND.long * TIFO.spans) / 2,
    );
    expect(!!s.bare).toBe(under);
  }
  expect(low.filter((s) => s.bare).length).toBe(cloths.length * TIFO.spans);
});
