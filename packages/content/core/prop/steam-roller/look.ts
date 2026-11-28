import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/**
 * A steam roller, facing +x: one wide steel drum in front, two big wheels behind, a green
 * boiler with a black funnel between, and a roof on posts over the driver.
 */
const look: LookModule = {
  id: 'prop.steam-roller',
  look: {
    kind: 'prop',
    part: grown(
      {
        w: 16,
        h: 10,
        layers: 12,
        smooth: true,
        fn: (x, y, z) => {
          const ay = Math.abs(y);
          // the drum, as wide as the machine
          const rd = Math.hypot(x - 5, z - 2.4);
          if (ay < 3.8 && rd < 2.4)
            return rd < 0.7 ? 'black' : Math.floor(y + 9) % 3 ? 'chrome' : 'plate';
          // the back wheels
          const rb = Math.hypot(x + 3.4, z - 3.2);
          if (ay > 3 && ay < 4.6 && rb < 3.2) return rb < 1.1 ? 'hazard' : 'tire';
          // the boiler, a barrel along the machine, and the funnel on it
          if (x > -3 && x < 6 && Math.hypot(y, z - 5.6) < 2.2) return x > 5.2 ? 'black' : 'roller';
          if (Math.hypot(x - 4.4, y) < 0.8 && z >= 7.4 && z < 11.2) return 'black';
          // the footplate and its roof
          if (x > -6.6 && x <= -3 && ay < 2.8 && z > 2.6 && z < 5) return 'roller2';
          if (x > -7 && x < -0.6 && ay < 3.4) {
            if (z > 10 && z < 11.2) return 'paintr';
            if (z >= 5 && z <= 10 && Math.abs(Math.abs(x + 3.8) - 2.9) < 0.4 && ay > 2.7)
              return 'black';
          }
          return null;
        },
      },
      1.5,
    ),
    materials: {
      roller: ['#1f7a34', '#2ea044', '#6fd07c'],
      roller2: ['#165a26', '#217a34', '#4aa860'],
    },
  },
};
export default look;
