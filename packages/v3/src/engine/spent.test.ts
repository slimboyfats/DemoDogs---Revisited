import { afterEach, expect, it } from 'vitest';
import type { Mesh } from './mesher';
import { sent, spent } from './spent';

const { transfer } = ArrayBuffer.prototype as { transfer?: unknown };
afterEach(() => {
  Object.assign(ArrayBuffer.prototype, { transfer });
});

const mesh = (glass?: Mesh): Mesh => ({
  quads: new Uint32Array(8),
  quadCount: 2,
  faces: new Uint8Array(12),
  faceCount: 3,
  size: [1, 1, 1],
  ...(glass ? { glass } : {}),
});

it('gives back what lists took, once and for all', () => {
  const [a, b] = [new Uint8Array(100), new ArrayBuffer(50)];
  spent(a, b);
  // a second time there is nothing left to give
  spent(a, b);
  expect([a.length, b.byteLength]).toEqual([0, 0]);
});

it('does the same for a mesh and for the glass in it, and minds none', () => {
  const panes = mesh();
  const house = mesh(panes);
  sent(house, null, undefined);
  for (const { quads, faces } of [house, panes]) expect(quads.length + faces.length).toBe(0);
});

it('leaves it to the browser where that cannot do it', () => {
  Object.assign(ArrayBuffer.prototype, { transfer: undefined });
  const a = new Uint8Array(100);
  spent(a);
  expect(a.length).toBe(100);
});
