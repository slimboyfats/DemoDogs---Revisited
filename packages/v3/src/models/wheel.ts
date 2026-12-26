import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { tube, within } from './kit';
import { write } from './letters';
import { fan, FANS } from './trackside';

/**
 * The giant wheel in the middle of the fair: two rims with bars from one to the other, spokes, a
 * star on its hub, and gondolas hung between them that stay upright as it turns. Its stand is a
 * thing of its own, as the wheel comes off it; and the balloons are what the next one hangs on.
 */

/** How far the wheel reaches from its axle and how thick it is; how far out its gondolas hang, and
 * how many there are. In its own blocks, which are twice as big as most. */
export const WHEEL = { r: 52, wide: 24, hangs: 33, gondolas: 8 } as const;
/** How high its axle lies in the stand. */
export const AXLE = 56;
/** How big a gondola is, and how high up in it it hangs. */
export const GONDOLA = { long: 34, wide: 28, high: 29, hung: 27 } as const;

/** How big the blocks of those are that have bigger ones. */
export const WHEELED = {
  wheel: 2,
  'wheel-stand': 2,
  'wheel-tyre': 2,
  'wheel-way': 2,
  balloon: 3,
} as const;
/** Half as wide as the wheel with a tyre on it, and how long and wide what lies before it is. */
export const TYRE = WHEEL.r + 1;
export const WAY = { long: 32, wide: 36 } as const;

const TURN = Math.PI * 2;

/** Whether a place lies in a star with five points as far out as `r`, one of them straight up. */
export function star(x: number, z: number, r: number): boolean {
  const d = Math.hypot(x, z);
  // from the middle of one point to the middle of the gap beside it, whichever that is
  const a = Math.abs((((Math.atan2(x, z) / TURN + 1) * 5 + 0.5) % 1) - 0.5) * (TURN / 5);
  // it is on this side of the straight line from the tip to the bottom of the gap
  const [u, v] = [Math.cos(TURN / 10) * r * 0.47, Math.sin(TURN / 10) * r * 0.47];
  return (u - r) * Math.sin(a) * d - v * (Math.cos(a) * d - r) > 0;
}

/** The wheel without its gondolas, its axle along y. */
export function wheel(): Volume {
  const { r, wide, hangs, gondolas } = WHEEL;
  const v = new Volume(r * 2, wide, r * 2);
  const [c, d] = [r, wide / 2];
  const parts = gondolas * 2;
  v.shape((x, y, z) => {
    const [dx, dz] = [x - c, z - c];
    const far = Math.hypot(dx, dz);
    if (far > r) return 0;
    const side = Math.abs(y - d);
    const turn = (Math.atan2(dz, dx) / TURN + 1) * parts;
    const off = Math.abs(turn - Math.round(turn)) * (TURN / parts) * far;
    if (far > r - 5) {
      // a rim on each side, a bulb in every stretch of it, and bars across from one to the other
      if (within(side, 7, 11)) {
        const lit = Math.hypot((Math.abs((turn % 1) - 0.5) * TURN * far) / parts, far - r + 2.6);
        if (side > 10) return lit < 1.5 ? M.lamp : 0;
        return Math.floor(turn) % 2 ? M.white : M.kerbRed;
      }
      return side < 7 && off < 1.6 && within(far, r - 4, r - 0.6) ? M.yellow : 0;
    }
    if (!within(side, 7.6, 10)) return 0;
    if (within(far, 21, 23.5)) return M.kerbRed;
    return 0;
  });
  // spokes out to the rims, thinner ones aslant between them
  for (const y of [d - 8.7, d + 8.7])
    for (let k = 0; k < gondolas; k++) {
      const [a, b] = [(k / gondolas) * TURN, ((k + 0.5) / gondolas) * TURN];
      const at = (far: number, t: number): readonly [number, number, number] => [
        c + Math.cos(t) * far,
        y,
        c + Math.sin(t) * far,
      ];
      tube(v, at(6, a), at(r - 4, a), 1.5, M.white, true);
      tube(v, at(22, a), at(r - 4, b), 0.9, M.mint, true);
      tube(v, at(22, a + TURN / gondolas), at(r - 4, b), 0.9, M.mint, true);
    }
  // what the gondolas hang on
  for (let k = 0; k < gondolas; k++) {
    const a = (k / gondolas) * TURN;
    v.rod(1, d - 8, d + 8, c + Math.sin(a) * hangs, c + Math.cos(a) * hangs, 1.1, M.steelDark);
  }
  // the hub: a drum with a star on both its ends
  v.rod(1, 1, wide - 1, c, c, 5, M.steelDark);
  v.shape(
    (x, y, z, was) => {
      const side = Math.abs(y - d);
      if (side < 8) return was;
      const [dx, dz] = [x - c, z - c];
      const far = Math.hypot(dx, dz);
      if (far > 13) return was;
      if (side > 11) return star(dx, dz, 11.5) ? M.yellow : was;
      return far > 11.6 ? M.white : M.kerbRed;
    },
    [c - 14, 0, c - 14, c + 14, wide, c + 14],
  );
  return v;
}

/** The colours of whoever the wheel belongs to as it rolls: the two sides, oneself where everybody is
 * by themselves, and anybody else there. */
const OWNERS = [
  [M.blue, M.navy],
  [M.orange, M.orangeDark],
  [M.yellow, M.yellowDark],
  [M.kerbRed, M.redDark],
] as const;
export const OWNED = OWNERS.length;

/** What it has on both its rims then, so that everybody sees whose it is. */
export function tyre(i: number): Volume {
  const v = new Volume(TYRE * 2, WHEEL.wide, TYRE * 2);
  const [m, dark] = OWNERS[i]!;
  return v.shape((x, y, z) => {
    const [dx, dz] = [x - TYRE, z - TYRE];
    const far = Math.hypot(dx, dz);
    if (!within(far, WHEEL.r - 1.8, WHEEL.r + 0.8)) return 0;
    if (!within(Math.abs(y - WHEEL.wide / 2), 6, 12)) return 0;
    // it has treads, so that one sees it turn
    const turn = (Math.atan2(dz, dx) / TURN + 1) * 48;
    return Math.floor(turn) % 6 ? m : dark;
  });
}

/** An arrow on the ground before it, flat as paint: that is where it goes. */
export function way(i: number): Volume {
  const { long, wide } = WAY;
  const [m] = OWNERS[i]!;
  return new Volume(long, wide, 1).shape((x, y) => {
    // how far behind the point of it, along its edge
    const back = long - x - Math.abs(y - wide / 2);
    if (!within(back, 0, 14)) return 0;
    return within(back, 2.4, 11.6) && Math.abs(y - wide / 2) < wide / 2 - 2 ? m : M.white;
  });
}

/** What a balloon hangs on, or the wheel on it: one block, drawn as long as it has to be. */
export const cord = (): Volume => new Volume(1, 1, 1).shape(() => M.white);

const PAINTS = [
  [M.kerbRed, M.redDark, M.white],
  [M.green, M.greenDark, M.white],
  [M.yellow, M.yellowDark, M.kerbRed],
  [M.lime, M.limeDark, M.white],
  [M.teal, M.tealDark, M.white],
  [M.white, M.redDark, M.kerbRed],
  [M.purple, M.catDark, M.yellow],
  [M.pink, M.pinkDark, M.white],
] as const;
export const GONDOLAS = PAINTS.length;

const SHIRTS = [M.yellow, M.white, M.blue, M.pink, M.red, M.orange, M.teal, M.green] as const;

/** Someone who sits in it with their paws up, looking along y, `back` or out to the front. */
function rider(v: Volume, look: number, shirt: number, x: number, back: boolean): void {
  const f = fan(FANS[look % FANS.length]!, shirt, true);
  const y0 = back ? GONDOLA.wide - 5 : 4;
  for (let z = 4; z < f.sz; z++)
    for (let b = 0; b < f.sy; b++)
      for (let a = 0; a < f.sx; a++) {
        const m = f.get(a, b, z);
        if (m) v.set(x + b, back ? y0 - (f.sx - 1 - a) : y0 + (f.sx - 1 - a), z + 1, m);
      }
}

/** One gondola: a round tub with a stripe about it, two dogs in it, a roof like a parasol. */
export function gondola(i: number): Volume {
  const { long, wide, high, hung } = GONDOLA;
  const [paint, dark, light] = PAINTS[i]!;
  const v = new Volume(long, wide, high);
  const [c, d] = [long / 2, wide / 2];
  /** How far out a place is, 1 being its skin: a box with its corners cut off. */
  const out = (x: number, y: number, w: number): number => {
    const [a, b] = [Math.abs(x - c) / (c - w), Math.abs(y - d) / (d - w)];
    return Math.max(a, b, (a + b) * 0.66);
  };
  v.shape((x, y, z) => {
    if (z < 11) {
      const w = z < 2 ? 5 - z : z > 9 ? 0 : 1.2;
      if (out(x, y, w) > 1) return 0;
      if (z > 2 && out(x, y, w + 2) < 1) return 0;
      if (z > 9) return light;
      return within(z, 5, 7) ? light : z < 2 ? dark : paint;
    }
    if (z > 21) {
      // the roof, in rings, each side of it in the other colour
      const w = (z - 21) * 1.9 - 1.9;
      if (out(x, y, Math.floor(w / 2) * 2) > 1) return 0;
      const a = Math.floor((Math.atan2(y - d, (x - c) * (wide / long)) / TURN + 1.0625) * 8);
      return a % 2 ? paint : light;
    }
    return 0;
  });
  for (const [x, y] of [
    [4, 5],
    [long - 6, 5],
    [4, wide - 7],
    [long - 6, wide - 7],
  ] as const)
    v.box(x, y, 10, x + 2, y + 2, 23, M.white);
  rider(v, i, SHIRTS[i]!, 3, false);
  rider(v, i + 2, SHIRTS[(i + 3) % 8]!, long - 16, true);
  v.box(Math.round(c) - 2, 2, hung - 2, Math.round(c) + 2, wide - 2, hung + 2, M.steel);
  return v;
}

/** What the wheel hangs in: two steep trestles, one on each side of it, on a floor with steps up to
 * it, and what it says on both. */
export function wheelStand(): Volume {
  const [long, wide, high] = [50, 70, AXLE + 6];
  const v = new Volume(long, wide, high);
  const [c, d] = [long / 2, wide / 2];
  v.shape(
    (x, y, z) => {
      const [a, b] = [Math.abs(x - c), Math.abs(y - d)];
      const e = Math.min(c - a, d - b, (c - a + d - b) * 0.6 - 3);
      if (e < Math.floor(z) * 1.5) return 0;
      if (z > 2) return e < 6.5 ? M.white : Math.floor(y / 4) % 2 ? M.wood : M.woodLight;
      return Math.floor((x + y) / 5) % 2 ? M.kerbRed : M.white;
    },
    [0, 0, 0, long, wide, 3],
  );
  for (const s of [-1, 1]) {
    const x = c + s * 16.5;
    for (const t of [-1, 1]) {
      tube(v, [x, d + t * 25, 3], [x, d + t * 1.5, AXLE], 2.1, M.teal);
      tube(v, [x, d + t * 17.6, 20], [x, d - t * 10.4, 38], 1.1, M.white, true);
    }
    for (const [z, out] of [
      [20, 18],
      [38, 10],
    ] as const)
      tube(v, [x, d - out, z], [x, d + out, z], 1.3, M.white, true);
    // where the axle lies
    const [x0, x1] = s > 0 ? [c + 14, c + 20] : [c - 20, c - 14];
    v.rod(0, x0, x1, d, AXLE, 5.6, M.kerbRed);
    v.shape(
      (px, y, z, was) => {
        const face = s > 0 ? px > c + 19 : px < c - 19;
        return face && was && star(y - d, z - AXLE, 5) ? M.yellow : was;
      },
      [0, d - 7, AXLE - 7, long, d + 7, high],
    );
    // a board between its feet
    const b = Math.round(s > 0 ? c + 18 : c - 20);
    v.box(b, d - 17, 7, b + 2, d + 17, 19, M.white);
    v.box(b, d - 16, 8, b + 2, d + 16, 18, M.kerbRed);
    write('FAIR', 1, (u, w) => {
      const y = s > 0 ? d - 12 + u : d + 11 - u;
      v.set(s > 0 ? b + 1 : b, y, 9 + w, M.white);
    });
  }
  return v;
}

const AIRS = [M.kerbRed, M.yellow, M.teal, M.lime, M.pink, M.white] as const;
export const BALLOONS = AIRS.length;

/** One balloon, a light on its shoulder, its knot under it. */
export function balloon(i: number): Volume {
  const v = new Volume(13, 13, 17);
  return v.shape((x, y, z) => {
    const [dx, dy] = [x - 6.5, y - 6.5];
    const flat = Math.hypot(dx, dy);
    if (z < 2) return flat < (z < 1 ? 1.6 : 1) ? AIRS[i]! : 0;
    const up = z - 10;
    const d = Math.hypot(flat, up > 0 ? up : up * 0.8);
    if (d > 6.3) return 0;
    return Math.hypot(dx + 2.6, dy + 2.6, z - 13.4) < 2 ? M.white : AIRS[i]!;
  });
}
