import { M, MATERIALS, materialOf } from '../engine/materials';

/**
 * What lies about to be had is never taken for what only flies about for show: that is of the colour of
 * what it came off, small and gone at once (`Effects.matters`), while this is big, light and stays, in a few
 * colours nothing else in an arena has: blue and orange say whose something is, white are the stripes of
 * the blue ones and what goes up, red is danger, violet a weapon, and gold is worth a lot.
 */

/** What becomes of each sort of stuff once it is loose: of what is light, dark, brown to yellow, red,
 * green and blue. */
type Sweets = readonly [
  light: number,
  dark: number,
  warm: number,
  red: number,
  green: number,
  blue: number,
];

/** Which of them stand off the ground there is. */
export const SWEETS = {
  lawn: [M.sweetAqua, M.sweetPink, M.sweetPink, M.sweetPink, M.sweetAqua, M.sweetAqua],
  sand: [M.sweetAqua, M.sweetPink, M.sweetPink, M.sweetPink, M.sweetLime, M.sweetAqua],
  rock: [M.sweetAqua, M.sweetPink, M.sweetPink, M.sweetPink, M.sweetLime, M.sweetAqua],
  ice: [M.sweetPink, M.sweetPink, M.sweetPink, M.sweetPink, M.sweetLime, M.sweetLime],
  moon: [M.sweetAqua, M.sweetPink, M.sweetPink, M.sweetPink, M.sweetLime, M.sweetAqua],
} as const satisfies Record<string, Sweets>;
export type Backdrop = keyof typeof SWEETS;

/** What loose blocks look like. */
export interface Loot {
  /** What each material looks like once it is loose, by its number. */
  readonly of: Uint8Array;
  /** How much bigger one lies there than it is, how much light it gives off by itself, so that one sees
   * it in the shade too, and how light they are among themselves (`TONES` in engine/swarm.ts). */
  readonly lies: number;
  readonly shines: number;
  readonly tones: readonly [number, number, number, number];
}

/** What is as it is: it is worth more than all the rest. */
const PRECIOUS: ReadonlySet<number> = new Set([M.gold, M.goldLight, M.brass]);

/** Which of the six a material is of: by its hue, if it has much of one. */
function sortOf(m: number): number {
  const n = parseInt(materialOf(m).color.slice(1), 16);
  const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const most = Math.max(r, g, b);
  const span = most - Math.min(r, g, b);
  if (span < 0.13) return most > 0.52 ? 0 : 1;
  const sixth = most === r ? (g - b) / span : most === g ? (b - r) / span + 2 : (r - g) / span + 4;
  const hue = ((sixth + 6) % 6) * 60;
  if (hue < 17 || hue > 285) return 3;
  return hue < 68 ? 2 : hue < 168 ? 4 : 5;
}

const looks = (become: (m: number) => number): Uint8Array =>
  Uint8Array.from({ length: MATERIALS + 1 }, (_, m) => (m ? become(m) : 0));

const made = new Map<string, Loot>();
/** What it all looks like on a ground of that sort. */
export function lootOn(floor: Backdrop): Loot {
  const has = made.get(floor);
  if (has) return has;
  const of = looks((m) => (PRECIOUS.has(m) ? m : SWEETS[floor][sortOf(m)]!));
  const loot: Loot = { of, lies: 1.14, shines: 0.05, tones: [1, 2, 2, 3] };
  made.set(floor, loot);
  return loot;
}

/** All of it as it is. */
export const AS_IT_IS: Loot = { of: looks((m) => m), lies: 1, shines: 0, tones: [0, 1, 2, 3] };
