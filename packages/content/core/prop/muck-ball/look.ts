import type { LookModule } from '@demodogs/shared';
import { noise3 } from '../../../src/shapes';

/** A lumpy brown ball with straw in it. */
const look: LookModule = {
  id: 'prop.muck-ball',
  look: {
    kind: 'prop',
    part: {
      w: 9,
      h: 9,
      layers: 8,
      smooth: true,
      fn: (x, y, z) => {
        const n = noise3(x * 0.8, y * 0.8, z * 0.8);
        if (Math.hypot(x, y, z - 3.7) > 3.3 + n * 0.8) return null;
        return n > 0.72 ? 'straw' : n > 0.45 ? 'bark2' : 'bark';
      },
    },
  },
};
export default look;
