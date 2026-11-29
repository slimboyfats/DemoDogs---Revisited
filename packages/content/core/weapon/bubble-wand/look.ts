import type { LookModule } from '@demodogs/shared';

/** A bubble afloat: a shell of glass with a white glint, see-through in the middle. */
const look: LookModule = {
  id: 'weapon.bubble-wand',
  look: {
    kind: 'prop',
    materials: {
      soap: ['#7fd2f0', '#b8ecff', '#f2fbff'],
      soap2: ['#d890f0', '#f0bcff', '#fff0ff'],
    },
    part: {
      w: 22,
      h: 22,
      layers: 22,
      smooth: true,
      fn: (x, y, z) => {
        const r = Math.hypot(x, y, z - 11);
        if (r > 10.8 || r < 9.9) return null;
        if (Math.hypot(x + 4, y + 4, z - 17) < 2.6) return 'paintw';
        return Math.sin(x * 0.4 + z * 0.3) > 0.4 ? 'soap2' : 'soap';
      },
    },
  },
};
export default look;
