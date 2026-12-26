import { describe, expect, it } from 'vitest';
import { EDGE, EVEN, TELLS, TURNED } from './edges';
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
    expect(TELLS).toBeLessThanOrEqual(1);
    expect((TELLS * 255) % light).toBeCloseTo(0);
  });

  it('is read with one sum for each side', () => {
    const turned = (v: number): number => {
      const at = v / light;
      return Math.max((at - Math.floor(at)) * light - TURNED.mark, 0);
    };
    /** How much of the one lies in the other, in steps: `off` of them is the edge from the middle of the
     * point that tells of it, on the side `of`. */
    const beyond = (off: number): number => Math.max(steps / 2 - off - 0.5, 0);
    const this_side = (off: number): number => Math.max(off + 0.5 - steps / 2, 0);
    for (let told = 0; told < light; told++)
      for (const lit of [0, 1, lights])
        for (const [i] of sides.entries()) {
          const [of, off] = [Math.floor((told - 1) / steps), (told - 1) % steps];
          const says = told > 0 && told < EVEN;
          const all = told + lit * light;
          const what = `${told} at ${sides[i]!}`;
          // an edge of its own on that side, and one of the point over there on the side that is here
          expect(turned(TURNED.own[i]! - all), what).toBeCloseTo(
            says && of === i ? beyond(off) : 0,
          );
          expect(turned(all + TURNED.theirs[i]!), what).toBeCloseTo(
            says && of === (i ^ 1) ? this_side(off) : 0,
          );
        }
  });

  it('is told by all that moves', () => {
    const all = {
      block: S.blockFS(false),
      far: S.FAR_FS,
      print: S.PRINT_FS,
      cube: S.CUBE_FS,
      puff: PUFF_FS,
      motes: MOTES_FS,
    };
    for (const [name, fs] of Object.entries(all)) {
      const said = [...fs.matchAll(/(?:o_color =|return) vec4\([^;]*;/g)].at(-1)![0];
      expect(said, name).toMatch(/(says\([^;]*gl_FragCoord\.xy|ends\([^;]*)\)\);$/);
      expect(fs, name).toContain(name === 'print' ? 'rimmed(' : 'edged(');
    }
  });
});
