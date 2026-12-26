import { expect, test } from 'vitest';
import { bind, bindArray, corners, Program, shows } from './gl';

/** A chip that writes down what it is told. */
function chip(): { gl: WebGL2RenderingContext; said: string[] } {
  const said: string[] = [];
  const gl = {
    TEXTURE0: 0,
    TEXTURE_2D: 2,
    TEXTURE_2D_ARRAY: 3,
    activeTexture: (unit: number) => said.push(`unit ${unit}`),
    bindTexture: (kind: number, tex: { is: string }) => said.push(`${kind} ${tex.is}`),
    bindVertexArray: (l: { is: string }) => said.push(`corners ${l.is}`),
    uniform2f: (name: string, a: number, b: number) => said.push(`${name} ${a} ${b}`),
    uniform1i: (name: string, n: number) => said.push(`${name} ${n}`),
    getUniformLocation: (_: unknown, name: string) => name,
  };
  return { gl: gl as unknown as WebGL2RenderingContext, said };
}

test('a texture that is bound already is not bound again, but the next one asked for is spoken to', () => {
  const { gl, said } = chip();
  const [a, b] = [{ is: 'a' }, { is: 'b' }];
  bind(gl, 1, a);
  bind(gl, 1, a);
  bindArray(gl, 1, b);
  expect(said.splice(0)).toEqual(['unit 1', '2 a', '3 b']);
  bind(gl, 2, a);
  bind(gl, 1, a);
  expect(said.splice(0)).toEqual(['unit 2', '2 a', 'unit 1']);
  // another chip knows nothing of that
  const other = chip();
  bind(other.gl, 1, a);
  expect(other.said).toEqual(['unit 1', '2 a']);
});

test('one that is only read from need not be spoken to if it is there already', () => {
  const { gl, said } = chip();
  const [a, b] = [{ is: 'a' }, { is: 'b' }];
  shows(gl, 1, a);
  shows(gl, 2, b);
  expect(said.splice(0)).toEqual(['unit 1', '2 a', 'unit 2', '2 b']);
  shows(gl, 1, a);
  expect(said).toEqual([]);
  // but whoever is to do something to it says so
  bind(gl, 1, a);
  expect(said).toEqual(['unit 1']);
});

test('corners stay until others are drawn', () => {
  const { gl, said } = chip();
  const [a, b] = [{ is: 'a' }, { is: 'b' }];
  for (const l of [a, a, b, b, a]) corners(gl, l);
  expect(said).toEqual(['corners a', 'corners b', 'corners a']);
});

test('a program is told no number twice', () => {
  const { gl, said } = chip();
  const all = new Proxy(gl, { get: (of, what) => Reflect.get(of, what) ?? (() => ({})) });
  const p = new Program(all, 'tried', '', '', {});
  p.two('at', 0, 0);
  p.two('at', 0, 0);
  p.two('at', 0, 1);
  p.many('n', 3);
  p.many('n', 3);
  p.two('at', 0, 1);
  p.two('at', 0, 0);
  expect(said).toEqual(['at 0 0', 'at 0 1', 'n 3', 'at 0 0']);
});
