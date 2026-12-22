import type { Vec3 } from '../engine/math';
import type { Pose } from './place';

/** The legs of a mech as it walks, `t` steps along: one swings forward while the other pushes. */
export function stride(t: number): Pose {
  const pose: Record<string, Vec3> = {};
  for (const [side, off] of [
    ['r', 0],
    ['l', 0.5],
  ] as const) {
    const a = (t + off) * Math.PI * 2;
    const swing = Math.sin(a) * 0.42;
    const lift = Math.max(0, Math.cos(a)) * 0.75;
    pose[`thigh-${side}`] = [0, -swing - lift * 0.5 - 0.1, 0];
    pose[`shin-${side}`] = [0, lift + 0.25, 0];
    pose[`foot-${side}`] = [0, swing - lift * 0.5 - 0.15, 0];
  }
  return pose;
}
