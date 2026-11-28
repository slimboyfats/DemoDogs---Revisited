import type { LookModule } from '@demodogs/shared';

/** A flying saucer: a silver disc, thick in the middle, a green dome on it, lamps round its rim. */
const look: LookModule = {
  id: 'prop.flying-saucer',
  look: {
    kind: 'prop',
    part: {
      w: 20,
      h: 20,
      layers: 7,
      smooth: true,
      fn: (x, y, z) => {
        const r = Math.hypot(x, y);
        // the dome
        if (z >= 3.6)
          return Math.hypot(r, z - 3.2) < 3.4 ? (r < 1.2 && z > 5.6 ? 'paintw' : 'dome') : null;
        // the disc: widest at its waist
        const wide = 9.4 - Math.abs(z - 2) * 2.6;
        if (r > wide) return null;
        if (z > 1.4 && z < 2.6 && r > wide - 1.3) {
          const k = Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 12);
          return k % 3 === 0 ? 'paintr' : k % 3 === 1 ? 'hazard' : 'turbowarm';
        }
        return z < 1 ? 'saucer2' : 'saucer';
      },
    },
    materials: {
      saucer: ['#8f98a8', '#c4ccd8', '#f2f6fb'],
      saucer2: ['#565d6a', '#7a8290', '#a4acb8'],
      dome: ['#2a9a4c', '#4fd070', '#a8f4b8'],
    },
  },
};
export default look;
