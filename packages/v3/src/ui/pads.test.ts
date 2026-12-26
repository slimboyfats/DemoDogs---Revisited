import { expect, test } from 'vitest';
import { next, type Box } from './pads';

const box = (left: number, top: number, wide: number, high: number): Box => ({
  ...{ left, top, right: left + wide, bottom: top + high },
});

test('a gamepad goes to what is next that way, and stays where there is nothing', () => {
  // as they lie beside and below one another on the picking screen
  const [before, after] = [box(10, 120, 50, 60), box(330, 120, 50, 60)];
  const [where, play, online] = [
    box(440, 170, 280, 46),
    box(440, 224, 190, 54),
    box(640, 224, 80, 54),
  ];
  const all = [before, after, where, play, online];
  const goes = (from: Box, way: readonly [number, number]): Box | undefined => {
    const others = all.filter((b) => b !== from);
    return others[next(from, others, way)];
  };
  expect(goes(play, [1, 0])).toBe(online);
  expect(goes(online, [-1, 0])).toBe(play);
  expect(goes(play, [0, -1])).toBe(where);
  expect(goes(where, [0, 1])).toBe(play);
  expect(goes(after, [-1, 0])).toBe(before);
  // what is not in the same row is further off than it looks, but it can be got to
  expect(goes(play, [-1, 0])).toBe(after);
  expect(goes(online, [1, 0])).toBeUndefined();
  expect(goes(play, [0, 1])).toBeUndefined();
});
