import { describe, expect, it } from 'vitest';
import { numbered } from './numbers';

describe('the numbers of the game where they are used', () => {
  it('has what stands in a table, or goes by a name, right there', () => {
    const was = `const FINALE = { left: 20, times: 2 };
const LATE = 1 / 8;
function late(left, teams) { return left <= (teams ? FINALE.left : LATE); }`;
    expect(numbered(was).split('\n')[2]).toBe(
      'function late(left, teams) { return left <= (teams ? 20 : 0.125); }',
    );
  });

  it('knows tables in tables, numbers under nothing and the parts of a number', () => {
    const was = `const AIR = { falls: { up: -3, down: 4 } };
const a = 5 -AIR.falls.up, b = AIR.falls.down.toFixed(1);`;
    expect(numbered(was).split('\n')[1]).toBe('const a = 5 -(-3), b = (4).toFixed(1);');
  });

  it('has them in lists of names as well', () => {
    const was = `const R = { most: 3, least: 1 };
const N = 7;
const f = () => { const { most, least: low } = R; return { most, low, N, R: R.least }; };`;
    expect(numbered(was).split('\n')[2]).toBe(
      'const f = () => { const most = 3, low = 1; return { most, low, N: 7, R: 1 }; };',
    );
  });

  it('leaves alone what may be another number by and by', () => {
    for (const was of [
      'const A = { n: 1 }; A.n = 2; use(A.n);',
      'const A = { n: 1 }; A.n++; use(A.n);',
      'const A = { n: 1 }; takes(A); use(A.n);',
      'const A = { b: { n: 1 } }; const b = A.b; use(A.b.n);',
      'const A = { n: 1 }; const k = "n"; use(A[k], A.n);',
      'let a = 1; a = 2; use(a);',
      'let a = 1; [a] = [2]; use(a);',
      'let a = 1; for (a of l) use(a);',
      'const A = { get n() { return i++; } }; use(A.n);',
      'const A = { n: 1 }; function f(A) { return A.n; }',
      'const a = 1; { const a = 2; use(a); }',
      'const A = { n: 1 }; use(A?.n); export { A };',
      'import { n as b } from "./b.js"; const n = 1; export { n as c };',
    ])
      expect(numbered(was)).toBe(was);
  });

  it('does not take the name of a part for a number that goes by the same', () => {
    const was = 'const n = 3; const x = { n: 1, m: n }; use(x.n, x[n], class { n = n; });';
    expect(numbered(was)).toBe(
      'const n = 3; const x = { n: 1, m: 3 }; use(x.n, x[3], class { n = 3; });',
    );
  });

  it('writes them down so that nothing of them is lost', () => {
    const was = `const T = { a: 0.1, b: { c: -2.5e-7, d: 3 * 7 }, e: 1e21, f: 1 / 3 };
use(T.a, T.b.c, T.b.d, T.e, T.f);`;
    expect(numbered(was).split('\n')[1]).toBe(
      'use(0.1, (-2.5e-7), 21, 1e+21, 0.3333333333333333);',
    );
  });
});
