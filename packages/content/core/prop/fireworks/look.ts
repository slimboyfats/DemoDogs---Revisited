import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/** A wooden crate with six red and blue mortar tubes standing in it, yellow caps on them. */
const look: LookModule = {
  id: 'prop.fireworks',
  look: {
    kind: 'prop',
    part: grown(
      {
        w: 9,
        h: 9,
        layers: 8,
        smooth: true,
        fn: (x, y, z) => {
          if (Math.abs(x) > 4 || Math.abs(y) > 4) return null;
          if (z < 2.6)
            return Math.abs(x) > 3.2 || Math.abs(y) > 3.2 || z < 1
              ? z > 1.8
                ? 'wood2'
                : 'wood'
              : 'black';
          for (const tx of [-2, 0, 2])
            for (const ty of [-1.3, 1.3]) {
              const r = Math.hypot(x - tx, y - ty);
              if (r < 0.95) {
                if (z > 6.6) return r < 0.5 ? 'black' : 'hazard';
                return tx + ty > 0 === (tx !== 0) ? 'paintr' : 'tubeb';
              }
            }
          return null;
        },
      },
      1.6,
    ),
    materials: { tubeb: ['#1c5fb0', '#2a7fe0', '#7cb8ff'] },
  },
};
export default look;
