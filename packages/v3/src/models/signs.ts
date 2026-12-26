import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { BADGES, WORN } from './badges';
import { tube } from './kit';

/**
 * What a dog has on its head that is not won: it tells how it stands between it and whoever plays here
 * (game/feud.ts). Horns are on the one that has it in for them; whoever lost against another one wears
 * the cone that a vet puts on a dog; and a robber's cap and a shield are worn by those who are there for that
 * (badges.ts). As big as the hats are, and they face +x too.
 */
export const SIGNS = ['horns', 'cone', 'cap', 'shield'] as const;
export type Sign = (typeof SIGNS)[number];

/** Where in one of them the top of the head is. */
export const TOPS: Readonly<Record<Sign, Vec3>> = {
  horns: [6, 17, 4],
  cone: [5.8, 12, 11.2],
  ...WORN,
};

/** The way one of its horns goes: out to the side, up, and in again to a sharp tip; and how thick it is.
 * There is a gap between the two, and they are ringed: a red bow with light ends is a magnet here. */
const HORN: readonly (readonly [out: number, up: number, thick: number])[] = [
  [4.6, 2.4, 3.4],
  [8.6, 4, 3.3],
  [12, 7.8, 2.8],
  [13.4, 12.4, 2.1],
  [12.6, 17, 1.4],
  [10.2, 21.4, 0.7],
];
/** How far it is from one dark ring to the next, and how broad they are. */
const RINGS = { every: 4.2, wide: 1.1 } as const;

/** Two big red ones. */
function horns(): Volume {
  const mid = 17;
  const v = new Volume(12, 34, 24);
  for (const s of [-1, 1]) {
    let gone = 0;
    for (let i = 1; i < HORN.length; i++) {
      const [[a, za, ra], [b, zb, rb]] = [HORN[i - 1]!, HORN[i]!];
      const at = (t: number): Vec3 => [6, mid + s * (a + (b - a) * t), za + (zb - za) * t];
      // a few short ones, each a little thinner, so that no steps show
      for (let k = 0; k < 5; k++, gone += Math.hypot(b - a, zb - za) / 5) {
        const m = gone % RINGS.every < RINGS.every - RINGS.wide ? M.tail : M.kerbRed;
        tube(v, at(k / 5), at((k + 1) / 5), ra + (rb - ra) * (k / 5), m, true);
      }
    }
  }
  return v;
}

/** Where the neck is in it, the way it opens, how far it goes, and how broad it is there and gets: the
 * head sits in it as in a lampshade, and looks out of it. */
const CONE = { neck: [5, 12, 4.4], way: [0.7, 0, 0.714], long: 8, thin: 4.2, opens: 0.78 } as const;

/** White, with a blue rim. */
function cone(): Volume {
  const { neck, way, long, thin, opens } = CONE;
  return new Volume(23, 24, 22).shape((x, y, z) => {
    const [dx, dy, dz] = [x - neck[0], y - neck[1], z - neck[2]];
    const t = dx * way[0] + dz * way[2];
    if (t < 0 || t > long) return 0;
    const out = Math.hypot(dx - t * way[0], dy, dz - t * way[2]) - thin - t * opens;
    if (Math.abs(out) > 0.8) return 0;
    return t > long - 1.2 ? M.cupSky : M.foam;
  });
}

/** All of them, by what they are called among the things there are. */
export const SIGNED: Readonly<Record<string, () => Volume>> = {
  'hat-horns': horns,
  'hat-cone': cone,
  ...BADGES,
};
