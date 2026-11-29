import type { LookModule } from '@demodogs/shared';

/** A fat red boxing glove, thumb and all, with a white cuff. Its knuckles lead along +x. */
const look: LookModule = {
  id: 'weapon.big-paw',
  look: {
    kind: 'prop',
    part: {
      w: 16,
      h: 12,
      layers: 11,
      smooth: true,
      fn: (x, y, z) => {
        const zc = z - 5;
        // the cuff
        if (x < -3.4)
          return x > -7.2 && Math.hypot(y, zc) < 3.3 ? (x < -6.4 ? 'paintr2' : 'paintw') : null;
        // the fist: a fat rounded block, and the thumb along one side
        const fist = Math.hypot((x - 1.5) / 5.4, y / 4.6, zc / 4.6) < 1;
        const thumb = Math.hypot((x - 0.5) / 3.4, (y - 4.6) / 1.7, (zc + 0.5) / 2.2) < 1;
        if (!fist && !thumb) return null;
        if (zc > 2.2 && x > 0 && Math.hypot(x - 2.5, y + 1) < 2.2) return 'paintw';
        return zc < -2.5 || (thumb && !fist) ? 'paintr2' : 'paintr';
      },
    },
  },
};
export default look;
