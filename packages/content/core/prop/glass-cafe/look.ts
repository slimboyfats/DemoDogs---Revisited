import type { LookModule, ShapeFn } from '@demodogs/shared';

const HX = 10.5;
const HY = 6.5;

/**
 * A corner café: one floor, glass the whole way along both long sides between slim white posts,
 * a striped awning over each, tiled ends, a sign board round the top, a glass roof over the
 * middle and a lit sign on it.
 */
const fn: ShapeFn = (x, y, z) => {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  // the awnings stick out over the pavement either side
  if (z === 5 && ay > HY && ay < HY + 1.6 && ax < HX - 0.6)
    return Math.floor((x + 40) * 0.8) % 2 ? 'awning' : 'paintw';
  // the lit sign along the front of the glass roof
  if (z === 8) return ax < 3.6 && Math.abs(y - (HY - 1.2)) < 0.6 ? 'glow' : null;
  if (ax > HX || ay > HY) return null;
  if (z === 0) return 'concrete';
  if (z === 7) {
    if (ax > HX - 0.8 || ay > HY - 0.8) return 'paintw';
    return ax < HX - 2 && ay < HY - 2.4 ? 'glass' : 'concrete';
  }
  const skin = ax > HX - 0.7 || ay > HY - 0.7;
  if (!skin) return z === 1 && ax < HX - 3 && ay < 1 ? 'wood' : null;
  if (z === 6) return 'cafe';
  if (ax > HX - 0.7) return 'tile';
  if (Math.abs(((x + 40) % 5.25) - 2.625) < 0.4) return 'paintw';
  if (y > 0 && Math.abs(x) < 1.6 && z <= 4) return z === 4 ? 'paintw' : 'wood2';
  return 'glass';
};

const look: LookModule = {
  id: 'prop.glass-cafe',
  look: {
    kind: 'prop',
    part: { w: 22, h: 17, layers: 9, fn },
    materials: {
      awning: ['#1d6f7a', '#2aa3b3', '#7fe0ea'],
      cafe: ['#a83a2a', '#e0563c', '#ff8c6a'],
      tile: ['#c2b8a0', '#e6dcc4', '#fff6e0'],
    },
  },
};
export default look;
