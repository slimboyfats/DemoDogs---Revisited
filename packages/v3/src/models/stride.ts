import type { Vec3 } from '../engine/math';
import type { Pose } from './place';

/** How long the general's legs are: from the hip to the knee, from there to the ankle, and on to the
 * ground. */
export const LEGS = { thigh: 32, shin: 38, foot: 16 } as const;

/** How far each joint turns when the knees are bent as far as they go: the feet stay flat, and
 * right under the hips. */
const BENT = { thigh: 0.95, shin: 1.75, foot: 0.8 } as const;

/** By how much he comes down when he bends his knees. */
export const sinks = (bend: number): number =>
  LEGS.thigh * (1 - Math.cos(BENT.thigh * bend)) +
  LEGS.shin * (1 - Math.cos((BENT.shin - BENT.thigh) * bend));

/** The legs of a mech as it walks, `t` steps along: one swings forward while the other pushes; the
 * knees may be bent besides, 0 to 1. */
export function stride(t: number, bend = 0): Pose {
  const pose: Record<string, Vec3> = {};
  for (const [side, off] of [
    ['r', 0],
    ['l', 0.5],
  ] as const) {
    const a = (t + off) * Math.PI * 2;
    const swing = Math.sin(a) * 0.42;
    const lift = Math.max(0, Math.cos(a)) * 0.75;
    pose[`thigh-${side}`] = [0, -swing - lift * 0.5 - 0.1 - bend * BENT.thigh, 0];
    pose[`shin-${side}`] = [0, lift + 0.25 + bend * BENT.shin, 0];
    pose[`foot-${side}`] = [0, swing - lift * 0.5 - 0.15 - bend * BENT.foot, 0];
  }
  return pose;
}
