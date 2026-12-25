import { beforeEach, describe, expect, it } from 'vitest';
import type { Game } from './game';
import { blankGame } from './testing';
import { Turns } from './turns';
import type { Vehicle } from './vehicle';

const RESTS = { first: 10, driver: 2, others: 5, own: 20 };

describe('whose turn it is', () => {
  let game: Game;
  let turns: Turns;
  let ours: Vehicle[];
  let theirs: Vehicle[];
  const waits = (seconds: number): void => {
    game.race.clock += seconds;
  };
  const sets = (world: 'arena' | 'solo'): void => {
    game = blankGame('bruiser', undefined, world).game;
    game.lineUp('bruiser');
    game.begin(1);
    game.race.clock = 0;
    turns = new Turns(game, game.bout!, RESTS);
    ours = game.vehicles.filter((v) => !v.driven && v.team === game.me.team);
    theirs = game.vehicles.filter((v) => v.team !== game.me.team);
  };
  beforeEach(() => sets('arena'));

  it('is nobody’s at first, and then that of whoever comes', () => {
    expect(turns.worth(ours[0]!)).toBe(0);
    waits(10);
    expect([...ours, ...theirs].map((v) => turns.worth(v))).toEqual(Array(7).fill(1));
  });

  it('is the other side’s next, and of a side that of whoever had the fewest', () => {
    waits(10);
    turns.took(ours[0]!);
    waits(5);
    expect(turns.worth(theirs[0]!)).toBeGreaterThan(1);
    expect(turns.worth(ours[1]!)).toBe(0);
    waits(15);
    // their own turn is some time later, and less keenly
    expect(turns.worth(ours[1]!)).toBeCloseTo(0.55, 6);
    expect(turns.worth(ours[0]!)).toBe(0);
    turns.took(theirs[0]!);
    turns.took(theirs[1]!);
    waits(20);
    expect(turns.worth(ours[0]!)).toBe(0);
    turns.took(ours[1]!);
    turns.took(ours[2]!);
    waits(20);
    // each of them had one by now
    expect(turns.worth(ours[0]!)).toBeGreaterThan(0);
  });

  it('is there soon after whoever drives had it, and whoever is gone keeps nobody waiting', () => {
    waits(10);
    turns.took(game.me);
    waits(2);
    expect(turns.worth(theirs[0]!)).toBeGreaterThan(1);
    turns.took(theirs[0]!);
    waits(20);
    for (const v of theirs.slice(1)) game.wreck(v);
    expect(turns.worth(theirs[0]!)).toBe(1);
  });

  it('goes round among all where everyone is for themselves', () => {
    sets('solo');
    const all = game.vehicles.filter((v) => !v.driven);
    waits(10);
    turns.took(all[0]!);
    waits(20);
    expect(all.map((v) => turns.worth(v))).toEqual([0, 1, 1, 1, 1, 1, 1]);
  });
});
