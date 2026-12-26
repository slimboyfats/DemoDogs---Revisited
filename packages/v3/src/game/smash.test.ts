import { beforeEach, describe, expect, it } from 'vitest';
import { CHAINS } from './chains';
import { DEBTS } from './debts';
import { alone } from './testing';
import type { Vehicle } from './vehicle';

const stage = alone('bruiser');
const { game } = stage;
const bout = (): NonNullable<typeof game.bout> => game.bout!;
const foes = (): Vehicle[] => game.vehicles.filter((v) => bout().foes(stage.me, v));

/** One runs into another that stands about pointing that way: how many cubes come off that one. */
function takes(points: number, speed = 520, by = stage.me, on = foes()[0]!): number {
  stage.put(by, 0, 700, 0, speed);
  stage.put(on, 40, 700, points, 0);
  const had = on.load!.n;
  bout().rammed(by, on, 20, 700, 10, speed, [speed, 0]);
  return had - on.load!.n;
}

/** Nothing of the last smash counts any more. */
function rests(): void {
  stage.goes(CHAINS.lasts + 0.5, () => ({}));
}

describe('a hard smash', () => {
  beforeEach(() => {
    stage.again('bruiser');
    stage.loads(foes()[0]!, 1000);
  });

  it('takes the more the better it is aimed, and never more than 70 per cent', () => {
    const off: number[] = [];
    for (const points of [Math.PI, Math.PI / 2, 0]) {
      stage.again('bruiser');
      stage.loads(foes()[0]!, 1000);
      off.push(takes(points, 330));
    }
    const [front, side, back] = off as [number, number, number];
    expect(front).toBeGreaterThan(100);
    expect(side).toBeGreaterThan(front * 1.4);
    expect(back).toBeGreaterThan(side);
    stage.again('bruiser');
    stage.loads(foes()[0]!, 1000);
    expect(takes(0, 1500)).toBeLessThanOrEqual(700);
  });

  it('is none if one is only bumped, or rubbed along', () => {
    expect(takes(Math.PI / 2, 150)).toBe(0);
    const [me, foe] = [stage.me, foes()[0]!];
    stage.put(me, 0, 700, Math.PI / 2, 500);
    stage.put(foe, 40, 700, Math.PI / 2, 500);
    bout().rammed(me, foe, 20, 700, 10, 300, [300, 0]);
    expect(foe.load!.n).toBe(1000);
  });

  it('nose to nose costs the slower one, and the faster one nothing', () => {
    const [me, foe] = [stage.me, foes()[0]!];
    stage.loads(me, 1000);
    for (const [mine, its] of [
      [450, 150],
      [150, 450],
    ] as const) {
      const had = [me.load!.n, foe.load!.n] as const;
      stage.put(me, 0, 700, 0, mine);
      stage.put(foe, 40, 700, Math.PI, its);
      bout().rammed(me, foe, 20, 700, 10, mine + its, [mine, its]);
      const lost = [had[0] - me.load!.n, had[1] - foe.load!.n] as const;
      expect(lost[mine > its ? 0 : 1]).toBe(0);
      expect(lost[mine > its ? 1 : 0]).toBeGreaterThan(100);
      rests();
    }
  });

  it('sends off whoever was struck, and whoever did it goes on', () => {
    const [me, foe] = [stage.me, foes()[0]!];
    stage.put(me, 0, 700, 0, 450);
    stage.put(foe, 60, 700, Math.PI / 2, 0);
    for (let i = 0; i < 60 && foe.load!.n === 1000; i++)
      stage.goes(1 / 120, () => ({ gas: 1 }), false);
    expect(foe.load!.n).toBeLessThan(800);
    expect(me.vx).toBeGreaterThan(180);
    expect(foe.vx).toBeGreaterThan(me.vx);
  });
});

describe('one smash after another', () => {
  beforeEach(() => stage.again('bruiser'));

  it('is worth twice as much, then three times, and no more than that', () => {
    const who = game.who(stage.me);
    const { chains } = bout();
    const worth: number[] = [];
    for (let i = 0; i < 5; i++) {
      chains.foe(stage.me, 10);
      worth.push(chains.now(who));
      stage.goes(1, () => ({}));
    }
    expect(worth).toEqual([1, 2, 3, 3, 3]);
    rests();
    expect(chains.now(who)).toBe(1);
    expect(chains.foe(stage.me, 10)).toBe(0);
  });

  it('counts what goes at one blow once, and is the same for those that nobody drives', () => {
    const { chains } = bout();
    const foe = foes()[0]!;
    for (let i = 0; i < 4; i++) chains.foe(foe, 10);
    expect(chains.now(game.who(foe))).toBe(1);
    stage.goes(1, () => ({}));
    expect(chains.foe(foe, 1000)).toBe(CHAINS.more);
    expect(chains.now(game.who(stage.me))).toBe(1);
  });

  it('has more cubes in a thing, once for each', () => {
    const { chains, scrap } = bout();
    const things: Parameters<typeof scrap.worth>[0][] = [];
    game.world.near(0, 0, 1e4, (s) => {
      if (s.model.name === 'crate') things.push(s);
    });
    const [one, two] = things;
    const was = scrap.worth(two!);
    expect(chains.thing(stage.me, one!)).toBeCloseTo(was);
    stage.goes(1, () => ({}));
    expect(chains.thing(stage.me, two!)).toBeCloseTo(was);
    expect(scrap.worth(two!)).toBeCloseTo(was * 2);
    expect(chains.thing(stage.me, two!)).toBe(0);
    expect(scrap.worth(two!)).toBeCloseTo(was * 2);
  });
});

describe('whoever was robbed', () => {
  beforeEach(() => stage.again('bruiser'));

  it('sees who has it for a while, and has more of it back with a smash', () => {
    const [me, foe] = [stage.me, foes()[0]!];
    const { debts } = bout();
    stage.loads(me, 1000);
    stage.loads(foe, 1000);
    const usual = takes(Math.PI / 2, 250);
    rests();
    stage.loads(foe, usual);
    expect(debts.robber(me)).toBeNull();
    takes(Math.PI / 2, 520, foe, me);
    expect(bout().robber).toBe(foe);
    expect(takes(Math.PI / 2, 250)).toBeGreaterThan(usual * 1.3);
    expect(debts.robber(me)).toBeNull();
    expect(debts.paid(game.who(me), game.who(foe))).toBe(true);
  });

  it('is not told of what was hardly anything, or is at the other end of the pitch', () => {
    const robber = (n: number, far: number): Vehicle | null => {
      stage.again('bruiser');
      const [me, foe] = [stage.me, foes()[0]!];
      stage.put(me, 0, 0, 0);
      stage.put(foe, far, 0, 0);
      bout().debts.owes(me, foe, n);
      return bout().robber;
    };
    expect(robber(200, 700)).toBe(foes()[0]);
    expect(robber(200, 1100)).toBeNull();
    expect(robber(90, 300)).toBeNull();
    // each is told of where there is more to follow
    game.calm = false;
    expect(robber(90, 1100)).toBe(foes()[0]);
    game.calm = true;
  });

  it('has to be quick about it', () => {
    const [me, foe] = [stage.me, foes()[0]!];
    stage.loads(me, 1000);
    takes(Math.PI / 2, 520, foe, me);
    stage.goes(DEBTS.lasts + 2, () => ({}));
    expect(bout().robber).toBeNull();
  });
});
