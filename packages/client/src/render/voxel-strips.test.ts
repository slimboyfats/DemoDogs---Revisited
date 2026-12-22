import { describe, expect, it } from 'vitest';
import { loadLooks } from '@demodogs/content';
import type { Part } from '@demodogs/shared';
import { airOf, CAR_DETAIL, DETAIL } from './strips';

/** Every part in the looks, whatever it is a part of, with how finely it is built. */
function partsOf(look: object): Part[] {
  const out: Part[] = [];
  const walk = (o: unknown): void => {
    if (!o || typeof o !== 'object') return;
    const p = o as Partial<Part>;
    if (typeof p.fn === 'function' && p.w && p.h && p.layers) out.push(p as Part);
    for (const v of Object.values(o)) walk(v);
  };
  walk(look);
  return out;
}

describe('strips as the voxel engine reads them', () => {
  it('no part is more cells across than a pixel has room to say (ten bits a side)', () => {
    for (const [id, m] of loadLooks()) {
      const res = m.look.kind === 'car' ? CAR_DETAIL : DETAIL;
      for (const p of partsOf(m.look))
        expect(Math.max(p.w, p.h, p.layers) * res, id).toBeLessThan(1024);
    }
  });

  it('a ray that jumps as far as the air says never jumps over anything solid', () => {
    const [cw, ch, n] = [17, 13, 9];
    const solid = new Uint8Array(cw * ch * n);
    let seed = 5;
    for (let i = 0; i < 14; i++) {
      seed = (seed * 16807) % 2147483647;
      solid[seed % solid.length] = 1;
    }
    const air = airOf(solid, cw, ch, n);
    for (let z = 0; z < n; z++)
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
          const far = air[(z * ch + y) * cw + x]!;
          if (solid[(z * ch + y) * cw + x]) continue;
          let near = Infinity;
          for (let c = 0; c < n; c++)
            for (let b = 0; b < ch; b++)
              for (let a = 0; a < cw; a++)
                if (solid[(c * ch + b) * cw + a])
                  near = Math.min(
                    near,
                    Math.max(Math.abs(a - x), Math.abs(b - y), Math.abs(c - z)),
                  );
          expect(far).toBeGreaterThan(0);
          expect(far).toBeLessThanOrEqual(near);
        }
  });
});
