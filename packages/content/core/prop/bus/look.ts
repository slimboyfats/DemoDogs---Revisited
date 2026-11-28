import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/**
 * A country bus, facing +x: a long blue body with a white roof, a band of windows all round,
 * four wheels and a grille at its nose.
 */
const look: LookModule = {
  id: 'prop.bus',
  look: {
    kind: 'prop',
    part: grown(
      {
        w: 22,
        h: 10,
        layers: 9,
        smooth: true,
        fn: (x, y, z) => {
          const ay = Math.abs(y);
          for (const wx of [-6, 6]) {
            const r = Math.hypot(x - wx, z - 1.7);
            if (ay > 2.9 && ay < 4.3 && r < 1.7) return r < 0.7 ? 'hub' : 'tire';
          }
          if (Math.abs(x) > 10 || ay > 3.8 || z < 1.1) return null;
          if (z < 3.8) return x > 9.2 ? (ay < 2.4 && z > 1.8 ? 'grille' : 'busb') : 'busb';
          if (z < 6.6) {
            // the windows: glass between posts on every outer face, a stripe under them
            const outer = ay > 3 || Math.abs(x) > 9.2;
            if (!outer) return 'busb2';
            if (z < 4.3) return 'paintw';
            return Math.abs(x) < 9 && Math.floor((x + 10) / 2.5) % 2 === 0 && ay > 3
              ? 'busb'
              : 'glass';
          }
          if (z >= 7.6) return null;
          // the roof: blue, a white band round its edge and two hatches
          if (ay > 2.9 || Math.abs(x) > 9) return 'paintw';
          return Math.abs(Math.abs(x) - 4) < 1.2 && ay < 1.4 ? 'busb2' : 'busb';
        },
      },
      1.7,
    ),
    materials: {
      busb: ['#1c5fb0', '#2a7fe0', '#7cb8ff'],
      busb2: ['#17498a', '#2166b8', '#5c9ae0'],
    },
  },
};
export default look;
