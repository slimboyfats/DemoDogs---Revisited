import { expect, test } from 'vitest';
import { lab } from '../engine/lab';
import { M } from '../engine/materials';
import type { Volume } from '../engine/volume';
import { THINGS } from '../models/things';
import { Layout } from './layout';
import { PLACES, worldOf } from './worlds';

/** What there is to say whose something is: a wheel that rolls has the colour of whoever pushed it. */
const SAYS = /^wheel-(tyre|way)/;

/** Which side a colour says something is of: how strong it is, how light, and which way round the
 * colours it lies, in degrees. */
function side(m: number): 'blue' | 'orange' | null {
  const [light, red, yellow] = lab(m);
  const strong = Math.hypot(red, yellow);
  const way = ((Math.atan2(yellow, red) * 180) / Math.PI + 360) % 360;
  if (strong > 30 && light > 20 && way > 262 && way < 302) return 'blue';
  return strong > 42 && light > 45 && way > 47 && way < 76 ? 'orange' : null;
}

/** How much of what one sees of a thing is of a side's colour. */
function worn(v: Volume): number {
  const [all, theirs] = [new Map<number, number>(), { blue: 0, orange: 0 }];
  let n = 0;
  for (let z = 0; z < v.sz; z++)
    for (let y = 0; y < v.sy; y++)
      for (let x = 0; x < v.sx; x++) {
        const m = v.get(x, y, z);
        if (!m || !v.bare(x, y, z)) continue;
        all.set(m, (all.get(m) ?? 0) + 1);
        n++;
      }
  for (const [m, k] of all) {
    const of = side(m);
    if (of) theirs[of] += k;
  }
  return Math.max(theirs.blue, theirs.orange) / n;
}

test('the colours of the two sides say so themselves', () => {
  for (const m of [M.sideBlue, M.sideBlueLight, M.blue]) expect(side(m)).toBe('blue');
  for (const m of [M.sideOrange, M.sideOrangeLight, M.orange]) expect(side(m)).toBe('orange');
  for (const m of [M.kerbRed, M.yellow, M.teal, M.mint, M.gold, M.purple])
    expect(side(m)).toBe(null);
});

test.each(PLACES.map((p) => p.teams))(
  'in the %s only vehicles and homes are blue or orange, and nothing that stands there',
  (name) => {
    const { arena, things } = worldOf(name);
    const { spots } = new Layout(name).laid;
    const there = new Set(spots.filter((s) => arena!.inside(s.x, s.y) > 0).map((s) => s.name));
    const all = Object.keys(THINGS).filter(
      (n) => (there.has(n) || things.some((t) => n.startsWith(t))) && !SAYS.test(n),
    );
    const loud = all.map((n) => [n, worn(THINGS[n]!())] as const).filter(([, k]) => k > 0.12);
    expect(loud).toEqual([]);
  },
);
