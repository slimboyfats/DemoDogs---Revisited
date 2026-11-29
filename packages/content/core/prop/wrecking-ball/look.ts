import type { LookModule } from '@demodogs/shared';

/** A great black iron ball, a glint on its shoulder and a steel ring on top for its chain. */
const look: LookModule = {
  id: 'prop.wrecking-ball',
  look: {
    kind: 'prop',
    part: {
      w: 16,
      h: 16,
      layers: 17,
      smooth: true,
      fn: (x, y, z) => {
        // the ring on top
        if (z > 13.6)
          return Math.abs(Math.hypot(x, z - 15) - 1.6) < 0.6 && Math.abs(y) < 0.7 ? 'chrome' : null;
        const r = Math.hypot(x, y, z - 7);
        if (r > 7) return null;
        if (Math.hypot(x + 2.4, y + 2.4, z - 10.4) < 2.2) return 'hub';
        return r > 6.2 ? 'mine' : 'black';
      },
    },
  },
};
export default look;
