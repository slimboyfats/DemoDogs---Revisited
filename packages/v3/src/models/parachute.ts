import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { tube } from './kit';

/** A round canopy in stripes with its lines, thirty-four blocks across: what a dog comes down on. */
export function parachute(): Volume {
  const v = new Volume(34, 34, 40);
  const c = 17;
  const at = (a: number, out: number): Vec3 => [
    c + Math.cos(a) * out,
    c + Math.sin(a) * out,
    (out - 2) * 1.985,
  ];
  v.shape(
    (x, y, z) => {
      const [dx, dy] = [x - c, y - c];
      const d = Math.hypot(dx, dy, (z - 26) * 1.35);
      if (d >= 16.8 || d <= 14.6) return 0;
      return Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * 5) % 2 ? M.kerbRed : M.white;
    },
    [0, 0, 26, 34, 34, 40],
  );
  // eight lines from the rim down to the dog's shoulders
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    tube(v, at(a, 2), at(a, 15.6), 0.75, M.canvas, true);
  }
  return v;
}
