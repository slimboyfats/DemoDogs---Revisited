import { describe, expect, it } from 'vitest';
import { meshVolume, type Mesh } from '../engine/mesher';
import type { Handle, Renderer } from '../engine/renderer';
import { finely, type Volume } from '../engine/volume';
import { GARAGE, MAKES } from '../game/garage';
import { makeStock } from '../game/rig';
import { SIDES } from '../models/liveries';
import { THINGS } from '../models/things';
import { work } from './jobs';
import { assembled, painted } from './shelf';

const fine = (name: string, n: number): readonly (Mesh | null)[] =>
  work({ kind: 'fine', name, n }).fine;

/** From where to where there is any of it on each axis, in blocks: `n` cells to one. */
function reach({ quads }: Mesh, n = 1): number[] {
  const l = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let q = 0; q < quads.length; q += 4)
    for (let k = 0; k < 3; k++) {
      const v = (quads[q]! >> (k * 10)) & 1023;
      l[k] = Math.min(l[k]!, v / n);
      l[k + 3] = Math.max(l[k + 3]!, v / n);
    }
  return l;
}
/** What is worn, and what is bolted on. */
const WORN = Object.keys(THINGS).filter((n) => /^(hat|arms)-/.test(n));

describe('in finer blocks', () => {
  it.each(MAKES)('%s is there part for part, each where it was', (make) => {
    const { vehicle, shaped } = assembled(make);
    const all = fine(make, 2);
    expect(all).toHaveLength(vehicle.parts.length);
    for (const [i, { vol, name }] of vehicle.parts.entries()) {
      const mesh = all[i];
      // one that looks like another has none of its own
      expect(!mesh, name).toBe(vehicle.parts.findIndex((p) => p.vol === vol) < i);
      if (!mesh) continue;
      const was = reach(shaped.get(vol)!.mesh);
      for (const [k, v] of reach(mesh, 2).entries())
        expect(Math.abs(v - was[k]!), `${name}: ${k}`).toBeLessThan(1.6);
    }
  });

  it.each(MAKES)('%s has about as much to it as it has', (make) => {
    const [own, finer] = [GARAGE[make].model(), finely(2, () => GARAGE[make].model())];
    const many = (l: readonly { readonly vol: Volume }[]): number =>
      l.reduce((n, { vol }) => n + vol.count(), 0);
    expect(many(finer.parts) / 8 / many(own.parts)).toBeGreaterThan(0.9);
    expect(many(finer.parts) / 8 / many(own.parts)).toBeLessThan(1.1);
  });

  it('is made of each part that asks for it by its name, and in a round of all it looks like as it runs', () => {
    const r = { upload: (_: Mesh, __: number, of = '') => ({ of }) } as unknown as Renderer;
    for (const make of MAKES) {
      const { models, frames } = makeStock(r, assembled(make), make);
      const [own, half] = [fine(make, 1), fine(make, 2)];
      expect(half).toHaveLength(models.length);
      for (const [l, there] of [
        [models.map((m) => m.h), half],
        [[...models.map((m) => m.h), ...frames.flat()], own],
      ] as const)
        for (const { of } of new Set<Handle>(l)) {
          const [name, i] = of.split('#');
          expect(name).toBe(make);
          expect(there[Number(i)], of).toBeTruthy();
        }
    }
  });

  it('is there of all that is worn, and all that is bolted on', () => {
    expect(WORN.length).toBeGreaterThan(20);
    for (const name of WORN) {
      const own = THINGS[name]!();
      const [mesh, ...more] = fine(name, 2);
      expect(more).toHaveLength(0);
      const was = reach(meshVolume(own));
      for (const [k, v] of reach(mesh!, 2).entries())
        expect(Math.abs(v - was[k]!), `${name}: ${k}`).toBeLessThan(1.6);
      const [n, is] = [own.count(), finely(2, THINGS[name]!).count() / 8];
      expect(Math.abs(is - n) / n, name).toBeLessThan(0.2);
    }
  });

  it('wears its coat of paint, and the colours of its side', () => {
    const [own, gold, blue, orange] = ['mule', 'mule+gold', 'mule@0', 'mule@1'].map((name) => {
      const l = fine(name, 1).flatMap((m) => [...(m?.faces ?? [])].filter((_, f) => f % 4 === 0));
      return new Set(l);
    }) as [Set<number>, Set<number>, Set<number>, Set<number>];
    const { vehicle } = painted('mule', 'gold');
    const body = vehicle.parts[0]!.vol.cells;
    const paint = body.find((m, i) => m !== assembled('mule').vehicle.parts[0]!.vol.cells[i])!;
    expect([own, gold].map((s) => s.has(paint))).toEqual([false, true]);
    for (const [side, l] of [
      [0, blue],
      [1, orange],
    ] as const) {
      expect(l.has(SIDES[side].main)).toBe(true);
      expect(l.has(SIDES[1 - side]!.main)).toBe(false);
      expect(own.has(SIDES[side].main)).toBe(false);
    }
  });
});
