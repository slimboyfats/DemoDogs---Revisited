import type { LookModule, Part } from '@demodogs/shared';

/**
 * A great circus cannon lying along the road: a barrel in red and white hoops, big enough to
 * drive through, open at both ends, a gold ring with running lights at its mouth and a gold star
 * on top. It points along +x. `pose` runs the lights round its mouth.
 */
const barrel = (pose: number): Part => ({
  w: 40,
  h: 30,
  layers: 23,
  smooth: true,
  fn: (x, y, z) => {
    if (Math.abs(x) > 18.5) return null;
    // an arch over the car: straight sides, a round top; the road is its floor
    const r = z < 9 ? Math.abs(y) : Math.hypot(y, z - 9);
    const mouth = x > 15;
    const breech = x < -15.5;
    const out = mouth || breech ? 13.6 : 12.4;
    if (r > out || r < 10.4) return null;
    if (mouth) {
      const a = Math.floor((Math.atan2(z - 4, y) / Math.PI) * 8 + 20 + pose);
      return a % 3 === 0 ? 'padhot' : 'hazard';
    }
    if (breech) return 'mine';
    // the star on top
    if (z > 15 && Math.abs(x) + Math.abs(y) < 5.2 && Math.min(Math.abs(x), Math.abs(y)) < 1.7)
      return 'hazard';
    return Math.floor((x + 40) / 5.2) % 2 ? 'paintr' : 'paintw';
  },
});

const look: LookModule = {
  id: 'prop.big-shot',
  look: { kind: 'prop', part: barrel(0), alts: [barrel(1), barrel(2)] },
};
export default look;
