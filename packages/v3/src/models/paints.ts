import { apply, chain, identity, rotation, translation, type Mat4 } from '../engine/math';
import { M } from '../engine/materials';
import type { Volume } from '../engine/volume';
import type { Make } from '../game/garage';
import type { Paint } from '../game/prizes';
import { cloud, dice, type Vehicle } from './kit';

/**
 * Coats of paint there are to win: each is a pattern of the place a block has in the vehicle, so
 * that it runs on from one part to the next, laid over whatever is painted in the vehicle's own
 * colours. Its glass, its tyres and its chrome stay as they are, and so do its shape and how much
 * its blocks can take (`Model.under`).
 */

/** What the skin of each of them is painted in: most of it, and what is darker. */
const SKINS: Readonly<Record<Make, readonly [main: readonly number[], dark: readonly number[]]>> = {
  bruiser: [[M.red], [M.redDark]],
  wasp: [[M.yellow], [M.yellowDark]],
  skitter: [[M.teal], [M.tealDark]],
  mule: [[M.orange], [M.orangeDark]],
  streak: [[M.purple], [M.navy]],
  hauler: [[M.blue], [M.navy]],
  tank: [[M.olive, M.oliveBrown, M.oliveLight], [M.oliveDark]],
  mech: [[M.plate, M.red], [M.plateDark]],
  bigpaw: [[M.lime, M.purple], [M.limeDark]],
  puffer: [[M.pink], [M.pinkDark]],
};
/** Gold is all there is to such a one: its chrome, its bumpers and its stripes too. */
const GILT: Readonly<Record<number, number>> = {
  [M.chrome]: M.goldLight,
  [M.white]: M.goldLight,
  [M.steel]: M.gold,
  [M.steelDark]: M.foilDark,
  [M.coal]: M.foilDark,
  [M.seam]: M.foilDark,
  [M.mud]: M.foilDark,
};
/** Whoever sits in it, and what it shoots with, are not. */
const NEVER: ReadonlySet<string> = new Set(['dog', 'gun', 'pod']);

/** A block that is painted. */
interface Spot {
  /** Where it is, in blocks: from the vehicle's middle to its front, to its left, and up. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** How far it is from where a pattern begins that runs over the whole of it: from its nose, or for
   * one that is higher than it is long from the ground; 0 to 1. */
  readonly on: number;
  /** How high up it is, 0 to 1. */
  readonly up: number;
  /** There is nothing on it: one sees it from above. */
  readonly top: boolean;
  /** Where the vehicle's own paint is dark. */
  readonly dark: boolean;
}

/** In which of so many stripes of a width a place is. */
const stripe = (at: number, wide: number, n = 2): number => ((Math.floor(at / wide) % n) + n) % n;

const PAINTS: Readonly<Record<Paint, (s: Spot) => number>> = {
  // squares as big as a hand
  checkers: ({ x, y, z, dark }) => {
    if (dark) return M.redDark;
    return stripe(x, 5) ^ stripe(y, 5) ^ stripe(z, 5) ? M.black : M.white;
  },
  // clouds of light in the dark, and stars
  galaxy: ({ x, y, z, dark }) => {
    const star = dice(x, y, z);
    if (star > 0.985) return M.goldLight;
    if (star > 0.965) return star > 0.975 ? M.codSpot : M.white;
    if (dark) return M.codDark;
    const at = cloud(x / 9, y / 9, z / 7) * 0.72 + cloud(x / 3.4, y / 3.4, z / 3.4) * 0.28;
    if (at > 0.63) return M.catShot;
    if (at > 0.55) return M.cat;
    return at > 0.44 ? M.catDark : M.codDark;
  },
  // a stick of rock
  candy: ({ x, y, z, dark }) => {
    const at = stripe(x + y * 0.7 + z * 0.9, 5.5);
    return at ? (dark ? M.redDark : M.rinkRed) : dark ? M.snowDeep : M.white;
  },
  // black, and its nose burns: long tongues of it lick back as far as its tail
  flames: ({ y, z, on, dark }) => {
    const s = Math.abs(y) + z * 0.82;
    const lick = Math.abs(Math.sin(s * 0.3 + 0.5));
    const far =
      0.24 + 0.62 * lick * (0.72 + 0.28 * Math.sin(s * 0.93 + 1)) + 0.05 * Math.sin(s * 2);
    if (on > far) return dark ? M.seam : M.black;
    if (on > far - 0.08) return M.red;
    return on > far - 0.24 ? M.orange : M.yellow;
  },
  // blue ice with deep cracks in it, and snow wherever some can lie
  ice: ({ x, y, z, top, dark }) => {
    if (top && cloud(x / 6, y / 6, 3) > 0.34) return M.snow;
    const crack = Math.abs(cloud(x / 8, y / 8, z / 8 + 5) - 0.5);
    if (crack < 0.022) return M.iceDark;
    if (dark) return M.iceDeep;
    return cloud(x / 4, y / 4, z / 4) > 0.5 ? M.iceLight : M.ice;
  },
  // all of it, polished: the light lies over it in slanted bands
  gold: ({ x, y, z, dark }) => {
    const s = (((x * 0.9 + y * 0.35 + z * 0.75) % 24) + 24) % 24;
    if (s < 3 || (s > 4.5 && s < 5.6)) return M.goldLight;
    return dark ? M.foilDark : M.gold;
  },
  // stripes that run round it, broader over its back, and white below
  tiger: ({ x, y, z, up, dark }) => {
    const wave = Math.sin(Math.abs(y) * 0.32 - z * 0.2) * 2.2 + cloud(x / 5, y / 5, z / 5) * 3;
    const thick = 0.42 - Math.min(0.3, Math.max(0, 0.42 - up) * 0.9);
    if (Math.sin((x + wave) * 0.62) > 1 - thick * 1.35) return M.black;
    if (up < 0.24) return M.white;
    return dark ? M.orangeDark : M.cupOrange;
  },
};

/** The same vehicle in another coat of paint. */
export function coated(vehicle: Vehicle, make: Make, paint: Paint): Vehicle {
  const [main, dark] = SKINS[make];
  const kinds = new Uint8Array(256);
  for (const m of main) kinds[m] = 1;
  for (const m of dark) kinds[m] = 2;
  const lays = PAINTS[paint];
  const [long, , high] = vehicle.size;
  const tall = high > long;
  const joints = new Map<string, Mat4>();
  const done = new Map<Volume, Volume>();
  const parts = vehicle.parts.map((p) => {
    const joint = chain(
      p.on ? joints.get(p.on)! : identity(),
      translation(...p.at),
      rotation(2, p.flip ? Math.PI : 0),
    );
    joints.set(p.name, joint);
    if (NEVER.has(p.name)) return p;
    const was = done.get(p.vol);
    if (was) return { ...p, vol: was };
    const at = chain(joint, translation(-p.pivot[0], -p.pivot[1], -p.pivot[2]));
    const vol = p.vol.clone().paint((i, j, k, m) => {
      const kind = kinds[m]!;
      if (!kind) return (paint === 'gold' && GILT[m]) || m;
      const [x, y, z] = apply(at, [i, j, k]);
      return lays({
        x,
        y,
        z,
        on: tall ? z / high : 0.5 - x / long,
        up: z / high,
        top: !p.vol.get(Math.floor(i), Math.floor(j), Math.floor(k) + 1),
        dark: kind === 2,
      });
    });
    done.set(p.vol, vol);
    return { ...p, vol };
  });
  return { ...vehicle, parts };
}
