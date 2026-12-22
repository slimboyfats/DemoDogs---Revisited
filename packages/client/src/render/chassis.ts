import { DT } from '@demodogs/shared';
import type { Car } from '@demodogs/sim';
import { roll as dice } from './dice';

/**
 * A car's body on its springs (V3). The sim moves a car as one flat thing; what it weighs is seen
 * here: the body leans out of a bend and rocks back past level when it straightens, its nose dives
 * on the brakes and lifts under power, it squats on its tail while the boost burns, drops on its
 * springs when it lands and rocks when it is hit. All of it comes from how the car's own speed
 * changes from tick to tick, so a new car, weapon or trick that throws a car about needs nothing
 * here. Looks only: the wheels stay on the road where the sim has them.
 */
export interface Chassis {
  /** Right side up, nose up: height gained per art px, as `Lie` has it. */
  roll: number;
  lurch: number;
  /** How far the body is off its rest, art px (up is more). */
  bounce: number;
  /** How hard the boost burns, 0 to 1: up at once, out in a moment. */
  burn: number;
  /** How fast each of the three is going. */
  rollV: number;
  lurchV: number;
  bounceV: number;
  /** The car's own speed and height a tick ago. */
  vx: number;
  vy: number;
  vz: number;
  known: boolean;
}

export const newChassis = (): Chassis => ({
  roll: 0,
  lurch: 0,
  bounce: 0,
  burn: 0,
  rollV: 0,
  lurchV: 0,
  bounceV: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  known: false,
});

/** The springs: how quick they are (rad/s) and how much of a swing they take out. */
const QUICK = 13;
const DAMP = 0.34;
/** Lean per art px/s² of pull across the car, and along it. */
const ACROSS = 0.0008;
const ALONG = 0.0006;
/** The furthest a body leans to a side, dives and lifts by itself. */
export const LEAN_MOST = 0.3;
export const DIVE_MOST = 0.2;
/** What the boost lifts the nose by. */
const SQUAT = 0.09;
/** A change of speed in a tick beyond this (art px/s²) is a blow, and rocks it no harder. */
const BLOW = 2600;
/** How far down on its springs, and up off them, a body goes (art px). */
const DOWN = -0.55;
const UP = 1.6;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** One tick of the springs of car `c`. */
export function stepChassis(s: Chassis, c: Car): void {
  const gone = c.wrecked && !c.haunt;
  if (!s.known || gone) {
    // (a wreck lies as it fell; a car just put on the road has no blow in it)
    s.known = true;
    s.vx = c.vx;
    s.vy = c.vy;
    s.vz = c.vz;
    if (gone) s.burn = 0;
  }
  const cs = Math.cos(c.h);
  const sn = Math.sin(c.h);
  const ax = clamp((c.vx - s.vx) / DT, -BLOW, BLOW);
  const ay = clamp((c.vy - s.vy) / DT, -BLOW, BLOW);
  const fell = c.vz - s.vz;
  s.vx = c.vx;
  s.vy = c.vy;
  s.vz = c.vz;
  const air = c.z - c.deck > 0.6;
  // heavy cars lean less, a grown one is as limber as it was
  const along = air ? 0 : ax * cs + ay * sn;
  const across = air ? 0 : -ax * sn + ay * cs;
  const burning = c.boosting && !gone;
  s.burn += ((burning ? 1 : 0) - s.burn) * Math.min(1, (burning ? 16 : 9) * DT);
  if (s.burn < 0.01) s.burn = 0;
  // pulled to its right it leans over to its left: the right side comes up
  const wantRoll = clamp(across * ACROSS, -LEAN_MOST, LEAN_MOST);
  const wantLurch = clamp(along * ALONG, -DIVE_MOST, DIVE_MOST) + (air ? 0 : s.burn * SQUAT);
  s.rollV += ((wantRoll - s.roll) * QUICK * QUICK - 2 * DAMP * QUICK * s.rollV) * DT;
  s.lurchV += ((wantLurch - s.lurch) * QUICK * QUICK - 2 * DAMP * QUICK * s.lurchV) * DT;
  // coming down it sinks on its springs and comes up again; rough ground shakes it
  if (!air && fell > 60) s.bounceV -= Math.min(26, fell * 0.09);
  if (c.offroad && !air && Math.abs(c.vf) > 40) {
    const rough = Math.min(1, Math.abs(c.vf) / 260);
    s.rollV += (dice() - 0.5) * 1.1 * rough;
    s.lurchV += (dice() - 0.5) * 0.8 * rough;
  }
  const f = QUICK * 1.5;
  s.bounceV += (-s.bounce * f * f - 2 * 0.3 * f * s.bounceV) * DT;
  s.roll = clamp(s.roll + s.rollV * DT, -LEAN_MOST * 1.3, LEAN_MOST * 1.3);
  s.lurch = clamp(s.lurch + s.lurchV * DT, -DIVE_MOST * 1.4, DIVE_MOST * 1.6);
  s.bounce = clamp(s.bounce + s.bounceV * DT, DOWN, UP);
}
