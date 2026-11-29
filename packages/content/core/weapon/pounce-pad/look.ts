import type { LookModule } from '@demodogs/shared';

/** A round red plate ringed in yellow and black, a paw print on it, on a coil of spring. */
const look: LookModule = {
  id: 'weapon.pounce-pad',
  look: {
    kind: 'prop',
    part: {
      w: 20,
      h: 20,
      layers: 4,
      smooth: true,
      fn: (x, y, z) => {
        const r = Math.hypot(x, y);
        if (r > 9.2) return null;
        // the spring under it: a dark ring you see from the side
        if (z < 2.4) return r > 6 && r < 8.4 ? (Math.floor(z * 1.5) % 2 ? 'chrome' : 'mine') : null;
        if (r > 7.2) return Math.floor(Math.atan2(y, x) * 2.6 + 20) % 2 ? 'hazard' : 'black';
        // the paw: a pad and four toes
        if (Math.hypot(x + 1.4, y) < 2.5) return 'paintw';
        for (const [tx, ty] of [
          [1.6, -3.6],
          [3.4, -1.3],
          [3.4, 1.3],
          [1.6, 3.6],
        ] as const)
          if (Math.hypot(x - tx, y - ty) < 1.15) return 'paintw';
        return 'paintr';
      },
    },
  },
};
export default look;
