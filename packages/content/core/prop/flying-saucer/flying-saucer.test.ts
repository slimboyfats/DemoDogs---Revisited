import { describe, expect, it } from 'vitest';
import { loadContent } from '../../../src/index';
import look from './look';

describe('prop.flying-saucer', () => {
  it('is there to be named in what flies over, and is nothing to hit', () => {
    const def = loadContent().prop.get('prop.flying-saucer')!;
    expect(def.body).toBe('loose');
    expect(def.solid).toBe(false);
  });
  it('is drawn', () => {
    const L = look.look;
    if (L.kind !== 'prop') throw new Error('not a prop');
    let cells = 0;
    for (let z = 0; z < L.part.layers; z++)
      for (let x = -L.part.w / 2 + 0.5; x < L.part.w / 2; x++)
        for (let y = -L.part.h / 2 + 0.5; y < L.part.h / 2; y++)
          if (L.part.fn(x, y, z + 0.5)) cells++;
    expect(cells).toBeGreaterThan(40);
  });
});
