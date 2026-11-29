import type { LookModule } from '@demodogs/shared';
import { noise3 } from '../../../src/shapes';

/** A lumpy white ball of packed snow, blue in its hollows. */
const look: LookModule = {
  id: 'prop.snowball',
  look: {
    kind: 'prop',
    materials: { snowsh: ['#8fb4d8', '#b4d0ea', '#d8e8f6'] },
    part: {
      w: 9,
      h: 9,
      layers: 8,
      smooth: true,
      fn: (x, y, z) => {
        const n = noise3(x * 0.8, y * 0.8, z * 0.8);
        if (Math.hypot(x, y, z - 3.7) > 3.4 + n * 0.5) return null;
        return n < 0.3 ? 'snowsh' : 'snow';
      },
    },
  },
};
export default look;
