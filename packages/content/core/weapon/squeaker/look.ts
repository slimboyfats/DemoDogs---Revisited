import type { LookModule } from '@demodogs/shared';

/**
 * A giant squeaky toy hammer lying head down: a fat red barrel of a head with yellow caps at
 * each end and a white grip of a handle, along +x from the head.
 */
const look: LookModule = {
  id: 'weapon.squeaker',
  look: {
    kind: 'prop',
    part: {
      w: 40,
      h: 22,
      layers: 14,
      smooth: true,
      fn: (x, y, z) => {
        // the head: a drum across the handle, 20 long, 12 round
        const hx = x + 12;
        const r = Math.hypot(hx, z - 6.5);
        if (r < 6.2 && Math.abs(y) < 10) return Math.abs(y) > 8 ? 'hazard' : 'paintr';
        // the handle out along +x, striped at its grip
        if (x > -6 && x < 19 && Math.hypot(y, z - 6.5) < 1.9)
          return x > 10 && Math.floor(x / 1.6) % 2 ? 'paintr' : 'paintw';
        return null;
      },
    },
  },
};
export default look;
