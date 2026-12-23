import { carries } from './breaking';
import { shatters } from './materials';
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
  /** How many blocks each of them can carry before it snaps; 0: any number. */
  readonly bears: number;
  /** Whether there is glass in it that a blast breaks. */
  readonly windows: boolean;
}

/** What is known of how a thing stands: `bears` as it is, or `frail` to have it worked out. */
export interface Strength {
  readonly bears?: number;
  /** How much of what holds it up may go before it comes down, 0 to 1. */
  readonly frail?: number;
}

/** `scale`: how big its blocks are beside the usual ones. */
export function shaped(vol: Volume, scale = 1, { bears = 0, frail }: Strength = {}): Shaped {
  // from far above a big thing in coarse does as well
  const big = scale === 1 && Math.min(vol.sx, vol.sy) > 16;
  return {
    vol,
    mesh: meshVolume(vol),
    rough: big ? meshVolume(vol.coarse(COARSE), { plain: true }) : null,
    count: vol.count(),
    bears: frail ? carries(vol, frail) : bears,
    windows: vol.cells.some(shatters),
  };
}
