import type { LookModule, ShapeFn } from '@demodogs/shared';

/** Half its length (along the road) and depth. */
const HX = 12.5;
const HY = 8.5;

/**
 * A white modern house: the ground floor glass wall to wall on every side between slim white
 * posts, a slab over it that juts out as eaves, and a smaller upper floor set to one end with a
 * picture window to each side and a strip of timber, a glass rail round the roof terrace beside
 * it over the glass roof of the living room, and a long skylight upstairs. All that glass shows the street and the sky (the race's window shine).
 */
const fn: ShapeFn = (x, y, z) => {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (z === 0) return ax <= HX + 0.4 && ay <= HY + 0.4 ? 'concrete' : null;
  if (z <= 3) {
    if (ax > HX || ay > HY) return null;
    const skin = ax > HX - 0.8 || ay > HY - 0.8;
    if (!skin) return null;
    // a post at each corner and every six along
    if (ax > HX - 0.8 && ay > HY - 0.8) return 'paintw';
    const along = ax > HX - 0.8 ? y : x;
    if (Math.abs(((along + 60) % 6.2) - 3.1) < 0.45) return 'paintw';
    // a door of timber in the glass, the front
    if (y > HY - 0.8 && x > 3.5 && x < 5.6) return 'wood2';
    return 'glass';
  }
  // the upper floor, at the -x end, a little in from the edges
  const ux0 = -HX + 0.5;
  const ux1 = 3.5;
  const uy = HY - 1.6;
  if (z === 4) {
    if (ax > HX + 0.8 || ay > HY + 0.8) return null;
    // beside the upper floor the living room has a glass roof
    return x > ux1 + 1 && ax < HX - 1.2 && ay < HY - 1.2 ? 'glass' : 'paintw';
  }
  const inUp = x >= ux0 && x <= ux1 && ay <= uy;
  if (z === 5 && !inUp) {
    // the terrace's glass rail round the rest of the slab
    const rail = ax <= HX && ay <= HY && (ax > HX - 0.8 || ay > HY - 0.8) && x > ux1;
    return rail ? 'glasshi' : null;
  }
  if (z <= 8) {
    if (!inUp) return null;
    const skin = x < ux0 + 0.8 || x > ux1 - 0.8 || ay > uy - 0.8;
    if (!skin) return null;
    if (ay > uy - 0.8) {
      // a picture window most of the way along each side, a timber strip at the end
      if (x < ux0 + 3) return 'cedar';
      if (x > ux1 - 0.8) return 'paintw';
      return 'glass';
    }
    // the ends: a tall window in the middle of the one over the terrace
    if (x > ux1 - 0.8 && ay < 3) return 'glass';
    return 'paintw';
  }
  if (z === 9) return x >= ux0 - 0.6 && x <= ux1 + 0.6 && ay <= uy + 0.6 ? 'paintw' : null;
  if (z === 10) {
    // a dark rim round the roof, and a skylight
    if (!inUp) return null;
    if (x < ux0 + 0.8 || x > ux1 - 0.8 || ay > uy - 0.8) return 'black';
    return x > ux0 + 2 && x < ux1 - 2 && ay < uy - 2 ? 'glasshi' : null;
  }
  return null;
};

const look: LookModule = {
  id: 'prop.glass-house',
  look: {
    kind: 'prop',
    part: { w: 27, h: 19, layers: 11, fn },
    materials: {
      cedar: ['#7a4a26', '#a8693a', '#d6965a'],
    },
  },
};
export default look;
