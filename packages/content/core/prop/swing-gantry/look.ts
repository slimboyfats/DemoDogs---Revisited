import type { LookModule } from '@demodogs/shared';

/**
 * The beam a wrecking ball swings from: nothing below 26 px (cars drive under it), then a box
 * girder across the road, yellow and black, from one leg to the other, with a block and hook
 * hanging under its middle. x runs across the road, y along it. Its legs are props of their own
 * (`prop.gantry-leg`), the ball and its chain the client's.
 */
const look: LookModule = {
  id: 'prop.swing-gantry',
  look: {
    kind: 'prop',
    part: {
      w: 136,
      h: 8,
      layers: 33,
      fn: (x, y, z) => {
        const ax = Math.abs(x);
        const ay = Math.abs(y);
        // the block the chain hangs from
        if (z < 26) return ax < 2.2 && ay < 2.2 && z > 22 ? (z < 23 ? 'chrome' : 'engine') : null;
        if (z > 32 || ax > 67.5 || ay > 3.2) return null;
        // stripes on each face and along its top, a lamp at the middle
        if (z > 31)
          return ax < 2 ? 'light' : Math.floor((x + 200) / 3.4) % 2 === 0 ? 'hazard' : 'black';
        if (ay > 2.4) return Math.floor((x + 200 + z) / 3.4) % 2 === 0 ? 'hazard' : 'black';
        return z < 27 || z > 30 ? 'hazard' : null;
      },
    },
  },
};
export default look;
