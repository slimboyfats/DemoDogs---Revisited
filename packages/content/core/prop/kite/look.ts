import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/** A kite, lying flat on the wind: a diamond in four quarters, and a tail of bows behind it. */
const look: LookModule = {
  id: 'prop.kite',
  look: {
    kind: 'prop',
    part: grown(
      {
        w: 22,
        h: 10,
        layers: 2,
        smooth: true,
        fn: (x0, y, z) => {
          const x = x0 - 5;
          if (z > 1.4) return null;
          // the diamond: long to the back, short to the front
          const edge = x > 0 ? 1 - x / 4.5 : 1 + x / 7;
          if (edge > 0 && Math.abs(y) < edge * 4.4) {
            if (Math.abs(y) < 0.35 || Math.abs(x) < 0.35) return 'black';
            return x > 0 === y > 0 ? 'paintr' : 'hazard';
          }
          // the tail: a line with bows on it
          if (x < -7 && x > -16) {
            const ty = Math.sin(x * 0.9) * 1.1;
            if (Math.abs(y - ty) < 0.3) return 'black';
            if (Math.abs(((x + 20) % 3) - 1.5) < 0.6 && Math.abs(y - ty) < 1.3)
              return Math.floor((x + 20) / 3) % 2 ? 'paintr' : 'turbowarm';
          }
          return null;
        },
      },
      1.7,
    ),
  },
};
export default look;
