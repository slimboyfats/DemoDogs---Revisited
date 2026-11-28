import type { LookModule, Part } from '@demodogs/shared';
import { rigLook } from '../../../src/rigs';
import { grown } from '../../../src/shapes';

/** A striped box to stand on, and the marshal on it: orange overalls, a white helmet. */
const post: Part = {
  w: 6,
  h: 6,
  layers: 12,
  smooth: true,
  fn: (x, y, z) => {
    if (z < 3.4)
      return Math.abs(x) < 2.6 && Math.abs(y) < 2.6
        ? Math.floor((x + y + 9) / 1.4) % 2
          ? 'black'
          : 'hazard'
        : null;
    if (z < 5.4) return Math.abs(Math.abs(y) - 0.5) < 0.45 && Math.abs(x) < 0.5 ? 'marsh' : null;
    if (z < 8.6) {
      if (Math.abs(y) < 1.1 && Math.abs(x) < 0.75) return z > 6.6 && z < 7.2 ? 'paintw' : 'marsh';
      // the arm that holds the flag, straight out to the front
      return x > 0 && x < 2 && Math.abs(y - 1.2) < 0.4 && z > 7.4 && z < 8.3 ? 'marsh' : null;
    }
    return Math.hypot(x, y, z - 9.5) < 1.05 ? (z > 9.6 ? 'paintw' : 'skinm') : null;
  },
};

/** The flag: a stick, and a yellow cloth out along +x from the top half of it. */
const flag: Part = {
  w: 12,
  h: 2,
  layers: 7,
  smooth: true,
  fn: (x, y, z) => {
    if (Math.hypot(x, y) < 0.4) return 'wood2';
    if (z < 2.6 || x < 0.3 || x > 5.4 || Math.abs(y - Math.sin(x * 1.2) * 0.4) > 0.4) return null;
    return 'hazard';
  },
};

/** A flag marshal on a stand, whose yellow flag sweeps to and fro. */
const look: LookModule = {
  id: 'prop.marshal',
  look: rigLook(
    grown(post, 1.7),
    [
      {
        part: grown(flag, 1.7),
        at: [3.4, 2, 12.4],
        move: { kind: 'sweep', arc: 1.1, rate: 5 },
      },
    ],
    {
      marsh: ['#c8560c', '#f07a1c', '#ffb060'],
      skinm: ['#b8794e', '#e0a878', '#f6cfa6'],
    },
  ),
};
export default look;
