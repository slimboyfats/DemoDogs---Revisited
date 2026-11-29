import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';
import { PEAK } from '../../../src/themes';

/**
 * A squat bucket of black stone, banded in hot orange, tipped up steeply on an iron sled and
 * brim full of glowing lava. It points along +x.
 */
const look: LookModule = {
  id: 'prop.lava-lobber',
  look: {
    kind: 'prop',
    materials: PEAK,
    part: grown(
      {
        w: 14,
        h: 10,
        layers: 9,
        smooth: true,
        fn: (x, y, z) => {
          if (z < 1.6) {
            if (Math.abs(Math.abs(y) - 3.2) < 0.8 && Math.abs(x) < 6) return 'engine';
            return Math.abs(x + 2) < 1 && Math.abs(y) < 3.2 ? 'mine' : null;
          }
          const cx = -2.4 + (z - 1.6) * 0.62;
          const r = Math.hypot(x - cx, y);
          const fat = 2.6 + (z - 1.6) * 0.16;
          if (r > fat) return null;
          if (z > 7.6) return r < fat - 0.9 ? 'lava' : 'basalt3';
          return Math.abs(z - 4.4) < 0.5 ? 'lava2' : (x - cx) * 0.6 - y > 1 ? 'basalt2' : 'basalt';
        },
      },
      1.7,
    ),
  },
};
export default look;
