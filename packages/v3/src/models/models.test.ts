import { expect, test } from 'vitest';
import { M } from '../engine/materials';
import { car } from './car';
import { CATS } from '../game/cats';
import { GARAGE, MAKES } from '../game/garage';
import { cloud, figure, waves } from './kit';
import { CARGO, cargo, mine } from './pickups';

/** Material numbers run from 1 up. */
const MOST = Math.max(...Object.values(M)) + 1;

const all = [...MAKES, ...CATS].map((make) => ({ ...GARAGE[make].model(), make }));

for (const v of all) {
  test(`${v.make}: every part has blocks, of materials there are, and hangs on one before it`, () => {
    const before = new Set<string>();
    for (const p of v.parts) {
      expect(p.vol.count(), p.name).toBeGreaterThan(0);
      expect(
        p.vol.cells.reduce((a, b) => Math.max(a, b)),
        p.name,
      ).toBeLessThan(MOST);
      if (p.on) expect(before.has(p.on), `${p.name} on ${p.on}`).toBe(true);
      expect(before.has(p.name), p.name).toBe(false);
      before.add(p.name);
      // the engine packs a block's place in ten bits an axis
      expect(Math.max(p.vol.sx, p.vol.sy, p.vol.sz)).toBeLessThan(1024);
    }
  });

  test(`${v.make}: somebody sits in it, and all its rules speak of is there`, () => {
    const has = (name: string): void =>
      expect(
        v.parts.some((p) => p.name === name),
        name,
      ).toBe(true);
    // but for the mice, which run by themselves, and a wagon full of milk
    if (v.make !== 'cat-mouse' && v.make !== 'cat-tanker') has('dog');
    const { spec } = GARAGE[v.make];
    for (const name of [spec.gun.part, spec.big.part, spec.core.part, ...spec.vital, ...spec.safe])
      has(name);
    for (const f of spec.feet) if (f.part) has(f.part);
  });
}

test('a car built twice is the same car', () => {
  const again = car({ paint: M.red, dark: M.redDark, stripe: M.stripe, number: 7 });
  expect(again.parts[0]!.vol.cells).toEqual(all[0]!.parts[0]!.vol.cells);
});

test('a car is slab-sided the same left and right, but for knocks and the hatch', () => {
  const body = all[0]!.parts[0]!.vol;
  let odd = 0;
  for (let z = 0; z < 15; z++)
    for (let y = 0; y < body.sy; y++)
      for (let x = 0; x < body.sx; x++)
        if (!body.get(x, y, z) !== !body.get(x, body.sy - 1 - y, z)) odd++;
  expect(odd).toBe(0);
});

test('figures are drawn from their top left', () => {
  expect(figure(7, 0, 0)).toBe(true);
  expect(figure(7, 0, 4)).toBe(false);
  expect(figure(7, 2, 4)).toBe(true);
  expect(figure(7, 3, 0)).toBe(false);
});

test('every crate is a crate, and tells what is in it by its sign', () => {
  const looks = CARGO.map((c) => cargo(c));
  for (const v of looks) expect([v.sx, v.sy, v.sz]).toEqual([20, 20, 20]);
  expect(new Set(looks.map((v) => v.cells.join())).size).toBe(CARGO.length);
  expect(mine().count()).toBeGreaterThan(200);
});

test('hills of dice are the same whoever asked before, and about where', () => {
  const at = Array.from({ length: 400 }, (_, i) => {
    const n = (i * 7919) % 400;
    return [(n % 20) * 0.37 - 3, Math.floor(n / 20) * 0.41 - 2, n % 5] as const;
  });
  // square by square, and jumping about between them, with other numbers of the same rest between
  const inOrder = [...at].sort(([a, b, c], [d, e, f]) => c - f || b - e || a - d);
  const [one, other] = [inOrder, at].map(
    (l) =>
      new Map(
        l.map(([x, y, z]) => {
          waves(x + 40, y, z + 128);
          cloud(x, y + 9, z + 256);
          return [`${x} ${y} ${z}`, `${waves(x, y, z)} ${cloud(x, y, z + 0.25)}`];
        }),
      ),
  );
  expect(one!.size).toBe(400);
  for (const [k, v] of one!) expect(other!.get(k)).toBe(v);
  // where nothing goes up or down they are one and the same
  for (const [x, y, z] of at) expect(cloud(x, y, z)).toBeCloseTo(waves(x, y, z), 12);
});
