import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Vec3 } from '../engine/math';
import type { Fetcher } from './fetcher';
import { FULL } from './load';
import { alone, aside, blankGame, foeOf, type Stage } from './testing';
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

  it('has whoever brings it hear one tune for all of that, and nothing for each block', () => {
    stage.again('bruiser');
    const { game, me } = stage;
    const { x, y } = game.bout!.home(me)!;
    stage.put(me, x, y, 0);
    stage.loads(me, 300);
    const noise = vi.spyOn(game, 'noise');
    stage.goes(3, () => ({}));
    expect(me.load!.n).toBe(0);
    const heard = noise.mock.calls.filter(([what]) => ['home', 'stack', 'stick'].includes(what));
    expect(heard.map(([what, , , , voice]) => [what, voice])).toEqual([['home', 300]]);
    noise.mockRestore();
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

  it('sounds the alarm once in a while, and not for one who is at home', () => {
    stage.again('bruiser');
    const { game, me } = stage;
    const { x, y } = stage.has(me.team, 6000);
    const foe = foeOf(game);
    const in_ = x > 0 ? 0 : Math.PI;
    const noise = vi.spyOn(game, 'noise');
    /** Their foe goes right through it while whoever drives is somewhere: how often one hears of that. */
    const heard = (atX: number, atY: number): number => {
      noise.mockClear();
      for (let i = 0; i < 160; i++) {
        stage.put(me, atX, atY, 0);
        stage.put(foe, x - Math.cos(in_) * (400 - i * 5), y, in_, 620);
        stage.goes(1 / 120, () => ({}), foe);
      }
      return noise.mock.calls.filter(([what]) => what === 'alarm').length;
    };
    expect(heard(0, 700)).toBe(1);
    stage.goes(1, () => ({}));
    expect(heard(0, 700)).toBe(0);
    stage.goes(12, () => ({}));
    expect(heard(x, y + 110)).toBe(0);
    stage.goes(1, () => ({}));
    expect(heard(0, 700)).toBe(1);
    noise.mockRestore();
  });

  it('is told of as one, however many come one after another', () => {
    stage.again('bruiser');
    const { me, game } = stage;
    const bout = game.bout!;
    const foe = game.vehicles.findIndex((v) => v.team !== me.team);
    const says = (n: number): string[] => {
      game.news.length = 0;
      for (let i = 0; i < n; i++) bout['raided'](foe, 300);
      return game.news.map((k) => k.text.replace(/^\S+ /, ''));
    };
    expect(says(3)).toEqual(['TOOK 300 FROM YOUR PLANET']);
    expect(bout.thief).toBe(null);
    stage.goes(13, () => ({}));
    expect(says(1)).toEqual(['TOOK 900 FROM YOUR PLANET']);
  });

  it('is followed by something else, for one that nobody drives', () => {
    // Pepper likes nothing better
    const { game } = stage;
    // and none of those who are parked has a trick to let go at it, nor is it the thief of its side
    game.tricks = game.jobs = false;
    const pepper = (): Vehicle | undefined =>
      game.vehicles.find((v) => v.name === 'streak' && v.team !== game.me.team);
    for (const make of ['bruiser', 'tank', 'mule', 'mech', 'wasp'] as const) {
      stage.again(make);
      if (pepper()) break;
    }
    const foe = pepper()!;
    const planet = stage.has(game.me.team, 9000);
    const on = planet.x < 0 ? 1 : -1;
    /** It stands right before one, with nothing on that it had better bring home, for so many seconds:
     * whether it goes in there and takes something. (What it shoots out of it from outside is no raid.) */
    const raids = (seconds: number): boolean => {
      while (foe.load!.n) foe.load!.loses(0);
      stage.put(foe, planet.x + on * 480, planet.y, on > 0 ? Math.PI : 0);
      foe.boost = 1;
      let was = planet.n;
      for (let i = 0; i < seconds * 120; i++) {
        for (const [k, v] of game.vehicles.entries()) if (v !== foe) aside(v, k);
        game.step(idle());
        const there = Math.hypot(foe.x - planet.x, foe.y - planet.y) < 160;
        if (there && planet.n < was) return true;
        was = planet.n;
      }
      return false;
    };
    const mind = game['drivers'][game.vehicles.indexOf(foe)] as Fetcher;
    const { x, y } = planet;
    /** Whether it has had enough of that planet for now. */
    const enough = (): boolean => mind['leaves']({ kind: 'planet', x, y }, x, y);
    let tries = 1;
    while (tries < 20 && !raids(4)) tries++;
    expect(tries).toBeLessThan(20);
    // it goes on right through it
    stage.goes(0.5, () => ({}), false);
    expect(enough()).toBe(true);
    stage.goes(7, () => ({}));
    expect(enough()).toBe(true);
    stage.goes(3, () => ({}));
    expect(enough()).toBe(false);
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
    expect(bout.sums.now('lost')).toBe(0);
    stage.goes(4, () => ({}));
    expect(bout.score(me.team)).toBeGreaterThan(290);
  });
});

describe('what comes out of a crate', () => {
  /** The driver uses it on somebody who carries 600, right ahead: how many are left on them. */
  const uses = (kind: 'twister' | 'glove', far: number, seconds: number): number => {
    const stage = alone('bruiser');
    // on somebody who is there for nothing in particular: a guard is off home at once
    stage.game.jobs = false;
    stage.again('bruiser');
    const { me, game } = stage;
    const foe = game.vehicles.find((v) => v.team !== me.team)!;
    stage.put(me, 0, 700, 0);
    stage.put(foe, far, 700, 0);
    stage.loads(foe, 600);
    // the button is for that, and not for what one can do besides
    game.tricks = false;
    game.arms.give(me, kind);
    let least = 600;
    for (let i = 0; i < seconds * 120; i++) {
      for (const [k, v] of game.vehicles.entries()) if (v !== me && v !== foe) aside(v, k);
      // whoever let it go is off, or what lies about would be theirs as well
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
