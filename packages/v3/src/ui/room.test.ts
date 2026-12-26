import { expect, test } from 'vitest';
import { APART, Room } from './room';

/** The board at the top of a page 750 wide, and words under it from there to there, so wide to both sides. */
const page = (from = 0, to = 0, half = 0): Room => {
  const board = { left: 250, right: 500, top: 0, bottom: 28 };
  const over = (x: number, y: number, wide: number, high: number) =>
    y - high < board.bottom && x + wide > board.left && x - wide < board.right ? board : null;
  const read = (x: number, y: number, wide: number, high: number) =>
    y > from && y - high < to && Math.abs(x - 375) < half + wide ? to : 0;
  const room = new Room({ over, read });
  room.clears();
  return room;
};
const box = { wide: 24, high: 30 };
const point = { wide: 10, high: 20 };

test('what would lie over the board goes down under it, and is not told if that is too far', () => {
  const room = page();
  expect(room.foot(box, 100, 120)).toBe(120);
  expect(room.foot(box, 300, 50)).toBe(58);
  // beside it there is room as far as the edge of the page
  expect(room.foot(box, 100, 12)).toBe(30);
  expect(room.foot(box, 300, 58 - APART.down)).toBe(58);
  expect(room.foot(box, 300, 58 - APART.down - 1)).toBe(-1);
  // but one that is told whatever else is goes as far down as it has to
  expect(room.foot(box, 300, 10, 1, true)).toBe(58);
});

test('words are kept off as well while there are some', () => {
  expect(page(32, 52, 140).foot(box, 300, 70)).toBe(82);
  expect(page(32, 52, 140).foot(box, 100, 70)).toBe(70);
  expect(page().foot(box, 300, 70)).toBe(70);
  // as far as those go, and a little on
  const by = 375 - 155 - APART.words - box.wide;
  expect(page(32, 52, 155).foot(box, by + 1, 70)).toBe(82);
  expect(page(32, 52, 155).foot(box, by - 1, 70)).toBe(70);
  // held upright they are further down the page, and there is room over them
  expect(page(164, 190, 155).foot(box, 300, 150)).toBe(150);
  expect(page(164, 190, 155).foot(box, 300, 200)).toBe(220);
  expect(page(164, 190, 155).foot(box, 300, 170)).toBe(-1);
});

test('no two lie over one another, and what takes less room may find some yet', () => {
  const room = page();
  room.takes(200, 150, box);
  expect(room.foot(box, 230, 160)).toBe(-1);
  expect(room.foot(point, 230, 160)).toBe(-1);
  expect(room.foot(point, 233, 160)).toBe(160);
  // over it and under it
  expect(room.foot(box, 200, 121)).toBe(121);
  expect(room.foot(box, 200, 179)).toBe(179);
  // one that was not there has to have more room before it comes
  expect(room.foot(box, 200, 185)).toBe(185);
  expect(room.foot(box, 200, 185, APART.again)).toBe(-1);
  room.clears();
  expect(room.foot(box, 230, 160)).toBe(160);
});
