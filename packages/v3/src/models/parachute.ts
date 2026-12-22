import { M } from '../engine/materials';
import { Volume } from '../engine/volume';

/** A round canopy in stripes with its lines, thirty-four blocks across: what a dog comes down on. */
export function parachute(): Volume {
  const v = new Volume(34, 34, 40);
  const c = 17;
  v.shape((x, y, z) => {
    const [dx, dy] = [x - c, y - c];
    const flat = Math.hypot(dx, dy);
    const d = Math.hypot(flat, (z - 26) * 1.35);
    if (z > 26 && d < 16.8 && d > 14.6) {
      const a = Math.atan2(dy, dx) / Math.PI + 1;
      return Math.floor(a * 5) % 2 ? M.kerbRed : M.white;
    }
    // eight lines from the rim down to the dog's shoulders
    if (z <= 27) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const r = 2 + (z / 27) * 13.6;
        if (Math.hypot(dx - Math.cos(a) * r, dy - Math.sin(a) * r) < 0.75) return M.canvas;
      }
    }
    return 0;
  });
  return v;
}
