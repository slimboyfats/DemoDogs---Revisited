import { describe, expect, it } from 'vitest';
import type { Part } from '@demodogs/shared';
import { discoverLooks } from './glob';

/** The texel size cars are built at (the client's CAR_DETAIL). */
const RES = 6;

interface Piece {
  size: number;
  /** Where one of its texels is, art px from the middle (z from the foot). */
  at: [number, number, number];
  /** Its lowest layer. */
  foot: number;
  mats: Set<string>;
}

/** The pieces a part is made of: runs of texels that touch face to face, biggest first. */
function pieces(part: Part): Piece[] {
  const cw = part.w * RES;
  const ch = part.h * RES;
  const n = part.layers * RES;
  const mat: (string | null)[] = new Array(cw * ch * n).fill(null);
  for (let z = 0; z < n; z++)
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const pz = part.smooth ? (z + 0.5) / RES : Math.floor(z / RES);
        mat[(z * ch + y) * cw + x] =
          part.fn((x + 0.5) / RES - part.w / 2, (y + 0.5) / RES - part.h / 2, pz) || null;
      }
  const seen = new Uint8Array(mat.length);
  const out: Piece[] = [];
  for (let i = 0; i < mat.length; i++) {
    if (!mat[i] || seen[i]) continue;
    const p: Piece = { size: 0, at: [0, 0, 0], foot: n, mats: new Set() };
    const todo = [i];
    seen[i] = 1;
    while (todo.length) {
      const j = todo.pop()!;
      const x = j % cw;
      const y = Math.floor(j / cw) % ch;
      const z = Math.floor(j / (cw * ch));
      p.size++;
      p.mats.add(mat[j]!);
      p.foot = Math.min(p.foot, z);
      p.at = [x / RES - part.w / 2, y / RES - part.h / 2, z / RES];
      for (const [dx, dy, dz] of [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ] as const) {
        const X = x + dx;
        const Y = y + dy;
        const Z = z + dz;
        if (X < 0 || Y < 0 || Z < 0 || X >= cw || Y >= ch || Z >= n) continue;
        const k = (Z * ch + Y) * cw + X;
        if (mat[k] && !seen[k]) {
          seen[k] = 1;
          todo.push(k);
        }
      }
    }
    out.push(p);
  }
  return out.sort((a, b) => b.size - a.size);
}

const cars = [...discoverLooks().values()].filter((m) => m.look.kind === 'car');

describe('every car is drawn in one piece', () => {
  it('finds the cars', () => expect(cars.length).toBeGreaterThanOrEqual(11));

  // Joel saw wing mirrors, intakes and handles hanging in the air beside the menu's turning car
  for (const m of cars)
    it(`${m.id}: nothing hangs loose off the body or what sits on its roof`, () => {
      if (m.look.kind !== 'car') return;
      // (the only thing allowed apart is the steering wheel, inside the glass)
      const loose = pieces(m.look.body)
        .slice(1)
        .filter((p) => !(p.mats.size === 1 && p.mats.has('under') && p.size < 120))
        // (a texel or two of a lip at an arch's edge cannot be seen)
        .filter((p) => p.size > 4)
        .map(
          (p) => `${p.size} texels of ${[...p.mats].join('/')} at ${p.at.map((v) => v.toFixed(1))}`,
        );
      expect(loose).toEqual([]);
      // what sits on the roof stands on it: every piece of it reaches down to the roof
      const top = pieces(m.look.top).filter((p) => p.foot > 0);
      expect(top.map((p) => `${p.size} at ${p.at.map((v) => v.toFixed(1))}`)).toEqual([]);
    });
});
