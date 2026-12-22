import { meshVolume, type Mesh } from './mesher';
import type { Volume } from './volume';

/** How many blocks to one of what is only looked at from far above. */
export const COARSE = 4;

/** A thing made ready to be stood in the world: its blocks and the pictures of them. */
export interface Shaped {
  readonly vol: Volume;
  readonly mesh: Mesh;
  /** The same in coarse, for the picture from above; none where the fine one does for that too. */
  readonly rough: Mesh | null;
  /** How many blocks it has. */
  readonly count: number;
}

/** `scale`: how big its blocks are beside the usual ones. */
export function shaped(vol: Volume, scale = 1): Shaped {
  // from far above a big thing in coarse does as well
  const big = scale === 1 && Math.min(vol.sx, vol.sy) > 16;
  return {
    vol,
    mesh: meshVolume(vol),
    rough: big ? meshVolume(vol.coarse(COARSE), { plain: true }) : null,
    count: vol.count(),
  };
}
