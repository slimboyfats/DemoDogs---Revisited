import { expect, test } from 'vitest';
import { DT } from './game';
import { blankGame, onTheRoad } from './testing';
import { idle, type Controls } from './vehicle';

const go = (c: Partial<Controls>): Controls => ({ ...idle(), ...c });

test('a car that slides leaves lines behind its wheels, one that rolls along leaves none', () => {
  const { game, r } = onTheRoad();
  // up to speed: the back wheels spin, and then they grip
  for (let t = 0; t < 2.5; t += DT) game.step(go({ gas: 1 }));
  const before = r.marks.n;
  expect(before).toBeGreaterThan(0);
  for (let t = 0; t < 0.5; t += DT) game.step(go({ gas: 1 }));
  expect(r.marks.n).toBe(before);
  for (let t = 0; t < 0.6; t += DT) game.step(go({ gas: 1, steer: 1, brake: true }));
  const after = r.marks.n;
  expect(after).toBeGreaterThan(before + 3);
  // the last of them ends under one of the wheels
  const [, , x, y] = r.marks.at(after - 1);
  expect(Math.hypot(x - game.me.x, y - game.me.y)).toBeLessThan(28);
});

test('a line goes on from where it was, however long', () => {
  const { game, r } = onTheRoad('tank');
  for (let t = 0; t < 2; t += DT) game.step(go({ gas: 1 }));
  const one = Array.from({ length: r.marks.n }, (_, i) => r.marks.at(i)).filter(
    ([, y]) => y > game.me.y,
  );
  expect(one.length).toBeGreaterThan(3);
  for (let i = 1; i < one.length; i++) {
    expect(Math.hypot(one[i]![0] - one[i - 1]![2], one[i]![1] - one[i - 1]![3])).toBeLessThan(5);
  }
});

test('a blast digs them up, and a new race begins on a clean road', () => {
  const { game, r } = onTheRoad('tank');
  for (let t = 0; t < 2; t += DT) game.step(go({ gas: 1 }));
  const [x0, y0, x1, y1] = r.marks.at(1);
  const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const near = (): number => {
    let n = 0;
    for (let i = 0; i < r.marks.n; i++) {
      const m = r.marks.at(i);
      if (m[4] && Math.hypot((m[0] + m[2]) / 2 - x, (m[1] + m[3]) / 2 - y) < 6) n++;
    }
    return n;
  };
  expect(near()).toBeGreaterThan(0);
  game.blast(x, y, 3, 19);
  expect(near()).toBe(0);
  game.lineUp('bruiser');
  expect(r.marks.n).toBe(0);
});

test('they are there for the whole race, but not for a whole round on a lawn', () => {
  const road = onTheRoad().r.marks;
  expect(road.lasts).toBe(road.most);
  const lawn = blankGame('bruiser', undefined, 'arena').r.marks;
  expect(lawn.lasts).toBeLessThan(lawn.most / 4);
});
