import { expect, test } from 'vitest';
import { GARAGE, MAKES } from '../game/garage';
import { Rows, STANDS, tint, type Ink, type Print } from './ink';
import { NAVY } from './map';
import { light, Tag } from './tag';

/** Ink that writes down what is written with it: words by their colour, numbers, boxes and signs. */
function ink(): { ink: Ink; said: () => string[] } {
  const said: string[] = [];
  const hex = (c: number): string => (c >>> 0).toString(16).padStart(8, '0');
  const signs = {
    at: (x: number, y: number, size: number): void => void said.push(`at ${x} ${y} ${size}`),
    stamp: (s: { is: string }, x: number, y: number, c = 0xffffffff): void =>
      void said.push(`${s.is} ${x.toFixed(1)} ${y.toFixed(1)} ${hex(c)}`),
    box: (...[x, y, w, h, , c, edge, rim]: number[]): void =>
      void said.push(`box ${[x, y, w, h].join(' ')} ${hex(c!)} ${edge} ${hex(rim!)}`),
  };
  const own = {
    signs,
    big: 1,
    time: 0,
    ...{ crown: { is: 'crown' }, horns: { is: 'horns' }, star: { is: 'star' } },
    point: { is: 'point' },
    word: (says: string, _: string, c: string) => ({ is: `${says} in ${c}`, on: says.length * 8 }),
    broad: (n: number, _: string, first = '') => (first + n).length * 10,
    number: (n: number, _: string, x: number, y: number, c: number, first = ''): void =>
      void said.push(`${first}${n} ${x.toFixed(1)} ${y.toFixed(1)} ${hex(c)}`),
  };
  return { ink: own as unknown as Ink, said: () => said.splice(0) };
}
const [BLUE, SAND] = ['#2f7df0', '#d9d3c4'];
const navy = tint(NAVY).toString(16);

test('one of whom there is nothing to tell has only a point of its colour over it', () => {
  const { ink: i, said } = ink();
  const tag = new Tag(i, '', BLUE, false, false, false);
  tag.put(100, 50, 0.8, 0);
  expect(said()).toEqual(['at 100 50 0.8', 'point 0.0 0.0 fff07d2f']);
});

test('what they carry stands in a box of their colour, with an edge once it is worth a trip home', () => {
  const { ink: i, said } = ink();
  const tag = new Tag(i, '', BLUE, false, false, false);
  tag.put(100, 50, 1, 37);
  // six points of room to both sides of two figures, two over and three under them
  const line = (-3 - 15 + STANDS * 15).toFixed(1);
  expect(said().slice(1)).toEqual([
    'box -16 -20 32 20 dbf07d2f 0 00000000',
    `37 -10.0 ${line} ffffffff`,
  ]);
  tag.put(100, 50, 1, 400);
  expect(said()[1]).toBe('box -21 -20 42 20 fff07d2f 2 ff1fd2ff');
  // not worth it for their own side
  new Tag(i, '', BLUE, true, false, false).put(100, 50, 1, 400);
  expect(said()[1]).toBe('box -21 -20 42 20 dbf07d2f 0 00000000');
});

test('letters can be read on every colour', () => {
  const { ink: i, said } = ink();
  expect(MAKES.filter((m) => light(GARAGE[m].color)).length).toBeGreaterThan(0);
  expect([light(SAND), light(BLUE)]).toEqual([true, false]);
  new Tag(i, 'Anna', SAND, false, false, false).put(0, 0, 1, 37);
  // four letters and two figures with five points between them, about the middle
  expect(said().slice(2)).toEqual([`ANNA in ${NAVY} -28.5 -5.4 ffffffff`, `37 8.5 -5.4 ${navy}`]);
});

test('a price on their head comes before all else they are', () => {
  const { ink: i, said } = ink();
  for (const [leads, foe] of [
    [false, false],
    [true, false],
    [false, true],
  ] as const) {
    const tag = new Tag(i, foe ? 'Rex' : '', BLUE, false, leads, foe);
    tag.wanted(170);
    tag.put(0, 0, 1, 999);
    const [, box, ...rest] = said();
    expect(box).toMatch(new RegExp(`ff1fd2ff 2 ${navy}$`));
    // nothing on the yellow is yellow or white itself, but for words that are written in navy
    for (const l of rest) if (!l.includes(NAVY)) expect(l).not.toMatch(/(ffffffff|ff1fd2ff)$/);
    expect(rest.some((l) => l.startsWith('star'))).toBe(true);
    expect(rest.at(-1)).toMatch(new RegExp(`^\\+170 .* ${navy}$`));
    tag.wanted(0);
    tag.put(0, 0, 1, 0);
    const [first, ...others] = said().slice(1);
    if (leads)
      expect([first, others]).toEqual([
        expect.stringMatching(/ff1fd2ff$/),
        [expect.stringMatching(/^crown/)],
      ]);
    else if (foe) expect(first).toMatch(/ff1b25e0 2 ffffffff$/);
    else expect(first).toMatch(/^point/);
  }
});

test('all that is on the sheet has a place of its own there', () => {
  const rows = new Rows(200);
  const all = Array.from({ length: 60 }, (_, i) => ({
    ...{ x: -1, y: -1, w: 11 + ((i * 37) % 70), h: 40 - Math.floor(i / 2) },
  }));
  for (const p of all) expect(rows.takes(p, Infinity)).toBe(true);
  for (const [i, p] of all.entries()) {
    expect(p.x + p.w).toBeLessThanOrEqual(200);
    expect(p.y + p.h).toBeLessThanOrEqual(rows.high);
    for (const q of all.slice(0, i))
      expect(p.x >= q.x + q.w || q.x >= p.x + p.w || p.y >= q.y + q.h || q.y >= p.y + p.h).toBe(
        true,
      );
  }
  // what comes later goes where there is room yet, and nowhere if there is none
  const late = { x: 0, y: 0, w: 190, h: 20 } as Print;
  expect(rows.takes(late, rows.high + 5)).toBe(false);
  expect(rows.takes(late, rows.high + 20)).toBe(true);
});
