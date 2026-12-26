import { expect, test } from 'vitest';
import { Trodden, TRODDEN } from './trodden';

/** A graphics chip that only counts what it is sent, and says into which of its maps the last went. */
function chip(): { gl: WebGL2RenderingContext; sent: () => number; into: () => unknown } {
  let n = 0;
  let at: unknown = null;
  let into: unknown = null;
  const does: Record<string, unknown> = {
    bindTexture: (_: number, tex: unknown) => void (at = tex),
    texSubImage2D: () => {
      n++;
      into = at;
    },
  };
  const gl = new Proxy(does, {
    get: (o, name: string) => o[name] ?? ((): object => ({})),
  }) as unknown as WebGL2RenderingContext;
  return { gl, sent: () => n, into: () => into };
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

test('a picture in four sends all of it, never into the map that was drawn from last', () => {
  const grass = new Trodden();
  const { gl, sent, into } = chip();
  const maps: unknown[] = [];
  let was = 0;
  for (let i = 0; i < 48; i++) {
    grass.press(i * 9, 60, 6, 12);
    grass.send(gl, 0, 10 + i / 120, false);
    if (sent() === was) continue;
    was = sent();
    expect(i % 4).toBe(0);
    expect(into()).toBe(grass.tex);
    maps.push(into());
  }
  expect(maps).toHaveLength(12);
  maps.forEach((m, i) => {
    if (i > 1) expect(maps.slice(i - 2, i)).not.toContain(m);
  });
});
