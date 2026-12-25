import { describe, expect, it } from 'vitest';
import { alone } from './testing';
import { idle } from './vehicle';

/** So many seconds before the end the others have `ahead` more at home, and whoever drives stands so
 * far from their own dome with 400 on them. */
function near(ahead: number, off: number, left = 0.05) {
  const stage = alone('bruiser');
  const { game, me } = stage;
  const bout = game.bout!;
  const home = bout.home(me)!;
  const other = bout.planets[1 - me.team]!;
  while (other.n < ahead) other.takes(other.x, other.y, 60, 1, 0);
  stage.put(me, home.x - Math.sign(home.x) * (home.r + off), home.y, home.x < 0 ? Math.PI : 0);
  stage.loads(me, 400);
  bout.left = left;
  const says: string[] = [];
  const steps = (seconds: number, gas: number): void => {
    for (let i = 0; i < seconds * 120 && !bout.over; i++) {
      game.step({ ...idle(), gas, want: Math.atan2(home.y - me.y, home.x - me.x) });
      says.push(...game.news.splice(0).map((n) => n.text));
      game.noises.length = 0;
    }
  };
  return { me, bout, says, steps };
}

describe('the last run', () => {
  it('goes on while whoever is behind is nearly home with enough to turn it, and ends as they are', () => {
    const { bout, steps, says, me } = near(500, 200);
    steps(0.3, 1);
    expect(bout.over).toBe(false);
    expect(says).toContain('LAST RUN! BRING IT HOME');
    steps(8, 1);
    expect(bout.over).toBe(true);
    expect(bout.score(me.team)).toBeGreaterThan(bout.score(1 - me.team));
  });

  it('is not there if that would not be enough, or they are too far off', () => {
    for (const [ahead, off] of [
      [3000, 200],
      [500, 3200],
    ] as const) {
      const { bout, steps, says } = near(ahead, off);
      steps(0.3, 1);
      expect(bout.over).toBe(true);
      expect(says.join()).not.toContain('LAST RUN');
    }
  });

  it('is over soon if nobody gets there', () => {
    const { bout, steps } = near(500, 200);
    steps(0.3, 0);
    expect(bout.over).toBe(false);
    steps(9, 0);
    expect(bout.over).toBe(true);
  });
});

describe('the end of a round', () => {
  it('has tanks fill sooner and something to let go more often, and not before', () => {
    const { bout } = near(500, 200, 60);
    const { finish } = bout;
    expect([finish.heat, finish.tank, finish.loads, finish.dares]).toEqual([0, 1, 1, 1]);
    bout.left = 37;
    expect(finish.heat).toBeGreaterThan(0.3);
    bout.left = 10;
    expect(finish.heat).toBe(1);
    expect(finish.tank).toBeLessThan(0.5);
    expect(finish.loads).toBeLessThan(0.6);
    expect(finish.hunts).toBeGreaterThan(finish.dares);
  });
});
