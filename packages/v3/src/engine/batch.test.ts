import { expect, test } from 'vitest';
import { Batch, SIDES, type Call } from './batch';
import { Program } from './gl';
import { chain, rotation, translation, type Mat4 } from './math';
import { PASS, RUN, type Handle, type Page, Store } from './store';

/** What a graphics chip is told to draw: whose rectangles, by where the thing stands, and which. */
interface Drawn {
  readonly x: number;
  readonly own: number[];
  readonly from: number;
  readonly n: number;
}

/** A graphics chip that has the table as it is sent, and reads it as the shaders do (`TAKEN`). */
function chip(): { gl: WebGL2RenderingContext; program: Program; drawn: Drawn[][] } {
  let table = new Float32Array(0);
  let runs = 0;
  const drawn: Drawn[][] = [];
  const all: Record<string, unknown> = {
    texSubImage2D: (...a: unknown[]) => (table = (a[8] as Float32Array).slice()),
    getUniformLocation: (_: unknown, name: string) => name,
    uniform1i: (name: string, v: number) => {
      if (name === 'u_runs') runs = v;
    },
    drawElementsInstanced: (_: number, corners: number, _type: number, _at: number, n: number) => {
      const l: Drawn[] = [];
      for (let r = runs; r < runs + n; r++) {
        const more = table[r * 2 + 1]!;
        const o = Math.floor(more / 64) * 16;
        l.push({
          x: table[o + 3]!,
          own: [...table.subarray(o + 12, o + 16)],
          from: table[r * 2]!,
          n: more % 64,
        });
        expect(more % 64).toBeLessThanOrEqual(corners / 6);
      }
      drawn.push(l);
    },
  };
  const gl = new Proxy({}, { get: (_, name: string) => all[name] ?? (() => ({})) });
  const program = new Program(gl as WebGL2RenderingContext, 'tried', '', '', {});
  return { gl: gl as WebGL2RenderingContext, program, drawn };
}

const page = (id: number): Page => ({ id }) as unknown as Page;
const [one, other] = [page(0), page(1)];

/** A mesh with so many rectangles on each of its sides: up, south, east, west, north, down. */
function mesh(each: number[], on: Page = one, first = 1000): Handle {
  const sides = each.reduce((l, n) => [...l, l.at(-1)! + n], [0]);
  return {
    ...{ page: on, first, count: sides.at(-1)!, sides, base: 0, faces: 1 },
    ...{ middle: [5, 5, 5], reach: 9, passes: PASS.all, order: on.id, glass: null },
    ...{ heads: new Int32Array(2).fill(-1), near: 0, most: 0, seen: 0 },
  } as unknown as Handle;
}

const at = (x: number, turned = 0): Mat4 => chain(translation(x, 0, 0), rotation(2, turned));
const south = { at: [0, -1000, 1000] } as const;

/** Pick once and have it drawn. */
function drawn(fill: (b: Batch) => Call[]): { calls: readonly Call[]; drawn: Drawn[][] } {
  const { gl, program, drawn: l } = chip();
  const b = new Batch(gl, new Store(gl), 0);
  const calls = fill(b);
  b.send(3);
  b.show(program, calls);
  return { calls, drawn: l };
}

test('what is long is cut up, and all there is on a page is one call', () => {
  const l = drawn((b) => {
    b.draw(mesh([RUN * 2 + 6, 0, 0, 0, 0, 0]), at(1));
    b.draw(mesh([3, 0, 0, 0, 0, 0], one, 50), at(2));
    b.all(PASS.picture);
    return b.pick(PASS.picture, south);
  });
  expect(l.drawn).toHaveLength(1);
  expect(l.drawn[0]!.map(({ x, from, n }) => [x, from, n])).toEqual([
    [1, 1000, RUN],
    [1, 1000 + RUN, RUN],
    [1, 1000 + RUN * 2, 6],
    [2, 50, 3],
  ]);
});

test('each thing shows the sides it is seen from, however it is turned', () => {
  const l = drawn((b) => {
    const h = mesh([40, 40, 0, 0, 40, 0]);
    b.draw(h, at(1));
    b.draw(h, at(2, Math.PI));
    b.all(PASS.picture);
    return b.pick(PASS.picture, south);
  });
  const of = (x: number): number[] => {
    const mine = l.drawn[0]!.filter((d) => Math.round(d.x) === x);
    return mine.flatMap((d) => Array.from({ length: d.n }, (_, i) => d.from - 1000 + i));
  };
  // up and south; the other one, turned round, up and what is its north
  expect(of(1).sort((a, b) => a - b)).toEqual(Array.from({ length: 80 }, (_, i) => i));
  expect(of(2).sort((a, b) => a - b)).toEqual([
    ...Array.from({ length: 40 }, (_, i) => i),
    ...Array.from({ length: 40 }, (_, i) => 80 + i),
  ]);
});

test('each page is a call of its own, as long as the longest of its runs', () => {
  const { calls } = drawn((b) => {
    b.draw(mesh([5, 0, 0, 0, 0, 0], other), at(1));
    b.draw(mesh([90, 0, 0, 0, 0, 0], one), at(2));
    b.draw(mesh([7, 0, 0, 0, 0, 0], other, 200), at(3));
    b.group();
    b.all(PASS.picture);
    return b.pick(PASS.picture, south);
  });
  expect(calls.map((c) => [c.page.id, c.n, c.long])).toEqual([
    [0, 3, RUN],
    [1, 2, 7],
  ]);
});

test('level squares of the ground are told of one by one, and other things as if nothing were told', () => {
  const l = drawn((b) => {
    const square = mesh([1, 0, 0, 0, 0, 0], one, 70);
    b.own.set([9, 8, 7, 6]);
    b.draw(mesh([4, 2, 0, 0, 0, 0]), at(5));
    expect(b.level(square, translation(64, 0, 0), 3)).toBe(true);
    expect(b.level(square, translation(128, 0, 0), 4)).toBe(true);
    b.all(PASS.picture);
    const plain = b.pick(PASS.picture, south, { plain: true, sides: SIDES.rest });
    const tops = b.pick(PASS.picture, south, { sides: SIDES.top });
    b.levels(tops);
    return [...plain, ...tops];
  });
  expect(l.drawn).toEqual([
    [{ x: 5, own: [1, 1, 1, 0], from: 1004, n: 2 }],
    [{ x: 5, own: [9, 8, 7, 6], from: 1000, n: 4 }],
    [
      { x: 64, own: [64, 0, 0, 3], from: 70, n: 1 },
      { x: 128, own: [128, 0, 0, 4], from: 70, n: 1 },
    ],
  ]);
});

test('one lot after another goes in the same table, more of them than there was room for', () => {
  const { gl, program, drawn: l } = chip();
  const b = new Batch(gl, new Store(gl), 1);
  for (let turn = 0; turn < 2; turn++) {
    const lots: Call[][] = [];
    for (let k = 0; k < 3; k++) {
      const h = mesh([RUN + 1, 0, 0, 0, 0, 0], one, 100 * k);
      for (let i = 0; i < 400; i++) b.draw(h, at(k * 1000 + i));
      b.all(PASS.sun);
      lots.push(b.pick(PASS.sun, { at: [0, 0, 1], far: true }));
      b.clear();
    }
    b.send(3);
    l.length = 0;
    for (const calls of lots) b.show(program, calls);
    expect(l.map((d) => d.length)).toEqual([800, 800, 800]);
    l.forEach((d, k) => {
      expect(new Set(d.map(({ x }) => x)).size).toBe(400);
      expect(d.every(({ x, from }) => Math.floor(x / 1000) === k && from >= 100 * k)).toBe(true);
    });
  }
});
