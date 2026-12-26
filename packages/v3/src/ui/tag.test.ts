import { expect, test } from 'vitest';
import { GARAGE, MAKES } from '../game/garage';
import { PINK, Rows, tint, WHITE, YELLOW, type Print } from './ink';
import { NAVY } from './map';
import { light, Tag } from './tag';
import { hex, inkOf, line } from './testing';

const [BLUE, ORANGE, SAND] = ['#2f7df0', '#ff8a1c', '#d9d3c4'];
const [navy, white, gold, pink] = [NAVY, WHITE, YELLOW, PINK].map((c) => hex(tint(c)));

test('a friend is round with a light edge, and all others come to a point with a dark one', () => {
  const { ink: i, said } = inkOf();
  new Tag(i, '', BLUE, true, null).knows(0.8, 0).put(100, 50);
  expect(said()).toEqual(['at 100 50 0.8', `box -7.5 -17.6 15 15 fff07d2f 2.6 ${white}`]);
  new Tag(i, '', ORANGE, false, null).knows(0.8, 0).put(100, 50);
  expect(said()).toEqual(['at 100 50 0.8', `about-fang 0 0 ${navy}`, 'fang 0 0 ff1c8aff']);
});

test('what there is to be had of a rival stands in a box over the point', () => {
  const { ink: i, said } = inkOf();
  new Tag(i, '', BLUE, false, null).knows(1, 370).put(100, 50);
  // six points of room to both sides of three figures, two over and three under them
  expect(said().slice(1)).toEqual([
    `box -23.2 -30.2 46.4 24.4 ${navy} 0 00000000`,
    `about-fang 0 0 ${navy}`,
    'box -21 -28 42 20 fff07d2f 0 00000000',
    'fang 0 0 fff07d2f',
    `370 -15 ${line(-26, 15)} ${white}`,
  ]);
});

test('letters can be read on every colour', () => {
  const { ink: i, said } = inkOf();
  expect(MAKES.filter((m) => light(GARAGE[m].color)).length).toBeGreaterThan(0);
  expect([light(SAND), light(ORANGE), light(BLUE)]).toEqual([true, true, false]);
  new Tag(i, 'Anna', SAND, false, null).knows(1, 37).put(0, 0);
  // four letters and two figures with five points between them, about the middle
  const y = line(-26, 15);
  expect(said().slice(-2)).toEqual([`ANNA in ${NAVY} -28.5 ${y} ${white}`, `37 8.5 ${y} ${navy}`]);
});

test('whoever has the golden bone has that in it, bigger and with a golden edge, on either side', () => {
  const { ink: i, said } = inkOf();
  for (const friend of [true, false]) {
    new Tag(i, '', friend ? BLUE : ORANGE, friend, null).knows(1, 0, 'bone').put(0, 0);
    const [at, ...rest] = said();
    expect(at).toBe('at 0 0 1.35');
    expect(rest.some((l) => l.includes(`${gold}`))).toBe(true);
    // it is still round or comes to a point
    expect(rest.some((l) => l.startsWith('fang'))).toBe(!friend);
    expect(rest.at(-2)).toMatch(new RegExp(`^about-bone .* ${navy}$`));
    expect(rest.at(-1)).toMatch(new RegExp(`^bone .* ${gold}$`));
  }
});

test('whoever has just had what was one\u2019s own is pink, and nobody else is', () => {
  const { ink: i, said } = inkOf();
  const tag = new Tag(i, '', ORANGE, false, 'horns');
  tag.knows(1, 370, 'mine').put(0, 0);
  const robbed = said();
  expect(robbed.filter((l) => l.includes(pink!))).toHaveLength(2);
  expect(robbed.some((l) => l.includes('ff1c8aff'))).toBe(false);
  tag.knows(1, 370).put(0, 0);
  expect(said().join()).not.toContain(pink);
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

test('whoever has the most of all has a golden crown on top of all else', () => {
  const { ink: i, said } = inkOf();
  const tag = new Tag(i, '', SAND, false, 'horns');
  const high = (leads: boolean): number => {
    tag.knows(1, 370, null, leads).put(0, 0);
    return tag.high;
  };
  const without = high(false);
  const usual = said();
  // it takes that much more room, and so whatever keeps off a mark keeps off the crown
  expect(high(true)).toBeGreaterThan(without + 15);
  const all = said();
  expect(all.slice(0, usual.length - 1)).toEqual(usual.slice(0, -1));
  expect(all.at(-3)).toMatch(new RegExp(`^about-crown .* ${navy}$`));
  expect(all.at(-2)).toMatch(new RegExp(`^crown .* ${gold}$`));
  expect(all.at(-1)).toMatch(/^370 /);
});
