import { carries } from './breaking';
import { shatters } from './materials';
import { meshVolume, type Mesh } from './mesher';
import type { Volume } from './volume';

/** How many blocks to one of what is only looked at from far above. */
export const COARSE = 4;
/** What is looked at from further and further away has bigger and bigger blocks, twice as big each
 * time, until they are as big as this in usual ones. */
export const FAR = 8;

/** A thing as it is seen from afar in a big world: the pictures of it with its blocks bigger and
 * bigger, `size` how big those of each are, `n` how many of its own go to one along each side; and
 * what throws its shadow on the ground there. */
export interface Distant {
  readonly looks: readonly { readonly size: number; readonly n: number; readonly mesh: Mesh }[];
  /** Where each of those blocks is that show: three numbers one after another. */
  readonly casts: { readonly n: number; readonly cells: Uint8Array };
}

/** Who sits on a thing, as seen from afar: the pictures of them all, simpler and simpler. `size`: how
 * big the blocks of each are, `does`: how big those of other things may be there for it to do. */
export type Crowd = readonly {
  readonly does: number;
  readonly size: number;
  readonly mesh: Mesh;
}[];

/** A thing made ready to be stood in the world: its blocks and the pictures of them. */
export interface Shaped {
  readonly vol: Volume;
  readonly mesh: Mesh;
  /** The same in coarse, for the picture from above; none where the fine one does for that too. */
  readonly rough: Mesh | null;
  /** How many blocks it has. */
  readonly count: number;
  /** How many blocks each of them can carry before it snaps; 0: any number. */
  readonly bears: number;
  /** Whether there is glass in it that a blast breaks. */
  readonly windows: boolean;
  /** What it is from afar, where one sees so far, and who sits on it. */
  readonly distant: Distant | null;
  readonly crowd: Crowd | null;
}

/** What is known of how a thing stands: `bears` as it is, or `frail` to have it worked out. */
export interface Strength {
  readonly bears?: number;
  /** How much of what holds it up may go before it comes down, 0 to 1. */
  readonly frail?: number;
}

/** `scale`: how big its blocks are beside the usual ones. `afar`: whether one ever sees it from there,
 * and `crowd` who sits on it then. */
export function shaped(
  vol: Volume,
  scale = 1,
  { bears = 0, frail }: Strength = {},
  afar = false,
  crowd: Crowd | null = null,
): Shaped {
  // from far above a big thing in coarse does as well
  const big = scale === 1 && Math.min(vol.sx, vol.sy) > 16;
  const { cells } = vol;
  let count = 0;
  let windows = false;
  for (let i = 0; i < cells.length; i++) {
    const m = cells[i]!;
    if (!m) continue;
    count++;
    if (shatters(m)) windows = true;
  }
  return {
    vol,
    mesh: meshVolume(vol),
    rough: big ? meshVolume(vol.coarse(COARSE), { plain: true }) : null,
    count,
    bears: frail ? carries(vol, frail) : bears,
    windows,
    distant: afar ? distant(vol, scale) : null,
    crowd,
  };
}

/** The pictures of a thing with its blocks bigger and bigger. */
export function distant(vol: Volume, scale: number): Distant {
  const looks: { size: number; n: number; mesh: Mesh }[] = [];
  let casts: Distant['casts'] | null = null;
  let v = vol;
  for (let n = 2; n * scale < FAR * 2; n *= 2) {
    v = v.halved();
    looks.push({ size: n * scale, n, mesh: meshVolume(v) });
    if (!casts || n * scale <= COARSE) casts = { n, cells: skin(v) };
  }
  return { looks, casts: casts ?? { n: 1, cells: skin(v) } };
}

/** Where the blocks are that show. */
function skin({ sx, sy, sz, cells }: Volume): Uint8Array {
  const out: number[] = [];
  const layer = sx * sy;
  for (let z = 0, i = 0; z < sz; z++)
    for (let y = 0; y < sy; y++) {
      const rim = z === 0 || z === sz - 1 || y === 0 || y === sy - 1;
      for (let x = 0; x < sx; x++, i++) {
        if (!cells[i]) continue;
        if (!rim && x > 0 && x < sx - 1) {
          // those with others all round them
          const beside = cells[i - 1] && cells[i + 1] && cells[i - sx] && cells[i + sx];
          if (beside && cells[i - layer] && cells[i + layer]) continue;
        }
        out.push(x, y, z);
      }
    }
  return Uint8Array.from(out);
}
