import { pow } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { ears, eyes } from './cat';
import { cloud, curve, dice, tube, within } from './kit';
import { write } from './letters';

/** What the cats build where they settle. Their houses have a face, and that is their front: +x. */

/** The big things are of bigger blocks, as houses are. */
export const CAMPED = {
  'camp-gate': 2,
  'camp-pillar': 2,
  'camp-wall': 2,
  'camp-hq': 2,
  'camp-shed': 2,
  'camp-dairy': 2,
  'camp-silo': 2,
  'camp-fish': 2,
  'camp-tent': 2,
  'camp-post': 2,
  'camp-cage': 2,
} as const;

/** Yellow and black, slanting: do not come any nearer. */
const warning = (along: number, up: number, wide = 3): number =>
  Math.floor((along + up) / wide) % 2 ? M.yellow : M.black;

/** Whether a place is in the print of a cat's paw so big, its toes towards +u. */
export function paw(u: number, v: number, size: number): boolean {
  const [x, y] = [u / size, Math.abs(v / size)];
  if (Math.hypot((x + 0.28) / 0.46, y / 0.56) < 1) return true;
  if (Math.hypot((x - 0.5) / 0.27, (y - 0.24) / 0.2) < 1) return true;
  return Math.hypot((x - 0.18) / 0.25, (y - 0.7) / 0.19) < 1;
}

/** The stripes a tabby has on its brow and its cheeks, `a` being how far from its middle. */
const marked = (a: number, z: number, brow: number, cheek: number, seed: number): boolean => {
  const bend = cloud(a / 9, z / 7, seed) * 5;
  if (z > brow) return (a + bend * 0.5) % 7 < 2.6 && a < cheek;
  return a > cheek - 3 && (z + bend + a * 0.3) % 7 < 2.7;
};

/** Their gate: a cat's face of steel plate from one side of a road to the other, its teeth on the
 * ground. It does not open. */
export function gate(): Volume {
  const [deep, wide, high] = [13, 78, 54];
  const v = new Volume(deep, wide, high);
  const mid = wide / 2;
  const top = (a: number): number => 36 - pow(Math.max(0, a - 26), 1.5) * 0.16;
  v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    if (z > top(a) || a > 38.5) return 0;
    const edge = Math.min(top(a) - z, 38.5 - a) < 1.4;
    if (within(x, 4, 9)) {
      if (x < 5)
        return (Math.floor(y) % 13 === 0 || Math.floor(z) % 12 === 0) && !edge
          ? M.gun
          : M.steelDark;
      if (edge) return M.catDark;
      if (z < 2) return warning(y, z);
      return marked(a, z, 27, 30, 3) ? M.catDark : M.cat;
    }
    // beams across its back
    const beam = Math.abs(a - 18) < 1.5 || Math.abs(a - 34) < 1.5 || Math.abs(z - 8) < 1.5;
    return x >= 2 && x < 4 && beam ? M.gun : 0;
  });
  ears(v, 3, 27, 32, 20, 8);
  eyes(v, () => 9, 15, 23, 9.5);
  // its muzzle, a pink nose, and a mouth with more teeth in it than a cat has
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const puff = Math.hypot((a - 7) / 10.5, (z - 13) / 6.5);
      if (z < 12 && a < 27 && within(x, 7, 10)) {
        const k = ((y + 60) % 6) / 6;
        const tooth = Math.abs(k - 0.5) * 2;
        if (z > 11 - (1 - tooth) * 5.5 || z < 1 + (1 - Math.abs(((k + 0.5) % 1) - 0.5) * 2) * 4.5)
          return M.line;
        return x < 8 ? M.seam : 0;
      }
      if (puff < 1 && x < 12.5 - puff * 2) return M.catLight;
      return was;
    },
    [7, 6, 0, deep, wide - 6, 21],
  );
  v.shape(
    (x, y, z, was) =>
      within(z, 15, 20.5) && Math.abs(y - mid) < 1 + (z - 15) * 0.9 && x < 13 ? M.catPink : was,
    [9, mid - 7, 14, deep, mid + 7, 21],
  );
  for (const k of [-1, 0, 1])
    for (const s of [-1, 1])
      tube(
        v,
        [11, mid + s * 17, 14 + k * 2.6],
        [11, mid + s * 33, 14 + k * 6],
        0.8,
        M.chrome,
        true,
      );
  return v;
}

/** What the gate stands between: a pillar of concrete, a lamp on it. */
export function pillar(): Volume {
  const n = 20;
  const v = new Volume(n, n, 48);
  v.shape((x, y, z) => {
    const e = Math.min(x, y, n - x, n - y);
    const wide = z < 5 ? 0 : z > 37 && z < 41 ? 0.5 : 2;
    if (e < wide || z > 41) return 0;
    if (within(z, 37, 41)) return e < wide + 1 ? M.catLight : M.cat;
    if (within(z, 24, 29) && e < 3) return warning(x + y, z);
    if (within(z, 8, 22) && e < 3 && x > n - 4)
      return paw(z - 15, y - n / 2, 7) ? M.catPink : M.stone;
    return dice(x, y, z) > 0.94 ? M.stoneDark : z < 5 ? M.stoneDark : M.stone;
  });
  v.rod(2, 41, 44, n / 2, n / 2, 5, M.gun);
  v.rod(2, 44, 48, n / 2, n / 2, 3.6, M.amber);
  return v;
}

/** A length of their wall, along y: concrete, a violet cap, wire with barbs on top. */
export function wall(): Volume {
  const [deep, long, high] = [10, 40, 26];
  const v = new Volume(deep, long, high);
  v.shape((x, y, z) => {
    const lean = z < 4 ? 0 : 2;
    if (z > 18 || x < 1 + lean || x > 9 - lean) return 0;
    const seam = Math.floor(y) % 20 === 0;
    if (z > 15.5) return M.cat;
    if (seam && x > 6) return M.stoneDark;
    const mark = within(z, 5, 13) && x > 6 && paw(z - 9, ((y + 10) % 20) - 10, 4.6);
    if (mark) return M.catLight;
    return z < 4 || dice(x, y, z) > 0.93 ? M.stoneDark : M.stone;
  });
  for (let y = 2; y < long; y += 12) v.box(4, y, 18, 6, y + 1, 25, M.gun);
  // the wire, in loops
  for (let i = 0; i < long * 3; i++) {
    const a = i * 0.7;
    const [y, x, z] = [i / 3, 5 + Math.cos(a) * 3, 21.5 + Math.sin(a) * 2.6];
    v.set(Math.floor(x), Math.floor(y), Math.floor(z), i % 5 ? M.steel : M.steelDark);
  }
  return v;
}

/** Their headquarters: a house that is a cat's head, its eyes the windows and its mouth the door. */
export function hq(): Volume {
  const [deep, wide, high] = [60, 66, 62];
  const v = new Volume(deep, wide, high);
  const mid = wide / 2;
  const half = curve([
    [0, 25],
    [6, 28],
    [22, 28],
    [32, 23],
  ]);
  const roof = 32;
  const front = (z: number): number => 48 - Math.max(0, z - 20) * 0.45;
  const out = (x: number, a: number, z: number): number => {
    const h = half(z);
    // corners cut off, as a head has none
    const corner = (Math.max(0, a - h + 9) + Math.max(0, x - front(z) + 9)) * 0.72 - 9.6;
    const rear = (Math.max(0, a - h + 9) + Math.max(0, 11 - x)) * 0.72 - 9.6;
    return Math.max(a - h, x - front(z), 3 - x, corner, rear);
  };
  v.shape((x, y, z) => {
    const a = Math.abs(y - mid);
    const d = out(x, a, z);
    if (z > roof || d > 0) return 0;
    if (z > roof - 2) return d > -1.4 ? M.catLight : M.catDark;
    if (z < 1) return M.stoneDark;
    // a floor halfway up and a wall across: rooms
    if (d < -2.4) {
      if (within(z, 15, 17)) return M.woodDark;
      if (within(x, 22, 24) && !(a < 5 && z % 16 < 11)) return M.boneDark;
      return 0;
    }
    if (d < -1.2) return M.boneDark;
    if (z < 4) return M.stoneDark;
    return marked(a + Math.max(0, 40 - x) * 0.8, z, 25, 26, 7) ? M.catDark : M.cat;
  });
  eyes(v, front, 13, 19, 8.5);
  // the mouth is the door: dark, two fangs down over it and a row of small ones
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      if (a > 10 || z > 12 || z < 1 || x < 44) return was;
      if (x > front(z)) return was;
      const fang = Math.abs(a - 7) < (z - 5) * 0.4;
      const small = z > 10 && Math.floor(a) % 3 < 2;
      return fang || small ? M.line : x > 47 ? 0 : M.seam;
    },
    [44, mid - 11, 0, deep, mid + 11, 13],
  );
  // cheeks over it, the nose a little roof of its own
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - mid);
      const r = Math.hypot((a - 5.5) / 7, (z - 14.4) / 3.6, Math.max(0, x - 47) / 6);
      return r < 1 ? M.catLight : was;
    },
    [44, mid - 14, 10, deep, mid + 14, 19],
  );
  v.box(47, mid - 3, 16, 55, mid + 3, 18, M.catPink).box(
    47,
    mid - 2,
    15,
    55,
    mid + 2,
    16,
    M.catPink,
  );
  for (const k of [-1, 0, 1])
    for (const s of [-1, 1])
      tube(v, [50, mid + s * 11, 13 + k * 2], [53, mid + s * 26, 13 + k * 5], 0.8, M.chrome, true);
  ears(v, 24, 16, roof - 1, 21, 13);
  // on the roof: the print of a paw to be seen from the air, pipes, a mast with a red lamp
  v.paint((x, y, z, was) =>
    z > roof - 2 && z < roof && paw(x - 21, y - mid, 11.5) ? M.catPink : was,
  );
  v.box(6, mid + 10, roof, 13, mid + 18, roof + 5, M.steelDark).box(
    7,
    mid + 11,
    roof + 5,
    12,
    mid + 17,
    roof + 6,
    M.gun,
  );
  v.rod(2, roof, roof + 9, 9, mid - 13, 2.6, M.steelDark).rod(
    2,
    roof + 7,
    roof + 9,
    9,
    mid - 13,
    3.4,
    M.gun,
  );
  v.rod(2, roof, high - 3, 7, mid, 0.9, M.steel);
  v.box(6, mid - 4, high - 12, 8, mid + 4, high - 11, M.steel);
  v.box(6, mid - 1, high - 3, 8, mid + 1, high - 1, M.signalRed);
  return v;
}

/** The shed their machines are kept in: half a barrel, open in front, with ears. */
export function shed(): Volume {
  const [deep, wide, high] = [62, 60, 50];
  const v = new Volume(deep, wide, high);
  const mid = wide / 2;
  const r0 = 28;
  v.shape((x, y, z) => {
    const r = Math.hypot(y - mid, z * 0.86);
    if (r > r0 + (x % 12 < 2 ? 1 : 0) || x > 58) return 0;
    if (r > r0 - 2.2) {
      if (x > 56) return warning(Math.atan2(z, y - mid) * 24, 0, 4);
      if (x % 12 < 2) return M.catDark;
      return x < 2 ? M.steelDark : M.cat;
    }
    // shut behind, a floor with a line down it
    if (x < 3) return Math.floor(y) % 6 === 0 ? M.gun : M.steelDark;
    if (z < 1) return Math.abs(Math.abs(y - mid) - 17) < 1 ? M.lineYellow : M.stoneDark;
    return 0;
  });
  // the print of a paw over its back, toes to the front
  v.paint((x, y, z, was) =>
    z > 12 && was && was !== M.steelDark && paw(x - 28, (y - mid) * 1.05, 17) ? M.catPink : was,
  );
  ears(v, 47, 13, 25, 17, 11);
  // boxes and drums along its sides
  for (const [x, y, n] of [
    [8, 6, 7],
    [17, 5, 6],
    [9, wide - 13, 7],
    [28, wide - 12, 6],
  ] as const) {
    v.box(x, y, 1, x + n, y + n, 1 + n, M.woodDark);
    v.box(x + 1, y + 1, 1, x + n - 1, y + n - 1, 2 + n, M.wood);
  }
  return v;
}

/** What they live for: a tank of milk as high as a house, patched like the cow it came from. */
export function silo(): Volume {
  const n = 30;
  const v = new Volume(n, n, 48);
  const c = n / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    tube(
      v,
      [c + Math.cos(a) * 11, c + Math.sin(a) * 11, 0],
      [c + Math.cos(a) * 11, c + Math.sin(a) * 11, 9],
      1.2,
      M.gun,
    );
  }
  const wide = curve([
    [6, 5],
    [10, 12.4],
    [38, 12.4],
    [42, 9],
    [45, 3],
  ]);
  v.shape((x, y, z, was) => {
    if (!within(z, 6, 45)) return was;
    const r = Math.hypot(x - c, y - c);
    if (r > wide(z)) return within(z, 38, 39) && r < 13.6 ? M.steelDark : was;
    if (within(z, 11, 13) || within(z, 35, 37)) return M.catPink;
    // its name is on the side that is looked at, and no patch lies there
    const named = within(z, 17, 31) && x > c - 2;
    return !named && cloud(x / 6, y / 6 + 3, z / 6) > 0.56 ? M.black : M.white;
  });
  write('MILK', 1, (u, w) => {
    for (let x = n - 1; x > c; x--)
      if (v.get(x, 4 + u, 20 + w)) {
        v.set(x, 4 + u, 20 + w, M.navy);
        return;
      }
  });
  // a pipe down its side, a lid
  tube(v, [c, c - 13, 37], [c, c - 13, 0], 1.1, M.steelDark);
  v.rod(2, 44, 47, c, c, 3.4, M.steelDark);
  return v;
}

/** A rocket for a cat to go to the moon in, or to wherever fish come from; its tower beside it. */
export function fish(): Volume {
  const [deep, wide, high] = [40, 40, 72];
  const v = new Volume(deep, wide, high);
  const [cx, cy] = [24, 20];
  const body = curve([
    [8, 3.5],
    [16, 5.5],
    [30, 9.4],
    [44, 9],
    [56, 6],
    [66, 1],
  ]);
  v.shape((x, y, z) => {
    if (z < 2)
      return Math.hypot(x - cx, y - cy) < 14
        ? Math.hypot(x - cx, y - cy) > 12.6
          ? warning(x + y, 0)
          : M.stoneDark
        : 0;
    // flat like a fish: broad to the front, thin from the side
    const [a, b] = [Math.abs(y - cy), Math.abs(x - cx)];
    const r = Math.hypot(a / body(z), b / (body(z) * 0.72));
    if (r > 1 || !within(z, 8, 66)) return 0;
    if (z > 58) return M.signalRed;
    if (z > 48) return M.steel;
    if (within(z, 46, 48)) return M.steelDark;
    const scale = (Math.floor(z / 3) % 2 ? y : y + 2) % 4 < 1 || z % 3 < 1;
    return scale ? M.tealDark : a < 3 ? M.teal : M.sky;
  });
  // the fins it stands on are its tail, two more on its sides
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - cy);
      const low = z < 18 && a < 4 + (18 - z) * 0.75 && a > (12 - z) * 0.5 && Math.abs(x - cx) < 1.6;
      const side = within(z, 26, 40) && a < 9 + (40 - z) * 0.55 && a > 6 && Math.abs(x - cx) < 1.1;
      const keel = z < 16 && Math.abs(x - cx) < 3 + (16 - z) * 0.6 && a < 1.2;
      return low || side || keel
        ? was
          ? was
          : (Math.floor(a) + Math.floor(z)) % 5
            ? M.orange
            : M.orangeDark
        : was;
    },
    [0, 0, 2, deep, wide, 42],
  );
  // an eye on each side of its head, a mouth
  v.paint((x, y, z, was) => {
    const r = Math.hypot(Math.abs(y - cy) - 4.4, z - 52);
    if (Math.abs(x - cx) < 1.5) return was;
    return r < 1.3 ? M.black : r < 2.9 ? M.line : was;
  });
  // the tower it is held by, with arms, stairs and a lamp
  for (const [x, y] of [
    [2, 14],
    [9, 14],
    [2, 25],
    [9, 25],
  ] as const)
    v.box(x, y, 0, x + 1, y + 1, 60, M.kerbRed);
  for (let z = 0; z < 60; z += 10) {
    v.box(2, 14, z, 10, 26, z + 1, M.steelDark);
    tube(v, [2, 14.5, z], [9.5, 14.5, z + 10], 0.6, M.kerbWhite, true);
    tube(v, [2, 25.5, z + 10], [9.5, 25.5, z], 0.6, M.kerbWhite, true);
  }
  v.box(9, 18, 40, cx - 5, 22, 42, M.kerbRed).box(9, 18, 22, cx - 5, 22, 24, M.kerbRed);
  v.box(2, 14, 60, 10, 26, 61, M.catDark).box(5, 19, 61, 7, 21, 66, M.signalRed);
  return v;
}

/** A tent for those who are not on watch, striped. */
export function tent(): Volume {
  const [deep, long, high] = [28, 38, 18];
  const v = new Volume(deep, long, high);
  const mid = deep / 2;
  v.shape((x, y, z) => {
    const a = Math.abs(x - mid);
    if (!within(y, 1, long - 1)) return 0;
    const top = 16 - a * 1.12;
    if (z > top) return 0;
    const skin = z > top - 1.7;
    const end = y < 2 || y > long - 2;
    if (!skin && !end) return z < 1 ? M.dirtDark : 0;
    if (end && a < 3.4 && z < 9) return 0;
    return Math.floor(y / 5) % 2 ? M.catLight : M.cat;
  });
  for (const y of [0, long - 1]) v.box(mid - 1, y, 0, mid + 1, y + 1, 17, M.wood);
  return v;
}

/** A scratching post: rope round a pole, a board on top with a cushion, a toy on a string. */
export function post(): Volume {
  const n = 22;
  const v = new Volume(n, n, 44);
  const c = n / 2;
  v.box(4, 4, 0, n - 4, n - 4, 2, M.catDark);
  v.shape((x, y, z, was) => {
    const r = Math.hypot(x - c, y - c);
    if (!within(z, 2, 34) || r > 3.4) return was;
    const turn = (Math.atan2(y - c, x - c) / Math.PI + 1) / 2;
    return (z + turn * 2) % 2 < 0.8 ? M.woodDark : dice(x, y, z) > 0.94 ? M.line : M.canvas;
  });
  v.box(2, 2, 34, n - 2, n - 2, 36, M.catDark);
  v.shape(
    (x, y, z, was) => {
      const e = Math.min(x, y, n - x, n - y) - 2;
      return e > (z > 37 ? 1 : 0) ? M.catPink : was;
    },
    [2, 2, 36, n - 2, n - 2, 38],
  );
  v.box(n - 3, c, 26, n - 2, c + 1, 34, M.line).box(
    n - 4,
    c - 1,
    23,
    n - 1,
    c + 2,
    26,
    M.stoneLight,
  );
  return v;
}

/** What they think of dogs, on a board beside the road. */
export function sign(): Volume {
  const [deep, wide, high] = [5, 46, 60];
  const v = new Volume(deep, wide, high);
  const c = wide / 2;
  for (const y of [c - 13, c + 11]) v.box(1, y, 0, 3, y + 2, 26, M.steelDark);
  v.shape(
    (x, y, z, was) => {
      if (x < 2) return was;
      const [u, w] = [y - c, z - 40];
      const r = Math.hypot(u, w);
      if (r > 19) return was;
      if (x < 3) return M.steelDark;
      if (r > 15.4 || Math.abs(u + w) < 2.5) return x < 5 ? M.kerbRed : 0;
      if (x > 4) return 0;
      // a dog: a brown head, ears that hang, a muzzle
      const a = Math.abs(u);
      const ear = within(a, 6, 10) && within(w, -6, 7 - (a - 6));
      const skull = Math.hypot(u / 7.4, (w - 1) / 8.6) < 1;
      if (Math.hypot(u / 4.4, (w + 4) / 4) < 1) return w > -3 && a < 2 ? M.black : M.line;
      if (skull && within(w, 1, 4) && within(a, 2, 4.4)) return M.black;
      return ear ? M.woodDark : skull ? M.wood : M.kerbWhite;
    },
    [2, 0, 20, deep, wide, high],
  );
  v.box(2, 1, 9, 4, wide - 1, 20, M.kerbWhite);
  write('NO', 1, (u, w) => v.set(3, 3 + u, 11 + w, M.kerbRed));
  write('DOGS', 1, (u, w) => v.set(3, 18 + u, 11 + w, M.kerbRed));
  return v;
}

/** Three beams welded across one another, to stop whatever has wheels. */
export function cross(): Volume {
  const n = 34;
  const v = new Volume(n, n, 28);
  const c = n / 2;
  for (const [x, y] of [
    [13, 0],
    [-6.5, 11.3],
    [-6.5, -11.3],
  ] as const)
    tube(v, [c + x, c + y, 1.5], [c - x, c - y, 26], 2.1, M.rust);
  v.paint((_x, _y, z, was) =>
    z > 21 ? (was ? M.kerbWhite : was) : z > 17 ? (was ? M.kerbRed : was) : was,
  );
  return v;
}

/** A crate of fish. */
export function fishCrate(): Volume {
  const n = 22;
  const v = new Volume(n, n, n);
  v.shape((x, y, z) => {
    const e = [Math.min(x, n - x), Math.min(y, n - y), Math.min(z, n - z)];
    const rims = e.filter((d) => d < 3).length;
    if (rims >= 2) return e.filter((d) => d < 1).length > 2 ? 0 : M.catLight;
    if (e.some((d) => d < 1)) return 0;
    return M.catDark;
  });
  // a fish on each side of it
  const drawn = (u: number, w: number): boolean => {
    const x = u - 11;
    const a = Math.abs(w - 11);
    return (
      (Math.hypot((x + 1) / 5.4, a / 3.4) < 1 && !(x < -3 && x > -5 && a < 1)) ||
      (within(x, 3, 7) && a < x - 2)
    );
  };
  v.paint((x, y, z, was) => {
    if (was !== M.catDark) return was;
    const on =
      x < 2 || x > n - 2
        ? drawn(y, z)
        : y < 2 || y > n - 2
          ? drawn(x, z)
          : z > n - 2 && drawn(x, y);
    return on ? M.catPink : was;
  });
  return v;
}
