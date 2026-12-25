import type { Light } from '../engine/light';
import { linear, materialOf } from '../engine/materials';
import { dice, rises } from '../models/kit';

/**
 * How the sun falls on ground that is not quite level: on what the wind drew into sand, on heaves of
 * dust, on the walls of a hollow, on a print. What goes up away from the sun is turned to it and is
 * bright, what goes down there is dark. It is only painted: no wheel feels any of it, and it takes the
 * chip nothing, but a wide open pitch is a place for it, and not a sheet of paper.
 */
export class Leans {
  /** Away from the sun, flat on the ground. */
  readonly x: number;
  readonly y: number;
  /** How far it takes the light to come down by one block. */
  readonly low: number;

  constructor({ from: [x, y, z] }: Light) {
    const flat = Math.sqrt(x * x + y * y);
    [this.x, this.y, this.low] = [-x / flat, -y / flat, flat / z];
  }

  /** How much of the sun there is on ground that goes up so much away from it for each block, 1 on
   * level ground; `steep`: how steep it is at all, squared. No side of it is ever black: `least`. */
  light(up: number, steep = up * up, least = 0.34): number {
    return Math.max(least, (1 + up * this.low) / Math.sqrt(1 + steep));
  }

  /** Smooth hills so many blocks broad and so many high: how much they go up away from the sun. `z`
   * tells them apart from others. */
  hills(x: number, y: number, size: number, z: number, high: number): number {
    return (rises(x / size, y / size, z, this.x, this.y) * high) / size;
  }

  /** What the wind draws, one wave after another: `at` is how many of them on a place is, `wx`, `wy`
   * which way they go. A wave is slow to rise and quick to fall. */
  waves(at: number, wx: number, wy: number): number {
    const t = (at - Math.floor(at)) * Math.PI * 2;
    return (Math.sin(t) + 0.42 * Math.sin(t * 2 + 0.9)) * (wx * this.x + wy * this.y);
  }
}

/** A ground of these materials, from dark to bright: what it is made of where it throws so much light
 * back, 0 to 1. One goes over into the next without a step, as each may be lighter or darker by its
 * `grain`. `most` is the one it is of wherever that can be: sand in the shade is no other sand, and
 * where one colour ended and the next began one would see an edge. */
export function toned(of: readonly number[], most = -1): (light: number, roll: number) => number {
  const tones = of.map((m) => {
    const { color, grain = 0.1 } = materialOf(m);
    const [r, g, b] = linear(color);
    return { m, light: 0.2126 * r + 0.7152 * g + 0.0722 * b, grain };
  });
  /** Up to where it is the one, and from where on the next. */
  const till = tones.slice(1).map((t, i) => {
    const last = tones[i]!;
    if (i === most) return last.light * (1 + last.grain);
    return i + 1 === most ? t.light * (1 - t.grain) : Math.sqrt(t.light * last.light);
  });
  return (light, roll) => {
    let k = 0;
    while (k < till.length && light > till[k]!) k++;
    const t = tones[k]!;
    const own = 8 + ((light / t.light - 1) / t.grain) * 7.5 + roll - 0.5;
    return t.m + (Math.max(0, Math.min(15, Math.floor(own))) << 8);
  };
}

/** From 0 to 1 as `t` goes there, without a corner. */
export const smooth = (t: number): number => {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
};

/** One trail in some of the squares of this size: how many of those have one, how far a dog treads, how
 * far to the side, and how long a trail is, to both sides of its middle. */
const TRAIL = { each: 210, many: 0.3, step: 17, aside: 4.4, half: 78 } as const;
/** The toes of a paw: where they are, ahead and to the side. */
const TOES = [
  [2.2, -3.4],
  [4, -1.3],
  [4, 1.3],
  [2.2, 3.4],
] as const;

/** Where a dog went over soft ground: 1 in the print of a paw, 0 beside it. */
export function pawed(x: number, y: number): number {
  const { each, many, step, aside, half } = TRAIL;
  const [i, j] = [Math.floor(x / each), Math.floor(y / each)];
  if (dice(i, j, 90) > many) return 0;
  const a = dice(i, j, 91) * Math.PI * 2;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const [u, v] = [x - (i + 0.5) * each, y - (j + 0.5) * each];
  const on = u * c + v * s;
  if (Math.abs(on) > half) return 0;
  // nobody goes quite straight
  const off = v * c - u * s + (dice(i, j, 92) - 0.5) * 0.008 * on * on;
  if (Math.abs(off) > aside + 5) return 0;
  const n = Math.floor(on / step);
  const [p, q] = [on - (n + 0.5) * step, off - (n & 1 ? aside : -aside)];
  if (((p + 1.4) * (p + 1.4)) / 6.8 + (q * q) / 9 < 1) return 1;
  for (const [t, r] of TOES) if ((p - t) * (p - t) + (q - r) * (q - r) < 1.7) return 1;
  return 0;
}
