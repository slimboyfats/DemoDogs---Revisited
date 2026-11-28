import type { LookModule } from '@demodogs/shared';

/**
 * A helicopter, facing +x: a yellow pod with a glass nose, a tail boom with a small rotor, two
 * skids, and the main rotor as a blurred disc over it all.
 */
const look: LookModule = {
  id: 'prop.helicopter',
  look: {
    kind: 'prop',
    part: {
      w: 26,
      h: 20,
      layers: 9,
      smooth: true,
      fn: (x0, y, z) => {
        const x = x0 - 3;
        const ay = Math.abs(y);
        // the rotor: a thin disc, and its hub
        if (z > 7)
          return Math.hypot(x, y) < (z > 7.8 ? 9.6 : 0.8) && z < 8.6
            ? z > 7.8
              ? 'glasshi'
              : 'black'
            : null;
        // skids
        if (z < 1 && Math.abs(ay - 2.4) < 0.4 && x > -3.4 && x < 4) return 'black';
        if (z < 2 && Math.abs(ay - 2.4) < 0.4 && Math.abs(Math.abs(x - 0.3) - 2) < 0.35)
          return 'black';
        // the pod
        const d = (x / 4.6) ** 2 + (y / 3) ** 2 + ((z - 4.2) / 2.8) ** 2;
        if (d < 1) return x > 2 && z > 3.6 ? 'glass' : z < 3.2 ? 'heli2' : 'heli';
        // the boom, its fin and the tail rotor
        if (x <= -3.6 && x > -13 && ay < 0.7 && Math.abs(z - 5) < 0.7) return 'heli';
        if (x <= -11.4 && x > -13.4 && ay < 0.4 && z > 3.6 && z < 7.4) return 'paintr';
        if (Math.hypot(x + 12.4, z - 5.2) < 1.9 && y > 0.6 && y < 1.2) return 'glasshi';
        return null;
      },
    },
    materials: {
      heli: ['#e0a400', '#ffcf2a', '#fff0a0'],
      heli2: ['#17181c', '#2a2c34', '#4a4d58'],
    },
  },
};
export default look;
