import { beforeEach, expect, test } from 'vitest';
import { Patch } from '../world/ground';
import type { Program } from './gl';
import { COLUMNS, full, grownTo, inFull, LEVEL, stemOf, thin, type Soil } from './soil';
import { ROOM, Soils, TABLES } from './soils';

/** A chip that keeps what is written to which of its textures, how, and so many rows of it. */
let sent: { tex: unknown; as: string; rows: number; bytes: Uint8Array }[] = [];
/** What is looked up now: in which texture, how high that is and from which row on. */
let shown: { tex: unknown; high: number; row: number };
let at: unknown = null;
/** How many textures it had to make room for. */
let made = 0;
const gl = new Proxy(
  {
    createTexture: () => ({}),
    bindTexture: (_: number, tex: unknown) => void (at = tex),
    texStorage2D: () => void made++,
    texSubImage2D: (...l: unknown[]) =>
      void sent.push({
        tex: at,
        as: l[6] as string,
        rows: l[5] as number,
        bytes: (l[8] as Uint8Array).slice(),
      }),
  } as Record<string, unknown>,
  { get: (o, k: string) => o[k] ?? (/^[A-Z]/.test(k) ? k : () => undefined) },
) as unknown as WebGL2RenderingContext;
const program = {
  two: (_: string, high: number, row: number) => void (shown = { tex: at, high, row }),
} as unknown as Program;
beforeEach(() => {
  sent = [];
  made = 0;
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
const some = (n: number, from = 1): Soil[] =>
  Array.from({ length: n }, (_, i) => thin(patch(3, i + from))!);

test('level squares go there in a byte and a half a column, and how high each is is told beside that', () => {
  const two = [patch(5), patch(7, 30)];
  const soils = new Soils(gl, 9);
  const l = two.map((p) => thin(p)!);
  soils.send(l);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ as: 'RED_INTEGER', rows: LEVEL * 2 });
  two.forEach((p, i) => {
    soils.tells(program, l[i]!);
    expect(shown).toEqual({ tex: sent[0]!.tex, high: i ? 30 : 12, row: LEVEL * i });
    const bytes = sent[0]!.bytes.subarray(shown.row * COLUMNS);
    for (const k of [0, 1, 77, 2311, COLUMNS * COLUMNS - 1]) {
      const both = bytes[COLUMNS * COLUMNS + (k >> 1)]!;
      expect([bytes[k], k & 1 ? both >> 4 : both & 15]).toEqual([p.top[k], p.shade[k]]);
    }
  });
});

test('one with a hill in it, or with something that grows on it, is told column by column', () => {
  const soils = new Soils(gl, 9);
  const hill = thin(patch(5, 12, 4))!;
  const grown = patch(3);
  grown.tall[99] = 3;
  grown.stem = 7;
  const all = full(grown);
  soils.send([hill, all, ...some(2)]);
  expect(sent.map((s) => [s.as, s.rows])).toEqual([
    ['RED_INTEGER', LEVEL * 2],
    ['RGBA_INTEGER', COLUMNS * 2],
  ]);
  for (const [i, soil] of [hill, all].entries()) {
    soils.tells(program, soil);
    expect(shown).toEqual({ tex: sent[1]!.tex, high: 0, row: COLUMNS * i });
    const own = sent[1]!.bytes.subarray(
      shown.row * COLUMNS * 4,
      (shown.row + COLUMNS) * COLUMNS * 4,
    );
    expect(Buffer.compare(own, inFull(soil))).toBe(0);
  }
  expect([stemOf(all), grownTo(all), grownTo(hill)]).toEqual([7, 3, 0]);
});

test('each picture has a table of its own, and nothing is written to one the last few were painted from', () => {
  const soils = new Soils(gl, 9);
  // somebody drives on: some that are new in each picture, and one that was there in the one before
  const all = some(3 * TABLES * 3);
  const last: unknown[] = [];
  for (let k = 0; k < all.length; k += 3) {
    const l = all.slice(Math.max(0, k - 1), k + 3);
    sent = [];
    soils.send(l);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.rows).toBe(LEVEL * 3);
    expect(last.slice(1 - TABLES)).not.toContain(sent[0]!.tex);
    last.push(sent[0]!.tex);
    for (const s of l) soils.tells(program, s);
    expect(sent).toHaveLength(1);
  }
  // and nothing at all goes there for what is there already
  sent = [];
  soils.send(all.slice(-6));
  expect(sent).toHaveLength(0);
});

test('of more than there is room for the others come as it is their turn', () => {
  const soils = new Soils(gl, 9);
  const all = some(ROOM * 2 + 3);
  soils.send(all);
  expect(sent.map((s) => s.rows)).toEqual([LEVEL * ROOM]);
  for (const s of all) {
    soils.tells(program, s);
    const { bytes } = sent.find((x) => x.tex === shown.tex)!;
    soils.tells(program, s);
    expect(bytes.subarray(shown.row * COLUMNS, shown.row * COLUMNS + 200)).toEqual(
      new Uint8Array(patch(3, shown.high).top.subarray(0, 200)),
    );
    expect(shown.high).toBe(all.indexOf(s) + 1);
  }
  expect(sent.map((s) => s.rows)).toEqual([ROOM, ROOM, 3].map((n) => n * LEVEL));
  // one nobody spoke of comes by itself
  const [other] = some(1, 200);
  soils.tells(program, other!);
  expect(sent.at(-1)!.rows).toBe(LEVEL);
  expect(shown).toEqual({ tex: sent.at(-1)!.tex, high: 200, row: 0 });
});

test('all of its tables can be there before the first hole is dug, and then none is made any more', () => {
  const soils = new Soils(gl, 9);
  soils.readies();
  expect(made).toBe(TABLES * 2);
  for (let i = 0; i < TABLES * 2; i++) {
    soils.send([...some(3, i * 3 + 1), thin(patch(5, 12, i + 4))!]);
    expect(sent.slice(-2).map(({ as }) => as)).toEqual(['RED_INTEGER', 'RGBA_INTEGER']);
  }
  soils.readies();
  expect(made).toBe(TABLES * 2);
});
