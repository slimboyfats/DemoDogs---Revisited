import { expect, test } from 'vitest';
import { Facts, KNOWN, Tints } from './facts';
import type { Program } from './gl';

const SOURCES = import.meta.glob<string>(['./*.ts', '!./*.test.ts', '!./facts.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** A chip that writes down which list it is told, and what is in that; and programs for it. */
function chip(): { gl: WebGL2RenderingContext; told: number[][]; program: () => Program } {
  const told: number[][] = [];
  const gl = { uniform4fv: (_: unknown, l: Float32Array) => told.push([...l]) };
  const program = (): Program =>
    ({ knows: new Map(), u: (name: string) => name }) as unknown as Program;
  return { gl: gl as unknown as WebGL2RenderingContext, told, program };
}

/** What stands for each name in a shader. */
const names = new Map([...KNOWN.matchAll(/^#define (\w+) (.+)$/gm)].map(([, a, b]) => [a!, b!]));

test('each program is told once of what it does not know yet, in one go', () => {
  const { gl, told, program } = chip();
  const [facts, other, one, two] = [new Facts(), new Facts(), program(), program()];
  facts.put('u_time', 3);
  facts.lay('u_eye', [1, 2, 5]);
  for (const p of [one, one, two, one]) facts.tell(gl, p);
  expect(told).toHaveLength(2);
  // the same once more is nothing new
  facts.put('u_time', 3);
  facts.tell(gl, one);
  expect(told).toHaveLength(2);
  facts.put('u_time', 4);
  facts.tell(gl, one);
  expect(told).toHaveLength(3);
  expect(told[2]!.filter((v) => v)).toEqual([1, 2, 5, 4]);
  // another list is another picture, though there is the same in it; and then this one is news again
  other.put('u_time', 4);
  other.tell(gl, one);
  facts.tell(gl, one);
  expect(told).toHaveLength(5);
});

test('a shader finds each of them where it was put, and none lies on another', () => {
  const { gl, told, program } = chip();
  const taken = new Map<number, string>();
  for (const [name, is] of names) {
    const all = [...is.matchAll(/u_facts\[(\d+)\](?:\.(\w+))?/g)];
    const places = all.flatMap(([, row, which = 'xyzw']) =>
      [...which].map((c) => Number(row) * 4 + 'xyzw'.indexOf(c)),
    );
    if (!places.length) continue;
    for (const at of places) {
      expect(taken.get(at), `${name} at ${String(at)}`).toBeUndefined();
      taken.set(at, name);
    }
    const facts = new Facts();
    facts.lay(
      name as 'u_vp',
      places.map((_, i) => i + 1),
    );
    facts.tell(gl, program());
    const last = told.at(-1)!;
    expect(places.map((at) => last[at])).toEqual(places.map((_, i) => i + 1));
    expect(last.filter((v) => v)).toHaveLength(places.length);
  }
  expect(taken.size).toBeGreaterThan(60);
});

test('colours go to rows of their own', () => {
  const { gl, told, program } = chip();
  const tints = new Tints();
  tints.lay('u_light', [1, 2, 3, 4, 5, 6]);
  tints.lay('u_air', [7, 8, 9]);
  tints.tell(gl, program());
  expect(told[0]!.slice(0, 8)).toEqual([1, 2, 3, 0, 4, 5, 6, 0]);
  expect(told[0]!.slice(-4)).toEqual([7, 8, 9, 0]);
});

test('no shader has one of them by itself', () => {
  for (const [file, text] of Object.entries(SOURCES))
    for (const [line, name] of text.matchAll(/^uniform +(?:highp |mediump )?\w+ +(\w+)/gm))
      expect(names.has(name!), `${file}: ${line}`).toBe(false);
});
