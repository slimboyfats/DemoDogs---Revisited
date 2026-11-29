import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/**
 * A fat iron barrel with brass bands, tipped up on a wooden carriage between two spoked wheels,
 * on a deck of planks.
 * It points along +x.
 */
const look: LookModule = {
  id: 'prop.cannon',
  look: {
    kind: 'prop',
    part: grown(
      {
        w: 16,
        h: 10,
        layers: 10,
        smooth: true,
        fn: (x, y, z) => {
          // a deck of planks under it all
          if (z < 1 && Math.abs(x) < 7.4 && Math.abs(y) < 4.6)
            return Math.floor((y + 9) / 1.55) % 2 ? 'wood' : 'wood2';
          // the wheels: a disc standing each side, a dark hub, pale spokes
          if (Math.abs(Math.abs(y) - 3.6) < 0.7) {
            const r = Math.hypot(x + 1, z - 2.6);
            if (r < 2.9) return r < 0.9 ? 'black' : r > 2.1 ? 'bark' : 'wood';
          }
          // the carriage: a block of timber with a trail out the back
          if (z < 3.2 && Math.abs(y) < 2.4 && x > -6.5 && x < 2.5 && z > (x < -3 ? 0 : 1.2))
            return z > 2.4 ? 'wood2' : 'wood';
          // the barrel, rising towards the muzzle
          if (x < -5.5 || x > 7) return null;
          const cz = 4.6 + (x + 4) * 0.34;
          const r = Math.hypot(y, z - cz);
          const fat = x < -4.5 ? 1.6 : x < -1.5 ? 2.6 : x > 5.6 ? 2.6 : 2.2;
          if (r > fat) return null;
          if (x > 6.2 && r < 1.3) return 'black';
          if (x > 5.6 || Math.abs(x - 1.2) < 0.5 || Math.abs(x + 1.5) < 0.5) return 'hazard';
          return z - cz > 1.3 ? 'mine' : 'black';
        },
      },
      2,
    ),
  },
};
export default look;
