import { carries, weigh, type Weight } from './breaking';
import { shatters } from './materials';
import { empties as noFaces, meshFiner, meshVolume, type Mesh } from './mesher';
import { printed } from './prints';
import { empties as noLeans } from './smooth';
import { spent } from './spent';
import type { Volume } from './volume';

/** How many blocks to one of what is only looked at from far above. */
export const COARSE = 4;
/** What is looked at from further and further away has bigger and bigger blocks, twice as big each
 * time, until they are as big as this in usual ones. */
export const FAR = 8;

/** A thing as it is seen from afar in a big world: the pictures of it with its blocks bigger and
 * bigger, `size` how big those of each are, `n` how many of its own go to one along each side, and what
 * is on them twice as fine (`meshFiner`) and printed (engine/prints.ts); and what throws its shadow on the
 * ground there. */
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
  /** What it weighs whole: when it comes off or falls over there is no time to find that out. */
  readonly weight: Weight;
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
  const { count, windows } = tally(vol);
  return {
    vol,
    mesh: meshVolume(vol),
    rough: big ? meshVolume(vol.coarse(COARSE), { plain: true }) : null,
    count,
    bears: frail ? carries(vol, frail) : bears,
    windows,
    weight: weigh(vol),
    distant: afar ? distant(vol, scale) : null,
    crowd: crowd && crowd.map((l) => ({ ...l, mesh: printed(l.mesh) })),
  };
}

/** The pictures of a thing with its blocks bigger and bigger. */
export function distant(vol: Volume, scale: number): Distant {
  const looks: { size: number; n: number; mesh: Mesh }[] = [];
  let casts: Distant['casts'] | null = null;
  let v = vol;
  for (let n = 2; n * scale < FAR * 2; n *= 2) {
    const half = v.halved();
    const mesh = meshFiner(v, half);
    looks.push({ size: n * scale, n, mesh: printed(mesh) });
    spent(mesh.quads, mesh.faces);
    if (v !== vol) spent(v.cells);
    v = half;
    if (!casts || n * scale <= COARSE) casts = { n, cells: skin(v) };
  }
  casts ??= { n: 1, cells: skin(v) };
  if (v !== vol) spent(v.cells);
  return { looks, casts };
}

/** How many blocks a thing has, and whether there is glass among them that a blast breaks. */
function tally({ cells }: Volume): { count: number; windows: boolean } {
  told.count = 0;
  told.windows = false;
  // (a stretch at a time: engine/mesher.ts tells why)
  for (let i = 0; i < cells.length; i += 1024) tallyRow(cells, i, Math.min(i + 1024, cells.length));
  return { ...told };
}

const told = { count: 0, windows: false };

function tallyRow(cells: Uint8Array, from: number, to: number): void {
  let count = told.count;
  let { windows } = told;
  for (let i = from; i < to; i++) {
    const m = cells[i]!;
    if (m === 0) continue;
    count++;
    if (shatters(m)) windows = true;
  }
  told.count = count;
  told.windows = windows;
}

/** Room for the places of the blocks that show, used again for the next thing. */
let places = new Uint8Array(4096 * 3);

/** Give back what room all of this takes, that of the mesher as well: whoever has nothing to do for a
 * while has no use for it. */
export function empties(): void {
  spent(places);
  places = new Uint8Array(4096 * 3);
  noFaces();
  noLeans();
}

/** Where the blocks are that show. */
function skin({ sx, sy, sz, cells }: Volume): Uint8Array {
  let n = 0;
  for (let z = 0; z < sz; z++)
    for (let y = 0; y < sy; y++) {
      if (places.length < n + sx * 3) {
        const more = new Uint8Array(places.length * 2 + sx * 3);
        more.set(places);
        spent(places);
        places = more;
      }
      const rim = z === 0 || z === sz - 1 || y === 0 || y === sy - 1;
      n = skinRow(cells, sx * (y + sy * z), sx, sx * sy, y, z, rim, n);
    }
  return places.slice(0, n);
}

/** Those of one row, from cell `i` on, put down from `n` on; `rim`: there is a side of the box beside
 * it. Gives back where they end. */
function skinRow(
  cells: Uint8Array,
  i: number,
  sx: number,
  layer: number,
  y: number,
  z: number,
  rim: boolean,
  n: number,
): number {
  const out = places;
  for (let x = 0; x < sx; x++, i++) {
    if (cells[i] === 0) continue;
    // not those with others all round them
    if (
      !rim &&
      x > 0 &&
      x < sx - 1 &&
      cells[i - 1] !== 0 &&
      cells[i + 1] !== 0 &&
      cells[i - sx] !== 0 &&
      cells[i + sx] !== 0 &&
      cells[i - layer] !== 0 &&
      cells[i + layer] !== 0
    )
      continue;
    out[n] = x;
    out[n + 1] = y;
    out[n + 2] = z;
    n += 3;
  }
  return n;
}
