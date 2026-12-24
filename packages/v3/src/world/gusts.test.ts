import { expect, test } from 'vitest';
import { Gusts } from './gusts';

/** What a thing at a place does for some seconds after a blast at 0, 0: how far it leans away from
 * it, sixty times a second. */
function leans(x: number, y: number, r = 17, own = 0.5): number[] {
  const g = new Gusts();
  g.add(0, 0, r, 0);
  const far = Math.hypot(x, y);
  return Array.from({ length: 240 }, (_, i) => {
    g.feel(x, y, i / 60, own);
    return (g.x * x + g.y * y) / far;
  });
}

test('a thing leans away from a blast first, swings back past its place, and comes to rest', () => {
  const l = leans(60, 45);
  const most = Math.max(...l);
  const least = Math.min(...l);
  expect(most).toBeGreaterThan(0.2);
  expect(least).toBeLessThan(-0.05);
  expect(l.indexOf(most)).toBeLessThan(l.indexOf(least));
  expect(Math.abs(l.at(-1)!)).toBe(0);
});

test('the wave takes its time, and what stands further off feels less of it', () => {
  const first = (l: number[]): number => l.findIndex((v) => v > 0.001);
  const [near, far] = [leans(40, 0), leans(190, 0)];
  expect(first(far)).toBeGreaterThan(first(near) + 10);
  expect(Math.max(...far)).toBeLessThan(Math.max(...near) / 4);
  expect(Math.max(...leans(400, 0))).toBe(0);
});

test('many blasts at once do not lay a thing flat', () => {
  const g = new Gusts();
  for (let i = 0; i < 40; i++) g.add(0, 0, 28, 0);
  let most = 0;
  for (let t = 0; t < 2; t += 0.02) {
    g.feel(30, 0, t, 0.2);
    most = Math.max(most, Math.hypot(g.x, g.y));
  }
  expect(most).toBeGreaterThan(0.35);
  expect(most).toBeLessThan(0.47);
});

test('what is over is forgotten', () => {
  const g = new Gusts();
  expect(g.any(0)).toBe(false);
  g.add(0, 0, 17, 1);
  expect(g.any(2)).toBe(true);
  expect(g.any(5)).toBe(false);
});

test('what lies loose hops once and a little more, and lies again', () => {
  const g = new Gusts();
  g.add(0, 0, 17, 0);
  const hops = Array.from({ length: 90 }, (_, i) => {
    g.feel(50, 0, i / 60, 0.5);
    return g.hop;
  });
  expect(Math.max(...hops)).toBeGreaterThan(0.4);
  expect(Math.min(...hops)).toBeGreaterThanOrEqual(0);
  expect(hops.at(-1)).toBe(0);
});

test('the last of them are told all at once to whoever has a lot to bend', () => {
  const g = new Gusts();
  for (let i = 0; i < 6; i++) g.add(i * 10, 5, 17, i);
  const [waves, far] = [new Float32Array(16), new Float32Array(4)];
  expect(g.tell(6, waves, far)).toBe(4);
  expect([0, 4, 8, 12].map((i) => waves[i])).toEqual([20, 30, 40, 50]);
  // how long ago, how hard, and how far it goes
  expect(waves[14]).toBeCloseTo(1);
  expect(waves[15]).toBeGreaterThan(0);
  expect(far[3]).toBeGreaterThan(50);
  expect(new Gusts().tell(0, waves, far)).toBe(0);
});
