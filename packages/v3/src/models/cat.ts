import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { cloud, curve, tube, within, type Part, type Vehicle } from './kit';

/**
 * The cats, and what makes a machine theirs: dark violet with a tiger's stripes, two ears on top,
 * slanted yellow eyes. Whatever has those is to be shot at.
 */

/** A cat as far as the shoulders, facing +x: what looks out of every machine of theirs. */
export interface CatLook {
  readonly fur: number;
  readonly stripe: number;
  readonly mask: number;
  readonly scarf: number;
  /** It is their king. */
  readonly crown?: boolean;
}

export const CAT_AT: Vec3 = [6, 8, 0];

export const SCRATCH: CatLook = {
  fur: M.steelDark,
  stripe: M.black,
  mask: M.white,
  scarf: M.catPink,
};
export const GINGER: CatLook = {
  fur: M.orange,
  stripe: M.orangeDark,
  mask: M.white,
  scarf: M.catDark,
};
export const SOOT: CatLook = { fur: M.black, stripe: M.coal, mask: M.coal, scarf: M.catLight };
export const KING: CatLook = {
  fur: M.white,
  stripe: M.boneDark,
  mask: M.white,
  scarf: M.kerbRed,
  crown: true,
};

export function cat({ fur, stripe, mask, scarf, crown }: CatLook): Volume {
  const v = new Volume(14, 16, crown ? 23 : 17);
  const mid = 8;
  v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    if (z < 3) return Math.hypot(x - 5.5, a * 0.9) < 4.2 ? (z > 1 ? scarf : fur) : 0;
    // rounder and wider than a dog's, with next to no muzzle
    const skull = Math.hypot((x - 5.5) / 4.6, a / 5.2, (z - 7.4) / 4.7);
    if (skull < 1) {
      if (x > 8.2 && within(z, 7.4, 9.6) && within(a, 1.2, 3.8)) return M.catEye;
      return within(x % 3.2, 0, 1.1) && z > 9 ? stripe : fur;
    }
    if (within(x, 8, 11.4) && a < 2.6 && within(z, 4.4, 7))
      return x > 10.4 && z > 6 && a < 1 ? M.catPink : mask;
    return 0;
  });
  // the slits of its eyes
  for (const y of [5, 10]) v.box(9, y, 7, 11, y + 1, 10, M.black);
  // whiskers, straight out to both sides
  v.pair(9, 2, 5, 10, 8, 6, M.white);
  // ears that stand up, pink inside
  for (const s of [-1, 1])
    v.shape(
      (x, y, z, was) => {
        const a = (y - mid) * s - 3.4;
        const wide = 2.5 - (z - 10) * 0.42;
        if (z < 9.5 || Math.abs(a) > wide || !within(x, 4, 7)) return was;
        return x > 6 && Math.abs(a) < wide - 0.9 ? M.catPink : fur;
      },
      [4, 0, 9, 7, 16, 17],
    );
  if (crown)
    v.shape(
      (x, y, z, was) => {
        const r = Math.hypot(x - 5.5, y - mid);
        if (!within(z, 12, 22) || !within(r, 2.4, 4)) return was;
        const point = Math.floor((Math.atan2(y - mid, x - 5.5) / Math.PI + 1) * 5) % 2;
        return z < 16 || (point && z < 20) ? M.petalYellow : was;
      },
      [0, 0, 12, 14, 16, 22],
    );
  return v;
}

/** A tiger's stripes over whatever is violet: bands across it from above, thin where they end;
 * `wild` is how far they bend. */
export function tabby(v: Volume, seed: number, wide = 10, wild = 1.3): void {
  const mid = v.sy / 2;
  v.paint((x, y, z, was) => {
    if (was !== M.cat) return was;
    const a = Math.abs(y - mid);
    const bend = cloud(x / 13 + seed, a / 7, z / 9) * wide * wild;
    const at = (((x + bend + a * 0.35) % wide) + wide) % wide;
    const thick = wide * (0.42 - 0.2 * Math.min(1, a / (mid || 1)));
    return at < thick ? M.catDark : was;
  });
}

/**
 * Two ears on top of something, pink inside in front: how far out from its middle each stands, how
 * high it is and how thick at its foot. They draw in to a point, so they are ears from any side.
 */
export function ears(
  v: Volume,
  x: number,
  out: number,
  z: number,
  high: number,
  thick = 8,
  fur: number = M.cat,
): void {
  const mid = v.sy / 2;
  const wide = high * 0.54;
  v.shape(
    (px, y, pz, was) => {
      const up = (pz - z) / high;
      if (up < 0 || up > 1) return was;
      // they lean outwards and a little back, and their points are blunt
      const a = Math.abs(y - mid) - out - up * high * 0.16;
      const half = wide * (1 - up) + 0.8;
      const front = x + thick - up * thick * 0.5;
      const back = x + up * thick * 0.28;
      if (Math.abs(a) > half || px < back || px > front) return was;
      const pink = px > front - 1.6 && Math.abs(a) < half - high * 0.13 && up < 0.8;
      return pink ? M.catPink : Math.abs(a) > half - 1.1 || up > 0.86 ? M.catDark : fur;
    },
    [
      Math.max(0, Math.floor(x)),
      0,
      Math.floor(z),
      Math.min(v.sx, Math.ceil(x + thick)),
      v.sy,
      Math.min(v.sz, Math.ceil(z + high)),
    ],
  );
}

/**
 * A pair of eyes let into the front of something, `front` telling where that is at each height:
 * slanted, with a slit in each. `size` is half of one across.
 */
export function eyes(
  v: Volume,
  front: (z: number, a: number) => number,
  out: number,
  z: number,
  size: number,
): void {
  const mid = v.sy / 2;
  v.paint((x, y, pz, was) => {
    if (x < front(pz, Math.abs(y - mid)) - 2.4) return was;
    const a = Math.abs(y - mid) - out;
    if (Math.abs(a) > size + 1) return was;
    const up = pz - z - a * 0.42;
    const half = size * 0.62 * Math.sqrt(Math.max(0, 1 - sq(a / size)));
    if (Math.abs(up) < half) return Math.abs(a) < size * 0.17 ? M.black : M.catEye;
    // a brow over each, and a dark rim
    return Math.abs(up) < half + size * 0.3 ? M.catDark : was;
  });
}

/** The same pair lying on top of something, for whoever looks down on it: `x` is their middle. */
export function eyesUp(v: Volume, x: number, out: number, size: number): void {
  const mid = v.sy / 2;
  const reach = Math.ceil(size + 2);
  for (const s of [-1, 1])
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++) {
        const [px, py] = [Math.floor(x + i), Math.floor(mid + s * (out + j))];
        // slanted: the outer corner lies further back
        const across = Math.hypot((i + 0.5 + j * 0.42) / 0.62, j + 0.5) / size;
        if (across > 1.32) continue;
        for (let z = v.sz - 1; z >= 0; z--) {
          if (!v.get(px, py, z)) continue;
          const to = across > 1 ? M.catDark : Math.abs(j + 0.5) < size * 0.2 ? M.black : M.catEye;
          for (let k = 0; k < 2 && v.get(px, py, z - k); k++) v.set(px, py, z - k, to);
          break;
        }
      }
}

/** Whiskers of wire, three to each side. */
export function whiskers(v: Volume, x: number, out: number, z: number, long: number): void {
  const mid = v.sy / 2;
  for (const s of [-1, 1])
    for (const k of [-1, 0, 1])
      tube(
        v,
        [x, mid + s * out, z + k * 1.4],
        [x - long * 0.35, mid + s * (out + long), z + k * long * 0.28 + 1],
        0.75,
        M.chrome,
        true,
      );
}

/** A machine that was somebody else's, in the cats' colours, one of them in the seat. */
export function theirs(
  vehicle: Vehicle,
  colours: Readonly<Record<number, number>>,
  pilot: CatLook,
  more: Readonly<Record<string, (v: Volume) => void>> = {},
): Vehicle {
  const done = new Map<Volume, Volume>();
  const dressed = (v: Volume, name: string): Volume => {
    let d = done.get(v);
    if (d) return d;
    d = v.clone();
    d.paint((_x, _y, _z, was) => colours[was] ?? was);
    tabby(d, name.length);
    more[name]?.(d);
    done.set(v, d);
    return d;
  };
  return {
    ...vehicle,
    parts: vehicle.parts.map((p): Part =>
      p.name === 'dog'
        ? { ...p, vol: cat(pilot), pivot: CAT_AT }
        : {
            ...p,
            vol: dressed(p.vol, p.name),
            ...(p.frames && { frames: p.frames.map((f) => dressed(f, p.name)) }),
          },
    ),
  };
}

/**
 * The head of a cat in iron, a gun where its mouth is: what turns on their towers and in their
 * pits. Its front is at +x and it stands on z = 0.
 */
export const HEAD = { long: 34, wide: 46, high: 35, at: [14, 23, 0] as Vec3, mouth: 6 } as const;

export function head(): Volume {
  const v = new Volume(HEAD.long, HEAD.wide, HEAD.high);
  const mid = HEAD.wide / 2;
  const front = curve([
    [0, 21],
    [4, 26],
    [11, 26.5],
    [17, 24],
    [21, 19],
  ]);
  const back = curve([
    [0, 5],
    [6, 2],
    [15, 3],
    [21, 8],
  ]);
  const half = curve([
    [0, 9],
    [3, 13],
    [12, 14.5],
    [18, 12.5],
    [21, 9.5],
  ]);
  v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    if (z > 21) return 0;
    if (z < 1) return Math.hypot(x - 14, a) < 11 ? M.gun : 0;
    // narrower towards its nose
    const h = half(z) - Math.max(0, x - 15) * 0.32 - Math.max(0, 7 - x) * 0.5;
    if (a > h || x < back(z) || x > front(z)) return 0;
    return M.cat;
  });
  tabby(v, 2, 8);
  // plates bolted on behind the cheeks, a hatch on top
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (was !== M.cat && was !== M.catDark) return was;
    if (Math.floor(x) === 10 && z < 18) return M.seam;
    if (z > 20 && Math.hypot(x - 11, a) < 5)
      return Math.hypot(x - 11, a) > 3.8 ? M.seam : M.catLight;
    return was;
  });
  eyes(v, front, 7.4, 13, 4.6);
  // the muzzle, pale, a pink nose over the gun
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const r = Math.hypot((a - 2.6) / 4.6, (z - 6) / 4.4);
      if (!within(x, 22, 30) || r > 1 - Math.max(0, x - 27) * 0.12) return was;
      return M.catLight;
    },
    [22, 13, 1, 30, 33, 11],
  );
  v.box(28, mid - 2, 9, 31, mid + 2, 11, M.catPink);
  v.box(29, mid - 1, 8, 31, mid + 1, 9, M.catPink);
  whiskers(v, 28, 6, 6, 10);
  ears(v, 6, 8.4, 18, 16, 10);
  return v;
}

/** What it shoots with, two barrels side by side out of its mouth. */
export function snout(): Volume {
  const v = new Volume(26, 10, 6);
  for (const s of [-1, 1])
    v.shape((x, y, z, was) => {
      const r = Math.hypot(y - 5 - s * 2.4, z - 3);
      const thick = x > 20 ? 2.5 : x < 7 ? 2.3 : 1.5;
      if (r > thick) return was;
      if (x > 25 && r < 1.2) return M.seam;
      return x > 20 ? (within(x, 22, 23) ? M.catPink : M.gun) : x < 7 ? M.steelDark : M.steel;
    });
  v.box(0, 3, 1, 4, 7, 5, M.gun);
  return v;
}
