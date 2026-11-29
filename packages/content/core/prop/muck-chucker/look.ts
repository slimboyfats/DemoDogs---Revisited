import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/**
 * A wide tub of rusty iron hooped in yellow, tipped up steeply on a timber sled, brim full of
 * brown muck. It points along +x.
 */
const look: LookModule = {
  id: 'prop.muck-chucker',
  look: {
    kind: 'prop',
    part: grown(
      {
        w: 14,
        h: 10,
        layers: 9,
        smooth: true,
        fn: (x, y, z) => {
          // the sled: two runners and a cross beam
          if (z < 1.6) {
            if (Math.abs(Math.abs(y) - 3.2) < 0.8 && Math.abs(x) < 6) return 'wood';
            return Math.abs(x + 2) < 1 && Math.abs(y) < 3.2 ? 'wood2' : null;
          }
          // the tub leans forward as it rises, and widens to its mouth
          const cx = -2.4 + (z - 1.6) * 0.62;
          const r = Math.hypot(x - cx, y);
          const fat = 2.6 + (z - 1.6) * 0.16;
          if (r > fat) return null;
          if (z > 7.6) return r < fat - 0.9 ? 'bark' : 'hazard';
          return Math.abs(z - 4.4) < 0.5 ? 'hazard' : (x - cx) * 0.6 - y > 1 ? 'rust2' : 'rust';
        },
      },
      1.7,
    ),
  },
};
export default look;
