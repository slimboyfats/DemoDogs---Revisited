import { describe, expect, it } from 'vitest';
import type { Make } from './garage';
import { STARTS } from './starts';
import { blankGame } from './testing';
import { idle } from './vehicle';

const { game } = blankGame('bruiser', undefined, 'arena');

/** A start with BOOST down whenever `holds` says so by the race's clock, and how it stands `after`
 * seconds of that. */
function starts(holds: (clock: number) => boolean, after = 1, make: Make = 'bruiser') {
  game.lineUp(make);
  game.begin(1);
  const { me } = game;
  const from = { x: me.x, y: me.y };
  const says: string[] = [];
  while (game.race.clock < after) {
    const boost = holds(game.race.clock);
    game.step({ ...idle(), gas: Number(boost || game.race.running), boost });
    says.push(...game.news.splice(0).map((n) => n.text));
    game.noises.length = 0;
  }
  const others = game.vehicles.filter((v) => v !== me && game.starts.has(v)).length;
  return {
    says,
    others,
    far: Math.hypot(me.x - from.x, me.y - from.y),
    boost: me.boost,
    rocket: says.includes('ROCKET START!'),
  };
}

describe('BOOST pressed right as the lights turn green', () => {
  it('has one shoot off, for nothing out of the tank', () => {
    const rocket = starts((t) => t > -0.2);
    const held = starts(() => true);
    expect(rocket.rocket).toBe(true);
    expect(held.rocket).toBe(false);
    expect(rocket.far).toBeGreaterThan(held.far * 1.25);
    expect(rocket.boost).toBeGreaterThan(held.boost + 0.2);
  });

  it('counts for a moment before it and after it, and not from long before', () => {
    const { before, after } = STARTS;
    for (const [at, is] of [
      [-before - 0.1, false],
      [-before + 0.1, true],
      [after - 0.05, true],
      [after + 0.1, false],
    ] as const)
      expect(starts((t) => t >= at).rocket, `pressed at ${at}`).toBe(is);
  });

  it('may be pressed too soon, if it is let go and pressed once more', () => {
    expect(starts((t) => t < -1 || t > -0.3).rocket).toBe(true);
    // and whoever lets go of it before the lights are green has not pressed it
    expect(starts((t) => t > -0.4 && t < -0.1).rocket).toBe(false);
  });

  it('has every sort of vehicle off, a mech and one that hovers as well', () => {
    for (const make of ['mech', 'puffer', 'tank'] as const)
      expect(starts((t) => t > -0.2, 1, make).far, make).toBeGreaterThan(
        starts(() => false, 1, make).far * 1.3,
      );
  });

  it('is what some of the others do too, now one and now another', () => {
    const n = Array.from({ length: 12 }, () => starts(() => false, 0.1).others);
    const all = n.reduce((a, b) => a + b);
    expect(all).toBeGreaterThan(12);
    expect(all).toBeLessThan(40);
    expect(new Set(n).size).toBeGreaterThan(1);
  });
});
