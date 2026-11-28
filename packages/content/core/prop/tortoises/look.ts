import type { LookModule, Part } from '@demodogs/shared';

/** A tortoise, facing +x: a domed shell in plates, a head out in front, four stubby legs. */
const tortoise = (pose: 0 | 1): Part => ({
  w: 9,
  h: 7,
  layers: 4,
  smooth: true,
  fn: (x, y, z) => {
    // legs: diagonal pairs step together
    if (z < 1.2)
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          const fwd = sx * sy > 0 === !!pose ? 0.6 : -0.3;
          if (Math.hypot(x - sx * 2 - fwd, y - sy * 2.2) < 0.75) return 'tort2';
        }
    // head, with an eye each side
    if (Math.hypot(x - 3.6, y, z - 1.5) < 0.95)
      return x > 3.8 && Math.abs(Math.abs(y) - 0.5) < 0.3 && z > 1.5 ? 'black' : 'tort2';
    // the shell: a dome, darker lines between its plates
    const d = (x / 3.2) ** 2 + (y / 2.7) ** 2 + ((z - 0.8) / 2.9) ** 2;
    if (z >= 0.8 && d < 1)
      return Math.abs(((x + 9) % 2) - 1) < 0.25 || Math.abs(((y + 9) % 2) - 1) < 0.2
        ? 'tort3'
        : 'tort';
    return null;
  },
});

const look: LookModule = {
  id: 'prop.tortoises',
  look: {
    kind: 'prop',
    part: tortoise(0),
    alts: [tortoise(1)],
    materials: {
      tort: ['#6a8a2c', '#8fb43c', '#c2de70'],
      tort2: ['#8a7a4a', '#b4a468', '#d8cc94'],
      tort3: ['#3f5a1c', '#587a28', '#7a9c3c'],
    },
  },
};
export default look;
