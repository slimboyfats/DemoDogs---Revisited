import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import type { Course } from './course';
import { CANYON_DAY, canyonCourse, canyonGround, layCanyon } from './canyon';
import { forestCourse, forestGround, layForest } from './forest';
import type { Ground } from './ground';
import type { Laid, Lie } from './yard';

/**
 * The worlds there are to race in. Each is a track and all that lies and stands about it, worked
 * out from nothing but its own numbers, so that the page and the builders have the same one.
 */
export interface World {
  /** What it is called, and one line on what it is like. */
  readonly title: string;
  readonly says: string;
  /** Which way the road goes. */
  readonly course: () => Course;
  /** What the ground is made of at every place. */
  readonly ground: (course: Course) => Ground;
  /** What stands where, and by what their names begin, all but what every track has. */
  readonly lay: (course: Course, land: Lie) => Laid;
  readonly things: readonly string[];
  /** The light of its day, and how high the tallest thing stands that throws a shadow in it. */
  readonly day: Light;
  readonly high: number;
  /** What tyres run on there: the road, what they leave on it, the earth beside it, and that when it
   * is trodden. */
  readonly tyres: readonly [number, number, number, number];
}

export const WORLDS = {
  forest: {
    title: 'FOREST',
    says: 'Broad bends through a sunny wood.',
    course: forestCourse,
    ground: forestGround,
    lay: layForest,
    things: ['tree', 'pine', 'bush', 'rock', 'ruin', 'fence'],
    day: NOON,
    high: 110,
    tyres: [M.asphalt, M.rubber, M.sand, M.dirt],
  },
  canyon: {
    title: 'CANYON',
    says: 'Walls of rock, and arches that come down.',
    course: canyonCourse,
    ground: canyonGround,
    lay: layCanyon,
    things: [
      'cliff',
      'mesa',
      'spire',
      'arch',
      'boulder',
      'cactus',
      'derrick',
      'fuel',
      'tnt',
      'water-tower',
    ],
    day: CANYON_DAY,
    high: 134,
    tyres: [M.pitch, M.pitchWorn, M.desert, M.desertDark],
  },
} as const satisfies Record<string, World>;

export type WorldName = keyof typeof WORLDS;
export const WORLD_NAMES = Object.keys(WORLDS) as WorldName[];
export const worldOf = (name: WorldName): World => WORLDS[name];
