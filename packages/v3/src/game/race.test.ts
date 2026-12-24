import { expect, test } from 'vitest';
import { forestCourse } from '../world/forest';
import { COUNT, Race } from './race';

const course = forestCourse();
const race = (laps = 2): Race => new Race(course, laps, ['bruiser', 'wasp', 'tank']);

/** Take one so far round, a little at a time. */
function go(r: Race, i: number, far: number): (string | null)[] {
  const e = r.entries[i]!;
  const said: (string | null)[] = [];
  for (let done = 0; done < far; done += 40) {
    const p = course.stand(e.s + 40, 0);
    said.push(r.follow(e, course.near(p.x, p.y), 1, 0.1));
  }
  return said.filter(Boolean);
}

test('they stand behind the line, two abreast, and nobody has gone a lap yet', () => {
  const { entries } = race();
  for (const e of entries) expect(e.run).toBeLessThan(0);
  expect(entries[0]!.run).toBeGreaterThan(entries[1]!.run);
  expect(Math.sign(entries[0]!.d)).toBe(-Math.sign(entries[1]!.d));
});

test('the lamps light one by one and then it is on', () => {
  const r = race();
  const seen: number[] = [];
  while (!r.running) {
    if (seen.at(-1) !== r.lamps) seen.push(r.lamps);
    r.clock += 0.01;
  }
  expect(seen).toEqual([0, 1, 2, 3]);
  expect(COUNT).toBeGreaterThan(2);
});

test('the line at the start is no lap; after that every time round is one, and the last is home', () => {
  const r = race(2);
  const e = r.entries[0]!;
  expect(go(r, 0, 400)).toEqual([]);
  expect(r.lap(e)).toBe(1);
  expect(go(r, 0, course.length)).toEqual(['lap']);
  expect(r.lap(e)).toBe(2);
  r.clock = 71;
  expect(go(r, 0, course.length)).toEqual(['finish']);
  expect(e.time).toBe(71);
  expect(r.lap(e)).toBe(2);
});

test('going back over the line and on again is not another lap', () => {
  const r = race(3);
  const e = r.entries[0]!;
  go(r, 0, course.length + 300);
  const { run } = e;
  for (const s of [-1, 1])
    for (let k = 0; k < 14; k++) {
      const p = course.stand(e.s + s * 40);
      r.follow(e, course.near(p.x, p.y), s, 0.1);
      expect(r.lap(e)).toBeLessThan(3);
    }
  expect(e.run).toBeCloseTo(run, -1);
  expect(r.lap(e)).toBe(2);
});

test('whoever is home is before whoever is not, and the rest by how far they are', () => {
  const r = race(1);
  go(r, 2, 900);
  expect(r.rank().map((e) => e.make)).toEqual(['tank', 'bruiser', 'wasp']);
  r.clock = 40;
  go(r, 1, course.length + 400);
  expect(r.rank().map((e) => e.make)).toEqual(['wasp', 'tank', 'bruiser']);
  expect(r.entries.map((e) => e.place)).toEqual([3, 1, 2]);
});

test('one who is far from the road is lost, and one who turns round is told', () => {
  const r = race();
  const e = r.entries[0]!;
  const p = course.stand(e.s, 470);
  r.follow(e, course.near(p.x, p.y), 1, 0.5);
  expect(e.lost).toBe(0.5);
  const q = course.stand(e.s);
  r.follow(e, course.near(q.x, q.y), -1, 0.5);
  expect(e.lost).toBe(0);
  expect(e.wrong).toBe(0.5);
});
