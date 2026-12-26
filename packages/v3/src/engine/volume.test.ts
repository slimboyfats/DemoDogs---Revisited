import { describe, expect, it, test } from 'vitest';
import { M } from './materials';
import { Fine, finely, Volume } from './volume';

test('a shape is asked about the middle of every cell', () => {
  const v = new Volume(4, 4, 4).shape((x) => (x < 2 ? M.red : 0));
  expect(v.count()).toBe(32);
  expect(v.get(1, 0, 0)).toBe(M.red);
  expect(v.get(2, 0, 0)).toBe(0);
});

test('one that says in which box it is only asked about that', () => {
  const v = new Volume(9, 8, 7);
  let asked = 0;
  v.shape(
    (x, y, z) => {
      asked++;
      return Math.floor(x) + Math.floor(y) * 10 + Math.floor(z);
    },
    [2, 3, 1, 5, 5, 4],
  );
  expect(asked).toBe(3 * 2 * 3);
  expect(v.get(4, 3, 2)).toBe(4 + 30 + 2);
  expect(v.count()).toBe(asked);
});

test('a rod is round, along any of the three ways, and ends at the edge of the box', () => {
  const cut = (axis: 0 | 1 | 2): Volume =>
    new Volume(12, 12, 12).rod(axis, 2, 40, 6, 6, 4, M.steel);
  const [a, b, c] = [cut(0), cut(1), cut(2)];
  expect(a.count()).toBe(52 * 10);
  expect(b.count()).toBe(a.count());
  expect(c.count()).toBe(a.count());
  expect(a.get(1, 6, 6)).toBe(0);
  expect(a.get(2, 6, 6)).toBe(M.steel);
  expect(b.get(6, 11, 6)).toBe(M.steel);
  expect(c.get(2, 2, 6)).toBe(0);
});

test('outside the box there is nothing, and nothing can be put there', () => {
  const v = new Volume(2, 2, 2);
  v.set(-1, 0, 0, M.red);
  v.set(0, 2, 0, M.red);
  expect(v.count()).toBe(0);
  expect(v.get(9, 0, 0)).toBe(0);
});

test('a pair stands the same way on both sides of the middle', () => {
  const v = new Volume(3, 10, 3).pair(0, 2, 0, 3, 4, 1, M.red);
  for (let y = 0; y < 10; y++) expect(v.get(1, y, 0)).toBe(v.get(1, 9 - y, 0));
  expect(v.count()).toBe(12);
});

test('paint colours what is there and adds nothing', () => {
  const v = new Volume(3, 3, 3).box(0, 0, 0, 1, 3, 3, M.red);
  v.paint(() => M.black);
  expect(v.count()).toBe(9);
  expect(v.get(0, 1, 1)).toBe(M.black);
});

test('a stamp leaves its empty cells out, and a copy is a thing of its own', () => {
  const stamp = new Volume(2, 1, 1);
  stamp.set(1, 0, 0, M.white);
  const v = new Volume(4, 1, 1).box(0, 0, 0, 4, 1, 1, M.red);
  const copy = v.clone();
  v.stamp(stamp, 1, 0, 0);
  expect([...v.cells]).toEqual([M.red, M.red, M.white, M.red]);
  expect(copy.get(2, 0, 0)).toBe(M.red);
});

test('a block is bare when one of its six neighbours is gone', () => {
  const v = new Volume(5, 5, 5).box(0, 0, 0, 5, 5, 5, M.red);
  expect(v.bare(2, 2, 2)).toBe(false);
  v.set(2, 2, 3, 0);
  expect(v.bare(2, 2, 2)).toBe(true);
});

test('in coarse a thing keeps its shape and its colours', () => {
  const v = new Volume(8, 8, 8).box(0, 0, 0, 8, 8, 4, M.red).box(0, 0, 4, 4, 8, 8, M.white);
  const c = v.coarse(4);
  expect([c.sx, c.sy, c.sz]).toEqual([2, 2, 2]);
  expect([...c.cells]).toEqual([M.red, M.red, M.red, M.red, M.white, 0, M.white, 0]);
});

/** The same thing half as fine, said as plainly as can be. */
const half = (v: Volume): Volume =>
  new Volume(Math.ceil(v.sx / 2), Math.ceil(v.sy / 2), Math.ceil(v.sz / 2)).shape((x, y, z) => {
    const [a, b, c] = [x, y, z].map((n) => Math.floor(n) * 2) as [number, number, number];
    const lump = [7, 6, 5, 4, 3, 2, 1, 0]
      .map((k) => v.get(a + (k & 1), b + ((k >> 1) & 1), c + (k >> 2)))
      .filter((m) => m);
    const alike = (m: number): number => lump.filter((o) => o === m).length;
    const most = lump.find((m) => lump.every((o) => alike(o) <= alike(m)));
    return lump.length < 2 ? 0 : most!;
  });

test('half as fine it has whatever most of each lump is made of, of odd sizes too', () => {
  const some = [0, 0, M.red, M.red, M.white, M.pane, M.steel];
  for (const [x, y, z] of [
    [8, 6, 4],
    [7, 9, 5],
    [1, 1, 3],
  ] as const) {
    let n = 7;
    const v = new Volume(x, y, z).shape(() => some[(n = (n * 75 + 74) % 65537) % some.length]!);
    // and a lump of one thing among all that
    v.box(2, 2, 2, 6, 4, 4, M.black);
    expect([...v.halved().cells]).toEqual([...half(v).cells]);
  }
});

test('a box between two blocks goes to the nearer one, and never past the edge', () => {
  const v = new Volume(6, 6, 6).box(0.5, 1.4, 0, 3.6, 2.6, 1, M.red);
  expect(v.count()).toBe(3 * 2);
  for (const x of [1, 2, 3]) for (const y of [1, 2]) expect(v.get(x, y, 0)).toBe(M.red);
  expect(new Volume(4, 4, 4).box(-3, 2, 2, 9, 9, 9, M.red).count()).toBe(4 * 2 * 2);
  expect(new Volume(4, 4, 4).box(5, 0, 0, 9, 4, 4, M.red).count()).toBe(0);
});

describe('sculpted three times as fine', () => {
  /** What it is like and in how many blocks that comes to, and what it is with blocks of the usual size. */
  const both = (make: () => Volume): readonly [fine: Volume, usual: Volume, blocks: number] => {
    const fine = finely(3, make);
    expect(fine).toBeInstanceOf(Fine);
    return [(fine as Fine).opened(), make(), fine.count() / 27];
  };

  it('a thing is as big, in blocks a third as wide', () => {
    const [fine, usual] = both(() => new Volume(4, 5, 6));
    expect([fine.sx, fine.sy, fine.sz]).toEqual([12, 15, 18]);
    expect([usual.sx, usual.sy, usual.sz]).toEqual([4, 5, 6]);
    expect(fine).not.toBeInstanceOf(Fine);
  });

  it('what is made of boxes and single blocks is the same', () => {
    const [fine, usual] = both(() => {
      const v = new Volume(12, 10, 8).box(1, 2, 0, 9, 8, 5, M.red).pair(3, 1, 5, 6, 3, 7, M.steel);
      v.set(0, 0, 7, M.white);
      v.set(-1, 3, 3, M.white);
      if (v.get(3, 3, 5) === M.steel) v.set(11, 9, 0, M.black);
      return v;
    });
    for (let z = 0; z < 24; z++)
      for (let y = 0; y < 30; y++)
        for (let x = 0; x < 36; x++) {
          const m = usual.get(Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 3));
          if (fine.get(x, y, z) !== m) expect([x, y, z, fine.get(x, y, z)]).toEqual([x, y, z, m]);
        }
    expect(usual.get(11, 9, 0)).toBe(M.black);
  });

  it('what lies between two blocks lies there', () => {
    const [fine] = both(() => new Volume(6, 6, 6).box(0, 0, 0, 2.4, 6, 6, M.red));
    // (seven thirds, and not two blocks)
    expect([fine.get(6, 0, 0), fine.get(7, 0, 0)]).toEqual([M.red, 0]);
  });

  it('what is round is rounder', () => {
    const r = 5.3;
    const [fine, usual, blocks] = both(() => new Volume(14, 14, 4).rod(2, 0, 4, 7, 7, r, M.steel));
    /** How far inside of the circle the middle of a cell is that lies at the edge of it, at the most. */
    const off = (v: Volume, n: number): number => {
      let most = 0;
      for (let y = 0; y < v.sy; y++)
        for (let x = 0; x < v.sx; x++)
          if (v.get(x, y, v.sz >> 1) && v.bare(x, y, v.sz >> 1))
            most = Math.max(most, r - Math.hypot((x + 0.5) / n - 7, (y + 0.5) / n - 7));
      return most;
    };
    expect(off(usual, 1)).toBeGreaterThan(0.6);
    expect(off(fine, 3)).toBeLessThan(off(usual, 1) / 2);
    expect(Math.abs(blocks - Math.PI * r * r * 4)).toBeLessThan(6);
  });

  it('a shape is asked about the middles of the cells of a block, all of them where it is not of one thing', () => {
    const asked = [0, 0, 0];
    const fine = finely(3, () =>
      // the first is of one thing, there is nothing in the second, and an edge goes through the third
      new Volume(3, 1, 1).shape((x, y) => {
        const block = Math.floor(x);
        asked[block]!++;
        expect([1, 3, 5]).toContain(+((x - block) * 6).toFixed(6));
        return x < 1 || (x > 2 && y < 0.4) ? M.red : 0;
      }),
    );
    expect(asked.slice(0, 2)).toEqual([9, 9]);
    expect(asked[2]).toBeGreaterThanOrEqual(27);
    expect(fine.count()).toBe(27 + 9);
  });

  it('paint is asked about nothing but what there is', () => {
    finely(3, () => {
      const v = new Volume(4, 3, 3).box(0, 0, 0, 1.4, 3, 3, M.red);
      const n = v.count();
      v.paint(
        (x, _y, _z, was) => (expect(was).toBe(M.red), expect(x).toBeLessThan(4 / 3), M.black),
      );
      expect(v.count()).toBe(n);
      expect([...v.cells].filter((m) => m === M.black)).toHaveLength(n);
    });
  });

  it('it is the same whichever way it was made before', () => {
    const c = 6.2;
    const ball: Parameters<Volume['shape']>[0] = (x, y, z, was) =>
      Math.hypot(x - c, y - c, z - c) < 4.4 ? M.steel : was;
    const stripes: Parameters<Volume['paint']>[0] = (x, _y, z, was) =>
      Math.floor(x + z / 3) % 3 ? was : M.red;
    /** Of nothing that one knows to be of one thing. */
    const plain = (v: Volume): Volume => {
      const all = new Volume(12, 12, 12);
      all.stamp(new Volume(12, 12, 12).box(0, 0, 0, 12, 12, 12, M.white), 0, 0, 0);
      return all.shape(() => 0).stamp(v, 0, 0, 0);
    };
    const [one] = both(() =>
      new Volume(12, 12, 12).shape(ball).box(5, 0, 0, 6.6, 12, 12, 0).paint(stripes),
    );
    const [two] = both(() =>
      plain(new Volume(12, 12, 12).shape(ball))
        .box(5, 0, 0, 6.6, 12, 12, 0)
        .paint(stripes),
    );
    expect([...one.cells].join()).toBe([...two.cells].join());
  });

  it('a stamp and a copy are as fine as what they are of', () => {
    const [fine, usual] = both(() => {
      const knob = new Volume(3, 3, 3).rod(0, 0, 3, 1.5, 1.5, 1.4, M.steel);
      return new Volume(9, 5, 5).box(0, 0, 0, 9, 5, 1, M.red).stamp(knob, 2, 1, 1).clone();
    });
    expect(fine.get(2 * 3 + 4, 1 * 3 + 4, 1 * 3 + 4)).toBe(M.steel);
    // (a corner of the knob is no part of it: what was there is there yet)
    expect(fine.get(2 * 3, 1 * 3, 1 * 3)).toBe(0);
    expect(fine.get(2 * 3, 1 * 3, 2)).toBe(M.red);
    expect(usual.get(3, 2, 2)).toBe(M.steel);
  });

  it('a rod from one place to another goes there', () => {
    const [fine, , blocks] = both(() => {
      const v = new Volume(20, 20, 20).box(0, 0, 0, 5, 20, 20, M.red);
      v.tube([3, 3, 3], [16, 15, 14], 1.5, M.steel, true);
      return v;
    });
    expect(fine.get(48 - 1, 45 - 1, 42 - 1)).toBe(M.steel);
    expect(fine.get(9, 9, 9)).toBe(M.red);
    expect(blocks).toBeGreaterThan(2000 + 90);
    expect(blocks).toBeLessThan(2000 + 150);
  });

  it('is for as long as somebody asks for it, whatever goes wrong', () => {
    expect(() =>
      finely(3, () => {
        throw new Error('no');
      }),
    ).toThrow('no');
    expect(new Volume(1, 1, 1)).not.toBeInstanceOf(Fine);
    finely(2, () => {
      expect(finely(3, () => new Volume(1, 1, 1).cells.length)).toBe(27);
      expect(new Volume(1, 1, 1).cells.length).toBe(8);
    });
  });
});
