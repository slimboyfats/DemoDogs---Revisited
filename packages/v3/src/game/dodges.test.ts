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

  it.each([
    ['who jumps for it with BOOST held down, and so has a road under them at once', 0.35, 1],
    ['but not who has been up on one for long', 1.5, 0],
  ])('has blocks off a missile %s', (_, before, paid) => {
    stage.again('bruiser');
    const { me, game } = stage;
    const foe = foeOf(game);
    stage.loads(me, 300);
    stage.put(me, -900, 700, 0);
    Object.assign(me, { boost: 1, vx: 380 });
    let [told, up, rode] = [0, 0, 0];
    for (let i = 0; i < 330; i++) {
      for (const [k, v] of game.vehicles.entries()) if (v !== me && v !== foe) aside(v, k);
      game.bout!.tricks.gives(foe, 0);
      stage.put(foe, me.x - 620, 700, 0);
      if (i === 30) game.arms.missiles.lets(foe, [me.x - 560, 700, 14], 0, me);
      const c = game.arms.comes(me);
      const now: boolean = !up && c !== null && c.in < before;
      if (now) up = game.time;
      game.step({ ...idle(), gas: 1, boost: true, want: 0, jump: now });
      rode += Number(me.road !== null);
      told += game.noises.filter((n) => n.what === 'dodge').length;
      game.news.length = game.noises.length = 0;
    }
    expect(up).toBeGreaterThan(0);
    expect(rode).toBeGreaterThan(20);
    expect(told).toBe(paid);
  });

  it.each([
    ['who jumps over them', 0.2, 0, 1],
    ['but not who stays down', null, 0, 0],
    ['nor who jumps, and they turn off before they are there', 0.28, 1, 0],
  ] as const)('has it as well when somebody drives right at them: %s', (_, before, off, paid) => {
    stage.again('bruiser');
    const { me, game } = stage;
    const foe = foeOf(game);
    stage.loads(me, 200);
    me.boost = 0.1;
    let [told, up, x, y] = [0, false, -500, 700];
    for (let i = 0; i < 200; i++) {
      for (const [k, v] of game.vehicles.entries()) if (v !== me && v !== foe) aside(v, k);
      game.bout!.tricks.gives(foe, 0);
      const near = -x - foe.spec.hull.long - me.spec.hull.long;
      const now: boolean = !up && before !== null && near / 420 < before;
      up ||= now;
      // (it turns off as soon as they are up there)
      y += off && up ? 3.4 : 0;
      x += 420 / 120;
      if (foe.alive && !foe.reels) {
        stage.put(foe, x, y, off && up ? 0.8 : 0);
        Object.assign(foe, { vx: 420, vy: off && up ? 408 : 0 });
      }
      const { z, vz } = me;
      if (!me.reels) stage.put(me, 0, 700, 0);
      Object.assign(me, { z, vz });
      game.step({ ...idle(), jump: now });
      told += game.noises.filter((n) => n.what === 'dodge').length;
      game.news.length = game.noises.length = 0;
    }
    expect(told).toBe(paid);
    if (paid) expect(me.load!.n).toBeGreaterThan(220);
    if (before === null) expect(me.load!.n).toBeLessThan(190);
  });

  it('nor when it is worth nothing', () => {
    stage.game.roads = false;
    const { got, told } = comes('missile', 700, 0.25);
    stage.game.roads = true;
    expect(told).toBe(0);
    expect(got).toBe(0);
  });
});
