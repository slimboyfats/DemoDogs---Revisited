import type { LookModule } from '@demodogs/shared';
import { noise3 } from '../../../src/shapes';
import { PEAK } from '../../../src/themes';

/** A gob of lava with a cracked black crust, glowing orange through the cracks. */
const look: LookModule = {
  id: 'prop.lava-bomb',
  look: {
    kind: 'prop',
    materials: PEAK,
    part: {
      w: 9,
      h: 9,
      layers: 8,
      smooth: true,
      fn: (x, y, z) => {
        const n = noise3(x * 0.9, y * 0.9, z * 0.9);
        if (Math.hypot(x, y, z - 3.7) > 3.5 + n * 0.6) return null;
        return n > 0.55 ? 'lava' : n > 0.4 ? 'lava2' : 'basalt';
      },
    },
  },
};
export default look;
