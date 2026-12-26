import { describe, expect, test } from 'vitest';
import { M, materialTable } from './materials';
import { translation, type Mat4 } from './math';
import { Plain, POINT, pointsOf, rowsOf, type Floor, type Rows } from './plain';

/** A chip that does nothing, but writes down how big each stretch is that it is sent, in points. */
const sent: (readonly [wide: number, high: number])[] = [];
const gl = new Proxy({} as WebGL2RenderingContext, {
  get: (_, what) =>
    what === 'texSubImage2D'
      ? (...a: number[]) => sent.push([a[4]!, a[5]!])
      : what === 'createTexture'
        ? () => ({})
        : /^[A-Z]/.test(String(what))
          ? 1
          : () => null,
});
const whole = { x0: -64, y0: 0, x1: 64, y1: 64 };
const [WIDE, HIGH] = pointsOf(whole);

/** Another thing in every block, in patches three blocks wide. */
const floor: Floor = (x, y) =>
  [M.grass, M.sand, M.snow][(Math.floor(x / 3) + Math.floor(y / 3) * 2 + 900) % 3]! + 8 * 256;

const flat = (r: number, g: number, b: number): Rows => ({
  from: 0,
  colours: Uint8Array.from({ length: WIDE * HIGH * 4 }, (_, i) => [r, g, b, 255][i & 3]!),
  quick: false,
});

/** One point of the picture: its colour, and whether the sun gets there. */
const point = (p: Plain, i: number, j: number): number[] => {
  const all = Reflect.get(p, 'points') as Uint8Array;
  const o = (i + j * WIDE) * 4;
  return [...all.subarray(o, o + 4)];
};

describe('the ground from afar', () => {
  test('is looked over in strips, which are what a look at all of it gives', () => {
    const all = rowsOf(floor, whole, 0, HIGH);
    expect(all.colours.length).toBe(WIDE * HIGH * 4);
    for (const quick of [false, true]) {
      const once = rowsOf(floor, whole, 0, HIGH, quick);
      const strips = [0, 6].map((from) => rowsOf(floor, whole, from, from ? HIGH - 6 : 6, quick));
      expect([...strips[0]!.colours, ...strips[1]!.colours]).toEqual([...once.colours]);
    }
    // a point is what its four places are on average
    const paint = materialTable();
    const [i, j] = [5, 3];
    const four = [0, 2].flatMap((v) =>
      [0, 2].map((u) => {
        const f = floor(whole.x0 + i * POINT + 0.5 + u, whole.y0 + j * POINT + 0.5 + v);
        return paint[((3 + (f >> 8)) * 256 + (f & 255)) * 4]!;
      }),
    );
    expect(all.colours[(i + j * WIDE) * 4]).toBe(Math.floor(four.reduce((a, b) => a + b) / 4));
  });

  test('at a rough look has one for sixty-four, at the end of a row and of all of them as well', () => {
    // (one that does not come out even)
    const odd = { x0: 0, y0: 0, x1: 84, y1: 44 };
    const [wide, high] = pointsOf(odd);
    const { colours } = rowsOf(floor, odd, 0, high, true, true);
    const quick = rowsOf(floor, odd, 0, high, true).colours;
    const at = (l: Uint8Array, i: number, j: number): string =>
      String(l.subarray((i + j * wide) * 4, (i + j * wide) * 4 + 4));
    for (let j = 0; j < high; j++)
      for (let i = 0; i < wide; i++)
        expect(at(colours, i, j)).toBe(at(quick, i - (i % 8), j - (j % 8)));
  });

  test('at a quick look has one colour for four points, and that is one that is there', () => {
    const { colours } = rowsOf(floor, whole, 0, HIGH, true);
    const at = (i: number, j: number): string =>
      colours.subarray((i + j * WIDE) * 4, (i + j * WIDE) * 4 + 4).join(' ');
    const paint = materialTable();
    const there = [M.grass, M.sand, M.snow].map((m) =>
      [...paint.subarray((11 * 256 + m) * 4, (11 * 256 + m) * 4 + 3), 255].join(' '),
    );
    for (let j = 0; j < HIGH; j += 2)
      for (let i = 0; i < WIDE; i += 2) {
        expect(there).toContain(at(i, j));
        for (const [a, b] of [
          [1, 0],
          [0, 1],
          [1, 1],
        ] as const)
          expect(at(i + a, j + b)).toBe(at(i, j));
      }
  });

  test('gets its better colours later, and keeps what happened to it meanwhile', () => {
    const p = new Plain(gl, {});
    p.lay(whole);
    p.put(flat(100, 120, 90));
    const block = { n: 2, cells: Uint8Array.from([0, 0, 0]) };
    const at = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    at[12] = 32;
    at[13] = 32;
    p.shade([0, 0], whole, (_, to) => {
      to(block, at);
    });
    p.burn(-30, 30, 12);
    const [lit, dark, burnt] = [
      [2, 2],
      [24, 8],
      [8, 7],
    ] as [[number, number], [number, number], [number, number]];
    expect(point(p, ...lit)).toEqual([100, 120, 90, 255]);
    expect(point(p, ...dark)).toEqual([100, 120, 90, 0]);
    const black = point(p, ...burnt);
    expect(black[1]).toBeLessThan(90);
    p.refine(flat(160, 170, 80));
    expect(point(p, ...lit)).toEqual([160, 170, 80, 255]);
    expect(point(p, ...dark)).toEqual([160, 170, 80, 0]);
    expect(point(p, ...burnt)).toEqual(black);
    // and under what burnt lies the better one
    p.mend(-30, 30, 12);
    expect(point(p, ...burnt)).toEqual([160, 170, 80, 255]);
  });

  test('is as it was before all that when a new round begins', () => {
    const p = new Plain(gl, {});
    p.lay(whole);
    const all = rowsOf(floor, whole, 0, HIGH);
    p.put(all);
    const was = (Reflect.get(p, 'points') as Uint8Array).slice();
    for (const [x, y] of [
      [-60, 2],
      [0, 30],
      [3, 34],
      [61, 63],
    ] as const)
      p.burn(x, y, 17);
    // one of them is filled in again: nothing changes about it that lies under another
    p.mend(0, 30, 17);
    expect(point(p, 16, 7)).toEqual([...was.subarray((16 + 7 * WIDE) * 4, (17 + 7 * WIDE) * 4)]);
    expect(Reflect.get(p, 'points')).not.toEqual(was);
    p.anew();
    expect(Reflect.get(p, 'points')).toEqual(was);
    // and what burnt then does not come back with the better colours
    p.refine(flat(1, 2, 3));
    expect(point(p, 2, 1)).toEqual([1, 2, 3, 255]);
  });

  test('goes to the chip in small stretches where it changed, and the better colours one by one', () => {
    const big = { x0: -2048, y0: -1024, x1: 2048, y1: 1024 };
    const [wide, high] = pointsOf(big);
    const p = new Plain(gl, {});
    p.lay(big);
    const rows = (from: number, many: number): Rows => ({
      from,
      colours: new Uint8Array(wide * many * 4).fill(90),
      quick: false,
    });
    const goes = (): readonly (readonly [number, number])[] => {
      sent.length = 0;
      p.send(0, true);
      return sent;
    };
    p.put(rows(0, high));
    expect(goes()).toEqual([[wide, high]]);
    expect(goes()).toEqual([]);
    // two holes at either end of it, and one right beside the first
    p.burn(-1900, -900, 20);
    p.burn(1900, 900, 20);
    p.burn(-1880, -900, 20);
    const all = goes();
    expect(all).toHaveLength(2);
    expect(all.reduce((n, [w, h]) => n + w * h, 0)).toBeLessThan(400);
    // however many there are, it is a handful of them, and none is left out
    for (let k = 0; k < 90; k++) p.burn(((k * 37) % 90) * 44 - 1950, ((k * 53) % 90) * 22 - 960, 9);
    expect(goes().length).toBeLessThan(13);
    p.refine(rows(0, 100));
    p.refine(rows(100, 100));
    p.burn(0, 0, 20);
    expect(goes()).toHaveLength(2);
    expect(goes()).toEqual([[wide, 100]]);
    expect(goes()).toEqual([]);
    // a new round needs all of it at once
    p.refine(rows(0, 100));
    p.anew();
    expect(goes()).toEqual([[wide, high]]);
    expect(goes()).toEqual([]);
  });

  test('goes there a few times a second however much changes, but for a new ground and the first of it', () => {
    const p = new Plain(gl, {});
    p.lay(whole);
    /** In which of so many pictures anything goes there, while something burns in each of them. */
    const pictures = (many: number): readonly number[] => {
      const when: number[] = [];
      for (let k = 0; k < many; k++) {
        p.burn(k, 20, 9);
        sent.length = 0;
        p.send(0);
        if (sent.length) when.push(k);
      }
      return when;
    };
    p.put(flat(9, 9, 9));
    const [first, ...rest] = pictures(60);
    expect(first).toBe(0);
    expect(rest.length).toBeGreaterThan(2);
    expect(rest.length).toBeLessThan(7);
    p.send(0, true);
    p.anew();
    expect(pictures(1)).toEqual([0]);
    // after a while in which nothing happened the next thing is there at once
    p.send(0, true);
    for (let k = 0; k < 30; k++) p.send(0);
    expect(pictures(2)).toEqual([0]);
  });

  test('has one more shadow on it where something comes to stand, and all others stay', () => {
    const [p, q] = [new Plain(gl, {}), new Plain(gl, {})];
    const casts = { n: 4, cells: Uint8Array.from([0, 0, 0, 1, 0, 1, 2, 0, 2, 3, 1, 3]) };
    const at = (x: number, y: number): Mat4 => translation(x, y, 0);
    const [one, two] = [at(-30, 20), at(-26, 24)];
    const all = { x0: -50, y0: 0, x1: 20, y1: 60 };
    for (const o of [p, q]) {
      o.lay(whole);
      o.put(flat(9, 9, 9));
    }
    p.shade([0.5, 0.4], all, (_, to) => {
      to(casts, one);
      to(casts, two);
    });
    q.shade([0.5, 0.4], all, (_, to) => to(casts, one));
    expect(Reflect.get(q, 'points')).not.toEqual(Reflect.get(p, 'points'));
    q.darkens([0.5, 0.4], all, casts, two);
    expect(Reflect.get(q, 'points')).toEqual(Reflect.get(p, 'points'));
  });
});
