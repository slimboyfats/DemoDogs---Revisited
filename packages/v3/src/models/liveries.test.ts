import { describe, expect, it } from 'vitest';
import { portrait } from '../engine/portrait';
import { shaped as shape } from '../engine/shaped';
import { Volume } from '../engine/volume';
import { GARAGE, MAKES } from '../game/garage';
import { PAINTS } from '../game/prizes';
import { assembled, painted } from '../work/shelf';
import type { Vehicle } from './kit';
import { clad, SIDES, sided, type Tint } from './liveries';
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

  it('has a pattern in two tones, the same one on either side', () => {
    const sides = [sided(own, make, null, 0), sided(own, make, null, 1)] as const;
    const n: Record<Tint, number> = { main: 0, dark: 0, light: 0, trim: 0 };
    for (const i of own.vehicle.parts.keys()) {
      const [blue, orange] = sides.map(({ vehicle, shaped }) => {
        const { vol } = vehicle.parts[i]!;
        const faces = shaped.get(vol)!.mesh.faces.filter((_, f) => f % 4 === 0);
        // what one sees of a block is what it is made of: all but some that lie over a gap, unseen
        const anew = shape(vol).mesh.faces.filter((_, f) => f % 4 === 0);
        expect(faces.filter((m, f) => m !== anew[f]).length).toBeLessThan(25);
        return faces;
      }) as [Uint8Array, Uint8Array];
      for (const [f, m] of blue.entries())
        for (const tint of Object.keys(n) as Tint[])
          if (SIDES[0][tint] === m && SIDES[1][tint] === orange[f]) n[tint]++;
    }
    const share = n.trim / (n.main + n.dark + n.light + n.trim);
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.5);
  });

  it('looks the same painted before there is a picture of it', () => {
    const { vehicle, shaped } = sided(own, make, null, 1);
    const all = clad(GARAGE[make].model(), make, null, 1);
    for (const [i, { name, vol }] of all.parts.entries()) {
      const was = shaped.get(vehicle.parts[i]!.vol)!.mesh;
      const is = shape(vol).mesh;
      expect([...is.quads], name).toEqual([...was.quads]);
      let other = 0;
      for (let f = 0; f < is.faces.length; f += 4) if (is.faces[f] !== was.faces[f]) other++;
      // (but for some that lie over a gap, unseen)
      expect(other, name).toBeLessThan(25);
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
