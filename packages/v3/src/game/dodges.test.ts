import { beforeAll, describe, expect, it } from 'vitest';
import type { Arm } from '../models/pickups';
import { alone, aside, foeOf, type Stage } from './testing';
import { idle } from './vehicle';

let stage: Stage;
beforeAll(() => {
  stage = alone();
});

/** What came of it that somebody else let go at whoever drives. */
interface Came {
  /** Blocks they have more, or fewer. */
  readonly got: number;
  /** What is in their tank, that had a tenth in it before. */
  readonly tank: number;
  /** How often it was heard. */
  readonly told: number;
}

/** One of the others stands so far behind whoever drives, who has 200 on, and lets go one of these. They
 * jump so long before it is there, or not at all; and a mate is on the leash with them, or nobody is. */
function comes(kind: Arm, far: number, before: number | null, leash = false): Came {
  stage.again('bruiser');
  const { me, game } = stage;
  const foe = foeOf(game);
  const mate = leash && game.vehicles.find((v) => v.team === me.team && v !== me);
  game.arms.give(foe, kind);
  stage.loads(me, 200);
  me.boost = 0.1;
  let [up, told] = [false, 0];
  for (let i = 0; i < 300; i++) {
    for (const [k, v] of game.vehicles.entries())
      if (v !== me && v !== foe && v !== mate) aside(v, k);
    stage.put(foe, -far, 700, 0);
    if (mate) stage.put(mate, 60, 905, 0);
    const { z, vz } = me;
    stage.put(me, 0, 700, 0);
    Object.assign(me, { z, vz });
    const c = game.arms.comes(me);
    const now: boolean = !up && before !== null && c !== null && c.in < before;
    up ||= now;
    if (i > 40 && i < 45) game.arms.hold(foe);
    game.step({ ...idle(), jump: now });
    told += game.noises.filter((n) => n.what === 'dodge').length;
    game.news.length = game.noises.length = 0;
  }
  return { got: me.load!.n - 200, tank: me.boost, told };
}

describe('whoever jumps over what somebody lets go at them', () => {
  it.each([
    ['missile', 700],
    ['wave', 180],
  ] as const)('has blocks off a %s, and a part of a tank', (kind, far) => {
    const { got, tank, told } = comes(kind, far, 0.25);
    expect(told).toBe(1);
    // all of what flew off it, but for one or two that went astray
    expect(got).toBeGreaterThan(20);
    expect(got).toBeLessThan(26);
    expect(tank).toBeGreaterThan(0.44);
  });

  it('has all of that as well with a mate beside them', () => {
    const { got, told } = comes('missile', 700, 0.25, true);
    expect(told).toBe(1);
    expect(got).toBeGreaterThan(20);
    expect(stage.game.bout!.leashes!.of(stage.me)).not.toBeNull();
  });

  it('has nothing if it strikes them', () => {
    const { got, told } = comes('missile', 700, null);
    expect(told).toBe(0);
    expect(got).toBeLessThan(-20);
  });

  it('nor if they jumped so late that it was there first', () => {
    const { got, told } = comes('missile', 700, 0.03);
    expect(told).toBe(0);
    expect(got).toBeLessThan(0);
  });

  it('nor when it is worth nothing', () => {
    stage.game.roads = false;
    const { got, told } = comes('missile', 700, 0.25);
    stage.game.roads = true;
    expect(told).toBe(0);
    expect(got).toBe(0);
  });
});
