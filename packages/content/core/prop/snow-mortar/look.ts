import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/**
 * A stubby tub of blue-painted steel hooped in white, tipped up steeply on a timber sled, packed
 * to the brim with snow. It points along +x.
 */
const look: LookModule = {
  id: 'prop.snow-mortar',
  look: {
    kind: 'prop',
    materials: { frostb: ['#1f4f8f', '#2f72c0', '#69a8ec'] },
    part: grown(
      {
        w: 14,
        h: 10,
        layers: 9,
        smooth: true,
        fn: (x, y, z) => {
          if (z < 1.6) {
            if (Math.abs(Math.abs(y) - 3.2) < 0.8 && Math.abs(x) < 6) return 'wood';
            return Math.abs(x + 2) < 1 && Math.abs(y) < 3.2 ? 'wood2' : null;
          }
          const cx = -2.4 + (z - 1.6) * 0.62;
          const r = Math.hypot(x - cx, y);
          const fat = 2.6 + (z - 1.6) * 0.16;
          if (r > fat) return null;
          if (z > 7.6) return r < fat - 0.9 ? 'snow' : 'paintw';
          return Math.abs(z - 4.4) < 0.5 ? 'paintw' : 'frostb';
        },
      },
      1.7,
    ),
  },
};
export default look;
