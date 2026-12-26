import { describe, expect, it } from 'vitest';
import { unlisted } from './unlisted';

describe('a script without lists that only name several things at once', () => {
  it('names them one after another', () => {
    expect(unlisted('const [a, b] = [x + 1, f(y, z)];')).toBe('const a = x + 1, b = f(y, z);');
    expect(unlisted('let [a, b] = [1, 2], c = 3;')).toBe('let a = 1, b = 2, c = 3;');
  });

  it('puts what is to go in aside first, so that two can change places', () => {
    const swaps = unlisted('let a = 1, b = 2; [a, b] = [b, a]; out(a, b);');
    expect(swaps).toBe('let a = 1, b = 2; { const $0 = b, $1 = a; a = $0; b = $1; } out(a, b);');
    let said: number[] = [];
    // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call
    new Function('out', swaps)((...l: number[]) => (said = l));
    expect(said).toEqual([2, 1]);
  });

  it('goes into what is worked out there, and into what is around it', () => {
    const was =
      'for (const v of l) { [v.x, v.y] = [g(() => { const [p, q] = [1, 2]; return p + q; }), 0]; }';
    expect(unlisted(was)).toBe(
      'for (const v of l) { { const $0 = g(() => { const p = 1, q = 2; return p + q; }), $1 = 0; v.x = $0; v.y = $1; } }',
    );
  });

  it('leaves alone whatever is a list, or not as long as its names', () => {
    for (const was of [
      'const [a, b] = list;',
      'const [a, ...b] = [1, 2, 3];',
      'const [a, b] = [1, 2, 3];',
      'const [a, , b] = [1, 2, 3];',
      'const [a = 1, b] = [x, 2];',
      'const [a, b] = [...l, 2];',
      'const [[a], b] = [x, 2];',
      'const got = ([a, b] = [1, 2]);',
      'y = [a, b] = [1, 2];',
    ])
      expect(unlisted(was)).toBe(was);
  });
});
