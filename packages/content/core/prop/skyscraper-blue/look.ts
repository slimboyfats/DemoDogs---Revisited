import type { LookModule, ShapeFn, Tones } from '@demodogs/shared';

/** Half the side of a column; columns stand 11 apart and meet into one tower. */
const H = 5.5;
const FLOOR = 4;

/**
 * One column of a glass skyscraper, `floors` floors of four art px: glass from slab to slab on
 * every face, a thin `frame` band at each floor and a fin down the middle of each face, a
 * column at each corner. The roof is a glass skylight inside a rim of the frame so from above (where the camera is) the tower shows the sky as well as its sides.
 * Hollow inside but for the slabs, so a bite out of it shows the floors.
 */
export function skyscraper(floors: number): ShapeFn {
  const top = floors * FLOOR;
  return (x, y, z) => {
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    const m = Math.max(ax, ay);
    if (m > H) return null;
    if (z === top) return m > H - 0.6 ? 'frame' : 'glasshi';
    if (z > top) return null;
    const skin = m > H - 0.7;
    if (z % FLOOR === 0) return skin ? 'frame' : m < H - 0.7 ? 'concrete' : null;
    if (!skin) return null;
    if (ax > H - 0.7 && ay > H - 0.7) return 'frame';
    const along = ax > ay ? y : x;
    if (Math.abs(along) < 0.35) return 'frame';
    return 'glass';
  };
}

/** The look of a skyscraper column of `floors` floors framed in `frame`. */
export function skyscraperLook(id: string, floors: number, frame: Tones): LookModule {
  return {
    id,
    look: {
      kind: 'prop',
      part: { w: 11, h: 11, layers: floors * FLOOR + 1, fn: skyscraper(floors) },
      materials: { frame },
    },
  };
}

/** Ten floors of glass in a white frame. */
export default skyscraperLook('prop.skyscraper-blue', 10, ['#a9adb6', '#d8dce3', '#f6f8fb']);
