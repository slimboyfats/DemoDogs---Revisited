import { expect, test } from 'vitest';
import { Trodden, TRODDEN } from './trodden';

/** A graphics chip that only counts what it is sent. */
function chip(): { gl: WebGL2RenderingContext; sent: () => number } {
  let n = 0;
  const gl = new Proxy(
    {},
    { get: (_, name) => (name === 'texSubImage2D' ? () => n++ : () => ({})) },
  ) as WebGL2RenderingContext;
  return { gl, sent: () => n };
}

test('grass lies flat where it was pressed, leans about that, and stands elsewhere', () => {
  const grass = new Trodden();
  grass.press(100, 60, 6, 12);
  expect(grass.at(100, 60)).toBe(1);
  const beside = grass.at(112, 60);
  expect(beside).toBeGreaterThan(0.2);
  expect(beside).toBeLessThan(0.9);
  expect(grass.at(140, 60)).toBe(0);
  // what was flat is not stood up by somebody who goes past it
  grass.press(120, 60, 6, 12);
  expect(grass.at(100, 60)).toBe(1);
  grass.clear();
  expect(grass.at(100, 60)).toBe(0);
});

test('the map holds for places beyond its edge as well', () => {
  const grass = new Trodden();
  grass.press(-6, -900, 6, 12);
  expect(grass.at(-6, -900)).toBe(1);
  expect(grass.at(-6 + TRODDEN, -900 + TRODDEN)).toBe(1);
});

test('it gets up again by and by, and then the chip is left alone', () => {
  const grass = new Trodden();
  const { gl, sent } = chip();
  grass.send(gl, 0, 10, true);
  grass.press(100, 60, 6, 12);
  const high = [1, 2, 4, 8].map((s) => {
    grass.send(gl, 0, 10 + s, true);
    return grass.at(100, 60);
  });
  expect(high[0]).toBeLessThan(1);
  expect(high[1]).toBeLessThan(high[0]!);
  expect(high[2]).toBeGreaterThan(0);
  expect(high[3]).toBe(0);
  grass.send(gl, 0, 19, true);
  const before = sent();
  for (let t = 20; t < 30; t++) grass.send(gl, 0, t, true);
  expect(sent()).toBe(before);
});
