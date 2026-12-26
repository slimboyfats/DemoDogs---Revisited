import { beforeEach, expect, test } from 'vitest';
import { Patch } from '../world/ground';
import { COLUMNS, full, grownTo, inFull, LEVEL, stemOf, thin } from './soil';
import { Soils, TABLES } from './soils';

/** A chip that keeps what is written to which of its textures, and how. */
let sent: { tex: unknown; as: string; bytes: Uint8Array }[] = [];
let at: unknown = null;
const gl = new Proxy(
  {
    createTexture: () => ({}),
    bindTexture: (_: number, tex: unknown) => void (at = tex),
    texSubImage2D: (...l: unknown[]) =>
      void sent.push({ tex: at, as: l[6] as string, bytes: (l[8] as Uint8Array).slice() }),
  } as Record<string, unknown>,
  { get: (o, k: string) => o[k] ?? (/^[A-Z]/.test(k) ? k : () => undefined) },
) as unknown as WebGL2RenderingContext;
beforeEach(() => {
  sent = [];
});

/** A square of ground of some things, `high`, but for where it goes up by `hill`. */
function patch(kinds: number, high = 12, hill = 0): Patch {
  const p = new Patch(COLUMNS);
  for (let k = 0; k < p.top.length; k++) {
    p.top[k] = 20 + ((k * 7 + (k >> 5)) % kinds);
    p.shade[k] = (k * 13) % 16;
    p.height[k] = k % 90 < 30 ? high + hill : high;
  }
  return p;
}

test('a level square goes there in a byte and a half a column, and how high it is is told beside that', () => {
  const p = patch(5);
  const soils = new Soils(gl, 9);
  expect(soils.shows(thin(p)!)).toBe(12);
  const [{ as, bytes }] = sent as [(typeof sent)[number]];
  expect(as).toBe('RED_INTEGER');
  expect(bytes).toHaveLength(COLUMNS * LEVEL);
  for (const k of [0, 1, 77, 2311, COLUMNS * COLUMNS - 1]) {
    const two = bytes[COLUMNS * COLUMNS + (k >> 1)]!;
    expect([bytes[k], k & 1 ? two >> 4 : two & 15]).toEqual([p.top[k], p.shade[k]]);
  }
});

test('one with a hill in it, or with something that grows on it, is told column by column', () => {
  const soils = new Soils(gl, 9);
  const hill = thin(patch(5, 12, 4))!;
  expect(soils.shows(hill)).toBe(0);
  const grown = patch(3);
  grown.tall[99] = 3;
  grown.stem = 7;
  const all = full(grown);
  expect(soils.shows(all)).toBe(0);
  expect(sent.map((s) => s.as)).toEqual(['RGBA_INTEGER', 'RGBA_INTEGER']);
  expect(Buffer.compare(sent[0]!.bytes, inFull(hill))).toBe(0);
  expect([stemOf(all), grownTo(all), grownTo(hill)]).toEqual([7, 3, 0]);
});

test('it goes there once, each into the table that was filled longest ago', () => {
  const soils = new Soils(gl, 9);
  const all = Array.from({ length: TABLES + 1 }, (_, i) => thin(patch(3, i + 1))!);
  for (const s of all.slice(0, TABLES)) soils.send(s);
  for (const s of all.slice(0, TABLES)) soils.shows(s);
  expect(sent).toHaveLength(TABLES);
  expect(new Set(sent.map((s) => s.tex)).size).toBe(TABLES);
  // one more takes the place of the first, which has to go there again then
  soils.send(all[TABLES]!);
  expect(sent.at(-1)!.tex).toBe(sent[0]!.tex);
  soils.shows(all[1]!);
  expect(sent).toHaveLength(TABLES + 1);
  expect(soils.shows(all[0]!)).toBe(1);
  expect(sent).toHaveLength(TABLES + 2);
  expect(sent.at(-1)!.tex).toBe(sent[1]!.tex);
});
