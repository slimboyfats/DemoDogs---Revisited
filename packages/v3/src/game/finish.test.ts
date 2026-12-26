import { describe, expect, it } from 'vitest';
import { alone, foeOf } from './testing';
import { unpacked, UNPACKED } from './unpacks';
import { idle } from './vehicle';

/** So many seconds before the end the others have `ahead` more at home, and whoever drives stands so
 * far from their own dome with 400 on them. It is their so manyth round. */
function near(ahead: number, off: number, left = 0.05, rounds = UNPACKED) {
  const stage = alone('bruiser');
  const { game } = stage;
  game.unpacks = () => unpacked(rounds);
  stage.again('bruiser');
  const { me } = stage;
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
  return { stage, me, bout, says, steps };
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

  it('is there for no side on which nobody drives', () => {
    for (const driven of [false, true]) {
      const { stage, me, bout, steps, says } = near(0, 3200);
      const foe = foeOf(stage.game);
      foe.driven = driven;
      const home = bout.home(foe)!;
      const ours = bout.planets[me.team]!;
      while (ours.n < 300) ours.takes(ours.x, ours.y, 60, 1, 0);
      stage.put(foe, home.x - Math.sign(home.x) * (home.r + 200), home.y, 0);
      stage.loads(foe, 400);
      steps(0.1, 0);
      expect(bout.over).toBe(!driven);
      expect(says.includes('LAST RUN! STOP THEM')).toBe(driven);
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

describe('the end of the very first round of somebody new', () => {
  it('has nothing count double and nothing get hotter, whatever the clock says', () => {
    const { bout, steps, says } = near(500, 200, 20.02, 0);
    steps(0.3, 0);
    expect([bout.late, bout.times]).toEqual([true, 1]);
    expect(says).not.toContain('HOME COUNTS DOUBLE!');
    bout.left = 5;
    const { finish } = bout;
    expect([finish.heat, finish.tank, finish.dares, finish.hunts]).toEqual([0, 1, 1, 1]);
    // the round after it has all of that
    const next = near(500, 200, 20.02, 1);
    next.steps(0.3, 0);
    expect(next.bout.times).toBe(2);
    expect(next.says).toContain('HOME COUNTS DOUBLE!');
  });

  it('has a last run for whoever drives', () => {
    const { bout, steps, says } = near(300, 200, 0.05, 0);
    steps(0.3, 1);
    expect(bout.over).toBe(false);
    expect(says).toContain('LAST RUN! BRING IT HOME');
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

  it('is left to whoever drives: the others are home with the last of theirs before that', () => {
    const { stage, me, bout } = near(0, 200, 12);
    const { game } = stage;
    const mate = game.vehicles.find((v) => v !== me && v.team === me.team)!;
    const foe = foeOf(game);
    const { finish } = bout;
    expect(finish.early(foe)).toBeGreaterThan(2);
    expect([finish.early(mate), finish.early(me)]).toEqual([0, 0]);
    // nobody is where somebody drives on their side as well
    foe.driven = true;
    const other = game.vehicles.find((v) => v !== foe && v.team === foe.team)!;
    expect([finish.early(foe), finish.early(other), finish.early(mate)]).toEqual([0, 0, 0]);
  });
});
