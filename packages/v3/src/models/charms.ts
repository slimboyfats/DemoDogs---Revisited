import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { SMOKES } from '../fx/trails';
import type { Make } from '../game/garage';
import type { Horn, Trail } from '../game/prizes';
import { dice, tube, within } from './kit';

/**
 * What stands for a trail and for a horn where there are to be picked: a hat and a coat of paint can
 * be seen, but what flies out behind one and what is heard cannot. They stand in the menus only, and
 * are seen from before and from their left.
 */

const PAPER = [M.kerbRed, M.petalYellow, M.cupSky, M.green, M.catPink, M.orange] as const;

/** A small cube of its own, in the air. */
function bit(v: Volume, [x, y, z]: Vec3, m: number, big = 2): void {
  v.box(x, y, z, x + big, y + big, z + big, m);
}

/** A popper that has just gone off. */
function confetti(): Volume {
  const v = new Volume(14, 26, 26);
  // it points up and to the right, as one sees it, and gets broader that way
  v.shape((x, y, z) => {
    const [a, b] = [y - 5, z - 2];
    const along = (a + b) * Math.SQRT1_2;
    const off = Math.hypot((a - b) * Math.SQRT1_2, x - 7);
    if (along < 0 || along > 14 || off > 1 + along * 0.32) return 0;
    return Math.floor(along / 2.6) % 2 ? M.white : M.kerbRed;
  });
  let n = 0;
  for (const [y, z] of [
    [14, 17],
    [18, 13],
    [17, 19],
    [21, 16],
    [12, 21],
    [23, 11],
    [20, 22],
    [15, 23],
    [23, 20],
    [10, 17],
    [19, 9],
  ] as const) {
    bit(v, [4 + Math.floor(dice(n, 2) * 6), y, z], PAPER[n % PAPER.length]!, n % 3 ? 2 : 3);
    n++;
  }
  return v;
}

/** How far out a star with so many points goes at an angle, its hollows `low` times as far. */
const spikes = (angle: number, points: number, low: number): number => {
  const part = ((((angle / (Math.PI * 2)) * points) % 1) + 1) % 1;
  const k = Math.abs(part - 0.5) * 2;
  return low / (low + (1 - low) * (1 - k));
};

/** A big golden one and two that come after it. */
function stars(): Volume {
  const v = new Volume(5, 30, 26);
  const star = (y: number, z: number, r: number, m: number, light: number): void => {
    v.shape((x, b, c, was) => {
      const [dy, dz] = [b - y, c - z];
      const out = Math.hypot(dy, dz);
      const edge = r * spikes(Math.atan2(dz, dy) - Math.PI / 2, 5, 0.42);
      if (out > edge) return was;
      if (x < 1 && out > edge * 0.8) return was;
      return out < edge * 0.55 ? light : m;
    });
  };
  star(18, 14, 11.6, M.gold, M.goldLight);
  star(5, 7, 5.4, M.codSpot, M.white);
  star(6, 20, 4.4, M.catPink, M.white);
  return v;
}

/** From one cloud over to another. */
function rainbow(): Volume {
  const v = new Volume(8, 34, 20);
  const bands = [M.red, M.orange, M.yellow, M.green, M.cupSky, M.purple];
  v.shape((x, y, z) => {
    const r = Math.hypot(y - 17, (z - 3) * 1.02);
    const band = Math.floor((16.4 - r) / 1.75);
    return within(x, 2, 6) && z > 3 && band >= 0 && band < bands.length ? bands[band]! : 0;
  });
  for (const side of [0, 1])
    for (const [y, z, r] of [
      [5, 4, 4],
      [9.5, 3, 3],
      [1.8, 2.6, 2.4],
    ] as const)
      v.shape((x, b, c, was) =>
        Math.hypot((x - 4) * 0.9, (side ? 34 - b : b) - y, c - z) < r ? M.snow : was,
      );
  return v;
}

/** A pouch that is full to the brim. */
function dust(): Volume {
  const c = 10;
  const v = new Volume(20, 20, 22);
  v.shape((x, y, z) => {
    const r = Math.hypot(x - c, y - c);
    if (z < 11) {
      const wide = 8.8 - sq((z - 4.5) / 6.5) * 2.4;
      return r < wide
        ? z < 1 || dice(Math.floor(x / 3), Math.floor(y / 3), 1) > 0.8
          ? M.plankDark
          : M.plank
        : 0;
    }
    if (z < 13) return r < 6 ? M.kerbRed : 0;
    if (z < 15) return r < 7.6 && r > 5 ? M.plankLight : r < 5 ? M.gold : 0;
    return r < 6.4 - (z - 15) * 1.2 ? M.gold : 0;
  });
  for (const at of [
    [14, 13, 15],
    [5, 14, 15],
    [15, 15, 0],
    [17, 11, 0],
    [9, 9, 20],
  ] as const)
    bit(v, at, M.goldLight);
  return v;
}

/** One flake of it. */
function snow(): Volume {
  const c = 14;
  return new Volume(4, 28, 28).shape((x, y, z) => {
    const [dy, dz] = [y - c, z - c];
    const out = Math.hypot(dy, dz);
    if (out > 13.4) return 0;
    if (out < 3.4) return M.iceWhite;
    const third = Math.PI / 3;
    const a = Math.atan2(dz, dy) + Math.PI * 2 + Math.PI / 6;
    const turn = ((a % third) + third) % third;
    const [along, side] = [
      Math.cos(turn - third / 2) * out,
      Math.abs(Math.sin(turn - third / 2) * out),
    ];
    if (side < 1.25) return x < 1 ? M.iceLight : M.iceWhite;
    // two pairs of twigs on each arm
    for (const at of [5.4, 9]) {
      const twig = along - at - side * 0.6;
      if (side < 3.9 && Math.abs(twig) < 0.95) return M.iceLight;
    }
    return 0;
  });
}

/** One on its stick, and what it is going to look like. */
function fireworks(): Volume {
  const v = new Volume(10, 28, 30);
  const [x0, y0] = [5, 9];
  v.box(5, 5, 0, 6, 6, 16, M.plankDark);
  v.shape((x, y, z, was) => {
    const r = Math.hypot(x - x0, y - y0);
    if (within(z, 5, 17))
      return r < 3.4 ? (Math.floor((z - y * 0.8 + 40) / 2.6) % 2 ? M.white : M.kerbRed) : was;
    if (within(z, 17, 23)) return r < 4.3 - (z - 17) * 0.72 ? M.cupSky : was;
    return was;
  });
  const [y1, z1] = [20, 20];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    for (const [out, m] of [
      [3.4, M.fireHot],
      [5.6, k % 2 ? M.fireGold : M.catShot],
      [7.8, k % 2 ? M.fireGold : M.catShot],
    ] as const) {
      const [y, z] = [
        Math.round(y1 + Math.cos(a) * out - 0.5),
        Math.round(z1 + Math.sin(a) * out - 0.5),
      ];
      v.box(5, y, z, 7, y + 2, z + 2, m);
    }
  }
  return v;
}

/** One puff after another, each bigger than the last, in the colour of whoever leaves it. */
function smoke(make: Make): Volume {
  const [light, dark] = SMOKES[make];
  return new Volume(20, 40, 26).shape((x, y, z) => {
    for (const [a, b, c, r] of [
      [10, 29, 16, 8.6],
      [11, 34, 11, 5.4],
      [12, 22, 10.5, 5],
      [10, 13, 9, 5.2],
      [11, 9.5, 6.5, 3.6],
      [10, 3.4, 3.4, 3],
    ] as const) {
      const [up, out] = [z - c, Math.hypot(x - a, y - b, z - c)];
      if (out < r) return up < -r * 0.4 ? dark : light;
    }
    return 0;
  });
}

/** Round the middle in x and z, a bell opens along y: how broad it is so far along. */
function bell(
  v: Volume,
  x: number,
  z: number,
  from: number,
  long: number,
  thin: number,
  wide: number,
  m: number,
  rim: number,
): void {
  v.shape((a, y, c, was) => {
    const k = (y - from) / long;
    if (k < 0 || k > 1) return was;
    const r = Math.hypot(a - x, c - z);
    const out = thin + (wide - thin) * k * k * k;
    if (r > out) return was;
    // one looks into it
    if (k > 0.82 && r < out - 1.2) return M.seam;
    return k > 0.9 ? rim : m;
  });
}

/** What they have in the stands: a can with a horn on top. */
function air(): Volume {
  const v = new Volume(16, 28, 24);
  v.rod(2, 0, 13, 8, 8, 5, M.white);
  v.rod(2, 4, 9, 8, 8, 5.1, M.kerbRed);
  v.rod(2, 13, 15, 8, 8, 3.4, M.steel);
  v.rod(2, 15, 19, 8, 8, 2.4, M.cupSky);
  bell(v, 8, 17, 8, 19, 1.8, 7.4, M.cupSky, M.white);
  return v;
}

/** Out of a comic about the year two thousand. */
function laser(): Volume {
  const v = new Volume(12, 32, 22);
  const [x, z] = [6, 14];
  v.shape((a, y, c) => {
    const r = Math.hypot(a - x, c - z);
    // a round body with fins
    if (y < 15)
      return Math.hypot(r, (y - 8) * 0.72) < 5.6
        ? Math.abs(a - x) < 1 && c > z
          ? M.catPink
          : M.catLight
        : 0;
    if (y < 26) {
      const ring = within(y, 16, 17.9) || within(y, 20, 21.6) || within(y, 24, 25.4);
      return r < (ring ? 4.2 - (y - 16) * 0.12 : 1.7) ? (ring ? M.codSpot : M.steel) : 0;
    }
    return Math.hypot(r, y - 28) < 3 ? M.signalRed : 0;
  });
  // the grip, and what one pulls
  tube(v, [6, 7, 10], [6, 3.6, 1.6], 2.3, M.catDark);
  tube(v, [6, 11.5, 9.5], [6, 11, 6.4], 0.8, M.steel);
  return v;
}

/** Brass, with a rubber ball at the end of it. */
function clown(): Volume {
  const v = new Volume(18, 34, 20);
  const [x, z] = [9, 10];
  v.shape((a, y, c) => (Math.hypot(a - x, (y - 6.4) * 0.94, c - z) < 6.2 ? M.kerbRed : 0));
  v.rod(1, 11, 14, z, x, 2.6, M.foilDark);
  bell(v, x, z, 13, 20, 1.9, 8.4, M.gold, M.goldLight);
  return v;
}

/** On its pipe, and steam all about it. */
function whistle(): Volume {
  const c = 8;
  const v = new Volume(20, 26, 30);
  v.rod(2, 0, 6, c, c, 1.9, M.steelDark);
  v.rod(2, 5, 7, c, c, 4.6, M.foilDark);
  v.rod(2, 7, 21, c, c, 4, M.brass);
  v.rod(2, 9, 11, c, c, 4.1, M.seam);
  v.rod(2, 11, 12, c, c, 4.6, M.goldLight);
  v.shape((x, y, z, was) =>
    z >= 21 && Math.hypot(x - c, y - c, (z - 21) * 1.1) < 4.2 ? M.gold : was,
  );
  v.rod(2, 24, 27, c, c, 1.1, M.brass);
  for (const [a, b, d, r] of [
    [10, 14.5, 10, 2.8],
    [11, 18.5, 13.5, 3.8],
    [11, 22, 20, 4],
  ] as const)
    v.shape((x, y, z, was) => (was ? was : Math.hypot(x - a, y - b, z - d) < r ? M.snow : 0));
  return v;
}

/** Three of them on a strap. */
function bells(): Volume {
  const v = new Volume(14, 32, 24);
  v.shape((x, y, z) =>
    within(x, 5, 9) && Math.abs(z - 19 + sq((y - 16) / 16) * -3 + 2) < 1.7 ? M.kerbRed : 0,
  );
  for (const [y, z] of [
    [6, 11],
    [16, 8],
    [26, 11],
  ] as const) {
    v.rod(2, z + 4, 19, 7, y, 1.2, M.foilDark);
    v.shape((a, b, c, was) => {
      const r = Math.hypot(a - 7, b - y, c - z);
      if (r > 5.6) return was;
      // a slit across it, with a hole at each end
      const slit = Math.abs(b - y) < 0.8 && c < z + 0.5;
      const hole = Math.hypot(b - y, c - z - 0.4) < 1.4;
      if (a > 7 && (slit || hole)) return M.seam;
      return within(c - z, 0.9, 2.1) ? M.goldLight : M.gold;
    });
  }
  return v;
}

/** With a flag hung on it, for a day like this. */
function fanfare(): Volume {
  const v = new Volume(16, 38, 24);
  const [x, z] = [8, 16];
  v.rod(1, 0, 2, z, x, 2, M.goldLight);
  v.rod(1, 2, 24, z, x, 1.25, M.gold);
  bell(v, x, z, 22, 16, 1.3, 7.4, M.gold, M.goldLight);
  v.shape((a, y, c, was) => {
    if (was || !within(a, 7, 9) || !within(y, 6, 22) || c > z - 1) return was;
    // its foot is cut to two points
    const foot = 2 + Math.max(0, 5 - Math.abs(y - 14)) * 0.8;
    if (c < foot) return 0;
    if (within(y, 6, 7) || within(y, 21, 22) || c < foot + 1.2) return M.petalYellow;
    return Math.hypot(y - 14, c - 10) < 2.7 ? M.petalYellow : M.cupBlue;
  });
  return v;
}

/** It floats. */
function duck(): Volume {
  const v = new Volume(24, 18, 23);
  const c = 9;
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    // its bill, broad and flat
    if (x > 18.4 && x < 23.4 && a < 3 && within(z, 13, 16))
      return within(z, 14, 15) && x > 20 ? M.orangeDark : M.cupOrange;
    if (Math.hypot(x - 15, y - c, (z - 15.5) * 0.96) < 6) {
      if (x > 17 && within(a, 2.2, 4) && within(z, 16, 18.4))
        return x > 18.4 || a < 3.4 ? M.seam : M.white;
      return M.petalYellow;
    }
    const body = Math.hypot((x - 10) / 9.8, (y - c) / 7.8, (z - 6) / 6.4);
    if (body < 1) return a > 5.6 && within(z, 5, 9) && within(x, 4, 13) ? M.yellow : M.petalYellow;
    // and a tail that points up
    return x < 5 && a < 3.4 - (5 - x) * 0.4 && within(z, 6 + (5 - x) * 1.1, 12) ? M.petalYellow : 0;
  });
  return v;
}

export const CHARMS: Readonly<Record<Trail | Horn, (make: Make) => Volume>> = {
  confetti,
  stars,
  rainbow,
  dust,
  snow,
  fireworks,
  smoke,
  air,
  laser,
  clown,
  whistle,
  bells,
  fanfare,
  duck,
};
