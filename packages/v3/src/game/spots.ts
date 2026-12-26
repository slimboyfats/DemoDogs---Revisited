import type { Camera } from '../engine/renderer';

/** Where on the picture a place of the world is: how far across it and how far down, 0 to 1. */
export type Spot = (x: number, y: number, z: number) => [u: number, v: number];

/** The same for as many places as one likes, in the picture of that camera. */
export function spotsOf({ at, away, lens, tilt, heading = 0 }: Camera, aspect: number): Spot {
  const [ax, ay, az] = at;
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const [u, v] = [Math.cos(heading), Math.sin(heading)];
  const wide = Math.tan(lens / 2);
  return (x, y, z) => {
    const [ex, ey, dz] = [x - ax, y - ay, z - az];
    const [dx, dy] = [ex * u - ey * v, ex * v + ey * u];
    const deep = away + dy * c - dz * s;
    // what is behind the eye is off to that side
    const k = 0.5 / (Math.max(deep, 20) * wide);
    const side = deep < 20 ? Math.sign(dx || 1) * 3 : 0;
    return [0.5 + side + (dx * k) / aspect, 0.5 - (dy * s + dz * c) * k];
  };
}
