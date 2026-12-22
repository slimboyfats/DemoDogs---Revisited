import type { LookModule } from '@demodogs/shared';
import { noise3 } from '../../../src/shapes';

/** A pine, plain and bold: a short trunk and four skirts of boughs stacked to a point. */
const look: LookModule = {
  id: 'prop.pine',
  look: {
    kind: 'prop',
    part: {
      w: 16,
      h: 16,
      layers: 22,
      smooth: true,
      fn: (x, y, z) => {
        const r = Math.hypot(x, y);
        if (z < 4 && r < 1.4) return x + y > 0.5 ? 'bark2' : 'bark';
        if (z < 3 || z > 21.6) return null;
        // four skirts, each a cone wide at its hem, each smaller than the one below
        const tier = Math.min(3, Math.floor((z - 3) / 4.4));
        const f = (z - 3 - tier * 4.4) / (tier === 3 ? 5.4 : 4.4);
        const reach = (6.6 - tier * 1.35) * (1 - f * 0.72);
        // boughs: the hem of each skirt is cut into points, with needles sticking out of it
        const a = Math.atan2(y, x);
        const bough = Math.abs(Math.sin(a * 3.5 + tier * 1.3));
        const needle = noise3(x * 1.8, y * 1.8, z * 1.8);
        if (r > reach - (1 - bough) ** 1.6 * 1.9 * (1 - f * 0.6) - Math.max(0, needle - 0.55) * 2.2)
          return null;
        // lit on the side to the light and at the top of each skirt, dark under the hem
        const t = f - (x + y) * 0.06 + (needle - 0.5) * 0.5;
        return t > 0.55 ? 'pine3' : t > 0.12 ? 'pine2' : 'pine';
      },
    },
  },
};
export default look;
