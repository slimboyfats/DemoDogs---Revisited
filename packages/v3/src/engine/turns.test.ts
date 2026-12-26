import { expect, test } from 'vitest';
import { Turns } from './turns';

/** A chip that knows which list is bound, how long each of them is, and what lies in it. */
function chip(): {
  gl: WebGL2RenderingContext;
  rooms: Map<object, number[]>;
  held: Map<object, number[]>;
  now: { list: object | null; corners: object | null };
} {
  const rooms = new Map<object, number[]>();
  const held = new Map<object, number[]>();
  const now = { list: null as object | null, corners: null as object | null };
  const own: Record<string, unknown> = {
    bindBuffer: (_: number, b: object): void => void (now.list = b),
    bindVertexArray: (a: object): void => void (now.corners = a),
    bufferData: (_: number, bytes: number): void =>
      void rooms.set(now.list!, [...(rooms.get(now.list!) ?? []), bytes]),
    bufferSubData: (_: number, at: number, l: Float32Array, from: number, n: number): void => {
      expect((at + n) * l.BYTES_PER_ELEMENT).toBeLessThanOrEqual(rooms.get(now.list!)!.at(-1)!);
      held.set(now.list!, [...l.subarray(from, from + n)]);
    },
  };
  const gl = new Proxy(own, { get: (o, k: string) => (k in o ? o[k] : (): object => ({})) });
  return { gl: gl as unknown as WebGL2RenderingContext, rooms, held, now };
}

test('what is told in each picture goes into lists that take turns and stay', () => {
  const { gl, rooms, held, now } = chip();
  let laid = 0;
  const turns = new Turns(gl, () => void laid++);
  expect(laid).toBe(3);
  const into: object[] = [];
  for (let i = 0; i < 9; i++) {
    turns.send(Float32Array.of(i, i + 1, i + 2, 99), 3);
    into.push(now.list!);
    expect(held.get(now.list!)).toEqual([i, i + 1, i + 2]);
  }
  // none of the last two is written to
  expect(new Set(into).size).toBe(3);
  for (let i = 2; i < 9; i++) expect(new Set(into.slice(i - 2, i + 1)).size).toBe(3);
  // each was made once
  expect([...rooms.values()].map((l) => l.length)).toEqual([1, 1, 1]);
});

test('one that is too short for what there is becomes a good deal longer, and stays so', () => {
  const { gl, rooms, now } = chip();
  const turns = new Turns(gl, () => undefined);
  const sends = (n: number): void => turns.send(new Int16Array(n), n);
  for (let i = 0; i < 3; i++) sends(10);
  for (const n of [15, 20, 12, 21, 400, 300, 500, 700, 800]) sends(n);
  for (const l of rooms.values()) expect(l.length).toBeLessThanOrEqual(3);
  // (two bytes to a number)
  expect(Math.max(...[...rooms.values()].flat())).toBeLessThanOrEqual(800 * 2 * 2);
  // and what is drawn comes out of the one that was filled last
  const last = now.list;
  now.list = null;
  turns.shows();
  expect(now.list).toBe(null);
  turns.shows(true);
  expect(now.list).toBe(last);
});

test('one that has room for a whole fight from the first picture on is never made again in it', () => {
  const { gl, rooms } = chip();
  const turns = new Turns(gl, () => undefined, 4000);
  for (const n of [10, 900, 20, 40, 1000, 700, 999]) turns.send(new Float32Array(n), n);
  expect([...rooms.values()]).toEqual([[4000], [4000], [4000]]);
});
