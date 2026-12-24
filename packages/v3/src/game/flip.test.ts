import { beforeAll, describe, expect, it, test } from 'vitest';
import { turn } from '../world/course';
import { MAKES, type Make } from './garage';
import { alone, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

/** Up into the air and, `wait` seconds later, once more: with these hands from then on. */
function flips(stage: Stage, wait: number, hands: Partial<Controls>, seconds = 0.3): Vehicle {
  const { me } = stage;
  const gas = { gas: 1, want: me.a };
  stage.goes(0.04, () => ({ ...gas, jump: true }));
  stage.goes(wait, () => gas);
  stage.goes(0.04, () => ({ ...gas, ...hands, jump: true }));
  stage.goes(seconds - 0.04, () => ({ ...gas, ...hands }));
  return me;
}

/** Out on the open lawn, at so much of its own speed. */
function set(stage: Stage, make: Make, much = 1): Vehicle {
  stage.again(make);
  const { me } = stage;
  stage.put(me, -200, 600, 0, me.spec.top * me.tuned!.zip * much);
  me.boost = 0;
  return me;
}

describe('a flip', () => {
  let stage: Stage;
  beforeAll(() => {
    stage = alone();
  });

  test.each(MAKES)('takes %s over once, and it is on its wheels again as it lands', (make) => {
    const me = set(stage, make);
    const was = me.speed;
    flips(stage, 0.1, {}, 0.12);
    expect(me.flips).toBeGreaterThan(0);
    expect(me.speed).toBeGreaterThan(was * 1.15);
    expect(me.boost).toBeLessThan(0.1);
    let [over, least] = [0, 1];
    for (let i = 0; i < 300 && me.flying; i++) {
      stage.goes(1 / 120, () => ({ gas: 1, want: 0 }));
      over = Math.max(over, me.dips);
      if (me.flying) least = Math.min(least, me.flips);
    }
    expect(over).toBeGreaterThan(6);
    expect(least).toBe(0);
  });

  test.each([
    ['the left', 1.4],
    ['the right', -1.4],
  ])('to %s throws it that way', (_, way) => {
    const me = set(stage, 'bruiser');
    flips(stage, 0.1, { want: way });
    expect(turn(0, Math.atan2(me.vy, me.vx)) * Math.sign(way)).toBeGreaterThan(0.6);
  });

  it('backwards takes its speed away', () => {
    expect(Math.abs(flips(set0(), 0.1, { want: Math.PI }).ahead)).toBeLessThan(120);
  });
  const set0 = (): Stage => {
    set(stage, 'bruiser');
    return stage;
  };

  it('goes the way of the keys that are down, and without any it is a hop', () => {
    let me = flips(set0(), 0.1, { want: null, gas: 0, steer: 1 });
    expect(me.vy).toBeGreaterThan(150);
    me = flips(set0(), 0.1, { want: null, gas: 0 });
    expect(me.flips).toBe(0);
    expect(me.vz).toBeGreaterThan(90);
  });

  it('cannot be done twice before the wheels are on the ground', () => {
    const me = flips(set0(), 0.1, {}, 0.1);
    const { speed } = me;
    stage.goes(0.05, () => ({ gas: 1, want: 1.5 }));
    stage.goes(0.05, () => ({ gas: 1, want: 1.5, jump: true }));
    expect(me.speed).toBeCloseTo(speed, 0);
  });

  it('is no way to get about: one after another gains little', () => {
    const gets = (over: boolean): number => {
      const me = set(stage, 'bruiser');
      let n = 0;
      stage.goes(5, () => {
        n = me.flying || n < 5 ? n + 1 : 0;
        return { gas: 1, want: 0, jump: over && (n < 5 || (n > 18 && n < 24)) };
      });
      return me.x + 200;
    };
    expect(gets(true)).toBeLessThan(gets(false) * 1.2);
  });

  test.each([
    ['blows up whoever it hits', true, false],
    ['is what does that: a jump at the same speed does not', false, true],
  ])('%s', (_, over, lives) => {
    const me = set(stage, 'bruiser');
    const { game } = stage;
    const foe = game.vehicles.find((v) => v.team !== me.team)!;
    for (let i = 0; i < 100; i++) {
      if (foe.alive) stage.put(foe, 70, 600, 1.4);
      const jump = i < 4 || (over && i >= 16 && i < 20);
      game.step({ ...flat, jump });
    }
    expect(foe.alive).toBe(lives);
    expect(me.alive).toBe(true);
  });
  const flat: Controls = {
    want: 0,
    steer: 0,
    gas: 1,
    brake: false,
    boost: false,
    fire: false,
    big: false,
    mine: false,
    jump: false,
    tow: false,
  };
});

describe('coming down', () => {
  const stage = alone();
  /** How much faster it is a moment after it is down than right before. */
  const down = (way: number): { gains: number; tank: number } => {
    const me = set(stage, 'bruiser');
    stage.goes(0.04, () => ({ gas: 1, want: 0, jump: true }));
    let was = me.speed;
    while (me.flying) {
      was = me.speed;
      stage.goes(1 / 120, () => ({ gas: 1, want: 0 }));
      me.a = way;
      me.spin = 0;
    }
    stage.goes(0.15, () => ({ gas: 1, want: way }));
    return { gains: me.speed / was, tank: me.boost };
  };

  it('with the nose the way one goes pays, and sideways it costs', () => {
    const [well, badly] = [down(0), down(1.4)];
    expect(well.gains).toBeGreaterThan(1.02);
    expect(badly.gains).toBeLessThan(0.9);
    expect(well.tank).toBeGreaterThan(badly.tank + 0.04);
  });
});

test.each(['bruiser', 'tank', 'mech', 'hauler'] as const)(
  '%s fills its tank while a thumb is held to the side, and flies along after',
  (make) => {
    const stage = alone(make);
    const me = set(stage, make);
    stage.goes(1.4, (v) => ({ gas: 1, want: v.a + 0.6 }));
    expect(me.pays).toBe(true);
    expect(me.boost).toBeGreaterThan(0.2);
    stage.goes(0.3, (v) => ({ gas: 1, want: v.a }));
    expect(me.boosting).toBe(true);
  },
);
