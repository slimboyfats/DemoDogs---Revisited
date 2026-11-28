import type { LookModule, Part } from '@demodogs/shared';
import { rigLook } from '../../../src/rigs';

const HOIST = 14;

const pole: Part = {
  w: 2,
  h: 2,
  layers: 18,
  smooth: true,
  fn: (x, y, z) =>
    Math.hypot(x, y) < (z > 16.8 ? 0.7 : 0.42) ? (z > 16.8 ? 'paintr' : 'paintw') : null,
};

/** The sock: a cone of cloth out along +x, in orange and white hoops, narrower to its end. */
const sock: Part = {
  w: 21,
  h: 5,
  layers: 5,
  smooth: true,
  fn: (x, y, z) => {
    if (x < 0.3 || x > 10) return null;
    const r = 2.1 - x * 0.13;
    const d = Math.hypot(y, z - 2.3);
    if (d > r || d < r - 0.8) return null;
    return Math.floor(x / 2) % 2 ? 'paintw' : 'socko';
  },
};

/** A windsock on a white pole. */
const look: LookModule = {
  id: 'prop.windsock',
  look: rigLook(
    pole,
    [{ part: sock, at: [0, 0, HOIST - 2.3], move: { kind: 'wind', flutter: 0.12 } }],
    { socko: ['#c8560c', '#f07a1c', '#ffb060'] },
  ),
};
export default look;
