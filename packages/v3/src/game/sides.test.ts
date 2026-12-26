import { beforeAll, describe, expect, it } from 'vitest';
import { M } from '../engine/materials';
import { STEP } from './game';
import type { Make } from './garage';
import { tinted } from './sides';
import { alone, member, type Stage } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';

const CREW: readonly Make[] = ['bruiser', 'skitter'];
const hands = (n: number, k: number): Controls => ({
  ...idle(),
  want: Math.floor(n / 90) * (k ? 0.9 : -0.7),
  gas: 1,
  boost: n % 400 < 160,
  jump: n % 300 < 20,
});

describe('whose something is, where two sides play', () => {
  let stage: Stage;
  beforeAll(() => {
    stage = alone('bruiser', 'gulch');
  });

  /** In whose colours a vehicle is painted: 0, 1, or its own. */
  const coat = (v: Vehicle): number | 'own' => {
    const { stocks } = stage.game;
    const make = v.name as Make;
    if (v.stock === stocks.there(make)) return 'own';
    return [0, 1].find((k) => v.stock === stocks.there(make, k))!;
  };
  /** And in whose it should be: whoever plays here has what they picked. */
  const due = (v: Vehicle): number | 'own' => (v === stage.game.me ? 'own' : v.team);

  /** A round of two who play together against others, twelve seconds of it. */
  const round = (sides: boolean): number => {
    const { game } = stage;
    game.stocks.sides = sides;
    game.lineUp({ crew: CREW, mine: 0, seed: 5, rivals: 1 });
    game.begin(1);
    for (let i = 0; i < 12 / STEP; i++) {
      if (i === 700) game.wreck(member(game, 1), member(game, 0));
      game.step(CREW.map((_, k) => hands(i, k)));
      game.news.length = game.noises.length = 0;
    }
    return game.print;
  };

  it('people wear their own colours till the round begins; then all but the one here have those of their side', () => {
    const { game } = stage;
    game.lineUp({ crew: CREW, mine: 0, seed: 3, rivals: 1 });
    expect(CREW.map((_, k) => coat(member(game, k)))).toEqual(['own', 'own']);
    game.begin(1);
    expect(game.vehicles.map(coat)).toEqual(game.vehicles.map(due));
    expect(coat(member(game, 1))).toBe(0);
    expect(new Set(game.vehicles.map((v) => v.team))).toEqual(new Set([0, 1]));
  });

  it('whoever picked something that is orange or blue by itself has the colours of their side too', () => {
    const { game } = stage;
    const begins = (make: Make): number | 'own' => {
      game.lineUp({ crew: [make, 'skitter'], mine: 0, seed: 3, rivals: 1 });
      game.begin(1);
      return coat(game.me);
    };
    expect((['mule', 'hauler', 'wasp'] as const).map(begins)).toEqual([0, 0, 'own']);
    game.stocks.mine = false;
    expect(begins('wasp')).toBe(0);
    game.stocks.mine = true;
  });

  it('is only to be looked at: a round goes the same way without', () => {
    const painted = round(true);
    // whoever was blown up is back in the same colours
    expect(stage.game.vehicles.map(coat)).toEqual(stage.game.vehicles.map(due));
    expect(round(false)).toBe(painted);
    expect(new Set(stage.game.vehicles.map(coat))).toEqual(new Set(['own']));
    stage.game.stocks.sides = true;
  });

  it('a cube is in the colour of whoever has it, dark and light as it was, and of the trim', () => {
    const { sides, me } = stage.game;
    const dye = sides.of(me);
    expect(dye).toBe(sides.home(me.team));
    const all = [M.red, M.black, M.white].map((m) => tinted(dye, m));
    expect(all).toEqual([M.sideBlue, M.sideBlueDark, M.sideBlueLight]);
    expect(tinted(dye, M.red, 1)).toBe(M.white);
    expect(tinted(sides.home(1), M.red, 1)).toBe(M.black);
    // some are lighter than they were, or a heap of what was all alike would be one lump
    const lighter = [M.red, M.black, M.white].map((m) => tinted(dye, m, 2));
    expect(lighter).toEqual([M.sideBlueLight, M.sideBlue, M.sideBlueLight]);
    // and what is nobody's is what it is
    expect(tinted(null, M.red, 1)).toBe(M.red);
  });
});

it('where everyone is for themselves nobody is painted, and a pile is in the colour of what one drives', () => {
  const { game } = alone('bruiser', 'gulch-solo');
  const { sides, stocks, me } = game;
  expect(me.stock).toBe(stocks.there('bruiser'));
  expect(sides.livery(me.team)).toBeNull();
  expect(tinted(sides.of(me), M.white)).toBe(M.petalRed);
  // one tells piles apart by whose they are, and there is no side to have a pattern
  expect(tinted(sides.of(me), M.blue, 1)).toBe(M.red);
});
