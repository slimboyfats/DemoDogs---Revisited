import { describe, expect, it } from 'vitest';
import { meshVolume } from '../engine/mesher';
import type { Volume } from '../engine/volume';
import { MAKES, GARAGE } from '../game/garage';
import { SIDES } from './liveries';
import { biteOf, crownOf, LITTERS, NECK, PIECES, pieceOf, pupOf, PUPS, SEAT, WHOLE } from './pups';

const DOGS = MAKES.map((m) => GARAGE[m].dog);
/** How many blocks of a thing are of some material, from so high up in it on. */
function blocks({ cells, sx, sy }: Volume, m?: number, from = 0): number {
  let n = 0;
  for (let i = from * sx * sy; i < cells.length; i++)
    if (m === undefined ? cells[i] : cells[i] === m) n++;
  return n;
}
const rectangles = (v: Volume): number => meshVolume(v).quads.length / 4;

describe.each(DOGS)('%s', (dog) => {
  const parts = Object.fromEntries(LITTERS[pupOf(dog)]!().map((v, i) => [PIECES[i]!, v])) as Record<
    (typeof PIECES)[number],
    Volume
  >;
  const wholes = [0, 1, 2].map((i) => PUPS[pieceOf(dog, `whole${i}`)]!());

  it('has all its parts, and from afar they are all there in one', () => {
    for (const p of PIECES) expect(blocks(parts[p]), p).toBeGreaterThan(20);
    const both = blocks(parts.body) + blocks(parts.head);
    for (const v of wholes) {
      // (some of the head is in the scarf)
      expect(blocks(v)).toBeGreaterThan(both * 0.85);
      expect(blocks(v, undefined, 12)).toBeGreaterThan(blocks(parts.head) * 0.6);
    }
  });

  it('has both its ears from afar as well', () => {
    const [all, { head, body, ear }] = [wholes[0]!, parts];
    const [x0, y0] = [WHOLE[0] - SEAT[0], WHOLE[1] - SEAT[1]];
    const up = Math.round(NECK.body[2] - NECK.head[2]);
    const each = [0, 0] as [number, number];
    for (let z = 0; z < all.sz; z++)
      for (let y = 0; y < all.sy; y++)
        for (let x = 0; x < all.sx; x++) {
          if (!all.get(x, y, z)) continue;
          const other = body.get(x - x0, y - y0, z) || head.get(x - x0 - 1, y - y0 + 1, z - up);
          if (!other) each[y < WHOLE[1] ? 0 : 1]++;
        }
    // (some of an ear is in the head)
    for (const n of each) {
      expect(n).toBeGreaterThan(blocks(ear) * 0.3);
      expect(n).toBeLessThan(blocks(ear) * 1.2);
    }
  });

  it('wears the colour of the side it is of, and of neither while it is of none', () => {
    const [blue, orange] = SIDES.map((s) => s.main) as [number, number];
    for (const l of [[parts.body, parts.body0, parts.body1], wholes]) {
      expect(l.map((v) => blocks(v, blue) > 90)).toEqual([false, true, false]);
      expect(l.map((v) => blocks(v, orange) > 90)).toEqual([false, false, true]);
      expect(blocks(l[0]!, blue) + blocks(l[0]!, orange)).toBe(0);
    }
  });

  it('has a hat on its head and not in it, and a bone before its nose', () => {
    const { head } = parts;
    const [x, y, z] = crownOf(dog).map(Math.round) as [number, number, number];
    expect(head.get(x, y, z - 3)).not.toBe(0);
    expect(head.get(x, y, z + 1)).toBe(0);
    const [out, , down] = biteOf(dog);
    expect(out).toBeGreaterThan(14);
    expect(down).toBeLessThan(6);
  });

  it('costs a picture no more than it has to', () => {
    // each of them is there once but for an ear, and what looks away from the eye is not drawn
    const { body, head, ear, jaw, tail } = parts;
    const near = [body, head, ear, ear, jaw, tail].reduce((n, v) => n + rectangles(v), 0);
    expect(near).toBeLessThan(640);
    expect(rectangles(wholes[1]!)).toBeLessThan(500);
  });
});
