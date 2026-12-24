import { beforeAll, describe, expect, it } from 'vitest';
import type { Vec3 } from '../engine/math';
import { FULL } from './load';
import { alone, blankGame, type Stage } from './testing';
import { idle, type Vehicle } from './vehicle';

const gas = { gas: 1 } as const;
const print = (stage: Stage): number[] => [...stage.game.bout!.print()];

describe('what a side has brought home', () => {
  let stage: Stage;
  beforeAll(() => {
    stage = alone();
  });

  it('is a ball that is twice as wide once there is eight times as much', () => {
    const [small, big] = [500, 4000].map((n) => stage.has(0, n).r);
    expect(small).toBeGreaterThan(15);
    expect(big! / small!).toBeGreaterThan(1.9);
    expect(big! / small!).toBeLessThan(2.1);
    expect(stage.has(0, 0).alive).toBe(false);
  });

  it('hangs clear of the ground, and of whoever comes home under it', () => {
    const { r, high } = stage.has(0, 3000);
    expect(high - r).toBeGreaterThan(20);
  });

  it('loses what is bitten out of it from the outside, and no more than that', () => {
    const planet = stage.has(1, 3000);
    const { r, high, x, y } = planet;
    const all: Vec3[] = [];
    const n = planet.bite(x - r, y, high, 26, 90, (at) => all.push(at));
    expect(n).toBe(90);
    expect(all).toHaveLength(90);
    expect(planet.n).toBe(2910);
    for (const at of all) {
      expect(Math.hypot(at[0] - x + r, at[1] - y, at[2] - high)).toBeLessThan(34);
      expect(Math.hypot(at[0] - x, at[1] - y, at[2] - high)).toBeGreaterThan(r * 0.5);
    }
    // somewhere else there is nothing
    expect(planet.bite(x - r * 3, y, high, 26, 90, () => undefined)).toBe(0);
    // what comes after that fills the hole
    for (let i = 0; i < 90; i++) planet.takes(x + 60, y, 40, 3, i);
    expect(planet.r).toBe(r);
  });

  it('takes more than there is room for on it', () => {
    const planet = stage.has(0, 12400);
    expect(planet.n).toBe(12400);
    expect(planet.r).toBe(stage.has(0, 15000).r);
    stage.has(0, 0);
  });
});

describe('a raid', () => {
  let stage: Stage;
  beforeAll(() => {
    stage = alone();
  });

  /** The driver goes for the planet of a side from so far in front of it. */
  const raids = (team: number, speed: number, seconds: number): number => {
    stage.again('bruiser');
    const planet = stage.has(team, 3000);
    const in_ = planet.x > 0 ? 0 : Math.PI;
    stage.put(stage.me, planet.x - Math.cos(in_) * 420, planet.y, in_, speed);
    stage.me.boost = 1;
    stage.goes(seconds, () => (speed ? { ...gas, want: in_, boost: true } : {}));
    return 3000 - planet.n;
  };

  it('has a chunk of it for whoever drives into it flat out, and all of that comes along', () => {
    const { me, game } = stage;
    const took = raids(1 - me.team, 620, 1.5);
    expect(took).toBeGreaterThan(250);
    expect(took).toBeLessThan(700);
    // out of there again: it is on the raider once it is outside of their dome
    const out = me.team ? 0 : Math.PI;
    const { got } = game.bout!.sums.all;
    let told = 0;
    stage.goes(3.5, () => {
      if (got.raided * 2 > got.n) told = Math.max(told, got.n);
      return { ...gas, want: out };
    });
    expect(stage.me.load!.n).toBeGreaterThan(took * 0.8);
    // and that is what one is told
    expect(told).toBeGreaterThan(took * 0.6);
    expect(game.bout!.score(1 - me.team)).toBe(3000 - took);
  });

  it('is nothing one does to those of the same side', () => {
    expect(raids(stage.me.team, 620, 1.5)).toBeLessThanOrEqual(0);
  });

  it('takes more than being there', () => {
    expect(raids(1 - stage.me.team, 0, 1.5)).toBe(0);
  });
});

describe('a thief', () => {
  let stage: Stage;
  let foe: Vehicle;
  beforeAll(() => {
    stage = alone();
  });

  /** The driver stays so far behind somebody who carries 500, for so many seconds. */
  const tails = (far: number, seconds: number, x = -600): void => {
    stage.again('bruiser');
    const { me, game } = stage;
    foe = game.vehicles.find((v) => v.team !== me.team)!;
    stage.loads(foe, 500);
    for (let i = 0; i < seconds * 120; i++) {
      for (const [k, v] of game.vehicles.entries())
        if (v !== me && v !== foe) stage.put(v, -300 + k * 80, 2230, 0);
      const at = x + i * 2.6;
      stage.put(foe, at, 700, 0, 310);
      stage.put(me, at - far, 700, 0, 310);
      game.step({ ...idle(), ...gas, want: 0 });
      game.news.length = game.noises.length = 0;
    }
  };

  it('has the cubes of whoever it stays behind come over, one after another', () => {
    tails(95, 2);
    expect(foe.load!.n).toBeLessThan(330);
    expect(stage.me.load!.n).toBeGreaterThan(130);
    // none is lost on the way, and none comes out of nowhere
    expect(foe.load!.n + stage.me.load!.n).toBeLessThanOrEqual(501);
    const { deeds, bout } = stage.game;
    expect(bout!.sums.all.got.stolen).toBeGreaterThan(100);
    expect(deeds.of('stolen')).toBeGreaterThan(100);
    expect(deeds.of('got')).toBeGreaterThanOrEqual(deeds.of('stolen'));
  });

  it('has none of them from far off', () => {
    tails(420, 1.5);
    expect(foe.load!.n).toBe(500);
  });
});

describe('two magnets that pull at each other', () => {
  /** The driver and somebody else nose to nose, with so many on each, for a second and a half. */
  const tug = (mine: number, theirs: number): readonly [number, number] => {
    const stage = alone();
    const { me, game } = stage;
    const foe = game.vehicles.find((v) => v.team !== me.team)!;
    stage.loads(me, mine);
    stage.loads(foe, theirs);
    for (let i = 0; i < 180; i++) {
      for (const [k, v] of game.vehicles.entries())
        if (v !== me && v !== foe) stage.put(v, -300 + k * 80, 2230, 0);
      stage.put(me, 0, 700, 0);
      stage.put(foe, 100, 700, Math.PI);
      game.step(idle());
      const [a, b] = [me, foe].map((v) => game.bout!.thieves.robs(game.who(v)));
      expect(a && b).toBeNull();
    }
    return [me.load!.n - mine, foe.load!.n - theirs];
  };

  it('have a winner: whoever pulls harder gets it all', () => {
    const [mine, theirs] = tug(100, 600);
    expect(mine).toBeGreaterThan(100);
    expect(theirs).toBeLessThan(-100);
    // one who drives pulls harder than one that nobody drives, until there is far more to be had
    const [less, more] = tug(1400, 60);
    expect(less).toBeLessThan(0);
    expect(more).toBeGreaterThan(0);
  });
});

describe('under their own dome', () => {
  it('nobody can take anything off somebody, whatever they do', () => {
    const stage = alone();
    const { me, game } = stage;
    const bout = game.bout!;
    const home = bout.home(me)!;
    stage.put(me, home.x, home.y, 0);
    stage.loads(me, 300);
    const foe = game.vehicles.find((v) => v.team !== me.team)!;
    bout.sheds(me, 90, me.x, me.y, 30, 200, foe, 0.6);
    bout.blown(me, me.x + 10, me.y, 10, 40, foe);
    expect(me.load!.n).toBe(300);
    // nor is anything lost to one who is blown up there
    game.news.length = 0;
    game.wreck(me, foe);
    expect(me.load!.n).toBe(0);
    expect(game.news.map((n) => n.text)).not.toContain('300 LOST');
    stage.goes(4, () => ({}));
    expect(bout.score(me.team)).toBeGreaterThan(290);
  });
});

describe('what comes out of a crate', () => {
  /** The driver uses it on somebody who carries 600, right ahead: how many are left on them. */
  const uses = (kind: 'twister' | 'glove', far: number, seconds: number): number => {
    const stage = alone('bruiser');
    const { me, game } = stage;
    const foe = game.vehicles.find((v) => v.team !== me.team)!;
    stage.put(me, 0, 700, 0);
    stage.put(foe, far, 700, 0);
    stage.loads(foe, 600);
    game.arms.give(me, kind);
    let least = 600;
    for (let i = 0; i < seconds * 120; i++) {
      for (const [k, v] of game.vehicles.entries())
        if (v !== me && v !== foe) stage.put(v, -300 + k * 80, 2230, 0);
      // it stays where it is, or what flies about would be a theft as well
      if (i > 60) stage.put(me, -700, 700, 0);
      game.step({ ...idle(), big: i > 40 && i < 50 });
      least = Math.min(least, foe.load!.n);
    }
    return least;
  };

  it('has about half of what somebody carries, and leaves them the rest', () => {
    for (const left of [uses('glove', 200, 1.5), uses('twister', 330, 7.5)]) {
      expect(left).toBeGreaterThan(200);
      expect(left).toBeLessThan(420);
    }
  });
});

describe('everyone for themselves', () => {
  it('has no planets, and those nobody drives get on without', () => {
    const { game } = blankGame('wasp', undefined, 'solo');
    game.begin(1);
    while (!game.race.running) game.step(idle());
    const bout = game.bout!;
    expect(bout.planets).toHaveLength(0);
    for (let i = 0; i < 12 * 120; i++) {
      game.step(idle());
      game.news.length = game.noises.length = 0;
    }
    const has = game.vehicles.map((_, k) => bout.score(k)).sort((a, b) => b - a);
    expect(has[0]).toBeGreaterThan(80);
    expect(has[3]).toBeGreaterThan(20);
  });
});

describe('a pile', () => {
  it('counts beyond what there is to be seen of it, and is no bigger for that', () => {
    const stage = alone('tank');
    const { load } = stage.me;
    stage.loads(stage.me, FULL);
    const { reach, box } = load!;
    stage.loads(stage.me, 700);
    expect(load!.n).toBe(FULL + 700);
    expect(load!.reach).toBe(reach);
    expect(load!.box).toEqual(box);
    // what goes first is what nobody saw
    for (let i = 0; i < 700; i++) load!.loses(load!.n - 1);
    expect(load!.reach).toBe(reach);
  });

  it('comes to the same on two phones after a raid and a theft', () => {
    const one = (): number[] => {
      const stage = alone('bruiser');
      stage.has(1 - stage.me.team, 1500);
      stage.loads(stage.game.vehicles.at(-1)!, 400);
      for (let i = 0; i < 6 * 120; i++)
        stage.game.step({ ...idle(), ...gas, want: 0.1, boost: true });
      return print(stage);
    };
    expect(one()).toEqual(one());
  });
});
