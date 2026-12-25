import { beforeAll, describe, expect, it, test } from 'vitest';
import { LAMPS, Lamps, SHOWS, type Screen } from '../engine/lamps';
import { alone, type Stage } from '../game/testing';
import { ink, Paper } from './paper';
import { Showing } from './screens';

const seen = { sees: () => true };
/** One screen to each of the pictures. */
const each = (): Screen[] =>
  Array.from({ length: SHOWS }, (_, shows) => ({ x: shows, y: 0, z: 0, a: 0, shows }));
const { wide, high } = LAMPS;

/** One of the pictures as it is now. */
const picture = (lamps: Lamps, k: number): Uint32Array =>
  lamps.sheet.slice(Lamps.row(k) * wide, (Lamps.row(k) + high) * wide);
/** How much of it is more red than anything else, or blue. */
function share(p: Uint32Array, is: (r: number, g: number, b: number) => boolean): number {
  let n = 0;
  for (const c of p) if (is(c & 255, (c >> 8) & 255, (c >> 16) & 255)) n++;
  return n / p.length;
}
const red = (r: number, g: number, b: number): boolean => r > g * 2.4 && r > b * 2.4;
const blue = (r: number, g: number, b: number): boolean => b > r * 1.5 && b > g * 1.5;

test('a word lies about its middle, and is cut off at the edge of the picture', () => {
  const sheet = new Uint32Array(wide * high * 3);
  const p = new Paper(sheet, high);
  const white = ink('#ffffff');
  p.word('FETCH', wide / 2, high / 2, 3, white);
  const lit = [...sheet.keys()].filter((i) => sheet[i] === white);
  const xs = lit.map((i) => i % wide);
  const ys = lit.map((i) => Math.floor(i / wide) - high);
  expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(wide / 2, -0.4);
  expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(high / 2, -0.4);
  p.word('MUCH TOO LONG FOR ANY SCREEN', wide / 2, 0, 4, white);
  p.word('MUCH TOO LONG FOR ANY SCREEN', wide / 2, high, 4, white);
  expect(sheet.slice(0, wide * high).some(Boolean)).toBe(false);
  expect(sheet.slice(wide * high * 2).some(Boolean)).toBe(false);
});

describe('the big screens of a round', () => {
  let stage: Stage;
  let lamps: Lamps;
  let showing: Showing;
  /** So much later, looked at again. */
  const later = (s: number): Uint32Array[] => {
    stage.goes(s, () => ({}));
    lamps.fresh = false;
    showing.draw(seen);
    return Array.from({ length: SHOWS }, (_, k) => picture(lamps, k));
  };
  beforeAll(() => {
    stage = alone();
    lamps = new Lamps();
    lamps.all = each();
    showing = new Showing(stage.game, stage.game.bout!, lamps);
  });

  it('are only painted while one of them is in sight, and not for every picture', () => {
    lamps.fresh = false;
    showing.draw({ sees: () => false });
    expect(lamps.fresh).toBe(false);
    showing.draw(seen);
    expect(lamps.fresh).toBe(true);
    lamps.fresh = false;
    showing.draw(seen);
    expect(lamps.fresh).toBe(false);
  });

  it('are painted at once as they come into the picture, and those out of it not at all', () => {
    const only = (k: number) => ({ sees: (x: number) => x === k });
    later(0.2);
    const before = picture(lamps, 2);
    stage.goes(1, () => ({}));
    showing.draw(only(0));
    expect(picture(lamps, 2)).toEqual(before);
    lamps.fresh = false;
    showing.draw(only(2));
    expect(lamps.fresh).toBe(true);
    expect(picture(lamps, 2)).not.toEqual(before);
  });

  it('light every lamp, each home in the colour of its side', () => {
    const [first, second, long] = later(0.2) as [Uint32Array, Uint32Array, Uint32Array];
    for (const p of [first, second, long]) expect(p.every((c) => c >>> 24 === 255)).toBe(true);
    expect(share(first, blue)).toBeGreaterThan(0.45);
    expect(share(second, blue)).toBeLessThan(0.05);
    expect(share(long, blue)).toBeGreaterThan(0.1);
  });

  it('tell of what is brought home, and are red with alarm while it is taken', () => {
    const [before] = later(3);
    stage.has(0, 900);
    const [glad] = later(0.1);
    expect(glad).not.toEqual(before);
    expect(share(glad!, red)).toBeLessThan(0.1);
    later(3);
    stage.has(0, 600);
    expect(share(later(0.1)[0]!, red)).toBeGreaterThan(0.4);
    // and then all is as it was again
    expect(share(later(3)[0]!, blue)).toBeGreaterThan(0.45);
  });

  it('count the last seconds down, and say who has won', () => {
    stage.game.bout!.left = 6.4;
    const nearly = later(0.1);
    expect(nearly[0]).toEqual(nearly[2]);
    stage.goes(7, () => ({}));
    expect(stage.game.bout!.over).toBe(true);
    const over = later(0.1);
    expect(over[0]).toEqual(over[1]);
    expect(over[0]).not.toEqual(nearly[0]);
    // the blue ones have 600, the others none: that they tell once one has seen it stacked up
    expect(share(over[0]!, blue)).toBeLessThan(0.2);
    expect(stage.game.stacks!.won).toBe(0);
    const told = later(7);
    expect(stage.game.stacks!.won).toBeGreaterThan(0);
    expect(share(told[0]!, blue)).toBeGreaterThan(0.45);
  });
});

test('where all are for themselves they are about whoever leads', () => {
  const stage = alone('bruiser', 'solo');
  const lamps = new Lamps();
  lamps.all = each();
  const showing = new Showing(stage.game, stage.game.bout!, lamps);
  showing.draw(seen);
  const before = picture(lamps, 0);
  const other = stage.game.vehicles.find((v) => v !== stage.me)!;
  stage.loads(other, 300);
  stage.goes(2, () => ({}));
  showing.draw(seen);
  expect(picture(lamps, 0)).not.toEqual(before);
  expect(picture(lamps, 0)).toEqual(picture(lamps, 1));
});
