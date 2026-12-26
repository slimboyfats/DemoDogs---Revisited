import { describe, expect, it } from 'vitest';
import { portrait } from '../engine/portrait';
import { Volume } from '../engine/volume';
import { MAKES } from '../game/garage';
import { PAINTS } from '../game/prizes';
import { assembled, painted } from '../work/shelf';
import type { Vehicle } from './kit';
import { sided } from './liveries';
import { whole } from './portraits';

/** Whose a colour is to the eye, by which way it lies from grey (in Oklab): 0 is blue, 1 is orange, and
 * -1 is neither. */
function whose(rgb: readonly number[]): number {
  const [r, g, b] = rgb.map((c) => (c / 255) ** 2.2) as [number, number, number];
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  const [red, gold] = [1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  if (Math.hypot(red, gold) < 0.055) return -1;
  const way = (Math.atan2(gold, red) * 180) / Math.PI;
  return Math.abs(way + 101) < 30 ? 0 : Math.abs(way - 58) < 24 ? 1 : -1;
}

/** How much of all one sees of it is blue, and how much is orange: from before it and from behind. */
function shares(vehicle: Vehicle): [number, number] {
  const { sx, sy, sz, cells } = whole(vehicle);
  const layer = sx * sy;
  const back = cells.map((_, i) => cells[i - (i % layer) + layer - 1 - (i % layer)]!);
  const n: [number, number] = [0, 0];
  let all = 0;
  for (const of of [cells, back]) {
    const dots = portrait(new Volume(sx, sy, sz, of), 64, 48, { turn: 0.5, up: 0.6 }, 1);
    for (let i = 0; i < dots.length; i += 4) {
      const [r, g, b, on] = [dots[i]!, dots[i + 1]!, dots[i + 2]!, dots[i + 3]!];
      // the line round it is no part of it
      if (!on || (r === 0x14 && g === 0x26 && b === 0x4f)) continue;
      all++;
      const is = whose([r, g, b]);
      if (is >= 0) n[is as 0 | 1]++;
    }
  }
  return [n[0] / all, n[1] / all];
}

describe.each(MAKES)('%s on a side', (make) => {
  const own = assembled(make);

  it.each([null, ...PAINTS])('is in that colour, in %s as well', (paint) => {
    const is = paint ? painted(make, paint) : own;
    for (const side of [0, 1] as const) {
      const n = shares(sided(is, make, paint, side).vehicle);
      expect(n[side], `side ${side}`).toBeGreaterThan(0.18);
      expect(n[1 - side], `the other than ${side}`).toBeLessThan(0.05);
    }
  });

  it('has every block where it was, and the same dog in it', () => {
    const { vehicle, shaped } = sided(own, make, null, 1);
    for (const [i, p] of own.vehicle.parts.entries()) {
      const is = vehicle.parts[i]!;
      expect(is.name).toBe(p.name);
      if (p.name === 'dog') expect(is).toBe(p);
      for (const [k, vol] of [p.vol, ...(p.frames ?? [])].entries()) {
        const to = [is.vol, ...(is.frames ?? [])][k]!;
        expect(to.cells.map((m) => +!!m)).toEqual(vol.cells.map((m) => +!!m));
        const [was, now] = [own.shaped.get(vol)!, shaped.get(to)!];
        expect(now.vol).toBe(to);
        expect(now.mesh.quads).toBe(was.mesh.quads);
        expect(now.mesh.faces).toHaveLength(was.mesh.faces.length);
      }
    }
  });
});
