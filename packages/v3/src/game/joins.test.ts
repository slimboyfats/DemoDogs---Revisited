import { describe, expect, it } from 'vitest';
import type { Game } from './game';
import { MAKES } from './garage';
import { blankGame, run } from './testing';
import type { ArenaName } from '../world/worlds';

/** The first screen in an arena, on a phone that has builders, or on one that has none. */
function opened(world: ArenaName, many = true): Game {
  const { game } = blankGame('bruiser', undefined, world);
  if (many) Object.defineProperty(game.pool, 'many', { get: () => true });
  game.lineUp('bruiser');
  return game;
}

describe('what one picked joins its side as one presses PLAY', () => {
  it('is in its colours within half a second, whatever it is, and drives in them', () => {
    const game = opened('arena');
    for (const make of MAKES) {
      game.lineUp(make);
      const own = game.me.stock;
      const side = game.painted(game.me);
      expect(own).not.toBe(side);
      const secs = game.joins.begins();
      expect(secs).toBeGreaterThan(0);
      expect(secs).toBeLessThan(0.5);
      run(game, 0.2);
      // half of it has turned over, and pressing once more changes nothing
      expect(game.me.stock).toBe(own);
      expect(game.joins.begins()).toBeLessThan(secs);
      run(game, 0.5);
      expect(game.me.stock).toBe(side);
      expect(game.joins.begins()).toBe(0);
      game.begin(1);
      expect(game.me.stock).toBe(side);
    }
  });

  it('is let be if another one is picked meanwhile', () => {
    const game = opened('arena');
    game.joins.begins();
    run(game, 0.1);
    game.lineUp('tank');
    run(game, 1);
    expect(game.me.stock).not.toBe(game.painted(game.me));
  });

  it('is nothing to wait for where there are no sides, or no blocks of it yet', () => {
    expect(opened('solo').joins.begins()).toBe(0);
    expect(opened('arena', false).joins.begins()).toBe(0);
  });
});
