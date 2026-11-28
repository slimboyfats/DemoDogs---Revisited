import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/**
 * An ice-cream van, facing +x: a white box with a pink skirt and a serving hatch in its side,
 * and on the roof a wafer cone with a pink scoop in it.
 */
const look: LookModule = {
  id: 'prop.ice-cream-van',
  look: {
    kind: 'prop',
    part: grown(
      {
        w: 16,
        h: 9,
        layers: 14,
        smooth: true,
        fn: (x, y, z) => {
          const ay = Math.abs(y);
          for (const wx of [-4, 4.4]) {
            const r = Math.hypot(x - wx, z - 1.5);
            if (ay > 2.6 && ay < 3.9 && r < 1.5) return r < 0.6 ? 'hub' : 'tire';
          }
          // the cone on the roof, point down, and the scoop in it
          if (z >= 7.6) {
            const r = Math.hypot(x + 1.5, y);
            if (z < 10.6) return r < 0.5 + (z - 7.6) * 0.5 ? 'wafer' : null;
            return Math.hypot(x + 1.5, y, z - 11.2) < 2.1 ? (z > 12.4 ? 'paintr' : 'scoop') : null;
          }
          if (x < -7 || x > 7 || ay > 3.4 || z < 1) return null;
          // the bonnet is lower than the box behind it
          if (x > 4.4) return z < 4.6 ? (x > 6.4 && z > 1.8 ? 'grille' : 'scoop') : null;
          if (z < 3) return 'scoop';
          if (x > 2.6 && z > 4.4 && z < 6.6) return ay > 2.6 || x > 3.8 ? 'glass' : 'paintw';
          // the hatch, on the side the customers stand
          if (y > 2.8 && x > -5 && x < 1 && z > 3.8 && z < 6.4) return 'black';
          return z > 6.8 ? 'scoop' : 'paintw';
        },
      },
      1.5,
    ),
    materials: {
      scoop: ['#d9558f', '#ff7fb6', '#ffc2de'],
      wafer: ['#a8742c', '#d9a44a', '#f4cf84'],
    },
  },
};
export default look;
