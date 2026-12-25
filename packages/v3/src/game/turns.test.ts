import { beforeEach, describe, expect, it } from 'vitest';
import type { Game } from './game';
import { blankGame } from './testing';
import { spares, Turns } from './turns';
import type { Vehicle } from './vehicle';

const RESTS = { first: 10, driver: 2, others: 5, own: 20 };

describe('whose turn it is', () => {
  let game: Game;
  let turns: Turns;
  let ours: Vehicle[];
  let theirs: Vehicle[];
  /** Those who would not go. */
  let busy: Vehicle[];
  const waits = (seconds: number): void => {
    game.race.clock += seconds;
  };
  const worth = (all: readonly Vehicle[]): number[] => all.map((v) => turns.worth(v));
  /** Whose it is of those, if it is anybody's. */
  const whose = (all: readonly Vehicle[]): Vehicle | undefined => {
    const those = all.filter((v) => turns.worth(v) > 0);
    expect(those.length).toBeLessThan(2);
    return those[0];
  };
  const sets = (world: 'arena' | 'solo'): void => {
    game = blankGame('bruiser', undefined, world).game;
    game.lineUp('bruiser');
    game.begin(1);
    game.race.clock = 0;
    busy = [];
    turns = new Turns(game, game.bout!, RESTS, (v) => !busy.includes(v));
    ours = game.vehicles.filter((v) => !v.driven && v.team === game.me.team);
    theirs = game.vehicles.filter((v) => v.team !== game.me.team);
  };
  beforeEach(() => sets('arena'));

  it('is nobody’s at first, and then that of one of each side', () => {
    expect(whose(game.vehicles)).toBeUndefined();
    waits(10);
    expect(worth([whose(ours)!, whose(theirs)!])).toEqual([1, 1]);
    // never that of one who drives: they may have it at any time
    expect(turns.worth(game.me)).toBe(0);
  });

  it('is somebody else’s if one does not get to it, or would not go any more', () => {
    waits(10);
    const all = new Set<Vehicle>();
    for (let i = 0; i < 30; i++) {
      const is = whose(theirs)!;
      waits(5);
      expect(whose(theirs)).toBe(is);
      all.add(is);
      waits(8);
    }
    expect(all.size).toBe(theirs.length);
    const is = whose(theirs)!;
    busy = [is];
    const next = whose(theirs)!;
    expect(next).not.toBe(is);
    game.wreck(next);
    expect([is, next]).not.toContain(whose(theirs));
    busy = theirs;
    expect(whose(theirs)).toBeUndefined();
  });

  it('is the other side’s next, and of a side that of one who had the fewest', () => {
    waits(10);
    turns.took(ours[0]!);
    waits(5);
    expect(turns.worth(whose(theirs)!)).toBeGreaterThan(1);
    expect(whose(ours)).toBeUndefined();
    waits(15);
    // their own turn is some time later, and less keenly
    const next = whose(ours)!;
    expect(next).not.toBe(ours[0]);
    expect(turns.worth(next)).toBeCloseTo(0.55, 6);
    turns.took(theirs[0]!);
    turns.took(theirs[1]!);
    turns.took(next);
    waits(20);
    const last = whose(ours)!;
    expect([ours[0], next]).not.toContain(last);
    turns.took(last);
    waits(20);
    // each of them had one by now
    expect(whose(ours)).toBeDefined();
  });

  it('is there soon after whoever drives had it, and whoever is gone keeps nobody waiting', () => {
    waits(10);
    turns.took(game.me);
    waits(2);
    expect(turns.worth(whose(theirs)!)).toBeGreaterThan(1);
    turns.took(theirs[0]!);
    waits(20);
    for (const v of theirs.slice(1)) game.wreck(v);
    expect(turns.worth(theirs[0]!)).toBe(1);
  });

  it('goes round among all where everyone is for themselves', () => {
    sets('solo');
    const all = game.vehicles.filter((v) => !v.driven);
    waits(10);
    const had = all.map(() => {
      const is = whose(all)!;
      turns.took(is);
      waits(20);
      return is;
    });
    expect(new Set(had).size).toBe(all.length);
  });

  it('leaves a new one to whoever drives and is about there, for a while', () => {
    const { x, y } = game.me;
    expect(spares(game, x + 900, y, 3)).toBe(true);
    expect(spares(game, x + 900, y, 15)).toBe(false);
    expect(spares(game, x, y + 1600, 3)).toBe(false);
    // whoever is gone is not waited for
    game.wreck(game.me);
    expect(spares(game, x + 900, y, 3)).toBe(false);
  });
});
