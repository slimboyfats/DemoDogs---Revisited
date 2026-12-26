import { expect, test } from 'vitest';
import { M } from './materials';
import { Swarm } from './swarm';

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
