import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Catfish } from './catfish';
import { alone, aside, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

/** Flat out, straight on. */
const on = (): Partial<Controls> => ({ gas: 1 });
const still = (): Partial<Controls> => ({});
/** A way out over the ice from the middle that nothing stands in. */
const FREE = 2.62;

describe('the catfish under the ice', () => {
  let stage: Stage;
  let me: Vehicle;
  let foe: Vehicle;
  let mate: Vehicle;
  beforeAll(() => {
    stage = alone('bruiser', 'lake');
  });
  beforeEach(() => {
    stage.again('bruiser');
    const { game } = stage;
    me = game.me;
    foe = game.vehicles.find((v) => v.team !== me.team)!;
    mate = game.vehicles.find((v) => v !== me && v.team === me.team)!;
  });
  const fish = (): Catfish => stage.game.bout!.wonder as Catfish;
  const who = (v: Vehicle): number => stage.game.vehicles.indexOf(v);
  const off = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
    Math.hypot(a.x - b.x, a.y - b.y);
  /** The driver takes the bait on their way. */
  const grabs = (a = FREE, speed = 430): void => {
    stage.put(me, -Math.cos(a) * 80, -Math.sin(a) * 80, a, speed);
    stage.goes(0.1, on);
    expect(fish().has).toBe(who(me));
  };
  /** So many seconds with somebody kept at a place that is worked out anew each time. */
  const kept = (
    v: Vehicle,
    seconds: number,
    at: () => { readonly x: number; readonly y: number } | null,
    hands: (v: Vehicle) => Partial<Controls> = on,
  ): void => {
    for (let t = 0; t < seconds && v.alive; t += 0.05) {
      const to = at();
      if (to) {
        stage.put(v, to.x, to.y, 0);
        v.z = 0;
      }
      for (const [k, o] of stage.game.vehicles.entries()) if (o !== v && o !== me) aside(o, k);
      stage.goes(0.05, hands, false);
    }
  };
  /** Out of each ring as soon as it is there. */
  const dodges = (v: Vehicle): Partial<Controls> => {
    const out = fish().dodges(v);
    return out ? { gas: 1, want: out.a } : on();
  };

  it('goes round under its bait and leaves everybody alone who does not take that', () => {
    stage.put(me, 500, 0, 0);
    stage.goes(3, still);
    const f = fish();
    expect([f.does, f.bait]).toEqual(['waits', 'hangs']);
    expect(Math.hypot(f.x, f.y)).toBeGreaterThan(130);
    expect(Math.hypot(f.x, f.y)).toBeLessThan(290);
    expect(f.z).toBeLessThan(-100);
  });

  it('has its poles pulled down with it, and they are back with the next one', () => {
    const { game } = stage;
    const poles = (): number => {
      let n = 0;
      game.world.near(0, 0, 60, (s) => {
        if (s.model.name === 'bait-poles') n++;
      });
      return n;
    };
    const bits = (): number => game.pieces.all.filter((p) => p.model.name === 'bait-pole').length;
    expect([poles(), bits()]).toEqual([1, 0]);
    grabs();
    expect([poles(), bits()]).toEqual([0, 3]);
    // off to both sides, and none of them stays: what they are made of is for whoever did it
    stage.goes(0.35, on);
    const { x, y, a } = me;
    const sides = game.pieces.all.map((p) =>
      Math.sign((p.py - y) * Math.cos(a) - (p.px - x) * Math.sin(a)),
    );
    expect(new Set(sides)).toEqual(new Set([1, -1]));
    stage.goes(2, on);
    expect(bits()).toBe(0);
    expect(me.load!.n).toBeGreaterThan(25);
    fish().bait = 'gone';
    fish().has = -1;
    fish().does = 'away';
    stage.put(me, 700, 300, 0);
    kept(me, 14, () => (fish().does === 'waits' ? null : { x: 700, y: 300 }), still);
    expect([fish().does, fish().bait]).toEqual(['waits', 'hangs']);
    expect([poles(), bits()]).toEqual([1, 0]);
  });

  it('comes after whoever takes it, and gold falls off it for them', () => {
    grabs();
    expect(fish().does).toBe('hunts');
    stage.goes(1.6, on);
    const f = fish();
    expect(f.does).toBe('hunts');
    // beside them by now, and the bait right behind them
    expect(off(f, me)).toBeLessThan(260);
    expect(off({ x: f.bx, y: f.by }, me)).toBeLessThan(110);
    expect(me.load!.n).toBeGreaterThan(8);
  });

  it('swallows whoever goes on as if there was no ring, and then there is no bait for a while', () => {
    grabs();
    for (let t = 0; t < 6 && me.alive; t += 0.1) stage.goes(0.1, on);
    expect(me.alive).toBe(false);
    expect(fish().bait).toBe('gone');
    stage.goes(8, still);
    expect(fish().bait).toBe('gone');
    stage.goes(6, still);
    expect([fish().does, fish().bait]).toEqual(['waits', 'hangs']);
  });

  it('shows where it comes up in time to get out of there, and pays whoever does', () => {
    grabs();
    while (fish().does !== 'lunges') stage.goes(0.05, on);
    const is = fish().comes(me)!;
    expect(is.in).toBeGreaterThan(0.9);
    expect(off(is, me)).toBeGreaterThan(250);
    const had = me.load!.n;
    for (let t = 0; t < 1.4; t += 0.05) stage.goes(0.05, dodges);
    expect(fish().does).toBe('leaps');
    expect(me.alive).toBe(true);
    stage.goes(1.5, dodges);
    expect(me.load!.n).toBeGreaterThan(had + 35);
    const { deeds } = stage.game;
    expect([deeds.of('bait'), deeds.of('dodge')]).toEqual([1, 1]);
  });

  it('comes up again and again, sooner each time', () => {
    const all: number[] = [];
    // whoever only ever dodges is caught by the edge now and then, so out of the middle three ways
    for (const way of [FREE, 0.2, 0.37]) {
      stage.again('bruiser');
      me = stage.game.me;
      grabs(way);
      const takes: number[] = [];
      for (let t = 0; t < 14 && me.alive; t += 0.05) {
        stage.goes(0.05, dodges);
        const { lunge, does } = fish();
        if (does === 'lunges' && lunge!.takes !== takes.at(-1)) takes.push(lunge!.takes);
      }
      for (const [i, s] of takes.entries()) if (i > 0) expect(s).toBeLessThan(takes[i - 1]!);
      all.push(takes.length);
      if (takes.length > 3) expect(takes.at(-1)!).toBeLessThan(takes[0]! * 0.75);
      // there is no place along the edge where it does not get at one
      expect(fish().trail.back(0)[0]).toBeLessThan(2900);
    }
    expect(Math.max(...all)).toBeGreaterThan(3);
    expect(Math.min(...all)).toBeGreaterThan(2);
  });

  it('swallows whoever else is in the ring, for whoever led it there', () => {
    grabs(1.2);
    while (fish().does !== 'lunges') stage.goes(0.05, on);
    kept(foe, 1.4, () => fish().lunge, dodges);
    expect([foe.alive, me.alive]).toEqual([false, true]);
    expect(stage.game.mark.wrecks).toBe(1);
    expect(stage.game.deeds.of('swallow')).toBe(1);
  });

  it('is after whoever one runs into, if that is no friend', () => {
    const meets = (v: Vehicle): number => {
      stage.again('bruiser');
      grabs();
      stage.goes(1, on);
      const [c, s] = [Math.cos(me.a), Math.sin(me.a)];
      stage.put(v, me.x + c * 75, me.y + s * 75, me.a);
      stage.goes(0.35, on, false);
      return fish().has;
    };
    expect(meets(mate)).toBe(who(me));
    expect(meets(foe)).toBe(who(foe));
    // and it does not go to and fro: whoever had it cannot take it back, but their friends can
    for (let t = 0; t < 1.2; t += 0.1) {
      stage.put(me, foe.x + 60, foe.y, 0);
      stage.goes(0.1, still, false);
    }
    expect(fish().has).toBe(who(foe));
    stage.put(me, 0, -1500, 0);
    stage.put(mate, foe.x + 60, foe.y, 0);
    stage.goes(0.1, still, false);
    expect(fish().has).toBe(who(mate));
  });

  it('is not to be stopped any more once it is on its way up under a planet', () => {
    const planet = stage.has(me.team, 1500);
    grabs();
    Object.assign(fish(), { has: who(foe), gave: -1 });
    const s = Math.sign(planet.x);
    stage.put(foe, planet.x - s * 150, 0, 0);
    stage.put(me, 0, -1500, 0);
    stage.goes(0.1, still, false);
    expect(fish().bound).toBe(me.team);
    stage.put(me, foe.x, foe.y + 50, 0);
    stage.goes(0.3, still, false);
    expect(fish().has).toBe(who(foe));
    stage.goes(1.6, still, false);
    expect(planet.n).toBeLessThan(1200);
  });

  it('takes a great bite out of the planet it is led to, and never eats who brought it there', () => {
    const planet = stage.has(1 - me.team, 2000);
    grabs();
    const { x } = planet;
    const s = Math.sign(x);
    stage.put(me, x - s * 420, 0, x < 0 ? Math.PI : 0, 430);
    kept(
      me,
      3,
      () => null,
      () => (fish().bound === 1 - me.team ? still() : on()),
    );
    expect(me.alive).toBe(true);
    expect(planet.n).toBeLessThan(1500);
    expect(planet.n).toBeGreaterThan(1100);
    expect(fish().bait).toBe('gone');
    stage.goes(1.5, still);
    expect(me.load!.n).toBeGreaterThan(300);
  });

  it('leaves the bait to whoever gets home with it', () => {
    const planet = stage.has(me.team, 300);
    grabs();
    const { x } = planet;
    stage.put(me, x - Math.sign(x) * 260, 0, x < 0 ? Math.PI : 0, 430);
    stage.goes(0.6, on);
    expect(planet.n).toBeGreaterThan(450);
    expect([fish().does, fish().bait]).toEqual(['away', 'gone']);
  });

  it('eats the bait up if whoever had it is blown up and nobody takes it', () => {
    grabs();
    stage.goes(0.8, on);
    stage.game.wreck(me, null);
    stage.goes(0.2, still);
    expect(fish().bait).toBe('lies');
    const { bx, by } = fish();
    stage.goes(7, still);
    expect(fish().bait).toBe('gone');
    expect(off(fish(), { x: bx, y: by })).toBeLessThan(900);
  });

  it('is taken by those nobody drives if they mean to, but not at once, and not by mistake', () => {
    stage.put(me, 0, -1500, 0);
    expect(fish().offers(foe)).toBeNull();
    const by = (): void => {
      stage.put(foe, -80, 0, 0, 430);
      stage.goes(0.3, still, false);
    };
    by();
    expect(fish().bait).toBe('hangs');
    stage.goes(16, still);
    stage.has(me.team, 1500);
    stage.put(foe, -300, 0, 0);
    const is = fish().offers(foe)!;
    expect(is.cubes).toBeGreaterThan(150);
    expect(fish().still(is.x, is.y)).toBe(true);
    by();
    expect(fish().has).toBe(who(foe));
    // then they lead it to what the driver has at home, and the driver's friends are after them
    const to = fish().offers(foe)!;
    expect(off(to, stage.game.bout!.planets[me.team]!)).toBeLessThan(1);
    stage.put(foe, to.x * 0.6, 200, 0);
    stage.put(mate, to.x * 0.7, -200, 0);
    expect(off(fish().offers(mate)!, foe)).toBeLessThan(1);
  });

  it('breaks what stands where it comes up, and leaves a hole that freezes over', () => {
    const { world } = stage.game;
    grabs();
    const at = { x: 0, y: 0 };
    world.near(790, -430, 300, (s) => {
      if (s.model.name.startsWith('snowman')) Object.assign(at, { x: s.x + 40, y: s.y + 40 });
    });
    expect(at.x).not.toBe(0);
    let stood = 0;
    world.near(at.x, at.y, 20, (s) => (stood += s.left));
    kept(me, 8, () => at, still);
    expect(me.alive).toBe(false);
    let left = 0;
    world.near(at.x, at.y, 20, (s) => (left += s.left));
    expect(left).toBeLessThan(stood * 0.8);
    expect(world.wet(at.x, at.y)).toBeGreaterThan(3);
    stage.goes(17, still);
    expect(world.wet(at.x, at.y)).toBe(0);
    expect(world.height(at.x, at.y)).toBe(0);
  });

  it('is gone with its bait when the round is over', () => {
    grabs();
    stage.goes(0.5, on);
    stage.game.bout!.left = 0.05;
    stage.goes(0.3, on);
    expect(fish().bait).toBe('gone');
    stage.goes(4, still);
    expect(fish().does).toBe('away');
  });
});

describe('a hole in the ice', () => {
  const stage = alone('bruiser', 'lake');
  const hole = { x: 300, y: 620, r: 26 };
  const wet = (out = 0): number => stage.game.world.wet(hole.x + hole.r * out, hole.y);

  it('is full of water, gets smaller, and is frozen over', () => {
    stage.put(stage.me, -400, 620, 0);
    expect(wet()).toBe(0);
    stage.game.blast(hole.x, hole.y, 4, hole.r);
    expect(wet()).toBeGreaterThan(5);
    expect(wet(0.8)).toBeGreaterThan(1);
    stage.goes(12.5, still);
    expect(wet()).toBeGreaterThan(3);
    expect(wet(0.8)).toBe(0);
    stage.goes(3.5, still);
    expect(wet()).toBe(0);
  });

  it('waits for whoever is in it', () => {
    const { game } = stage;
    game.blast(hole.x, hole.y, 4, hole.r);
    for (let t = 0; t < 18; t += 0.5) {
      stage.put(stage.me, hole.x, hole.y, 0);
      stage.goes(0.5, still);
    }
    expect(stage.me.wet).toBeGreaterThan(3);
    stage.put(stage.me, -400, 620, 0);
    stage.goes(4.5, still);
    expect(wet()).toBe(0);
  });
});
