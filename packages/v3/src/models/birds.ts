import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { sq } from '../engine/exact';
import { within } from './kit';

/** What lives beside the road, for show only: ducks on the water, birds that fly up from whoever
 * comes near. Each faces +x. */
interface Plumage {
  readonly head: number;
  readonly body: number;
  readonly wing: number;
  /** The ends of its wings and of its tail. */
  readonly tip: number;
  readonly beak: number;
  /** A band round its neck. */
  readonly ring?: number;
}

export const FLOCKS = {
  dove: { head: M.white, body: M.white, wing: M.foam, tip: M.stoneLight, beak: M.orange },
  pigeon: { head: M.slateDark, body: M.steel, wing: M.stoneLight, tip: M.slateDark, beak: M.coal },
  vulture: { head: M.pinkDark, body: M.barkDark, wing: M.bark, tip: M.black, beak: M.yellow },
  duck: {
    head: M.greenDark,
    body: M.stoneLight,
    wing: M.furDark,
    tip: M.white,
    beak: M.yellow,
    ring: M.white,
  },
  gull: { head: M.white, body: M.white, wing: M.stoneLight, tip: M.coal, beak: M.yellow },
  hen: { head: M.fur, body: M.furDark, wing: M.fur, tip: M.white, beak: M.orange },
  chick: { head: M.yellow, body: M.yellow, wing: M.petalYellow, tip: M.yellow, beak: M.orange },
} satisfies Record<string, Plumage>;
export type Bird = keyof typeof FLOCKS;

/** How a bird holds its wings: up, out and down, one after another as it flaps; folded, as it
 * stands, swims or pecks. */
export const POSES = ['up', 'out', 'down', 'still', 'peck'] as const;

/** A bird with its wings in one of the three places a beat of them has. */
function flying(of: Plumage, rise: number): Volume {
  const v = new Volume(14, 25, 17);
  const [c, mid] = [12.5, 8];
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    if (a < 1.6 && within(x, 3, 10) && within(z, mid - 2, mid + 1))
      return a > 1 && (z < mid - 1 || x < 4) ? 0 : of.body;
    if (a < 1.6 && within(x, 9, 13) && within(z, mid - 1, mid + 2)) {
      if (x > 12) return a < 0.6 && z < mid + 1 ? of.beak : 0;
      return x < 10 && of.ring && z < mid ? of.ring : of.head;
    }
    // the tail, spread a little
    if (x < 4 && a < 1 + (4 - x) * 0.35 && within(z, mid - 1, mid)) return x < 1 ? of.tip : of.body;
    // the wings: broad at the body, swept back to their ends
    if (a < 1.5) return 0;
    const out = a - 1.5;
    const [back, front] = [3.2 - out * 0.12, 9 - sq(out) * 0.045];
    const up = Math.floor(mid + (out < 5 ? out * rise : 5 * rise + (out - 5) * rise * 0.45));
    if (!within(x, back, front) || !within(z, up, up + 1)) return 0;
    return out > 8.4 || x < back + 1 ? of.tip : of.wing;
  });
  return v;
}

/** One that stands or swims, its wings folded; `pecks`: with its head down on the ground. */
function folded(of: Plumage, pecks: boolean): Volume {
  const v = new Volume(14, 8, 11);
  const c = 4;
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    const body = sq((x - 5.5) / 5) + sq((y - c) / 3.3) + sq((z - 2) / 3);
    const [hx, hz] = pecks ? [9.5, 1] : [8, 5];
    if (a < 1.6 && within(x, hx, hx + 3) && within(z, hz, hz + 3))
      return x > hx + 2 && a > 1 && within(z, hz + 1.4, hz + 2.4) ? M.black : of.head;
    if (a < 1 && within(x, hx + 3, hx + 5) && within(z, hz + 0.4, hz + 1.4)) return of.beak;
    if (of.ring && !pecks && a < 1.6 && within(x, hx, hx + 2.4) && within(z, 4, 5)) return of.ring;
    if (x < 2 && a < 1 && within(z, 3, 5)) return of.tip;
    if (body >= 1) return 0;
    return a > 2 && within(x, 2, 8) && within(z, 1, 4) ? (x < 3 ? of.tip : of.wing) : of.body;
  });
  return v;
}

export function bird(kind: Bird, pose: (typeof POSES)[number]): Volume {
  const of: Plumage = FLOCKS[kind];
  switch (pose) {
    case 'up':
      return flying(of, 0.8);
    case 'out':
      return flying(of, 0.12);
    case 'down':
      return flying(of, -0.7);
    default:
      return folded(of, pose === 'peck');
  }
}
