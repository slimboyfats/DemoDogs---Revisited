import type { LookModule, ShapeFn, Tones } from '@demodogs/shared';

/** Half its width (along the road; houses in a row meet) and depth. */
const HX = 6;
const HY = 7;
const FLOOR = 4;
/** Three floors, then the roof. */
const TOP = 3 * FLOOR;

/**
 * A narrow town house of three floors, painted bright, that stands in a terrace with others: a
 * big window filling each floor front and back in a white frame, white bands at each floor, a
 * timber door beside the shop-sized window on the ground floor, and a flat roof with a big glass
 * roof-light on it. The same house in other colours is `townhouse-mint` and `townhouse-butter`.
 */
export const townhouse: ShapeFn = (x, y, z) => {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (z > TOP) {
    // a glass lantern on the flat roof, stepped in like a low pyramid, the sky in it
    const k = z - TOP - 1;
    return ax < HX - 1.6 - k * 1.6 && ay < HY - 2 - k * 1.8
      ? k === 1
        ? 'glasshi'
        : 'glass'
      : null;
  }
  if (ax > HX || ay > HY) return null;
  if (z === TOP) return ax > HX - 0.8 || ay > HY - 0.8 ? 'house' : 'roof';
  const skin = ax > HX - 0.7 || ay > HY - 0.7;
  const f = z % FLOOR;
  if (f === 0) {
    if (z === 0) return 'concrete';
    return skin ? 'trimw' : 'roof';
  }
  if (!skin) return null;
  // front and back: a big window in a white frame
  if (ay > HY - 0.7) {
    if (z < FLOOR && y > 0 && x > 2.6 && x < 4.6) return f === 3 ? 'trimw' : 'wood2';
    const wx = z < FLOOR ? 2.2 : 4.3;
    const cx = z < FLOOR ? -1.6 : 0;
    if (Math.abs(x - cx) < wx) return 'glass';
    if (Math.abs(x - cx) < wx + 0.8) return 'trimw';
  }
  return 'house';
};

/** One colour of town house. */
export function townhouseLook(id: string, house: Tones): LookModule {
  return {
    id,
    look: {
      kind: 'prop',
      part: { w: 13, h: 15, layers: TOP + 2, fn: townhouse },
      materials: {
        house,
        trimw: ['#c9cbd2', '#eceef3', '#ffffff'],
        roof: ['#6e6c67', '#8f8c86', '#b4b1aa'],
      },
    },
  };
}

export default townhouseLook('prop.townhouse-coral', ['#a8483e', '#e0685a', '#ff9a86']);
