import type { LookModule, Part } from '@demodogs/shared';
import { rigLook } from '../../../src/rigs';
import { grown } from '../../../src/shapes';

/** The blower it stands on: a black box with a yellow rim. */
const blower: Part = {
  w: 7,
  h: 7,
  layers: 3,
  smooth: true,
  fn: (x, y, z) => (Math.abs(x) < 3 && Math.abs(y) < 3 ? (z > 2 ? 'hazard' : 'black') : null),
};

/** The dancer: a wobbly tube, two arms thrown up, a face on the side it shows the road. */
const dancer: Part = {
  w: 5,
  h: 11,
  layers: 19,
  smooth: true,
  fn: (x, y, z) => {
    // the tube leans a little this way and that as it rises
    const cy = Math.sin(z * 0.45) * 0.7;
    const r = Math.hypot(x, y - cy);
    if (z < 17.6 && r < 1.5) {
      if (z > 13.2 && x > 0.7) {
        // eyes and a grin
        if (z > 15.4 && z < 16.4 && Math.abs(Math.abs(y - cy) - 0.6) < 0.32) return 'black';
        if (z > 13.8 && z < 14.6 && Math.abs(y - cy) < 0.9) return 'black';
      }
      return Math.floor(z / 3) % 2 ? 'tubey' : 'paintr';
    }
    // hair: a fringe of streamers on top
    if (z >= 17.6 && r < 1.5)
      return (Math.floor(x * 2 + 9) + Math.floor(y * 2 + 9)) % 2 ? 'tubey' : null;
    // arms: up and out from the shoulders
    if (z > 10.5 && z < 16.5) {
      const out = 1.5 + (z - 10.5) * 0.55;
      if (Math.abs(Math.abs(y - cy) - out) < 0.6 && Math.abs(x) < 0.6) return 'paintr';
    }
    return null;
  },
};

/**
 * A tube man: a red and yellow air dancer on its blower, that sways and leaps when a car passes.
 */
const look: LookModule = {
  id: 'prop.tube-man',
  look: rigLook(
    grown(blower, 1.5),
    [
      {
        part: grown(dancer, 1.8),
        at: [0, 0, 4.5],
        move: { kind: 'cheer', reach: 130, high: 5 },
      },
    ],
    { tubey: ['#e0a400', '#ffcf2a', '#fff0a0'] },
  ),
};
export default look;
