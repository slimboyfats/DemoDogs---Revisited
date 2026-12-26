import { expect, test } from 'vitest';
import { M } from './materials';
import { Swarm } from './swarm';

const glows = (p: number): number => p >>> 24;

test('loose cubes go to the chip in one, those that throw a shadow first', () => {
  const sent: Float32Array[] = [];
  const drawn: number[] = [];
  const own: Record<string, unknown> = {
    bufferData: (_: number, l: Uint32Array | Uint8Array, __: number, from = 0, n = 0): void => {
      if (l instanceof Uint32Array) sent.push(new Float32Array(l.buffer.slice(from, n * 4)));
    },
    drawElementsInstanced: (...l: number[]) => drawn.push(l[4]!),
  };
  const gl = new Proxy(own, { get: (o, k: string) => (k in o ? o[k] : (): object => ({})) });
  const swarm = new Swarm(gl as unknown as WebGL2RenderingContext);
  const xs = (): number[] =>
    Array.from({ length: sent.at(-1)!.length / 8 }, (_, i) => sent.at(-1)![i * 8]!);
  // (what is up high throws none, nor does what burns)
  for (let i = 0; i < 300; i++) swarm.add(i, 0, i % 3 ? 5 : 400, 2, 0, 0, M.ash, 0);
  for (let i = 300; i < 700; i++) swarm.add(i, 0, 5, 2, 0, 0, M.ash, 1);
  swarm.send();
  expect(sent).toHaveLength(1);
  expect(xs().slice(0, 4)).toEqual([1, 2, 4, 5]);
  expect(xs().slice(198, 203)).toEqual([298, 299, 0, 3, 6]);
  expect(new Set(xs()).size).toBe(700);
  swarm.draw(true);
  swarm.draw();
  expect(drawn).toEqual([200, 700]);
  // none that throws one: what there is goes as it is; and nothing goes where there is none
  swarm.clear();
  swarm.add(9, 0, 400, 2, 0, 0, M.ash, 0);
  swarm.send();
  expect(xs()).toEqual([9]);
  swarm.clear();
  swarm.send();
  expect(sent).toHaveLength(2);
});

test('a cube of a side that is orange has some light of its own, so that it is no brown in the shade', () => {
  for (const m of [M.sideOrange, M.sideOrangeDark, M.sideOrangeLight])
    for (const tone of [0, 1, 2, 3]) {
      const p = Swarm.paint(m, tone);
      expect(glows(p)).toBeGreaterThan(20);
      // and yet it throws a shadow and has edges, as over a sixth of all there is it would burn
      expect(glows(p)).toBeLessThan(255 / 6);
    }
  // blue is blue in the shade as well
  for (const m of [M.sideBlue, M.sideBlueDark, M.stone, M.fireGold])
    expect(glows(Swarm.paint(m, 2))).toBe(0);
});

test('it keeps that however light or dark it is, and what shines more goes by that', () => {
  const p = Swarm.paint(M.sideOrange, 2);
  const at = M.sideOrange * 4 + 2;
  expect(glows(Swarm.shades(0.5)[at]!)).toBe(glows(p));
  expect(glows(Swarm.whiter(p, 0.5))).toBe(glows(p));
  expect(Swarm.lit(p, 0)).toBe(p);
  expect(glows(Swarm.lit(p, 200) >>> 0)).toBe(200);
  expect(Swarm.lit(p, 200) & 0xffffff).toBe(p & 0xffffff);
});

test('what is flat has no light of its own: there that says how thick it is', () => {
  let sent: Uint32Array | Uint8Array = new Uint32Array();
  const own = {
    bufferData: (_: number, l: Uint32Array | Uint8Array): void => void (sent = l.slice()),
  };
  const gl = new Proxy<Record<string, unknown>>(own, {
    get: (o, k: string) => (k in o ? o[k] : (): object => ({})),
  });
  for (const flat of [true, false]) {
    const swarm = new Swarm(gl as unknown as WebGL2RenderingContext, flat);
    swarm.add(0, 0, 5, 2, 0, 0, M.sideOrange, 0.02);
    swarm.send();
    if (flat) expect(glows(sent[7]!)).toBe(5);
    else expect(glows(sent[7]!)).toBeGreaterThan(20);
  }
});
