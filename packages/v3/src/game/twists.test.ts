import { describe, expect, it } from 'vitest';
import { airOf } from '../world/worlds';
import type { WorldName } from '../world/worlds';
import type { Game } from './game';
import { blankGame, run } from './testing';
import type { Twist } from './twists';

/** A round of its own with those two in it, right up to the first of them. */
function upTo(twist: readonly string[], world: WorldName = 'arena'): Game {
  const { game } = blankGame('bruiser', undefined, world);
  game.twist = twist;
  game.lineUp('bruiser');
  game.begin(1);
  game.race.clock = 0;
  run(game, 0.1);
  game.bout!.left = game.bout!.teams ? 96.5 : 85.5;
  for (let i = 0; i < 80 && !game.bout!.twists.on; i++) run(game, 0.1);
  return game;
}

/** What comes up in so many rounds, one after another. */
function deals(game: Game, rounds: number): Twist[][] {
  return Array.from({ length: rounds }, () => {
    game.lineUp('bruiser');
    game.begin(1);
    game.race.clock = 0;
    run(game, 0.05);
    return [...game.twisted];
  });
}

describe('twists', () => {
  it('two others come up than in the round before, and all of them sooner or later', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    const all = deals(game, 14);
    for (const [i, two] of all.entries()) {
      expect(new Set(two).size).toBe(2);
      for (const t of two) expect(all[i - 1] ?? []).not.toContain(t);
    }
    expect([...new Set(all.flat())].sort()).toEqual(
      ['arms', 'boost', 'moon', 'rain', 'raid'].sort(),
    );
  });

  it('has two for a round where there is little to choose from', () => {
    const { game } = blankGame('bruiser', undefined, 'moon-solo');
    for (const two of deals(game, 5)) {
      expect(new Set(two).size).toBe(2);
      expect(two).not.toContain('raid');
      expect(two).not.toContain('moon');
    }
  });

  it('is told first, goes on for a while, and is over well before the end', () => {
    const game = upTo(['boost']);
    const { twists } = game.bout!;
    expect([twists.on, twists.is('boost'), twists.name]).toEqual(['boost', false, 'ENDLESS BOOST']);
    expect(twists.urges).not.toBe('');
    run(game, 3, { gas: 1, boost: true });
    expect(twists.is('boost')).toBe(true);
    expect(game.me.boost).toBeGreaterThan(0.98);
    run(game, 17);
    expect(twists.on).toBe(null);
    expect(game.bout!.left).toBeGreaterThan(70);
  });

  it('pulls as hard as ever once the moon jumps are over, and in the next round', () => {
    const game = upTo(['moon']);
    run(game, 3);
    expect(game.world.air.slams).toBe(true);
    expect(game.me.tuned!.air).toBe(game.world.air);
    game.lineUp('bruiser');
    expect(game.world.air).toBe(airOf('arena'));
    const other = upTo(['moon']);
    run(other, 19);
    expect(other.world.air).toBe(airOf('arena'));
    expect(other.me.tuned!.air).toBe(airOf('arena'));
  });

  it('has nobody safe at home while the domes are down, but one still brings things there', () => {
    const game = upTo(['raid']);
    run(game, 3);
    const { bout, me } = game as Game & { bout: NonNullable<Game['bout']> };
    const home = bout.home(me)!;
    expect(bout.housed(me, home.x, home.y)).toBe(false);
    expect(bout.domed(me, home.x, home.y)).toBe(true);
    Object.assign(me, { x: home.x, y: home.y, vx: 0, vy: 0 });
    for (let i = 0; i < 60; i++) me.load!.takes(me, 3, i, me.x, me.y, 20);
    const had = bout.brings[game.who(me)]!;
    run(game, 0.6);
    expect(bout.brings[game.who(me)]).toBeGreaterThan(had);
  });

  it('gives everybody the same thing again as soon as it is spent', () => {
    const game = upTo(['arms', 'wave']);
    run(game, 3);
    expect(game.bout!.twists.armed).toBe('wave');
    expect(game.me.special?.kind).toBe('wave');
    game.arms.give(game.me, 'laser');
    expect(game.me.special?.kind).toBe('wave');
    game.me.special = null;
    run(game, 1.6);
    if (game.me.alive) expect(game.me.special).toMatchObject({ kind: 'wave' });
  });

  it('lets it rain blocks in one place', () => {
    const game = upTo(['rain'], 'solo');
    const { twists, scrap } = game.bout!;
    const at = twists.rain!;
    expect(game.bout!.arena.inside(at.x, at.y)).toBeGreaterThan(100);
    expect(game.bout!.gold).toMatchObject({ x: at.x, y: at.y });
    // what lies about, and what they have picked up of it by then
    const all = (): number => game.vehicles.reduce((n, v) => n + (v.load?.n ?? 0), scrap.n);
    const had = all();
    run(game, 5);
    expect(all()).toBeGreaterThan(had + 200);
  });
});
