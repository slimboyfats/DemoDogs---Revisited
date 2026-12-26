import { expect, test } from 'vitest';
import { Batch, WIDE, type Call } from './batch';
import { chain, rotation, scaling, translation, type Mat4, type Vec3 } from './math';
import { Sites, type Site } from './sites';
import { PASS, RUN, Store, type Handle, type Page } from './store';

/** A graphics chip that has the tables as they are sent, by what is bound just then, and counts how often. */
function chip(): { gl: WebGL2RenderingContext; tables: Map<unknown, Float32Array>; sent: number } {
  const all = { tables: new Map<unknown, Float32Array>(), sent: 0 };
  let bound: unknown = null;
  const does: Record<string, unknown> = {
    bindTexture: (_: unknown, tex: unknown) => (bound = tex),
    texSubImage2D: (...a: unknown[]) => {
      const [x, y, w, h] = a.slice(2, 6) as [number, number, number, number];
      const from = (a[9] as number | undefined) ?? 0;
      const table = all.tables.get(bound) ?? new Float32Array(WIDE * 4 * 256);
      all.tables.set(bound, table);
      for (let r = 0; r < h; r++) {
        const row = from + r * w * 4;
        table.set((a[8] as Float32Array).subarray(row, row + w * 4), ((y + r) * WIDE + x) * 4);
      }
      all.sent++;
    },
  };
  const gl = new Proxy({}, { get: (_, name: string) => does[name] ?? (() => ({})) });
  return Object.assign(all, { gl: gl as WebGL2RenderingContext });
}

const page = (id: number, far = false): Page => ({ id, far }) as unknown as Page;
const near = page(0);
const afar = page(1, true);

/** A mesh with so many rectangles on each of its sides: up, south, east, west, north, down. */
function mesh(each: number[], first = 1000, on = near, glass: Handle | null = null): Handle {
  const sides = each.reduce((l, n) => [...l, l.at(-1)! + n], [0]);
  return {
    ...{ page: on, first, count: sides.at(-1)!, sides, base: 0, faces: 1, glass },
    ...{ middle: [5, 5, 5], reach: 9, passes: PASS.far, order: on.id },
    ...{ heads: new Int32Array(2).fill(-1), near: 0, most: 0, seen: 0 },
  } as unknown as Handle;
}

const at = (x: number, y: number, turned = 0): Mat4 =>
  chain(translation(x, y, 0), rotation(2, turned));

/** What the chip is told to draw by some calls: whose rectangles, how many blocks go to one, and which. */
function told(c: ReturnType<typeof chip>, b: Batch, calls: readonly Call[]): number[][][] {
  b.send(3);
  const table = c.tables.get(b.tex)!;
  // the runs begin on a row of their own, and here no thing was told of before them
  return calls.map(({ first, n, long }) =>
    Array.from({ length: n }, (_, i) => {
      const [from, word] = [table[(first + i) * 2]!, table[(first + i) * 2 + 1]!];
      expect(word % 64).toBeLessThanOrEqual(long);
      return [Math.floor(word / 4096), (Math.floor(word / 64) % 64) / 4, from, word % 64];
    }),
  );
}

const rectangles = (runs: number[][]): number[] =>
  runs.flatMap(([, , from, n]) => Array.from({ length: n! }, (_, i) => from! + i));

/** And which rectangles that comes to for some of those things. */
function drawn(c: ReturnType<typeof chip>, sites: Sites, ...all: Site[]): number[] {
  const b = new Batch(c.gl, new Store(c.gl), 0);
  sites.clear();
  for (const s of all) sites.put(s);
  return told(c, b, sites.calls(b)).flatMap(rectangles);
}

test('one sees of what stands there what a picture would have of it, or a little more', () => {
  for (const turned of [0, 0.7, Math.PI / 2, 4])
    for (const eye of [
      [0, -900, 300],
      [700, 500, 80],
      [-20, 40, 900],
    ] as const) {
      const c = chip();
      const b = new Batch(c.gl, new Store(c.gl), 0);
      const h = mesh([40, 41, 42, 43, 44, 45]);
      const m = at(100, 50, turned);
      const sites = new Sites(c.gl, 21);
      const site = sites.of(m)!;
      site.begins(h, null, 100, 50, 10, eye);
      site.shows(h, 2);
      // (the way it was done, and what moves still is)
      b.draw(h, chain(m, scaling(2)));
      b.all(PASS.far);
      const was = b.pick(PASS.far, { at: eye });
      expect(was).toHaveLength(1);
      const { tally } = b;
      const mine = new Set(drawn(c, sites, site));
      expect(mine.size).toBeGreaterThanOrEqual(tally.rectangles);
      expect(mine.size).toBeLessThan(tally.rectangles + 90);
    }
});

test('what there is of a thing holds until it looks another way or the eye has gone some way', () => {
  const c = chip();
  const sites = new Sites(c.gl, 21);
  const site = sites.of(at(0, 0))!;
  const [fine, two, four] = [
    mesh([4, 0, 0, 0, 0, 0], 100),
    mesh([2, 0, 0, 0, 0, 0], 200),
    mesh([1, 0, 0, 0, 0, 0], 300),
  ];
  const looks = [
    { size: 2, n: 2, h: two },
    { size: 4, n: 4, h: four },
  ];
  const eye: Vec3 = [0, -1600, 0];
  expect(site.holds(fine, looks, 1.5, eye)).toBe(false);
  site.begins(fine, looks, 0, 0, 0, eye);
  site.within(1, Infinity);
  site.as(looks, 1.5);
  expect(drawn(c, sites, site)).toEqual([200, 201]);
  for (const least of [1.01, 1.5, 2]) expect(site.holds(fine, looks, least, eye)).toBe(true);
  for (const least of [1, 2.01, 9]) expect(site.holds(fine, looks, least, eye)).toBe(false);
  expect(site.holds(four, looks, 1.5, eye)).toBe(false);
  expect(site.holds(fine, null, 1.5, eye)).toBe(false);
  expect(site.holds(fine, looks, 1.5, [60, -1550, 20])).toBe(true);
  expect(site.holds(fine, looks, 1.5, [0, -1500, 100])).toBe(false);
  // the last of them does for whatever is bigger
  site.begins(fine, looks, 0, 0, 0, eye);
  site.as(looks, 9);
  expect(drawn(c, sites, site)).toEqual([300]);
  for (const least of [2.01, 50]) expect(site.holds(fine, looks, least, eye)).toBe(true);
});

test('the runs go in two calls to a page, those that are short in the other, what is nearer first', () => {
  const c = chip();
  const b = new Batch(c.gl, new Store(c.gl), 0);
  const sites = new Sites(c.gl, 21);
  const eye: Vec3 = [0, 0, 500];
  const glass = mesh([3, 0, 0, 0, 0, 0], 7000, near);
  const stand = (x: number, h: Handle, n: number): Site => {
    const site = sites.of(at(x, 0))!;
    site.begins(h, null, x, 0, 0, eye);
    site.shows(h, n);
    sites.put(site);
    return site;
  };
  expect(stand(2900, mesh([RUN + 5, 0, 0, 0, 0, 0], 100, afar), 4).glass).toBeNull();
  stand(700, mesh([20, 0, 0, 0, 0, 0], 300, afar), 1.25);
  // (what one sees through is not among them: that is drawn with all other glass)
  expect(stand(90, mesh([9, 0, 0, 0, 0, 0], 500, near, glass), 1).glass).toEqual({
    h: glass,
    n: 1,
  });
  const calls = sites.calls(b);
  expect(calls.map(({ page, n, long }) => [page.id, n, long])).toEqual([
    [0, 1, 9],
    [1, 2, RUN],
    [1, 1, 5],
  ]);
  expect(told(c, b, calls)).toEqual([
    [[2, 1, 500, 9]],
    [
      [1, 1.25, 300, 20],
      [0, 4, 100, RUN],
    ],
    [[0, 4, 100 + RUN, 5]],
  ]);
  // and none of it is there in the next picture
  sites.clear();
  expect(sites.calls(b)).toEqual([]);
});

test('of a mesh that is no more nothing is drawn, nor of what does not stand there any more', () => {
  const c = chip();
  const b = new Batch(c.gl, new Store(c.gl), 0);
  const sites = new Sites(c.gl, 21);
  const [one, other] = [mesh([5, 0, 0, 0, 0, 0], 100), mesh([6, 0, 0, 0, 0, 0], 200)];
  const all = [one, other, other].map((h, i) => {
    const site = sites.of(at(i * 100, 0))!;
    site.begins(h, null, i * 100, 0, 0, [0, 0, 500]);
    site.shows(h, 1);
    sites.put(site);
    return site;
  });
  sites.forget(one);
  sites.gives(all[2]!);
  expect(told(c, b, sites.calls(b)).map(rectangles)).toEqual([[200, 201, 202, 203, 204, 205]]);
});

test('what is worked out anew over and over leaves nothing behind, and nothing of the others is lost', () => {
  const c = chip();
  const sites = new Sites(c.gl, 21);
  const looks = [mesh([RUN * 2 + 3, 0, 0, 0, 0, 0], 100), mesh([7, 0, 0, 0, 0, 0], 900)];
  const all = Array.from({ length: 300 }, (_, i) => sites.of(at(i, 0))!);
  const show = (s: Site, k: number): void => {
    s.begins(looks[k]!, null, 0, 0, 0, [0, 0, 500]);
    s.shows(looks[k]!, 1);
  };
  for (const s of all) show(s, 0);
  // the first of them stays as it is all the while
  for (let turn = 1; turn < 90; turn++) for (const s of all.slice(1)) show(s, turn % 2);
  const both = [looks[0]!, looks[1]!].map(({ first, count }) =>
    Array.from({ length: count }, (_, i) => first + i),
  );
  const sorted = (l: number[]): number[] => l.sort((a, b) => a - b);
  expect(sorted(drawn(c, sites, all[0]!))).toEqual(both[0]);
  expect(sorted(drawn(c, sites, all[299]!))).toEqual(both[1]);
  expect(drawn(c, sites, ...all)).toHaveLength(both[0]!.length + 299 * both[1]!.length);
});

test('the chip hears of each place once, and what one had goes to the next', () => {
  const c = chip();
  const sites = new Sites(c.gl, 21);
  const all = Array.from({ length: 300 }, (_, i) => sites.of(at(i, 2 * i, i))!);
  const tex = sites.send();
  expect(c.sent).toBe(1);
  sites.send();
  expect(c.sent).toBe(1);
  const table = c.tables.get(tex)!;
  for (const i of [0, 7, 63, 64, 299]) {
    const m = at(i, 2 * i, i);
    const o = all[i]!.at * 16;
    expect([...table.subarray(o, o + 4)]).toEqual([m[0], m[4], m[8], m[12]]);
    expect([...table.subarray(o + 4, o + 8)]).toEqual([m[1], m[5], m[9], m[13]]);
  }
  sites.gives(all[64]!);
  const next = sites.of(at(5000, 1))!;
  expect(next.at).toBe(64);
  sites.send();
  expect(c.sent).toBe(2);
  expect(table[64 * 16 + 3]).toBe(5000);
  expect(table[63 * 16 + 3]).toBe(63);
  // there is an end to it
  let n = 300;
  while (sites.of(at(0, 0))) n++;
  expect(n).toBe(4096);
});
