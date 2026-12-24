import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dog, DOG_AT, GUNNER } from './dog';
import { cloud, curve, dice, within, type Vehicle } from './kit';

/**
 * The tank, seventy-six blocks long and as heavy as it looks: skirts over two running tracks, a
 * sloped nose hung with spare links, an engine deck, and a turret with a gun longer than itself.
 */
const L = 76;
const W = 44;
const TRACK = 10;

/** Olive in three tones, in soft-edged patches; low down it is mud. */
function camouflage(v: Volume, seed: number, mud = 0): void {
  v.paint((x, y, z, was) => {
    if (was !== M.olive) return was;
    const n = cloud(x / 11 + seed, y / 9, z / 9);
    if (z < mud && dice(x, y, z + seed) < (mud - z) * 0.05) return M.mud;
    if (n > 0.62) return M.oliveBrown;
    return n < 0.34 ? M.oliveDark : M.olive;
  });
}

/** One track with its wheels, its outer side at y = 0, run on by `on` blocks. */
function track(on: number): Volume {
  const v = new Volume(L, TRACK, 15);
  // the loop the track runs on: level below, up over the two end wheels, slack along the top
  const ends = [
    [8, 8, 6.4],
    [L - 8, 8, 6.4],
  ] as const;
  const wheels = [15.5, 24.5, 33.5, 42.5, 51.5, 60.5];
  v.shape((x, y, z) => {
    let d = 99;
    for (const [cx, cz, r] of ends) d = Math.min(d, Math.hypot(x - cx, z - cz) - r);
    // the straight runs between the ends
    if (x > 8 && x < L - 8) d = Math.min(d, Math.abs(z - 8) - 6.4 + (z > 8 ? 0.5 : 0));
    if (x > 13 && x < L - 13 && z < 3.4) d = Math.min(d, 1.2 - z + 0.1);
    const flat = x > 12 && x < L - 12;
    if (flat && z < 1.2) d = 0.5;
    if (d > 1.1) return 0;
    const link = Math.floor((z > 8 ? x - on + 4 : L - x - on + 4) / 2) % 2 === 0;
    if (d > 0) return link ? (y < 1 || y > TRACK - 1 ? M.steelDark : M.gun) : 0;
    if (d > -1.3) return y < 1.4 || y > TRACK - 1.4 ? M.gun : M.tread;
    // the wheels in it
    for (const [cx, cz, r] of ends) {
      const e = Math.hypot(x - cx, z - cz);
      if (e < r - 1.6 && y > 1.5) {
        if (e < 1.4) return M.steel;
        const tooth = Math.floor(((Math.atan2(z - cz, x - cx) / Math.PI) * 5 + 10) % 2);
        return y < 3 ? (tooth ? M.oliveDark : M.gun) : M.seam;
      }
    }
    for (const cx of wheels) {
      const e = Math.hypot(x - cx, z - 5.6);
      if (e < 4.3 && y > 1)
        return e > 3.4
          ? M.tyre
          : y < 2
            ? e < 1.3
              ? M.steel
              : M.oliveDark
            : e < 2.4
              ? M.gun
              : M.olive;
    }
    return y > 4 ? M.seam : 0;
  });
  return v;
}

function hull(): Volume {
  const v = new Volume(L + 2, W, 24);
  const mid = W / 2;
  const top = curve([
    [0, 16],
    [2, 17.5],
    [52, 17.5],
    [56, 17],
    [74, 8],
  ]);
  const bottom = curve([
    [0, 9],
    [6, 4],
    [66, 4],
    [76, 10],
  ]);
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - mid);
      if (x < 1 || x > L) return 0;
      const inner = mid - TRACK;
      // between the tracks: the belly
      if (a < inner - 0.5) return z > bottom(x) && z < top(x) ? M.olive : 0;
      // over them: the shelf the hull stands out on, with its mudguards
      if (z > 13 && z < Math.min(top(x), 17.5) && a < mid - 1) return M.olive;
      if (z > 13 && z < 14.2 && a < mid) return M.olive;
      return 0;
    },
    [1, 0, 4, 76, 44, 17],
  );
  // skirts: plates hung along the side, one gone, one bent
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      if (a < mid - 1 || !within(x, 7, 70) || !within(z, 10, 14)) return was;
      const n = Math.floor((x - 7) / 9);
      const at = (x - 7) % 9;
      const right = y < mid;
      if (right && n === 4 && z < 13) return was;
      if (!right && n === 1 && z < 12) return was;
      if (z < 11 && dice(x / 3, n, right ? 1 : 2) > 0.75) return was;
      if (at < 1) return z > 12 ? M.oliveDark : was;
      return M.olive;
    },
    [7, 0, 10, 70, 44, 14],
  );
  camouflage(v, 3, 13);
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (a > mid - 1.1 && within(z, 12, 13) && Math.floor(x - 7) % 9 === 2) return M.steelDark;
    return was;
  });

  // the engine deck: three louvred lids and two round fans
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (z < 16.5) return was;
    if (within(x, 4, 14) && a < 11) {
      if (a > 10 || a < 0.6 || x < 5 || x > 13) return M.oliveDark;
      return Math.floor(x) % 2 ? M.seam : M.oliveDark;
    }
    if (within(x, 15, 17)) return Math.floor(x) === 15 ? M.oliveDark : was;
    return was;
  });
  v.pair(4, 12, 17, 13, 19, 20, M.olive);
  v.pair(4, 12, 19, 13, 19, 20, M.oliveDark);
  v.pair(6, 13, 20, 11, 18, 21, M.canvas);
  // seams between its plates, and boxes along the shelves
  v.paint((x, y, z, was) => {
    const a = Math.abs(y - mid);
    if (z < 16.5 || (was !== M.olive && was !== M.oliveBrown)) return was;
    return within(a, 12, 13) || Math.floor(x) === 18 || (Math.floor(x) === 53 && a < 12)
      ? M.oliveDark
      : was;
  });
  for (const [x, w] of [
    [19, 9],
    [29, 7],
    [37, 11],
  ] as const) {
    v.box(x, 1, 17, x + w, 7, 20, M.olive);
    v.box(x, 1, 19, x + w, 7, 20, M.oliveLight);
    v.box(x + 1, 0, 18, x + 3, 1, 19, M.steelDark);
    v.box(x + w - 3, 0, 18, x + w - 1, 1, 19, M.steelDark);
  }
  // pipes at the back, a tow rope along one side, tools along the other
  v.pair(0, 13, 13, 3, 17, 16, M.rust);
  v.pair(0, 14, 14, 1, 16, 15, M.seam);
  for (let x = 22; x < 56; x++) {
    v.set(x, 9 + Math.round(Math.sin(x / 5)), 17, M.steelDark);
    if (x < 44) v.set(x, W - 5, 17, x > 38 ? M.steel : M.wood);
  }
  v.box(39, W - 7, 17, 44, W - 3, 18, M.steel);
  v.box(46, W - 8, 17, 56, W - 2, 20, M.oliveDark);
  v.box(47, W - 7, 20, 55, W - 3, 21, M.canvas);
  // the nose: spare links bolted on, two lamps in cages, tow hooks, the driver's hatch
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const t = top(x);
      if (within(x, 62, 70) && a < 9 && z > t && z < t + 1.6 && was === 0) {
        const link = Math.floor((y + 40) / 3) % 2;
        return link ? M.gun : z < t + 0.8 ? M.steelDark : 0;
      }
      if (
        within(x, 55, 60) &&
        Math.hypot(x - 57.5, y - mid - 6) < 2.6 &&
        z > t - 0.5 &&
        z < t + 1.2
      )
        return M.oliveLight;
      return was;
    },
    [55, 13, 10, 70, 31, 18],
  );
  v.pair(66, 15, 14, 70, 19, 18, M.oliveDark);
  v.pair(70, 16, 15, 71, 18, 17, M.lamp);
  v.pair(74, 5, 9, 78, 7, 11, M.steel);
  v.pair(1, 9, 10, 2, 11, 12, M.tail);
  return v;
}

function turret(): Volume {
  const v = new Volume(54, 40, 24);
  const mid = 20;
  // wide at the back, drawn in towards the gun: straight cheeks, not a bowl
  const half = curve([
    [0, 13],
    [6, 15.5],
    [28, 15.5],
    [46, 7],
  ]);
  const top = curve([
    [0, 10],
    [30, 10],
    [46, 7],
  ]);
  const lean = (z: number): number => (z < 4 ? (4 - z) * 1 : z > 8 ? (z - 8) * 1.5 : 0);
  v.shape(
    (x, y, z) => {
      const a = Math.abs(y - mid);
      if (z < 1) return Math.hypot(x - 22, y - mid) < 13 ? M.gun : 0;
      if (x > 46 || z > top(x)) return 0;
      return a < half(x) - lean(z) ? M.olive : 0;
    },
    [0, 5, 0, 46, 35, 10],
  );
  camouflage(v, 40);
  // slabs of armour bolted over the cheeks, a gap between each and the next
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      if (was || !within(x, 22, 45) || !within(z, 2, 9)) return was;
      if (a > half(x) - lean(z) + 2.4 || a < half(x) - lean(z) - 1) return was;
      const at = (x - 22) % 6;
      if (at < 1) return 0;
      const s = Math.floor((x - 22) / 6) + (y > mid ? 9 : 0);
      return at < 2 && within(z, 7, 8)
        ? M.steelDark
        : dice(s, 3) > 0.6
          ? M.oliveLight
          : M.oliveDark;
    },
    [23, 2, 2, 45, 38, 9],
  );
  // plates let into the roof
  v.paint((x, y, z, was) => {
    if (z < top(x) - 1 || (was !== M.olive && was !== M.oliveBrown)) return was;
    const a = Math.abs(y - mid);
    return Math.floor(x) === 10 || Math.floor(x) === 32 || (x > 32 && within(a, 4, 5))
      ? M.oliveDark
      : was;
  });
  // the commander's hatch with its ring of sights, the lid open behind it, the loader's hatch
  v.rod(2, 9, 14, 19, mid - 7, 5, M.oliveDark);
  v.shape(
    (x, y, z, was) => {
      const d = Math.hypot(x - 19, y - mid + 7);
      if (within(z, 11, 13) && d > 3.9 && d < 5)
        return Math.floor(x + y) % 3 ? M.glass : M.oliveDark;
      return within(z, 11, 14) && d < 3.6 ? 0 : was;
    },
    [14, 8, 11, 24, 18, 14],
  );
  v.box(13, mid - 11, 13, 14, mid - 3, 19, M.oliveDark);
  v.box(14, mid - 10, 14, 15, mid - 4, 18, M.oliveLight);
  v.rod(2, 9, 11, 19, mid + 7, 4, M.oliveLight);
  v.box(17, mid + 6, 11, 21, mid + 7, 12, M.steelDark);
  // the gunner's sight
  v.box(28, mid + 3, 10, 34, mid + 9, 14, M.oliveDark);
  v.box(33, mid + 4, 11, 35, mid + 8, 13, M.glassHi);
  // a machine gun on a post beside it
  v.box(21, mid, 10, 24, mid + 1, 14, M.steelDark);
  v.box(18, mid - 1, 14, 29, mid + 2, 16, M.gun);
  v.box(16, mid - 1, 14, 18, mid, 16, M.steelDark);
  v.box(29, mid, 14, 40, mid + 1, 15, M.steel);
  v.box(37, mid, 14, 41, mid + 1, 16, M.gun);
  v.box(20, mid + 2, 13, 25, mid + 5, 16, M.oliveLight);
  // the basket at the back, with rolls and boxes in it
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      if (x > 5 || a > 14 || !within(z, 3, 12)) return was;
      if (a < 13 && x > 1 && z < 10.5) {
        const k = Math.floor((y + 2) / 6) % 4;
        return [M.canvas, M.woodDark, M.leather, M.oliveDark][k]!;
      }
      return !was && (Math.floor(y) % 5 === 0 || within(z, 6, 7)) ? M.steelDark : was;
    },
    [0, 6, 3, 5, 34, 12],
  );
  // smoke tubes on the cheeks, two whips
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const y = Math.floor(mid + s * (14 - i));
      v.box(30 + i * 3, y, 9, 33 + i * 3, y + 2, 11, M.gun);
    }
  v.box(7, 6, 10, 8, 7, 24, M.seam);
  v.box(9, mid + 13, 10, 10, mid + 14, 24, M.seam);
  // where the gun comes out
  v.box(43, mid - 5, 2, 49, mid + 5, 9, M.oliveDark);
  v.box(49, mid - 3, 3, 52, mid + 3, 8, M.gun);
  return v;
}

function barrel(): Volume {
  const v = new Volume(48, 7, 7);
  const at = (x: number): number =>
    x < 3 ? 2.7 : within(x, 20, 28) ? 2.7 : within(x, 42, 48) ? 2.9 : 1.9;
  v.shape((x, y, z) => {
    const d = Math.hypot(y - 3.5, z - 3.5);
    if (d > at(x)) return 0;
    if (x > 42)
      return within(x, 43.9, 45.9) && Math.abs(y - 3.5) > 1.4
        ? M.seam
        : d < 1 && x > 47
          ? M.seam
          : M.gun;
    if (within(x, 20, 28)) return x < 21 || x > 27 ? M.oliveDark : M.oliveLight;
    return x % 9 < 1 ? M.oliveDark : M.olive;
  });
  return v;
}

export function tank(): Vehicle {
  const [t, ...frames] = [0, 1, 2, 3].map(track) as [Volume, ...Volume[]];
  return {
    name: 'tank',
    size: [L, W, 40],
    parts: [
      { name: 'body', vol: hull(), pivot: [L / 2, W / 2, 0], at: [0, 0, 1] },
      { name: 'track-r', vol: t, frames, pivot: [L / 2, 0, 0], at: [0, -W / 2 + 1, 0] },
      { name: 'track-l', vol: t, frames, pivot: [L / 2, 0, 0], at: [0, W / 2 - 1, 0], flip: true },
      { name: 'turret', vol: turret(), pivot: [22, 20, 0], at: [-5, 0, 18.5] },
      { name: 'dog', vol: dog(GUNNER), pivot: DOG_AT, at: [-3, -7, 12], on: 'turret' },
      { name: 'barrel', vol: barrel(), pivot: [0, 3.5, 3.5], at: [29, 0, 5.5], on: 'turret' },
    ],
  };
}
