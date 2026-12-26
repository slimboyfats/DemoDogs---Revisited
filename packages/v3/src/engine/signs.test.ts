import { expect, test } from 'vitest';
import { Signs, type Stamp } from './signs';

/** A chip that keeps what is sent to it, for a screen of so many points. */
function chip(width: number, height: number): { gl: WebGL2RenderingContext; sent: Float32Array[] } {
  const sent: Float32Array[] = [];
  const own: Record<string, unknown> = {
    canvas: { width, height },
    getProgramParameter: () => true,
    getExtension: () => null,
    bufferSubData: (_: number, to: number, l: Float32Array, from: number, n: number): void => {
      expect([to, from]).toEqual([0, 0]);
      sent.push(l.slice(0, n));
    },
  };
  const gl = new Proxy(own, { get: (o, k: string) => (k in o ? o[k] : (): object => ({})) });
  return { gl: gl as unknown as WebGL2RenderingContext, sent };
}
/** Twenty points by ten on the page, painted twice as fine, put by the middle of its lower edge. */
const STAMP: Stamp = { x: 100, y: 60, w: 40, h: 20, wide: 20, high: 10, ox: 10, oy: 10 };
const UNITS = { u_signs: 24 };

/** What was sent of one of them. */
function told(l: Float32Array, i = 0): Record<string, number[]> {
  const at = [...l.subarray(i * 12, i * 12 + 8)].map((v) => Math.round(v * 1e4) / 1e4);
  const sheet = [...new Uint16Array(l.buffer, (i * 12 + 8) * 4, 4)];
  const [color, rim] = new Uint32Array(l.buffer, (i * 12 + 10) * 4, 2);
  return { at: at.slice(0, 4), turn: at.slice(4), sheet, colors: [color!, rim!] };
}

test('what is put somewhere stands there, on whole points of the screen, and turns about its place', () => {
  const { gl, sent } = chip(1500, 580);
  const signs = new Signs(gl, UNITS);
  signs.begins(750, 290);
  signs.at(100.2, 50.3);
  signs.stamp(STAMP, 0, 0);
  // a quarter round, so what was up is right of there; and half as big
  signs.at(300, 200, 0.5, Math.PI / 2);
  signs.stamp(STAMP, 0, 0, 0xff112233);
  expect(signs.n).toBe(2);
  signs.draw();
  const [l] = sent;
  expect(l).toHaveLength(24);
  expect(told(l!)).toEqual({
    at: [100, 45.5, 10, 5],
    turn: [1, 0, 0, -1],
    sheet: [100, 60, 140, 80],
    colors: [0xffffffff, 0],
  });
  expect(told(l!, 1)).toEqual({
    at: [302.5, 200, 5, 2.5],
    turn: [0, 1, 0, -0.5],
    sheet: [100, 60, 140, 80],
    colors: [0xff112233, 0],
  });
});

test('one that goes is seen less and less, a box with its edge as well', () => {
  const { gl, sent } = chip(750, 290);
  const signs = new Signs(gl, UNITS);
  signs.begins(750, 290);
  signs.at(10, 10, 2, 0, 0.5);
  signs.box(-4, -2, 8, 4, 1, 0xff0000ff, 2, 0x80ff0000);
  signs.box(0, 0, 8, 4, 1, 0xff0000ff);
  signs.draw();
  expect(told(sent[0]!)).toMatchObject({
    at: [10, 10, 8, 4],
    turn: [1, 0, 2, 4],
    colors: [0x800000ff, 0x40ff0000],
  });
  // without an edge it ends in its own colour
  expect(told(sent[0]!, 1).colors).toEqual([0x800000ff, 0x800000ff]);
});

test('there is room for as many as there are, each picture has its own, and none is drawn for nothing', () => {
  const { gl, sent } = chip(750, 290);
  const signs = new Signs(gl, UNITS);
  signs.begins(750, 290);
  for (let i = 0; i < 700; i++) {
    signs.at(i, 20);
    signs.stamp(STAMP, 0, 0);
  }
  signs.draw();
  expect(sent[0]).toHaveLength(700 * 12);
  for (const i of [0, 255, 256, 699]) expect(told(sent[0]!, i).at![0]).toBe(i);
  // the same picture once more
  signs.draw();
  expect(sent[1]).toEqual(sent[0]);
  signs.begins(750, 290);
  signs.draw();
  expect(sent).toHaveLength(2);
});

test('a box may lean, a ring is there in part, and one off the sheet is stretched', () => {
  const { gl, sent } = chip(1500, 580);
  const signs = new Signs(gl, UNITS);
  signs.begins(750, 290);
  signs.at(100, 0, 2);
  // nine points in by the lower edge on its left side, twice as big as told
  signs.leans(-74, 0, 74, 32, 9, 0, 0xff0000ff);
  signs.ring(0, 0, 46, 8.5, 0.25, 0xff00ff00, 0x38ffffff);
  signs.at(0, 0, 1, 0, 0.5);
  signs.spread(STAMP, -10, -5, 770, 300);
  signs.box(0, 0, 4, 4, 0, 0xff0000ff);
  signs.draw();
  const [l] = sent;
  expect(told(l!)).toEqual({
    at: [26, 32, 74, 32],
    turn: [1, 0, 0, 0],
    // in sixteenths of a point
    sheet: [9 * 2 * 16, 0, 0, 0],
    colors: [0xff0000ff, 0xff0000ff],
  });
  expect(told(l!, 1)).toEqual({
    at: [100, 0, 92, 92],
    turn: [1, 0, 92, 0],
    sheet: [0, 0, Math.floor(65535 / 4), 8.5 * 2 * 16],
    colors: [0xff00ff00, 0x38ffffff],
  });
  // of what is half there half of its colour is
  expect(told(l!, 2)).toEqual({
    at: [375, 145, 385, 150],
    turn: [1, 0, 0, -1],
    sheet: [100, 60, 140, 80],
    colors: [0x80ffffff, 0],
  });
  // and none of the ones before leaves anything behind for a plain box
  expect(told(l!, 3).sheet).toEqual([0, 0, 0, 0]);
});
