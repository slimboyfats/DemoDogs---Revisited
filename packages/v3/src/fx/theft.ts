import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';

/** What there is to be seen of somebody who has hold of what another carries. */

/** The stream between them: so many lights, how fast they go over, how far it arches up and winds
 * to both sides. */
const STREAM = { n: 28, fast: 1.7, up: 34, winds: 11 } as const;
/** What lies round the one that is robbed: as many lights in two rings, how big they are, how fast
 * they go round, and how much it beats. */
const NOOSE = { n: 32, size: 7, turns: 4.6, beats: 5 } as const;

/** Lights in the colour `m` of a thief go over to it from `from`, and lie about there `r` far off. */
export function theft(r: Renderer, from: Vec3, to: Vec3, wide: number, m: number, t: number): void {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const long = Math.hypot(dx, dy) || 1;
  const [sx, sy] = [-dy / long, dx / long];
  for (let i = 0; i < STREAM.n; i++) {
    const k = (i / STREAM.n + t * STREAM.fast) % 1;
    const arch = Math.sin(k * Math.PI);
    const side = Math.sin(k * 9 - t * 16 + (i % 2) * Math.PI) * STREAM.winds * arch;
    r.cubes.add(
      from[0] + dx * k + sx * side,
      from[1] + dy * k + sy * side,
      from[2] + dz * k + arch * STREAM.up,
      4 + arch * 5,
      i + t * 9,
      i + t * 7,
      i % 3 ? m : M.white,
      1,
      2,
    );
  }
  for (let i = 0; i < NOOSE.n; i++) {
    const ring = i % 2;
    const a = (i / NOOSE.n) * Math.PI * 2 + t * NOOSE.turns * (ring ? 1 : -1);
    const far = wide + 12 + NOOSE.beats * Math.sin(t * 11 + ring * 1.6);
    const z = from[2] - 12 + ring * 20 + 5 * Math.sin(a * 2 + t * 5);
    r.cubes.add(
      from[0] + Math.cos(a) * far,
      from[1] + Math.sin(a) * far,
      Math.max(3, z),
      i % 4 < 2 ? NOOSE.size : NOOSE.size * 0.6,
      a,
      t * 4 + i,
      m,
      1,
      2,
    );
  }
  r.halos.add(from[0], from[1], from[2], wide * 2.8 + 40, 0, 0, m, 0.34);
}
