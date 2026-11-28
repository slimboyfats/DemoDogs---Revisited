import type { LookModule } from '@demodogs/shared';

/**
 * A hang-glider, facing +x: a swept wing in pink, yellow and blue stripes, and the pilot slung
 * under it in a dark bag, helmet to the front.
 */
const look: LookModule = {
  id: 'prop.hang-glider',
  look: {
    kind: 'prop',
    part: {
      w: 14,
      h: 24,
      layers: 5,
      smooth: true,
      fn: (x, y, z) => {
        const ay = Math.abs(y);
        if (z >= 3.4) {
          // the wing: a swept delta, nose at +x
          const lead = 5 - ay * 0.62;
          const trail = lead - 5.4 + ay * 0.2;
          if (ay > 11 || x > lead || x < trail || z > 4.4) return null;
          if (ay < 0.4 || x > lead - 0.7) return 'black';
          return ['wingp', 'hazard', 'turbowarm', 'paintw'][Math.floor(ay / 2.2) % 4]!;
        }
        // the pilot, lying along the keel
        if (z > 0.6 && z < 2.6 && ay < 0.9 && x > -3.4 && x < 2) return x > 1 ? 'paintr' : 'black';
        // the frame down to the bar
        if (Math.abs(x - 1.6) < 0.35 && Math.abs(ay - (3.4 - z) * 0.6) < 0.35) return 'chrome';
        return null;
      },
    },
    materials: { wingp: ['#d9558f', '#ff7fb6', '#ffc2de'] },
  },
};
export default look;
