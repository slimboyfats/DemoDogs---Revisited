import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/** A short, wide barrel in red and white hoops, tipped back on a black stand, a gold mouth. */
const look: LookModule = {
  id: 'prop.confetti-cannon',
  look: {
    kind: 'prop',
    part: grown(
      {
        w: 9,
        h: 7,
        layers: 9,
        smooth: true,
        fn: (x, y, z) => {
          // the stand: two feet and a cradle
          if (z < 2.4) return Math.abs(Math.abs(y) - 2) < 0.6 && Math.abs(x) < 3 ? 'black' : null;
          // the barrel leans forward as it rises
          const cx = -1.6 + (z - 2.4) * 0.5;
          const r = Math.hypot(x - cx, y);
          const fat = 2.3 + (z > 7 ? 0.5 : 0);
          if (r > fat) return null;
          if (z > 7.4) return r < 1.6 ? 'black' : 'hazard';
          return Math.floor(z * 0.9) % 2 ? 'paintr' : 'paintw';
        },
      },
      1.7,
    ),
  },
};
export default look;
