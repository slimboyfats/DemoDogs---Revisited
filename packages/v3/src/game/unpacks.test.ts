import { beforeAll, describe, expect, it, test } from 'vitest';
import { LASTS } from './bout';
import type { Game } from './game';
import { blankGame, run } from './testing';
import { EVERYTHING, NEWS, UNPACKED, unpacked } from './unpacks';
import { idle } from './vehicle';

test('each round of somebody new brings one new thing, until all of it is there', () => {
  expect(unpacked(0)).toMatchObject({ wraps: null, first: true, whole: false });
  expect([...unpacked(0).lacks]).toEqual([...NEWS]);
  for (let k = 1; k <= NEWS.length; k++) {
    const box = unpacked(k);
    expect(box.wraps).toBe(NEWS[k - 1]);
    // what is in the present is there, and all that was in one before
    expect([...box.lacks]).toEqual(NEWS.slice(k));
    expect(box.whole).toBe(false);
  }
  expect(unpacked(UNPACKED)).toEqual(EVERYTHING);
  expect(EVERYTHING).toMatchObject({
    ...{ wraps: null, brief: 1, rivals: 1, gives: 0, knocks: 1, whole: true },
  });
  expect(EVERYTHING.lacks.size).toBe(0);
});

test('the first rounds are shorter and easier, and each less so than the one before', () => {
  const rounds = [0, 1, 2, 3].map(unpacked);
  for (const [i, box] of rounds.slice(1).entries()) {
    expect(box.brief).toBeGreaterThan(rounds[i]!.brief);
    expect(box.rivals).toBeGreaterThan(rounds[i]!.rivals);
    expect(box.gives).toBeLessThan(rounds[i]!.gives);
    // (whoever hits somebody for the first time does it gently, and has to see what comes of it)
    expect(box.knocks).toBeGreaterThan(rounds[i]!.knocks);
  }
});

/** A round of somebody who has played so many, from its first moment on. */
function begins(game: Game, rounds: number): void {
  game.unpacks = () => unpacked(rounds);
  game.lineUp('bruiser');
  game.begin(1);
  while (!game.race.running) game.step(idle());
}

describe('a round in the stadium', () => {
  let game: Game;
  beforeAll(() => {
    ({ game } = blankGame('bruiser', undefined, 'arena'));
  });

  it('has no golden bone, nothing out of a crate, no trick and nothing great in the very first', () => {
    begins(game, 0);
    const bout = game.bout!;
    expect(bout.left).toBeCloseTo(LASTS.teams * unpacked(0).brief, 0);
    expect(bout.present).toBeNull();
    expect(bout.throws.may(game.me)).toBe(false);
    // (whoever goes nowhere is not taught anything either)
    const seen = new Set<string>();
    for (let k = 0; k < 40; k++) {
      run(game, 1);
      if (bout.bone && bout.bone.state !== 'none') seen.add('bone');
      if (game.vehicles.some((v) => v.special)) seen.add('arms');
      if (bout.tricks.row(game.me)) seen.add('trick');
      if (bout.twists.on) seen.add('change');
    }
    expect([...seen]).toEqual([]);
  });

  it('has a present before the nose of whoever drives in each of the next ones, with one thing in it', () => {
    for (const [k, is] of NEWS.entries()) {
      begins(game, k + 1);
      const { present } = game.bout!;
      expect(present?.is).toBe(is);
      expect(present?.shut).toBe(true);
      // nobody has it before it is open
      expect(game.lacks(is)).toBe(false);
      for (const later of NEWS.slice(k + 1)) expect(game.lacks(later)).toBe(true);
    }
  });

  it('has none of that with friends, where every phone has to have the same round', () => {
    game.unpacks = () => unpacked(0);
    game.lineUp({ crew: ['bruiser', 'tank'], mine: 0, seed: 5, rivals: 1 });
    for (const is of NEWS) expect(game.lacks(is)).toBe(false);
    expect(game.bout!.present).toBeNull();
    expect(game.bout!.lure).toBeNull();
    expect(game.bout!.left).toBe(LASTS.teams);
  });
});
