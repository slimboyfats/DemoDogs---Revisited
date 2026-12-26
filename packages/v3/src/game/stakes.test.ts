import { beforeEach, describe, expect, it } from 'vitest';
import { alone, type Stage } from './testing';
import type { Vehicle } from './vehicle';

const still = {};

describe('what is at stake', () => {
  let stage: Stage;
  let foe: Vehicle;
  const start = (world: 'arena' | 'solo' = 'arena', calm = false): void => {
    stage = alone('bruiser', world);
    stage.game.calm = calm;
    foe = stage.game.vehicles.find((v) => v.team !== stage.me.team)!;
  };
  beforeEach(() => start());
  const who = (v: Vehicle): number => stage.game.vehicles.indexOf(v);
  /** The one here is at home, and stands. */
  const home = (): void => {
    const { x, y } = stage.game.bout!.home(stage.me)!;
    stage.put(stage.me, x, y, 0);
  };
  /** One has had so many off others, late enough in the round to be wanted for it. */
  const robbed = (v: Vehicle, n: number): void => {
    stage.game.race.clock = 30;
    for (let i = 0; i < n; i++) stage.game.bout!.stakes.has(who(v));
    stage.goes(0.6, () => still);
  };

  it('pays more for a lot that is brought home at one go, and nothing for a little', () => {
    const { game, me } = stage;
    const bout = game.bout!;
    const { stakes } = bout;
    expect([100, 499, 500, 900, 5000].map((n) => stakes.pays(n))).toEqual([0, 0, 100, 300, 600]);
    for (const [n, more] of [
      [300, 0],
      [550, 100],
    ] as const) {
      const [planet, was] = [bout.planets[me.team]!, bout.brings[who(me)]!];
      const before = planet.n;
      home();
      stage.loads(me, n);
      const on = me.load!.n;
      stage.goes(4, () => still);
      expect(me.load!.n).toBe(0);
      expect(planet.n - before).toBe(on + more);
      expect(bout.brings[who(me)]! - was).toBe(on + more);
    }
  });

  it('puts a price on whoever robs the others, and whoever strikes them has it', () => {
    const { game, me } = stage;
    const { stakes } = game.bout!;
    robbed(foe, 200);
    expect(stakes.wanted).toBeNull();
    robbed(foe, 300);
    expect(stakes.wanted?.who).toBe(who(foe));
    const { price } = stakes.wanted!;
    expect(price).toBeGreaterThan(150);
    stage.put(me, 0, 0, 0);
    stage.put(foe, 60, 0, 0);
    const had = me.load!.n;
    game.wreck(foe, me);
    expect(stakes.wanted).toBeNull();
    expect(stakes.tales[who(me)]!.prices).toBe(1);
    stage.goes(4, () => still);
    expect(me.load!.n - had).toBeGreaterThan(price * 0.8);
  });

  it('is not lost to a small blow by somebody nobody drives, only to a hard one', () => {
    const { game, me } = stage;
    const { stakes } = game.bout!;
    const mate = game.vehicles.find((v) => v !== me && v.team === me.team)!;
    robbed(foe, 500);
    stakes.struck(foe, mate, 20, 100);
    expect(stakes.wanted?.who).toBe(who(foe));
    stakes.struck(foe, mate, 60, 100);
    expect(stakes.wanted).toBeNull();
    expect(stakes.tales[who(mate)]!.prices).toBe(1);
  });

  it('is had by the one it is on if nobody gets them in time, and not for waiting at home', () => {
    const { game, me } = stage;
    const { stakes } = game.bout!;
    home();
    robbed(me, 500);
    expect(stakes.wanted?.who).toBe(who(me));
    const { left, price } = stakes.wanted!;
    stage.goes(3, () => still);
    expect(stakes.wanted?.left).toBe(left);
    stage.put(me, 0, 0, 0);
    stage.goes(left + 3, () => still);
    expect(stakes.wanted).toBeNull();
    expect(me.load!.n).toBeGreaterThan(price * 0.8);
    expect(game.bout!.stakes.tales[who(me)]!.prices).toBe(1);
  });

  it('is over for one who is struck before there is a price, and never begins near the end', () => {
    const { stakes } = stage.game.bout!;
    robbed(foe, 250);
    stakes.struck(foe, stage.me, 30, 100);
    robbed(foe, 250);
    expect(stakes.wanted).toBeNull();
    stage.game.bout!.left = 20;
    robbed(foe, 500);
    expect(stakes.wanted).toBeNull();
  });

  it('is none of that where rounds are easy to follow: a block is a block', () => {
    start('arena', true);
    const { game, me } = stage;
    const { stakes, planets } = game.bout!;
    expect([500, 900, 5000].map((n) => stakes.pays(n))).toEqual([0, 0, 0]);
    const said: string[] = [];
    game.news.push = (...news) => said.push(...news.map(({ text }) => text));
    robbed(foe, 800);
    expect(stakes.wanted).toBeNull();
    stage.has(foe.team, 900);
    stage.goes(3, () => still);
    stage.has(me.team, 1800);
    stage.goes(3, () => still);
    expect(planets[me.team]!.n).toBeGreaterThan(planets[foe.team]!.n);
    expect(said.filter((s) => /WANTED|LEAD/.test(s))).toEqual([]);
  });

  it('keeps who had how many off whom', () => {
    start('solo');
    const { game, me } = stage;
    stage.put(me, 0, 0, 0);
    stage.put(foe, 60, 0, 0);
    stage.loads(me, 300);
    game.bout!.sheds(me, 100, me.x + 20, me.y, 10, 200, foe, 1);
    const { tales } = game.bout!.stakes;
    expect(tales[who(foe)]!.from[who(me)]).toBe(100);
    expect(tales[who(foe)]!.hit).toBe(100);
    expect(tales[who(me)]!.from[who(foe)]).toBe(0);
  });
});
