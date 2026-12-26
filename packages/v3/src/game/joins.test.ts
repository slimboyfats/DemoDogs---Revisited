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
  it('is in its colours within half a second and drives in them, if its own are too like a side’s', () => {
    const game = opened('arena');
    const turned = MAKES.filter((make) => {
      game.lineUp(make);
      const own = game.me.stock;
      const side = game.painted(game.me);
      const secs = game.joins.begins();
      if (own === side) {
        // it keeps its own paint all through the round, and nobody waits for anything
        expect(secs).toBe(0);
        return false;
      }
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
      return true;
    });
    // orange is them, and blue all of us
    expect(turned).toEqual(['mule', 'hauler']);
  });

  it('is let be if another one is picked meanwhile', () => {
    const game = opened('arena');
    game.lineUp('mule');
    expect(game.joins.begins()).toBeGreaterThan(0);
    run(game, 0.1);
    game.lineUp('hauler');
    run(game, 1);
    expect(game.me.stock).not.toBe(game.painted(game.me));
  });

  it('is nothing to wait for where there are no sides, or no blocks of it yet', () => {
    for (const game of [opened('solo'), opened('arena', false)]) {
      game.lineUp('mule');
      expect(game.joins.begins()).toBe(0);
    }
  });
});
