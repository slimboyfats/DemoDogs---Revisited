import { describe, expect, it } from 'vitest';
import { airOf } from '../world/worlds';
import type { WorldName } from '../world/worlds';
import type { Game } from './game';
import { blankGame, run } from './testing';
import { AT, ONCE, type Twist } from './twists';

/** A round of its own with that in it, right up to it. */
function upTo(twist: readonly string[], world: WorldName = 'arena', calm = true): Game {
  const { game } = blankGame('bruiser', undefined, world);
  Object.assign(game, { twist, calm, bones: false });
  game.lineUp('bruiser');
  game.begin(1);
  game.race.clock = 0;
  run(game, 0.1);
  const bout = game.bout!;
  bout.left = (calm ? ONCE : AT)[bout.rules][0]! + 3.5;
  for (let i = 0; i < 80 && !bout.twists.on; i++) run(game, 0.1);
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
  it.each([
    ['one', true, 1],
    ['two where all of it comes at once', false, 2],
  ])('has %s, another than in the round before, and all of them sooner or later', (_, calm, n) => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    game.calm = calm;
    const all = deals(game, 28 / n);
    for (const [i, some] of all.entries()) {
      expect(new Set(some).size).toBe(n);
      for (const t of some) expect(all[i - 1] ?? []).not.toContain(t);
    }
    expect([...new Set(all.flat())].sort()).toEqual(
      ['arms', 'boost', 'moon', 'rain', 'raid'].sort(),
    );
  });

  it('has one for a round where there is little to choose from, too', () => {
    const { game } = blankGame('bruiser', undefined, 'moon-solo');
    for (const some of deals(game, 5)) {
      expect(some).toHaveLength(1);
      expect(some).not.toContain('raid');
      expect(some).not.toContain('moon');
    }
  });

  it('waits until the golden bone is gone, and a while more, but not until the end', () => {
    for (const [world, goes, comes] of [
      ['arena', 60, true],
      ['arena', 44, false],
      // nothing counts double there
      ['solo', 42, true],
      ['solo', 36, false],
    ] as const) {
      const { game } = blankGame('bruiser', undefined, world);
      game.twist = ['boost'];
      game.lineUp('bruiser');
      game.begin(1);
      // nobody goes for it
      Object.assign(game, { drivers: [] });
      game.race.clock = 0;
      run(game, 0.1);
      const twists = game.bout!.twists;
      const bone = game.bout!.bone!;
      game.bout!.left = bone.next = 72.1;
      run(game, 0.3);
      expect(bone.out).toBe(true);
      while (game.bout!.left > goes) {
        Object.assign(bone, { age: 1 });
        run(game, 0.5);
        expect(twists.on).toBe(null);
      }
      // it is out of the way, and the next one is not due yet
      Object.assign(bone, { state: 'none', next: 0 });
      run(game, 5);
      expect(twists.on).toBe(null);
      run(game, 2);
      expect(twists.on).toBe(comes ? 'boost' : null);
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
    expect(game.bout!.left).toBeGreaterThan(44);
  });

  it('is the first of two early on, where all of it comes at once', () => {
    const game = upTo(['boost'], 'arena', false);
    expect(game.bout!.twists.on).toBe('boost');
    expect(game.bout!.left).toBeGreaterThan(90);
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
