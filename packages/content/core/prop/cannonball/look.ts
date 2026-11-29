import type { LookModule } from '@demodogs/shared';

/** A black iron ball with a glint on its shoulder. */
const look: LookModule = {
  id: 'prop.cannonball',
  look: {
    kind: 'prop',
    part: {
      w: 8,
      h: 8,
      layers: 8,
      smooth: true,
      fn: (x, y, z) => {
        const r = Math.hypot(x, y, z - 3.6);
        if (r > 3.7) return null;
        return Math.hypot(x + 1.2, y + 1.2, z - 5.6) < 1.5 ? 'hub' : r > 3 ? 'mine' : 'black';
      },
    },
  },
};
export default look;
