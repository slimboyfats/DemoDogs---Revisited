import type { LookModule } from '@demodogs/shared';
import { grown } from '../../../src/shapes';

/** A ridge tent along x: two sloping sides in broad red and white stripes, a dark doorway. */
const look: LookModule = {
  id: 'prop.tent',
  look: {
    kind: 'prop',
    part: grown(
      {
        w: 13,
        h: 11,
        layers: 8,
        smooth: true,
        fn: (x, y, z) => {
          if (Math.abs(x) > 6) return null;
          const wide = (7.4 - z) * 0.68;
          if (wide <= 0 || Math.abs(y) > wide) return null;
          // the doorway, in the end that faces +x
          if (x > 5 && Math.abs(y) < (5 - z) * 0.4) return 'black';
          // only the skin is cloth; inside it is dark
          if (Math.abs(y) < wide - 0.9 && Math.abs(x) < 5.2 && z < 6.4) return 'black';
          return Math.floor((x + 6.5) / 2.2) % 2 ? 'paintr' : 'paintw';
        },
      },
      1.4,
    ),
  },
};
export default look;
