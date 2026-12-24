import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { within } from './kit';

/** A dog as far as the shoulders, facing +x: what looks out of every vehicle. */
export interface DogLook {
  readonly fur: number;
  readonly mask: number;
  readonly ears: number;
  readonly scarf: number;
  /** A helmet instead of a bare head. */
  readonly helmet?: number;
  /** Its ears stand up. */
  readonly up?: boolean;
}

export const DOG_AT: readonly [number, number, number] = [6, 6, 0];

export function dog({ fur, mask, ears, scarf, helmet, up }: DogLook): Volume {
  const v = new Volume(16, 12, up ? 18 : 14);
  const mid = 6;
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - mid);
      // the shoulders and a scarf
      if (z < 3) return Math.hypot(x - 5.5, (y - mid) * 0.9) < 4 ? (z > 1 ? scarf : fur) : 0;
      // the skull, a little wider than it is high
      const skull = Math.hypot((x - 5.5) / 4.4, (y - mid) / 4.4, (z - 7.6) / 4.6);
      if (skull < 1) return helmet && z > 7.6 && x < 9 ? helmet : a < 1.2 && x > 7 ? mask : fur;
      // the muzzle with its nose
      if (within(x, 8, 14) && a < 2.1 && within(z, 4.5, 7.6)) {
        if (x > 13 && z > 6 && a < 1.2) return M.black;
        return z < 5.2 && a < 1 && x > 11 ? M.tongue : mask;
      }
      return 0;
    },
    [1, 2, 0, 14, 10, 12],
  );
  // goggles on a strap
  v.paint((x, y, z, was) => {
    if (!within(z, 7.6, 10) || was === mask) return was === mask && x > 8 ? was : was;
    const a = Math.abs(y - mid);
    if (x > 7.4 && within(a, 0.6, 3.2)) return z > 8 ? M.glassHi : M.black;
    return within(z, 8, 9) ? M.leather : was;
  });
  if (up) {
    // big ones, pointed, pink inside
    for (const s of [-1, 1])
      v.shape(
        (x, y, z, was) => {
          const a = (y - mid) * s;
          const out = Math.abs(a - 3.2 - (z - 10) * 0.18);
          if (z < 9.5 || out > 2.4 - (z - 10) * 0.28 || !within(x, 3, 6)) return was;
          return x > 5 && out < 1.2 - (z - 10) * 0.12 ? M.tongue : ears;
        },
        [3, 0, 9, 7, 12, 18],
      );
    return v;
  }
  // ears: hanging, longer at the back
  for (const s of [-1, 1])
    v.shape(
      (x, y, z, was) => {
        const a = (y - mid) * s;
        const tip = 4.4 + (x - 3) * 0.2;
        return within(a, 3.6, 5.4) && within(x, 3, 7) && z > tip && z < 11 - (a - 3.6) * 1.2
          ? ears
          : was;
      },
      [3, 1, 5, 7, 11, 10],
    );
  return v;
}

export const REX: DogLook = { fur: M.fur, mask: M.furLight, ears: M.furDark, scarf: M.red };
export const GUNNER: DogLook = {
  fur: M.steelDark,
  mask: M.white,
  ears: M.black,
  scarf: M.canvas,
  helmet: M.oliveDark,
};
export const BISCUIT: DogLook = {
  fur: M.furLight,
  mask: M.white,
  ears: M.fur,
  scarf: M.black,
};
export const PICKLE: DogLook = {
  fur: M.white,
  mask: M.furLight,
  ears: M.black,
  scarf: M.orange,
};
export const MOOSE: DogLook = {
  fur: M.furDark,
  mask: M.fur,
  ears: M.black,
  scarf: M.yellow,
};
export const PEPPER: DogLook = {
  fur: M.stoneLight,
  mask: M.white,
  ears: M.steelDark,
  scarf: M.pink,
  helmet: M.white,
};
export const DUKE: DogLook = {
  fur: M.coal,
  mask: M.fur,
  ears: M.black,
  scarf: M.red,
};
export const TINY: DogLook = {
  fur: M.fur,
  mask: M.furLight,
  ears: M.fur,
  scarf: M.purple,
  up: true,
};
export const BUBBLES: DogLook = {
  fur: M.white,
  mask: M.furLight,
  ears: M.fur,
  scarf: M.blue,
  helmet: M.petalYellow,
};
export const PILOT: DogLook = {
  fur: M.white,
  mask: M.white,
  ears: M.black,
  scarf: M.yellow,
  helmet: M.red,
};

/** All of them by the names they have in the garage. */
export const DOGS: Readonly<Record<string, DogLook>> & { readonly REX: DogLook } = {
  REX,
  BISCUIT,
  PICKLE,
  MOOSE,
  PEPPER,
  DUKE,
  MAJOR: GUNNER,
  RUSTY: PILOT,
  TINY,
  BUBBLES,
};
