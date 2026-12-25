import { describe, expect, it } from 'vitest';
import { EDGE, EVEN } from './edges';
import { MOTES_FS } from './motes';
import { PUFF_FS } from './puffs';
import * as S from './shaders';

describe('what a point tells of its edges', () => {
  const { sides, steps, lights } = EDGE;
  /** What it says for each step of light there is. */
  const light = EVEN + 1;

  it('has room for all of it in the fourth number of a colour', () => {
    // no edge, one at each side and step, and that it is of a side of one colour
    expect(EVEN).toBe(1 + sides.length * steps);
    expect(lights * light + EVEN).toBeLessThanOrEqual(255);
  });

  it('can be told from light that was laid on top', () => {
    // light over light goes no further than white, and what that leaves over is no edge: whoever reads
    // it takes no more than this
    expect((lights + 1) * light).toBeLessThanOrEqual(255);
  });

  it('is told by all that moves', () => {
    const all = {
      block: S.blockFS(false),
      far: S.FAR_FS,
      cube: S.CUBE_FS,
      puff: PUFF_FS,
      motes: MOTES_FS,
    };
    for (const [name, fs] of Object.entries(all)) {
      const said = [...fs.matchAll(/o_color = vec4\([^;]*;/g)].at(-1)![0];
      expect(said, name).toMatch(/says\([^;]*gl_FragCoord\.xy\)\);$/);
      expect(fs, name).toContain('edged(');
    }
  });
});
