import { pow, sq } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { cat, CAT_AT, ears, eyes, KING, tabby, whiskers } from './cat';
import { cloud, curve, dice, tube, within, type Part, type Vehicle } from './kit';
import { write } from './letters';

/**
 * The cats' king comes in a cat of iron as long as three lorries, crouching on four paws that run
 * on tracks. It has a gun on each shoulder, one in its mouth and a tail that swings, and it runs on
 * milk: the tank on its back is where to shoot.
 */
const L = 136;
const W = 76;
const mid = W / 2;

/** How high its back is along it, and how wide it is: haunches, a waist, shoulders. */
const back = curve([
  [0, 22],
  [10, 36],
  [28, 46],
  [48, 40],
  [88, 40],
  [106, 48],
  [124, 44],
  [136, 34],
]);
const flank = curve([
  [0, 14],
  [12, 30],
  [28, 36],
  [50, 28],
  [86, 28],
  [106, 37],
  [122, 30],
  [136, 20],
]);

function body(): Volume {
  const v = new Volume(L, W, 52);
  v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    const [h, w] = [back(x), flank(x)];
    if (z < 4 || z > h) return 0;
    const up = (z - 14) / (h - 13);
    const q = pow(a / w, 2.6) + pow(Math.max(0, up), 3.2);
    if (q > 1 || (z < 14 && a > w - (14 - z) * 0.9)) return 0;
    return z < 6 ? M.steelDark : M.cat;
  });
  tabby(v, 9, 19);
  // plates: seams across it and along, bolts beside them
  v.paint((x, y, z, was) => {
    if (was !== M.cat && was !== M.catDark) return was;
    const a = Math.abs(y - mid);
    const at = Math.floor(x) % 23;
    if (at === 0) return M.seam;
    if (at === 2 && Math.floor(a) % 6 === 0) return M.steel;
    if (Math.floor(z) === 15 || (Math.floor(a) === 19 && z > 30)) return M.seam;
    // a skirt with a stripe of warning along its lower edge
    if (z < 11) return z > 9 ? M.catLight : Math.floor((x + z) / 5) % 2 ? M.yellow : M.black;
    return dice(x, y, z) > 0.995 ? M.steel : was;
  });
  // the cradle its milk lies in
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const r = Math.hypot(a, z - 47);
      if (r < 17.5) return 0;
      return r < 20 && a < 20 && z < 44 ? M.steelDark : was;
    },
    [46, 14, 24, 92, W - 14, 52],
  );
  // where the guns stand on its shoulders, louvres on its haunches, pipes out behind
  for (const s of [-1, 1]) {
    v.rod(2, 38, 47, 106, mid + s * 24, 9, M.gun);
    v.rod(2, 45, 47, 106, mid + s * 24, 7, M.steelDark);
    for (let i = 0; i < 5; i++) {
      const x = 20 + i * 4;
      v.paint((px, y, z, was) =>
        within(px, x, x + 2) && within((y - mid) * s, 12, 26) && z > back(px) - 9 && was
          ? M.seam
          : was,
      );
    }
    tube(v, [10, mid + s * 12, 34], [0, mid + s * 14, 42], 3.4, M.steelDark);
    tube(v, [4, mid + s * 13.2, 39], [0, mid + s * 14, 42], 2, M.seam);
  }
  return v;
}

/** The tank on its back: white, patched black, MILK on both its sides. */
function milk(): Volume {
  const [l, w] = [46, 34];
  const v = new Volume(l, w, 35);
  v.shape((x, y, z) => {
    const r = Math.hypot(y - w / 2, z - 17);
    const end = Math.min(x, l - x);
    if (r > (end < 1 ? 11 : end < 2 ? 13.4 : end < 4 ? 15 : 16.4)) return 0;
    if (within(x, 8, 11) || within(x, 35, 38)) return M.catPink;
    // patched like the cow it came from, but not where its name is
    const named = within(z, 15, 27) && Math.abs(y - w / 2) > 10;
    return !named && cloud(x / 9, y / 8 + 2, z / 8) > 0.56 ? M.black : M.white;
  });
  for (const from of [false, true])
    write('MILK', 1, (u, z) => {
      const x = from ? 34 - u : 11 + u;
      for (let i = 0; i < 15; i++) {
        const y = from ? w - 1 - i : i;
        if (!v.get(x, y, 18 + z)) continue;
        v.set(x, y, 18 + z, M.navy);
        return;
      }
    });
  v.rod(2, 32, 35, 23, 17, 5, M.steel);
  return v;
}

/** Its head: everything a cat's has, its mouth a gun, a crown on top. */
const FACE = { long: 66, wide: 78, high: 76 } as const;
function head(): Volume {
  const { long, wide, high } = FACE;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const front = curve([
    [8, 46],
    [16, 51],
    [26, 52],
    [38, 46],
    [48, 34],
  ]);
  const rear = curve([
    [8, 10],
    [18, 4],
    [36, 6],
    [48, 17],
  ]);
  const half = curve([
    [8, 19],
    [14, 27],
    [28, 30],
    [40, 25],
    [48, 17],
  ]);
  v.shape((x, y, z) => {
    if (z < 8 || z > 48) return 0;
    const a = Math.abs(y - c);
    const h = half(z) - Math.max(0, x - 32) * 0.3 - Math.max(0, 14 - x) * 0.6;
    return a > h || x < rear(z) || x > front(z) ? 0 : M.cat;
  });
  tabby(v, 4, 15);
  v.paint((x, y, z, was) => {
    if (was !== M.cat && was !== M.catDark) return was;
    if (Math.floor(x) === 20) return M.seam;
    if (Math.floor(x) === 22 && Math.floor(z) % 6 === 0) return M.steel;
    return was;
  });
  eyes(v, front, 14.5, 30, 9);
  // two round cheeks, a nose, two fangs down over the gun's mouth
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      const r = Math.hypot((a - 6.5) / 9.5, (z - 15) / 7.6, Math.max(0, x - 54) / 8);
      if (x < 40) return was;
      if (
        within(z, 0, 9.5) &&
        Math.hypot(a - 8, Math.max(0, x - 55) * 0.8, 0) < 1 + z * 0.24 &&
        within(x, 53, 58)
      )
        return M.line;
      if (r > 1) return was;
      if (z < 11 && a < 7) return x > 57 ? 0 : M.seam;
      return within(x, 58, 60) && a > 5 && (Math.floor(a) + Math.floor(z)) % 4 === 0
        ? M.catDark
        : M.catLight;
    },
    [40, 20, 0, long, wide - 20, 24],
  );
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - c);
      return a < 5.5 - (24 - z) * 0.6 && within(z, 17, 24) ? M.catPink : was;
    },
    [56, c - 6, 17, 63, c + 6, 24],
  );
  whiskers(v, 57, 14, 15, 17);
  ears(v, 8, 18, 41, 29, 17);
  // the crown: a ring of gold with points, a red stone in each
  v.shape(
    (x, y, z, was) => {
      const r = Math.hypot(x - 25, y - c);
      if (!within(r, 9, 12.4)) return was;
      const k = ((Math.atan2(y - c, x - 25) / Math.PI + 1) * 4) % 1;
      const top = 55 + (0.5 - Math.abs(k - 0.5)) * 24;
      if (z > top) return was;
      if (r > 11.2 && within(z, 51, 54) && Math.abs(k - 0.5) < 0.16) return M.signalRed;
      return z < 49 ? M.brass : M.petalYellow;
    },
    [12, c - 13, 46, 39, c + 13, 68],
  );
  return v;
}

/** Its lower jaw, that falls open before it shoots: teeth, and a tongue. */
function jaw(): Volume {
  const v = new Volume(46, 38, 11);
  const c = 19;
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    const h = 16 - sq(Math.max(0, x - 28)) * 0.045;
    if (a > h) return 0;
    if (z < 6) return z < 1 && a > h - 1 ? 0 : M.catLight;
    if (z < 7) return a < 6 ? M.tongue : a < h - 3 ? M.seam : M.catLight;
    // teeth along its edge
    const edge = a > h - 3 && x > 14;
    const k = ((x + a) % 6) / 6;
    return edge && Math.abs(k - 0.5) * 8 < 11 - z ? M.line : 0;
  });
  return v;
}

/** A gun for each of its shoulders: a round shield with a claw's stripes, two barrels. */
export function claw(): Volume {
  const v = new Volume(52, 22, 20);
  const c = 11;
  v.shape((x, y, z) => {
    const r = Math.hypot((x - 11) * 0.95, y - c);
    if (z < 2) return r < 8 ? M.gun : 0;
    const dome = Math.hypot(r, (z - 6) * 0.85);
    if (dome < 10.6) return z < 4 ? M.catDark : M.cat;
    return 0;
  });
  tabby(v, 6, 7);
  for (const s of [-1, 1])
    v.shape((x, y, z, was) => {
      const r = Math.hypot(y - c - s * 3.6, z - 9);
      if (!within(x, 18, 52) || r > (x > 43 ? 3.4 : x < 28 ? 3 : 2.1)) return was;
      if (x > 50 && r < 1.8) return M.seam;
      return x > 43 ? (within(x, 45, 47) ? M.catPink : M.gun) : x < 28 ? M.steelDark : M.steel;
    });
  return v;
}

/** One paw: a track runs round in it, three claws stand out in front. `on`: how far it has run. */
const PAW = { long: 54, wide: 24, high: 27 } as const;
function paw(on: number): Volume {
  const { long, wide, high } = PAW;
  const v = new Volume(long, wide, high);
  const c = wide / 2;
  const loop = (x: number, z: number): number => {
    const e = Math.min(Math.hypot(x - 9, z - 8), Math.hypot(x - 39, z - 8)) - 7;
    return within(x, 9, 39) ? Math.min(e, Math.abs(z - 8) - 7) : e;
  };
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    // the paw over it, round, in the cat's own fur
    const top = 25 - sq(Math.max(0, x - 30)) * 0.036 - Math.max(0, 10 - x) * 0.7;
    if (z > 11 && z < top && a < 11.4 - Math.max(0, z - 20) * 0.6 && within(x, 2, 47))
      return x > 40 && within(a, 3.2, 4.4) ? M.catDark : M.cat;
    const d = loop(x, z);
    if (d > 1 || a > 10) return 0;
    if (d > 0) {
      const link = Math.floor((z > 8 ? x - on + 6 : 60 - x - on) / 3) % 2 === 0;
      return link ? (a > 9 ? M.steelDark : M.gun) : 0;
    }
    if (d > -1.6) return M.tread;
    const hub = Math.min(...[9, 19, 29, 39].map((w) => Math.hypot(x - w, z - 7.4)));
    if (hub < 4.4 && a > 6) return hub < 1.6 ? M.steel : hub > 3.3 ? M.tyre : M.catLight;
    return a < 7 ? M.seam : 0;
  });
  tabby(v, 3, 11);
  // claws
  for (const y of [-7, 0, 7])
    for (let i = 0; i < 9; i++) {
      const r = 2 - i * 0.17;
      const [x, z] = [44 + i, 9 - i * 0.55 - (i > 5 ? (i - 5) * 0.8 : 0)];
      v.shape(
        (px, py, pz, was) =>
          Math.hypot(py - c - y, pz - z) < r + 0.3 && within(px, x, x + 1) ? M.line : was,
        [x, 0, 0, x + 1, wide, 14],
      );
    }
  return v;
}

/** One joint of its tail; the last has a ball of spikes at its end. */
export function tail(last: boolean): Volume {
  const v = new Volume(38, 20, 20);
  v.shape((x, y, z) => {
    const r = Math.hypot(y - 10, z - 10);
    if (last && x < 14) {
      const q = Math.hypot(x - 8, y - 10, z - 10);
      const spike = (Math.floor(y / 4) + Math.floor(z / 4) + Math.floor(x / 4)) % 3 === 0;
      return q < 7.4 ? M.gun : spike && q < 9.6 ? M.steel : 0;
    }
    if (r > 6 - (x % 9 < 1 ? 1.4 : 0)) return 0;
    return Math.floor(x / 9) % 2 ? M.catDark : M.cat;
  });
  return v;
}

export function king(): Vehicle {
  const [p, ...frames] = [0, 1, 2, 3, 4, 5].map(paw) as [Volume, ...Volume[]];
  const foot = (name: string, x: number, side: number): Part => ({
    name,
    vol: p,
    frames,
    pivot: [PAW.long / 2 - 3, PAW.wide / 2, 0],
    at: [x, side * 33, 0],
  });
  const joint = tail(false);
  return {
    name: 'cat-king',
    size: [240, 90, 110],
    parts: [
      { name: 'body', vol: body(), pivot: [L / 2, mid, 0], at: [0, 0, 9] },
      foot('track-rr', -40, -1),
      foot('track-rl', -40, 1),
      foot('track-fr', 40, -1),
      foot('track-fl', 40, 1),
      { name: 'milk', vol: milk(), pivot: [23, 17, 0], at: [1, 0, 30], on: 'body' },
      { name: 'head', vol: head(), pivot: [10, FACE.wide / 2, 22], at: [62, 0, 38], on: 'body' },
      { name: 'jaw', vol: jaw(), pivot: [4, 19, 6], at: [9, 0, -12], on: 'head' },
      { name: 'dog', vol: cat(KING), pivot: CAT_AT, at: [15, 0, 25], on: 'head' },
      { name: 'claw-r', vol: claw(), pivot: [11, 11, 0], at: [38, -24, 46], on: 'body' },
      { name: 'claw-l', vol: claw(), pivot: [11, 11, 0], at: [38, 24, 46], on: 'body' },
      { name: 'tail', vol: joint, pivot: [36, 10, 10], at: [-64, 0, 24], on: 'body' },
      { name: 'tail-2', vol: joint, pivot: [36, 10, 10], at: [-34, 0, 0], on: 'tail' },
      { name: 'tail-3', vol: tail(true), pivot: [36, 10, 10], at: [-34, 0, 0], on: 'tail-2' },
    ],
  };
}
