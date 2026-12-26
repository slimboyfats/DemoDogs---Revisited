import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { curve, dice, within } from './kit';

/** What is let go at one another in an arena to have what the other carries: a missile, a drum that
 * sends a wave out, a laser, and a ball of iron on a chain. The magnet on a chain is the great
 * horseshoe of gadgets.ts. */

/** A missile, as long as a car's bonnet is wide: a red nose, a belt, and four fins at its tail. */
export const MISSILE = { long: 34, wide: 15 } as const;
export function missile(): Volume {
  const { long, wide } = MISSILE;
  const v = new Volume(long, wide, wide);
  const c = wide / 2;
  const thick = curve([
    [0, 3.2],
    [2, 4.3],
    [23, 4.6],
    [28, 3.7],
    [32, 1.9],
    [34, 0.9],
  ]);
  v.shape((x, y, z) => {
    const [a, b] = [Math.abs(y - c), Math.abs(z - c)];
    const r = Math.hypot(a, b);
    if (r < thick(x)) {
      if (x < 2) return r < 2.6 ? M.fireGold : M.gun;
      if (x > 23) return within(x, 27, 28.2) ? M.redDark : M.signalRed;
      if (within(x, 18, 22))
        return (Math.floor(x / 2) + Math.floor((y + z) / 3)) % 2 ? M.black : M.petalYellow;
      return within(x, 9, 10) ? M.navy : M.white;
    }
    // the fins stand off it crosswise, and are swept back
    const out = Math.max(a, b);
    if (Math.min(a, b) > 0.8 || out > 7.5 || x > 12 - out * 0.9 || x < 1) return 0;
    return out > 6.4 ? M.petalYellow : M.kerbRed;
  });
  return v;
}
/** Where on the rail over the nose each of them lies, by how many there are: to the left, and up. */
export const RAILS: readonly (readonly (readonly [y: number, z: number])[])[] = [
  [],
  [[0, 4]],
  [
    [-9, 4],
    [9, 4],
  ],
  [
    [-9, 3],
    [9, 3],
    [0, 15],
  ],
];

/** The rail they lie on. */
export function rail(): Volume {
  const v = new Volume(22, 30, 4);
  v.shape((x, y, z) => {
    if (z < 2) return Math.abs(y - 15) < 5 && within(x, 4, 18) ? M.gun : 0;
    if (!within(x, 2, 5) && !within(x, 15, 18))
      return within(Math.abs(y - 15), 7, 11) ? M.steelDark : 0;
    return M.steel;
  });
  return v;
}

/** A great drum with rings on its top, as they go out over the ground when it is struck. */
export const DRUM = { wide: 32, high: 22 } as const;
export function drum(): Volume {
  const { wide, high } = DRUM;
  const v = new Volume(wide, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    const r = Math.hypot(x - c, y - c);
    if (z < 3) return r < 9 ? M.gun : 0;
    const waist = 15.4 - Math.max(0, 1 - Math.abs(z - 11) / 7) * 2.6;
    if (r > waist) return 0;
    if (z > high - 2) {
      // out from its middle: gold, white and black in turn
      if (r < 3.4) return M.fireGold;
      if (r > 14) return M.chrome;
      return within(r, 5.6, 7.6) || within(r, 9.8, 11.8) ? M.white : M.black;
    }
    if (z > high - 5 || z < 6) return M.chrome;
    // ropes that go up and down about it
    const turn = (Math.atan2(y - c, x - c) / Math.PI / 2 + 1) * 10;
    const up = (z - 6) / 11;
    const rope = [turn + up, turn - up].some((k) => Math.abs((k % 1) - 0.5) < 0.13);
    return rope && r > waist - 1.2 ? M.petalYellow : M.purple;
  });
  return v;
}

/** A laser on a foot: a white housing, a barrel in rings of chrome, and a lens that glows. */
export const LASER = { long: 42, wide: 17, high: 21, eye: 12.5 } as const;
export function laser(): Volume {
  const { long, wide, high, eye } = LASER;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  v.shape((x, y, z) => {
    const [dy, dz] = [Math.abs(y - c), z - eye];
    if (z < 6)
      return dy < (z < 2 ? 6 : 2.6) && within(x, 9, z < 2 ? 23 : 18)
        ? z < 2
          ? M.gun
          : M.steelDark
        : 0;
    const r = Math.hypot(dy, dz);
    if (x < 21) {
      const out = Math.max(dy, Math.abs(dz), (dy + Math.abs(dz)) * 0.74);
      if (out > (x < 2 ? 5.4 : 7)) return 0;
      if (x < 2) return M.gun;
      // vents in its sides, and lamps on its back
      if (dz > 6 && within(x, 6, 16) && dy < 1.5) return Math.floor(x) % 4 < 2 ? M.go : M.black;
      if (dy > 6 && within(x, 5, 14)) return Math.floor(x) % 3 === 0 ? M.black : M.plate;
      return within(x, 16, 18) ? M.greenDark : M.white;
    }
    if (x > long - 3) return r < 3.4 ? M.signalGo : r < 5 ? M.chrome : 0;
    const ring = Math.floor(x - 21) % 5 < 2;
    return r < (ring ? 6 - (x - 21) * 0.07 : 3) ? (ring ? M.chrome : M.green) : 0;
  });
  return v;
}

/** A ball of iron with studs all over, as thick as a car is wide. */
export const BALL = 33;
export function ironBall(): Volume {
  const n = BALL;
  const c = n / 2;
  const v = new Volume(n, n, n);
  // the studs stand where the corners and the faces of a die are
  const studs = [-1, 0, 1].flatMap((x) =>
    [-1, 0, 1].flatMap((y) =>
      [-1, 0, 1].flatMap((z) => {
        const l = Math.hypot(x, y, z);
        return Math.abs(l - 1) < 0.1 || l > 1.6 ? [[x / l, y / l, z / l] as const] : [];
      }),
    ),
  );
  v.shape((x, y, z) => {
    const [dx, dy, dz] = [x - c, y - c, z - c];
    const r = Math.hypot(dx, dy, dz);
    if (r > 16.5) return 0;
    for (const [a, b, d] of studs) {
      const on = dx * a + dy * b + dz * d;
      if (on < 11) continue;
      const off = Math.sqrt(Math.max(0, r * r - on * on));
      if (off < (16.6 - on) * 0.72) return on > 14.4 ? M.chrome : M.steel;
    }
    if (r > 12.4) return 0;
    if (Math.abs(dz) < 1.6) return M.kerbRed;
    return dice(Math.floor(x), Math.floor(y), Math.floor(z)) > 0.86 ? M.steelDark : M.gun;
  });
  return v;
}
