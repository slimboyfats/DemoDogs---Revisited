import type { Course } from './course';
import { LEVEL, Patch, type Ground } from './ground';
import { worldOf, type WorldName } from './worlds';
import type { Laid, Lie } from './yard';

/**
 * A world laid out: which way its road goes, what its ground is made of, and what stands where. All
 * of that comes out of the world's own numbers in a moment and needs no picture, so whoever has it
 * knows at once what is to be built.
 */
export class Layout {
  readonly course: Course;
  readonly ground: Ground;
  readonly laid: Laid;

  constructor(readonly name: WorldName) {
    const world = worldOf(name);
    this.course = world.course();
    this.ground = world.ground(this.course);
    this.laid = world.lay(this.course, untouched(this.ground));
  }

  /** The names of all that stands in it or goes about there by the clock. */
  get names(): ReadonlySet<string> {
    const { spots, scenery = [] } = this.laid;
    const all = new Set([...spots, ...scenery].map((s) => s.name));
    worldOf(this.name).runs?.(0, (name) => all.add(name));
    return all;
  }
}

/** The ground as it was made, before anything happens to it. A place at a time, and nothing is kept
 * of it. */
export function untouched(ground: Ground): Lie {
  const spot = new Patch(2);
  return {
    height: (x, y) => {
      ground(Math.floor(x), Math.floor(y), spot);
      return spot.height[0]! - LEVEL;
    },
    top: (x, y) => {
      ground(Math.floor(x), Math.floor(y), spot);
      return spot.top[0]!;
    },
  };
}
