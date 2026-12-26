import { pow } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { BISCUIT, dog } from './dog';
import { curve, within } from './kit';

/** What comes out of the black crates with violet rims, and what it leaves behind it. */

/** How far it is from a saw blade's middle to the tips of its teeth. */
export const BLADE = 16.5;
const TEETH = 18;

/** A saw blade lying flat, thirty-three blocks across, so that it can be told from any height. */
export function sawBlade(): Volume {
  const n = BLADE * 2;
  const v = new Volume(n, n, 3);
  v.shape((x, y, z) => {
    const [dx, dy] = [x - BLADE, y - BLADE];
    const r = Math.hypot(dx, dy);
    const turn = Math.atan2(dy, dx) / Math.PI / 2 + 1;
    if (r > 12.4) {
      // teeth that lean the way it goes round, as thin as one block
      const tooth = (turn * TEETH) % 1;
      return within(z, 1, 2) && r < 13 + tooth * 3.6 ? M.chrome : 0;
    }
    if (r < 1.9) return M.brass;
    if (r < 4) return M.gun;
    // slots let into it, and a red ring with a white field in it: one sees that it spins
    if (within(r, 9.8, 11.6) && (turn * 6) % 1 < 0.32) return within(z, 1, 2) ? M.gun : 0;
    if (within(r, 4.8, 8.8)) return (turn * 3) % 1 < 0.3 ? M.white : M.kerbRed;
    return M.steel;
  });
  return v;
}

/** Two bottles side by side with their pipes, and two mouths that the fire comes out of. */
export function flameTanks(): Volume {
  const v = new Volume(28, 20, 10);
  const c = 10;
  for (const s of [-1, 1]) {
    const y0 = c + s * 5;
    v.shape(
      (x, y, z, was) => {
        const r = Math.hypot(y - y0, z - 5);
        // round at both ends
        const out = 4.4 - pow(Math.max(0, 2 - x, x - 16), 1.5) * 0.7;
        if (r > out) return was;
        if (within(x, 6, 9) || within(x, 12, 13)) return M.black;
        return x > 17 || x < 1 ? M.brass : M.petalYellow;
      },
      [0, 0, 0, 20, 20, 10],
    );
    // the pipe, its jacket, and a black mouth with a pilot flame in it
    v.rod(0, 18, 28, y0, 5, 1.6, M.steelDark);
    v.rod(0, 20, 25, y0, 5, 2.3, M.gun);
    v.rod(0, 25, 28, y0, 5, 2.6, M.kerbRed);
    v.rod(0, 26, 28, y0, 5, 1.6, M.fire);
  }
  // the frame that holds them, and a tap in the middle
  v.box(3, c - 2, 0, 15, c + 2, 3, M.gun);
  v.box(8, c - 1, 3, 11, c + 1, 8, M.brass);
  v.box(7, c - 2, 8, 12, c + 2, 9, M.kerbRed);
  return v;
}

/** A dish that looks up at the sky, on a post: whoever has it can call for something. */
export function dish(): Volume {
  const v = new Volume(20, 22, 21);
  const [cx, cy, cz] = [7, 11, 9];
  v.rod(2, 0, 9, cx, cy, 1.8, M.gun);
  v.rod(2, 0, 2, cx, cy, 5, M.steelDark);
  const [nx, nz] = [Math.cos(0.75), Math.sin(0.75)];
  v.shape((x, y, z, was) => {
    const [dx, dy, dz] = [x - cx, y - cy, z - cz];
    const along = dx * nx + dz * nz;
    const r = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
    if (r < 10.4 && Math.abs(along - (r * r) / 18) < 1.05) return r > 8.7 ? M.kerbRed : M.white;
    if (r < 0.9 && within(along, 0, 9)) return along > 7 ? M.signalRed : M.gun;
    return was;
  });
  return v;
}

/** A fat bomb with a red nose and four fins, falling towards +x. */
export function bomb(): Volume {
  const v = new Volume(24, 11, 11);
  const c = 5.5;
  const thick = curve([
    [0, 1.4],
    [6, 2.8],
    [12, 4.6],
    [18, 4.6],
    [22, 2.6],
    [24, 1],
  ]);
  v.shape((x, y, z) => {
    const [a, b] = [Math.abs(y - c), Math.abs(z - c)];
    if (x < 6 && Math.min(a, b) < 0.7 && Math.max(a, b) < 5.4) return M.kerbRed;
    if (Math.hypot(a, b) > thick(x)) return 0;
    return x > 19 ? M.kerbRed : within(x, 14, 16) ? M.petalYellow : M.oliveDark;
  });
  return v;
}

/** How wide a ring on the ground is, and how many of its blocks make one of the usual ones: they are
 * drawn up to five times as big, and one would see their steps. */
export const RING = { wide: 37, fine: 4 } as const;

/** One made of what `of` says is there, so far from its middle, in usual blocks. */
function ring(of: (x: number, y: number, r: number) => number): Volume {
  const n = RING.wide * RING.fine;
  return new Volume(n, n, 1).shape((x, y) => {
    const [a, b] = [(x - n / 2) / RING.fine, (y - n / 2) / RING.fine];
    return of(a, b, Math.hypot(a, b));
  });
}

/** What lies on the road where one of them will come down: a ring and a cross, flat as paint. */
export const target = (): Volume =>
  ring((x, y, r) => {
    if (within(r, 13.6, 18.4))
      return Math.floor((Math.atan2(y, x) / Math.PI + 1) * 8) % 2 ? M.white : M.signalRed;
    return Math.min(Math.abs(x), Math.abs(y)) < 2 && r < 10 ? M.signalRed : 0;
  });

/** The ring on the ground under one who is up in the air: four pieces of it, and its middle. */
export const below = (): Volume =>
  ring((x, y, r) => {
    if (r < 2.4) return M.white;
    if (!within(r, 13, 18) || Math.min(Math.abs(x), Math.abs(y)) < 3) return 0;
    return r > 14.8 ? M.white : M.sky;
  });

const SPAN = 132;
/** Where its propellers turn, from its own middle: ahead, to the side, up. */
export const PROPS = { x: 82, y: 27, z: 14 } as const;
/** The point of the plane that is steered: its middle, under its wings. */
export const PLANE_AT = [52, SPAN / 2, 12] as const;

/** A paw on a round field, both `r` wide in all: 0 outside it. */
function badge(x: number, y: number, r: number): number {
  const d = Math.hypot(x, y);
  if (d > r) return 0;
  const [u, w] = [(x / r) * 9, (y / r) * 9];
  if (Math.hypot((u + 2) / 1.05, w) < 3.4) return M.white;
  for (const [a, b] of [
    [1.6, -5],
    [4.6, -2],
    [4.6, 2],
    [1.6, 5],
  ] as const)
    if (Math.hypot(u - a, w - b) < 1.7) return M.white;
  return d > r - 1 ? M.white : M.navy;
}

/** The plane that comes when it is called: two engines, a dog in goggles, paws on its wings. */
export function plane(): Volume {
  const v = new Volume(96, SPAN, 40);
  const c = SPAN / 2;
  const [body, trim, dark] = [M.petalYellow, M.kerbRed, M.navy];
  const thick = curve([
    [0, 2.4],
    [10, 3.6],
    [30, 7],
    [50, 9.4],
    [74, 9],
    [86, 6.8],
    [93, 3.4],
    [96, 1],
  ]);
  // the wings, thinner and narrower towards their tips
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - c);
      const k = a / c;
      const lead = 69 - k * 9 - pow(Math.max(0, a - 60), 1.4) * 0.7;
      const trail = 37 + k * 5 + pow(Math.max(0, a - 61), 1.4) * 0.6;
      if (!within(x, trail, lead)) return 0;
      const up = 12 + a * 0.045;
      const deep = (4.6 - k * 2.6) * (x > lead - 3 ? 0.6 : 1);
      if (!within(z, up, up + Math.max(1.6, deep))) return 0;
      if (a > 57) return trim;
      const paw = badge(x - (lead + trail) / 2, a - 44.5, 9.5);
      if (paw) return paw;
      if (x > lead - 2.6) return trim;
      // flaps, a groove between them and the wing
      if (Math.abs(x - trail - 6) < 0.5 && a > 14) return M.yellowDark;
      return Math.floor(a) % 13 === 0 ? M.yellowDark : body;
    },
    [30, 0, 10, 72, SPAN, 24],
  );
  // the engines, a cowling round each and a black mouth
  for (const s of [-1, 1])
    v.shape(
      (x, y, z, was) => {
        const r = Math.hypot(y - c - s * PROPS.y, z - PROPS.z);
        const out = x > 76 ? 5.8 : x > 56 ? 6.4 : 6.4 - (56 - x) * 0.22;
        if (r > out) return was;
        if (x > 80) return r < 2 ? M.steel : r > 4.4 ? trim : M.seam;
        return x > 73 ? trim : within(x, 66, 68) ? M.gun : dark;
      },
      [40, c + s * PROPS.y - 8, 5, 82, c + s * PROPS.y + 8, 23],
    );
  // the body, a stripe down its side, and the glass
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const r = Math.hypot(a, (z - 13) * 0.92);
      if (r > thick(x)) return was;
      if (x > 87) return trim;
      if (z > 13 && within(x, 64, 82) && a < 6.4 && z > 17.5)
        return Math.floor(x) % 6 === 0 || a < 0.6 ? dark : M.glassHi;
      if (within(z, 11, 14)) return trim;
      return within(x, 22, 25) ? M.white : z < 8 ? M.yellowDark : body;
    },
    [0, c - 11, 0, 96, c + 11, 26],
  );
  // the tail: a plank and a fin
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      if (a < 25 && within(x, 1 + a * 0.12, 15 - a * 0.16) && within(z, 14, 16.6))
        return a > 20 ? trim : x < 5 ? M.yellowDark : body;
      const back = (z - 15) * 0.34;
      if (a < 1.6 && within(z, 14, 35) && within(x, back - 4, 17 - back * 1.2))
        return within(z, 26, 29) ? M.white : trim;
      return was;
    },
    [0, c - 26, 12, 20, c + 26, 36],
  );
  // whoever flies it looks out of the top
  v.box(52, c - 5, 19, 64, c + 5, 24, 0);
  v.shape(
    (x, y, z, was) =>
      within(Math.hypot((x - 58) * 0.9, y - c), 4.9, 6.6) && z < 23.5 ? M.leather : was,
    [50, c - 8, 19, 66, c + 8, 24],
  );
  v.stamp(dog({ ...BISCUIT, helmet: M.leather, scarf: M.white }), 52, c - 6, 18);
  return v;
}

/** One of its propellers, across the way it flies. */
export function propeller(): Volume {
  const n = 29;
  const c = n / 2;
  return new Volume(2, n, n).shape((_, y, z) => {
    const [a, b] = [Math.abs(y - c), Math.abs(z - c)];
    if (Math.hypot(a, b) < 2.4) return M.petalYellow;
    if (Math.min(a, b) > 1.6) return 0;
    const far = Math.max(a, b);
    return far > 14 ? 0 : far > 11 ? M.petalYellow : M.coal;
  });
}
