import { TUNE_STEP } from '@demodogs/shared';

/** A car's numbers as the stand's gauges take them. */
export interface StandStats {
  speed: number;
  accel: number;
  grip: number;
  armor: number;
  mass: number;
}
/** Levels bought for a car (the career's tune, a tournament's kit). */
export interface StandTune {
  engine: number;
  tyres: number;
  armor: number;
}

/**
 * What the car on the stand is and what it says: the one stand (home's) is lent to every menu that
 * is about a car, and each says which car to show, what upgrades it carries, whether the arrows
 * change it and what more to say under its numbers.
 */
export interface StandView {
  car: string;
  tune?: StandTune;
  /** The arrows turn to another car (none in a pit: the car is the tournament's). */
  turn: boolean;
  /** Lines under the numbers (bodywork, upgrades bought); none on home. */
  more?: Node[];
}

const fill = (v: number, lo: number, hi: number): number =>
  Math.round(Math.min(1, Math.max(0.1, (v - lo) / (hi - lo))) * 100);

/**
 * How far each gauge is lit, in percent: the car's own numbers with its upgrades on them, as the
 * sim puts them on (sim/physics.ts, `TUNE_STEP`), so an upgrade bought shows on the stand.
 */
export function gauges(
  s: StandStats,
  t: StandTune = { engine: 0, tyres: 0, armor: 0 },
): { speed: number; accel: number; grip: number; armor: number } {
  return {
    speed: fill(s.speed * (1 + TUNE_STEP.speed * t.engine), 0.85, 1.1),
    accel: fill(s.accel * (1 + TUNE_STEP.accel * t.engine), 0.75, 1.2),
    grip: fill(s.grip * (1 + TUNE_STEP.grip * t.tyres), 0.85, 1.18),
    armor: fill(s.armor * (1 + TUNE_STEP.armor * t.armor) * s.mass, 0.6, 1.8),
  };
}
