import type { Part } from '@demodogs/shared';
import { disc } from './shapes';

/** Looks shared by many items: wheels, bumpers, pickup boxes, splinters, car chunks. */

/**
 * A wheel: a tyre with a chevron tread cut into it and a raised line round its wall, and an alloy
 * rim set deep in it with five split spokes, a red brake caliper and a drilled disc behind them.
 * `frame` (0-2) turns it.
 */
export function wheel(frame: number): Part {
  const frac = (v: number) => ((v % 1) + 1) % 1;
  return {
    w: 6,
    h: 3,
    layers: 5,
    smooth: true,
    fn: (x, y, z) => {
      const zc = z - 2.5;
      const r = Math.hypot(x, zc);
      const ay = Math.abs(y);
      // a rounded shoulder where the tread meets the sidewall
      if (r > 2.68 - Math.max(0, ay - 0.95) ** 1.5 * 0.85) return null;
      const turn = Math.atan2(zc, x) / (Math.PI * 2) + 0.5;
      if (r < 1.86) {
        if (ay < 0.55) return 'under';
        const t = frac((turn + frame / 15) * 5);
        // the lip of the rim, and the nut in the middle
        if (r > 1.68) return ay < 1.34 ? 'chrome' : null;
        if (r < 0.36) return ay < 1.22 ? 'chrome' : null;
        // the spokes fall away towards the middle, each split in two towards its end
        const face = 1.0 + 0.26 * (r / 1.68);
        const wide = Math.abs(t - 0.5) * r * 1.2566;
        if (r < 0.62 || (wide < 0.3 && !(r > 1.0 && wide < 0.07)))
          return ay < face
            ? Math.abs(r - 0.5) < 0.09 && Math.abs(t - 0.5) < 0.16
              ? 'under'
              : 'hub'
            : null;
        // behind them: the caliper on one side, the disc all round
        if (ay > 0.86) return null;
        if (x > 0.35 && r > 0.85 && Math.abs(zc) < 0.95) return 'paintr';
        return r > 0.75 && r < 1.5 ? (frac(turn * 22) < 0.3 ? 'under' : 'bumper') : 'under';
      }
      if (r < 2.3) return ay > 1.0 && Math.abs(r - 2.1) < 0.07 ? 'plate' : 'tire';
      // tread blocks in a chevron, with a groove round the middle
      const block = frac((turn + frame / 48) * 16 + ay * 0.42);
      if (ay < 0.13 || block > 0.62) return r > 2.55 ? null : 'tire';
      return 'tread';
    },
  };
}

export const BUMPER: Part = {
  w: 3,
  h: 14,
  layers: 2,
  smooth: true,
  fn: (x, y, z) => {
    const ay = Math.abs(y);
    const ax = Math.abs(x);
    // a number plate in the middle of each face
    if (ay < 1.3 && ax > 0.42 && ax < 0.8 && z > 0.2 && z < 1.25)
      return ay < 1.1 && Math.abs(z - 0.72) < 0.28 && ((ay * 3.4 + 0.5) | 0) % 2
        ? 'under'
        : 'plate';
    // a slim bar with rounded ends and a rounded face, over-riders near each end
    if (ay > 4.6 || Math.hypot(Math.max(0, ay - 4.0), x) > 0.7) return null;
    if (Math.abs(ay - 2.9) < 0.35 && ax < 0.9 && z < 1.5) return 'bumper';
    if (Math.hypot(x, (z - 0.7) * 0.9) >= 0.65) return null;
    // a rubber strip along the face
    return ax > 0.45 && Math.abs(z - 0.7) < 0.12 ? 'under' : 'bumper';
  },
};

/** The glowing box every pickup sits in. */
export const PICKUP_BOX: Part = {
  w: 8,
  h: 8,
  layers: 8,
  fn: (x, y, z) => {
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    if (ax > 3.6 || ay > 3.6) return null;
    const edge = Number(ax > 2.6) + Number(ay > 2.6) + Number(z === 0 || z === 7);
    return edge >= 2 ? 'glow' : 'crate';
  },
};

/** The crate of a secret way: bigger, yellow, black at its edges, a glowing band round it. */
export const SECRET_BOX: Part = {
  w: 11,
  h: 11,
  layers: 10,
  fn: (x, y, z) => {
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    if (ax > 4.8 || ay > 4.8) return null;
    const edge = Number(ax > 3.8) + Number(ay > 3.8) + Number(z === 0 || z === 9);
    if (edge >= 2) return 'black';
    if (z === 4 || z === 5) return 'light';
    return 'hazard';
  },
};

/** A decoy: a red rubber squeaky ball with a white band and a brass squeaker. */
export const SQUEAKY: Part = {
  w: 4,
  h: 4,
  layers: 4,
  smooth: true,
  fn: (x, y, z) => {
    const r = Math.hypot(x, y, z - 1.8);
    if (r > 1.75) return null;
    if (z > 3.2 && Math.hypot(x, y) < 0.5) return 'light';
    return Math.abs(x) < 0.4 ? 'paintw' : 'paintr';
  },
};

export const PLANK: Part = {
  w: 8,
  h: 3,
  layers: 1,
  fn: (_x, y) => (Math.abs(y) < 1.2 ? 'wood' : null),
};

/** A lump of a car's paint, thrown off when it is wrecked. */
export const CHUNK: Part = {
  w: 5,
  h: 5,
  layers: 3,
  fn: (x, y, z) => (disc(x, y, 2.2 - z * 0.4) ? (z === 0 ? 'under' : 'paint') : null),
};
