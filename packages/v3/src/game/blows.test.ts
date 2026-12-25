import { beforeEach, describe, expect, it } from 'vitest';
import { alone } from './testing';
import { Thieves } from './thieves';
import type { Vehicle } from './vehicle';

const stage = alone('bruiser');
const { game } = stage;

/** Out on the lawn, on its way north at such a speed. */
function drives(speed: number): Vehicle {
  stage.put(stage.me, 0, 600, Math.PI / 2, speed);
  stage.goes(0.1, () => ({ gas: 1, want: Math.PI / 2 }));
  return stage.me;
}

describe('a blow to whoever drives', () => {
  beforeEach(() => stage.again('bruiser'));

  it('sends them no further than a bit, however many come at once, and then they have it in hand', () => {
    const me = drives(420);
    const [x, y] = [me.x, me.y];
    // a whole row of crates goes up beside them, and a missile strikes as well
    for (let i = 0; i < 8; i++) game.blast(x - 22, y - 20 + i * 5, 8, 17);
    me.knock(me.x, me.y, 330 * me.spec.mass, 0);
    me.toss(175, 0.4, 0);
    expect(me.reels).toBeGreaterThan(0);
    expect(me.speed).toBeLessThan(290);
    let [down, there] = [Infinity, Infinity];
    let t = 0;
    stage.goes(3, () => {
      t += 1 / 120;
      if (!me.flying && !me.reels) down = Math.min(down, t);
      // it is told to go back where it came from, and does
      if (me.vy < -150) there = Math.min(there, t);
      return { gas: 1, want: -Math.PI / 2 };
    });
    expect(down).toBeLessThan(1.4);
    expect(there).toBeLessThan(2.4);
  });

  it('takes nothing off their speed if it is a light one', () => {
    const me = drives(420);
    const { speed } = me;
    me.toss(50, 0, 0);
    expect(me.speed).toBeCloseTo(speed, 5);
  });

  it('throws those that nobody drives further, for all to see', () => {
    const me = drives(420);
    const foe = game.vehicles.find((v) => v !== me)!;
    stage.put(foe, 300, 600, Math.PI / 2, 420);
    for (const v of [me, foe]) {
      v.vz = 0;
      v.toss(300, 0, 0);
    }
    expect(foe.vz).toBeGreaterThan(me.vz * 1.4);
    expect(foe.speed).toBeGreaterThan(me.speed * 1.4);
  });

  it('is over sooner for them: they fall faster than others, and are off again once they are down', () => {
    const me = drives(420);
    const foe = game.vehicles.find((v) => v !== me)!;
    stage.put(foe, 300, 600, Math.PI / 2, 420);
    const flew = [0, 0];
    for (const v of [me, foe]) {
      v.vz = 0;
      v.toss(120, 0, 0);
    }
    let most = 0;
    stage.goes(1.5, () => {
      [me, foe].forEach((v, i) => (flew[i]! += Number(v.flying) / 120));
      if (!me.flying) most = Math.max(most, me.surge);
      return { gas: 1, want: Math.PI / 2 };
    });
    expect(flew[0]).toBeLessThan(flew[1]! * 0.92);
    expect(most).toBeGreaterThan(0.3);
  });

  it('that has them rolling backwards is over soon, as they brake as well', () => {
    const me = drives(300);
    me.knock(me.x, me.y, 0, -700 * me.spec.mass);
    expect(me.vy).toBeLessThan(-300);
    let t = 0;
    stage.goes(1.5, () => {
      if (me.vy < 0) t += 1 / 120;
      return { gas: 1, want: Math.PI / 2 };
    });
    expect(t).toBeLessThan(0.65);
  });
});

describe('whoever was just run into', () => {
  it('is hardly worth going for to the others, and as much as anybody a while later', () => {
    const thieves = new Thieves();
    const v = stage.me;
    expect(thieves.worth(v, 10)).toBe(1);
    thieves.meets(v, 10);
    expect(thieves.worth(v, 10.2)).toBeLessThan(0.2);
    expect(thieves.worth(v, 13)).toBeCloseTo(0.5, 1);
    expect(thieves.worth(v, 17)).toBe(1);
    // whoever drives has everybody against them where each is for themselves
    expect(v.driven).toBe(true);
    expect(thieves.worth(v, 17, false)).toBeLessThan(0.8);
    expect(thieves.worth(v, 19.5, false)).toBe(1);
  });

  it('counts as that after a bump as well as after a missile', () => {
    stage.again('bruiser');
    const { me } = stage;
    const { bout, vehicles } = game;
    const foe = vehicles.find((v) => v.team !== me.team)!;
    const { thieves } = bout!;
    stage.loads(me, 200);
    stage.put(foe, 0, 700, 0);
    stage.put(me, 60, 700, 0);
    expect(thieves.worth(me, game.time)).toBe(1);
    // too slow for anything to come off
    bout!.rammed(foe, me, 30, 700, 10, 90, [90, 0]);
    expect(me.load!.n).toBe(200);
    expect(thieves.worth(me, game.time)).toBeLessThan(0.2);
    expect(thieves.worth(foe, game.time)).toBeLessThan(0.2);
    stage.goes(8, () => ({}));
    expect(thieves.worth(me, game.time)).toBe(1);
    bout!.sheds(me, 60, me.x, me.y, 10, 100, foe);
    expect(thieves.worth(me, game.time)).toBeLessThan(0.2);
  });
});
