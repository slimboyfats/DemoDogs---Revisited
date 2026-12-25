import { expect, test } from 'vitest';
import { GARAGE, MAKES } from '../game/garage';
import { Rows, tint, type Print } from './ink';
import { NAVY } from './map';
import { light, Tag } from './tag';
import { inkOf, line } from './testing';

const [BLUE, SAND] = ['#2f7df0', '#d9d3c4'];
const navy = tint(NAVY).toString(16);

test('one of whom there is nothing to tell has only a point of its colour over it', () => {
  const { ink: i, said } = inkOf();
  const tag = new Tag(i, '', BLUE, false, false, false);
  tag.put(100, 50, 0.8, 0);
  expect(said()).toEqual(['at 100 50 0.8', 'point 0 0 fff07d2f']);
});

test('what they carry stands in a box of their colour, with an edge once it is worth a trip home', () => {
  const { ink: i, said } = inkOf();
  const tag = new Tag(i, '', BLUE, false, false, false);
  tag.put(100, 50, 1, 37);
  // six points of room to both sides of two figures, two over and three under them
  expect(said().slice(1)).toEqual([
    'box -16 -20 32 20 dbf07d2f 0 00000000',
    `37 -10 ${line(-18, 15)} ffffffff`,
  ]);
  tag.put(100, 50, 1, 400);
  expect(said()[1]).toBe('box -21 -20 42 20 fff07d2f 2 ff1fd2ff');
  // not worth it for their own side
  new Tag(i, '', BLUE, true, false, false).put(100, 50, 1, 400);
  expect(said()[1]).toBe('box -21 -20 42 20 dbf07d2f 0 00000000');
});

test('letters can be read on every colour', () => {
  const { ink: i, said } = inkOf();
  expect(MAKES.filter((m) => light(GARAGE[m].color)).length).toBeGreaterThan(0);
  expect([light(SAND), light(BLUE)]).toEqual([true, false]);
  new Tag(i, 'Anna', SAND, false, false, false).put(0, 0, 1, 37);
  // four letters and two figures with five points between them, about the middle
  const y = line(-18, 15);
  expect(said().slice(2)).toEqual([`ANNA in ${NAVY} -28.5 ${y} ffffffff`, `37 8.5 ${y} ${navy}`]);
});

test('a price on their head comes before all else they are', () => {
  const { ink: i, said } = inkOf();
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
