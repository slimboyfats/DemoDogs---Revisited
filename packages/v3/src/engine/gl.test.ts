import { expect, test } from 'vitest';
import { bind, bindArray } from './gl';

/** A chip that writes down what it is told. */
function chip(): { gl: WebGL2RenderingContext; said: string[] } {
  const said: string[] = [];
  const gl = {
    TEXTURE0: 0,
    TEXTURE_2D: 2,
    TEXTURE_2D_ARRAY: 3,
    activeTexture: (unit: number) => said.push(`unit ${unit}`),
    bindTexture: (kind: number, tex: { is: string }) => said.push(`${kind} ${tex.is}`),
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
