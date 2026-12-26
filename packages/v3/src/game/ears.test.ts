import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apply, dot, identity, sub, type Vec3 } from '../engine/math';
import { HEADS } from '../models/hats';
import type { Noise } from './game';
import { NOTHING, type Wear } from './prizes';
import { alone, aside, foeOf, party, thumb } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';

const stage = alone('bruiser');
const { game } = stage;
const { ears, arms, view } = game;

interface Said {
  readonly what: Noise['what'];
  readonly at: number;
}
/** What the dog at the wheel said, and when. */
let said: Said[] = [];
let foe: Vehicle;

/** So many seconds: whoever drives does as they are told, their foe drives on by itself in the way it is
 * put, and everybody else is far off. */
function goes(
  seconds: number,
  hands: () => Partial<Controls> = () => ({}),
  each: () => void = () => undefined,
): void {
  for (let i = 0; i < seconds * 120; i++) {
    for (const [k, v] of game.vehicles.entries())
      if (v !== game.me && v !== foe) {
        aside(v, k);
        game.bout!.tricks.gives(v, 0);
      }
    game.bout!.tricks.gives(foe, 0);
    each();
    game.step({ ...idle(), ...hands() });
    for (const { what } of game.noises)
      if (what === 'heed' || what === 'yip' || what === 'bark') said.push({ what, at: game.time });
    game.noises.length = game.news.length = 0;
  }
}
const barks = (): number => said.filter((s) => s.what === 'heed').length;
/** Their foe is held in one place, and looks one way. */
const holds = (x: number, y: number, a: number) => (): void => stage.put(foe, x, y, a);
/** It lets a missile go at whoever drives. */
const shoots = (): void =>
  arms.missiles.lets(foe, [foe.x + 30 * Math.cos(foe.a), foe.y, 14], foe.a, game.me);

beforeEach(() => {
  stage.again('bruiser');
  foe = foeOf(game);
  Object.assign(ears, { on: true, warned: 0 });
  // they look along x, and their foe is right behind them
  stage.put(game.me, 0, 700, 0);
  stage.put(foe, -620, 700, 0);
  view.camera(2.6, 1);
  view.chase.jump();
  goes(0.3, undefined, holds(-620, 700, 0));
  said = [];
});

describe('what is let go at one from behind', () => {
  it('is heard before it is seen, and barked at once when it is time to jump', () => {
    const { me } = game;
    stage.loads(me, 300);
    shoots();
    let near = 0;
    let red = 0;
    let first = -1;
    // whether the red arrow was there while it was out of the picture, and in it
    const signs = [new Set<boolean>(), new Set<boolean>()];
    goes(1.6, undefined, () => {
      if (!ears.heed?.near) return;
      if (first < 0) first = game.time;
      expect(ears.heed.x).toBeLessThan(me.x);
      const [, down] = view.chase.plainly()(ears.heed.x, ears.heed.y, 12);
      if (down > 1.1 || down < 0.85) signs[Number(down < 1)]!.add(ears.behind !== null);
      expect(ears.heed.near).toBeGreaterThanOrEqual(near - 0.02);
      near = Math.max(near, ears.heed.near);
      if (ears.jump) red = Math.max(red, game.time);
      // red not before the bark
      expect(ears.jump && !barks()).toBe(false);
    });
    expect(barks()).toBe(1);
    expect(signs.map((q) => [...q])).toEqual([[true], [false]]);
    expect(near).toBeGreaterThan(0.6);
    expect(red).toBeGreaterThan(said[0]!.at);
    // it had something to be told before
    expect(first).toBeLessThan(said[0]!.at);
    // nobody jumped: it struck, and there is nothing to be glad about
    expect(me.load!.n).toBeLessThan(280);
    expect(ears.ducked).toBe(0);
    expect(said).toHaveLength(1);
  });

  it.each([0.2, 0.3, 0.45])('goes by under one who jumps %f s after the bark', (late) => {
    const { me } = game;
    stage.loads(me, 300);
    shoots();
    goes(2, () => {
      const bark = said.find((s) => s.what === 'heed');
      return { jump: bark !== undefined && Math.abs(game.time - bark.at - late) < 0.02 };
    });
    expect(me.load!.n).toBeGreaterThan(290);
    expect(said.map((s) => s.what)).toEqual(['heed', 'yip']);
    expect(ears.ducked).toBe(1);
  });

  it('is told in words twice ever, and from then on by the dog alone', () => {
    const lines = (): string[] => {
      const all: string[] = [];
      for (let i = 0; i < 260; i++) {
        holds(-620, 700, 0)();
        game.step(idle());
        all.push(
          ...game.news.filter((n) => n.text.includes('MISSILE') && !n.extra).map((n) => n.text),
        );
        game.news.length = game.noises.length = 0;
      }
      return all;
    };
    const told: string[] = [];
    for (let i = 0; i < 4; i++) {
      stage.put(game.me, 0, 700, 0);
      Object.assign(game.me, { z: 0, vz: 0, reels: 0 });
      shoots();
      told.push(...lines());
    }
    expect(told).toEqual(['MISSILE! JUMP!', 'MISSILE! JUMP!']);
    expect(ears.warned).toBe(2);
  });

  it('is beeped at as it was with nobody to hear it', () => {
    ears.on = false;
    shoots();
    let beeps = 0;
    for (let i = 0; i < 180; i++) {
      game.step(idle());
      beeps += game.noises.filter((n) => n.what === 'lock').length;
      expect(ears.heed).toBeNull();
      game.news.length = game.noises.length = 0;
    }
    expect(beeps).toBeGreaterThan(2);
  });
});

describe('one bark', () => {
  it('means jump and nothing else: a magnet on its chain is only growled at', () => {
    const { me } = game;
    stage.loads(me, 300);
    stage.put(foe, -420, 700, 0);
    let growls = 0;
    arms.give(foe, 'hook');
    goes(1.2, undefined, () => {
      foe.prey = me;
      if (foe.special) arms.hold(foe);
      if (ears.heed?.near) growls++;
      expect(ears.jump).toBe(false);
    });
    expect(growls).toBeGreaterThan(10);
    expect(barks()).toBe(0);
  });

  it('is good for two that come right behind one another, and there is another for what comes later', () => {
    const stays = holds(-620, 700, 0);
    shoots();
    goes(0.35, undefined, stays);
    shoots();
    goes(2, undefined, stays);
    expect(barks()).toBe(1);
    shoots();
    goes(1.8, undefined, stays);
    expect(barks()).toBe(2);
  });

  it('is never too late to do anything about it', () => {
    // it is let go right behind them
    stage.put(foe, -190, 700, 0);
    shoots();
    goes(1.2);
    expect(barks()).toBe(0);
  });
});

describe('somebody who drives right at one', () => {
  it('is heard from behind, and not from where one sees them', () => {
    const { me } = game;
    for (const [x, a, times] of [
      [-640, 0, 1],
      [640, Math.PI, 0],
    ] as const) {
      stage.put(me, 0, 700, 0);
      stage.put(foe, x, 700, a);
      goes(0.4, undefined, holds(x, 700, a));
      said = [];
      let at = x;
      goes(1.05, undefined, () => {
        at += Math.sign(-x) * 4.4;
        stage.put(foe, at, 700, a, 528);
      });
      expect(barks(), `from ${x}`).toBe(times);
      goes(2, undefined, holds(1200, 1500, 0));
    }
  });

  it('is only looked at as long as they are not to be feared', () => {
    let looks = 0;
    let x = -560;
    goes(1.4, undefined, () => {
      x += 0.9;
      stage.put(foe, x, 700, 0, 108);
      if (ears.heed) {
        looks++;
        expect(ears.heed.near).toBe(0);
        expect(ears.behind).toBeNull();
      }
    });
    expect(looks).toBeGreaterThan(60);
    expect(barks()).toBe(0);
  });
});

describe('the picture leans back', () => {
  it('for what comes from behind, softly, and shows it sooner', () => {
    const { chase } = view;
    const { me } = game;
    const lowest = (): number => {
      let far = 0;
      while (view.spot(me.x - far, me.y, 4)[1] < 1 && far < 900) far += 4;
      return far;
    };
    const plain = lowest();
    const off = (): number => chase.camera(2.6, 1, { x: 0, y: 0 }, 0).away;
    const from = off();
    const way: number[] = [];
    shoots();
    goes(0.75, undefined, () => way.push(off()));
    view.camera(2.6, 1);
    expect(lowest()).toBeGreaterThan(plain * 1.6);
    // it takes half a second, sets out softly and never goes too far
    const to = way.at(-1)!;
    const at = (t: number): number => (way[Math.round(t * 120)]! - from) / (to - from);
    expect(at(0.08)).toBeLessThan(0.2);
    expect(at(0.3)).toBeLessThan(0.75);
    expect(Math.max(...way)).toBeLessThan(to + 0.5);
    // and the car is still a car: it is hardly more than a fifth further off
    expect(to).toBeLessThan(from * 1.25);
  });

  it('never two times within five seconds, and not at home', () => {
    let on = 0;
    let was = false;
    const starts: number[] = [];
    goes(14, undefined, () => {
      // somebody is there for a second, and gone for two
      const near = Math.floor(game.time) % 3 === 0;
      stage.put(
        foe,
        near ? -500 + (game.time % 1) * 100 : 1500,
        near ? 700 : 1700,
        0,
        near ? 100 : 0,
      );
      if (ears.leans) on++;
      if (ears.leans && !was) starts.push(game.time);
      was = ears.leans;
    });
    expect(starts.length).toBeGreaterThan(1);
    for (let i = 1; i < starts.length; i++)
      expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(5 - 0.05);
    expect(on).toBeGreaterThan(0);
    const home = game.bout!.planets[game.me.team]!;
    goes(3, undefined, () => {
      stage.put(game.me, home.x, home.y, 0);
      stage.put(foe, home.x - 420, home.y, 0, 100);
      if (game.time % 1 < 0.01) shoots();
    });
    expect(ears.leans).toBe(false);
    expect(ears.heed).toBeNull();
  });
});

describe("up on a road of one's own blocks", () => {
  /** With a load and a full tank: JUMP, then BOOST held, and so many seconds of it. */
  function rides(seconds: number, each: (t: number) => void): void {
    const { me } = game;
    stage.put(me, -900, 300, 0, 330);
    stage.put(foe, -1700, 300, 0);
    stage.loads(me, 200);
    let t = 0;
    goes(
      seconds,
      () => ({ gas: 1, want: 0, jump: t < 0.05, boost: t > 0.05 }),
      () => {
        t += 1 / 120;
        me.boost = 1;
        each(t);
      },
    );
  }

  it('what goes up after one is growled at and never barked at: no jump helps, and the picture lies still', () => {
    const { me } = game;
    let growls = 0;
    let signs = 0;
    rides(3.2, (t) => {
      stage.put(foe, me.x - 620, 300, 0, 300);
      if (Math.abs(t - 1.5) < 0.004) {
        expect(me.road).not.toBeNull();
        shoots();
      }
      if (t < 1.5 || !me.road) return;
      if (ears.heed?.near) growls++;
      if (ears.behind) signs++;
      expect([ears.jump, ears.leans]).toEqual([false, false]);
    });
    expect(growls).toBeGreaterThan(60);
    expect(signs).toBeGreaterThan(20);
    expect(barks()).toBe(0);
  });

  it('nothing that keeps to the ground is heard at all', () => {
    const { me } = game;
    let comes = 0;
    let heard = 0;
    rides(3, (t) => {
      stage.put(foe, me.x - 260, 300, 0, 520);
      if (Math.abs(t - 1.5) < 0.004) arms.give(foe, 'wave');
      if (foe.special) arms.hold(foe);
      if (t < 1.4 || !me.road) return;
      if (arms.comes(me)) comes++;
      if (ears.heed?.near) heard++;
    });
    expect(me.road).not.toBeNull();
    expect(comes).toBeGreaterThan(20);
    expect(heard).toBe(0);
  });
});

describe('the dog that hears it', () => {
  /** Where its foot and the top of its head are in one picture, and where its hat sits, how big and which way
   * up, with something so near right behind it and so much of a bark; the vehicle lies as `lies` says. */
  const looks = (
    near: number,
    barks: number,
    lies: object = {},
  ): Record<'foot' | 'top' | 'hat' | 'up', Vec3> => {
    const { me, finery } = game;
    const heed = vi.spyOn(ears, 'heed', 'get');
    heed.mockReturnValue(near || barks ? { x: me.x - 400, y: me.y, near, barks } : null);
    // its head is all the way round, or back again, by then
    stage.goes(0.2, () => ({}));
    Object.assign(me, lies);
    me.settle();
    me.load!.rides(me);
    ears.turns(me);
    const { m, part } = me.rig.part('dog');
    const [foot, top] = [apply(m, part.pivot), apply(m, [5.5, 6, 12.2])];
    ears.wears(me);
    // and a hat that was in the air over it is down again
    for (let i = 0; i < 20; i++) {
      game.time += 0.1;
      finery.begins();
      finery.draw(me, me);
    }
    const drawn = vi.spyOn(game.r, 'draw');
    finery.draw(me, me);
    const [, on] = drawn.mock.calls.at(-1)!;
    const [x, y, z] = HEADS.tophat;
    const hat = apply(on, [x, y, z]);
    const up = sub(apply(on, [x, y, z + 1]), hat);
    drawn.mockRestore();
    heed.mockRestore();
    me.unsettle();
    return { foot, top, hat, up };
  };
  const long = (a: Vec3): number => Math.hypot(...a);
  const apart = (a: Vec3, b: Vec3): number => long(sub(a, b));

  it.each(['bruiser', 'bigpaw', 'mule', 'puffer', 'skitter', 'mech'] as const)(
    'never leaves its seat, and what it wears is as big as ever on top of its head: %s',
    (make) => {
      stage.again(make);
      const { me } = game;
      game.finery.mine = { ...NOTHING, hat: 'tophat' };
      stage.put(me, 0, 700, 0);
      for (const n of [0, 400]) {
        stage.loads(me, n);
        stage.goes(1, () => ({}));
        const calm = looks(0, 0);
        for (const [near, barks] of [
          [0.4, 0],
          [0.6, 1],
          [0.9, 0.5],
        ] as const) {
          const now = looks(near, barks);
          expect(apart(now.foot, calm.foot)).toBeLessThan(1.5);
          expect(long(now.up)).toBeCloseTo(long(calm.up), 5);
          // its head is bigger, and the hat is up there with it or stays on what hides that dog
          const grows = apart(now.top, now.foot) - apart(calm.top, calm.foot);
          expect(grows).toBeGreaterThan(2);
          const hidden = apart(calm.hat, calm.top) > 1;
          if (!hidden) expect(apart(now.hat, now.top)).toBeLessThan(1.5);
          else expect(apart(now.hat, calm.hat)).toBeLessThan(12);
        }
      }
      game.finery.mine = NOTHING;
    },
  );

  it('lays its ears back under a hat, if they stand up: they would come through that', () => {
    const { finery, r } = game;
    /** What one sees of it in a bark. */
    const sees = (make: 'bigpaw' | 'bruiser', hat: Wear['hat']): unknown => {
      stage.again(make);
      const { me } = game;
      finery.mine = { ...NOTHING, hat };
      const heed = vi.spyOn(ears, 'heed', 'get');
      heed.mockReturnValue({ x: 0, y: 0, near: 0.6, barks: 1 });
      const drawn = vi.spyOn(r, 'draw');
      // its head is all the way round by the second picture
      for (let i = 0; i < 2; i++) {
        stage.goes(0.2, () => ({}));
        me.settle();
        ears.turns(me);
        drawn.mockClear();
        me.rig.draw(r, ears.lays(me.running));
        ears.wears(me);
        me.unsettle();
      }
      const at = me.rig.parts.indexOf(me.rig.part('dog'));
      const seen = drawn.mock.calls[at]![0];
      for (const spy of [heed, drawn]) spy.mockRestore();
      finery.mine = NOTHING;
      const dog = me.rig.part('dog');
      return seen === dog.model.h ? 'as ever' : dog.frames.indexOf(seen);
    };
    expect(sees('bigpaw', null)).toBe('as ever');
    expect(sees('bigpaw', 'tophat')).toBe(0);
    expect(sees('bruiser', 'tophat')).toBe('as ever');
  });

  it('in a mech has its hat on top of the pile, however that lies', () => {
    stage.again('mech');
    const { me } = game;
    game.finery.mine = { ...NOTHING, hat: 'tophat' };
    stage.put(me, 0, 700, 0);
    stage.loads(me, 600);
    stage.goes(1, () => ({}));
    // on its feet, leaning, and upside down half way through a flip
    for (const lies of [{}, { roll: 0.2, pitch: -0.1 }, { flips: 0.5, goes: 1, flipped: 0 }]) {
      const { hat } = looks(0, 0, lies);
      // seen from the mech: how far ahead of its middle that is, how far to a side, and how high up
      const on = me.frames(0, 1, identity());
      const d = sub(hat, [on[12]!, on[13]!, on[14]!]);
      const [ahead, aside_, high] = [0, 4, 8].map((k) => dot(d, [on[k]!, on[k + 1]!, on[k + 2]!]));
      expect(high).toBeCloseTo(me.load!.high(0, 0), 3);
      expect(Math.hypot(ahead!, aside_!)).toBeLessThan(12);
    }
    game.finery.mine = NOTHING;
  });
});

it('is for the one who plays here alone: no round goes another way for it', () => {
  const round = (on: boolean): number => {
    game.lineUp(party(['bruiser']));
    game.begin(1);
    ears.on = on;
    for (let i = 0; i < 2400; i++) {
      game.step([thumb(game, 0, i)]);
      game.news.length = game.noises.length = 0;
    }
    return game.print;
  };
  const with_ = round(true);
  expect(round(false)).toBe(with_);
});
