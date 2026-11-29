import type { LookModule } from '@demodogs/shared';

/** A steel disc lying flat, ringed with hooked teeth, a red boss in the middle. */
const look: LookModule = {
  id: 'weapon.buzz-cut',
  look: {
    kind: 'prop',
    part: {
      w: 14,
      h: 14,
      layers: 3,
      fn: (x, y, z) => {
        const r = Math.hypot(x, y);
        if (r < 1.8) return 'paintr';
        if (z > 1.5) return null;
        const a = Math.atan2(y, x);
        // eight teeth, each a ramp that drops off sheer
        const tooth = ((((a / (Math.PI * 2)) * 8) % 1) + 1) % 1;
        if (r > 4.6 + tooth * 2) return null;
        return r > 4.2 ? 'chrome' : Math.floor(a * 2.5 + 20) % 2 ? 'hub' : 'band';
      },
    },
  },
};
export default look;
