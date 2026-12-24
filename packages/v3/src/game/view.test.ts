import { expect, test } from 'vitest';
import { blankGame, onward, setOut } from './testing';
import { DT } from './game';
import type { Vehicle } from './vehicle';

const { game } = blankGame('bruiser', undefined, 'milk');
const { me, view } = game;

/** The big one is there, so far from the driver, and the picture has had its time. */
function beside(big: Vehicle, x: number, y: number): void {
  Object.assign(big, { x: me.x + x, y: me.y + y });
  for (let i = 0; i < 400; i++) view.step(DT);
}
const across = (v: Vehicle): number => view.spot(v.x, v.y, v.z)[0];
const within = (v: Vehicle, room = 0): boolean =>
  view.spot(v.x, v.y, v.z).every((n) => n > room && n < 1 - room);

test('the picture is of the driver and the big one, and most of all of the big one as it goes', () => {
  setOut(game);
  onward(game, 'king');
  const m = game.mission!;
  const king = m.big!.v;
  // on a phone on its side
  view.camera(2.2, 1);
  Object.assign(me, { vx: 0, vy: 0 });
  expect(m.falls).toBeNull();
  beside(king, 420, 0);
  const before = across(king);
  expect(within(me, 0.1)).toBe(true);

  // it has had enough
  m.big!.holds(king, me);
  expect(m.falls === king).toBe(true);
  beside(king, 420, 0);
  expect(across(king)).toBeLessThan(before - 0.12);
  expect(within(king, 0.1)).toBe(true);
  expect(within(me, 0.08)).toBe(true);

  // a moment after it has gone up the picture is the driver's again
  king.dead = 1;
  m.over = 'won';
  m.after = 1;
  expect(m.falls === king).toBe(true);
  m.after = 5;
  expect(m.falls).toBeNull();
  expect(m.stands).toBeNull();
});

test('nobody drives out of a picture that is higher than wide, with a big one ahead', () => {
  setOut(game);
  onward(game, 'king');
  const king = game.mission!.big!.v;
  view.camera(0.55, 1);
  for (const way of [-1, 1]) {
    Object.assign(me, { vx: way * 300, vy: 0 });
    beside(king, way * 500, 0);
    expect(within(me, 0.1)).toBe(true);
  }
});
