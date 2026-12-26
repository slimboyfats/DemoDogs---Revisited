import { beforeAll, describe, expect, it } from 'vitest';
import type { Game } from './game';
import { blankGame, run } from './testing';
import { NEWS, unpacked, type New } from './unpacks';
import { idle, type Controls } from './vehicle';

/** The round that brings this, as the lights go green, with nobody else about. */
function brings(game: Game, is: New): void {
  game.unpacks = () => unpacked(NEWS.indexOf(is) + 1);
  game.lineUp('bruiser');
  game.begin(1);
  while (!game.race.running) game.step(idle());
}

/** Whoever drives goes that way until it is open, for so many seconds at the most: how many it took. */
function opens(game: Game, hands: Partial<Controls>, most = 6): number {
  const { present } = game.bout!;
  const from = game.race.clock;
  while (present!.shut && game.race.clock < from + most) run(game, 0.1, hands);
  return present!.shut ? Infinity : game.race.clock - from;
}

describe('the present of a round', () => {
  let game: Game;
  beforeAll(() => {
    ({ game } = blankGame('bruiser', undefined, 'arena'));
  });

  it('is open two seconds after the start if one only drives on, and the golden bone is on the roof', () => {
    brings(game, 'bone');
    const { bone } = game.bout!;
    expect(bone!.state).toBe('none');
    expect(opens(game, { gas: 1 })).toBeLessThan(2);
    run(game, 1, { gas: 1 });
    expect(bone!.holder).toBe(game.me);
    // and what it was made of is theirs
    expect(game.me.load!.n).toBeGreaterThan(40);
  });

  it('has a missile in it, or the trick, or a heap of blocks to throw', () => {
    brings(game, 'arms');
    expect(game.me.special).toBeNull();
    opens(game, { gas: 1 });
    expect(game.me.special?.kind).toBe('missile');

    brings(game, 'trick');
    expect(game.bout!.present!.holds('trick')).toBe(true);
    opens(game, { gas: 1 });
    expect(game.bout!.present!.holds('trick')).toBe(false);
    expect(game.bout!.tricks.ready(game.me)).toBe(true);

    brings(game, 'throw');
    opens(game, { gas: 1 });
    run(game, 1.5, { gas: 1 });
    expect(game.me.load!.n).toBeGreaterThan(300);
    expect(game.bout!.throws.may(game.me)).toBe(true);
  });

  it('has a mate on a leash in it: there is no line before that, and none of the others has a job', () => {
    brings(game, 'bone');
    expect(game.bout!.leashes).toBeNull();
    expect(game.jobbed).toBe(false);
    brings(game, 'leash');
    const { leashes, wings } = game.bout!;
    const { me, vehicles } = game;
    // the mate is near enough all the while
    const mate = vehicles.find((v) => v !== me && v.team === me.team)!;
    const beside = (seconds: number): void => {
      for (let i = 0; i < seconds * 120; i++) {
        const [x, y] = [me.x, me.y - 170];
        if (wings.of(vehicles.indexOf(mate)) === me) Object.assign(mate, { x, y, a: me.a });
        game.step(idle());
      }
    };
    Object.assign(me, { x: -600, y: 700, a: 0 });
    beside(1);
    expect(game.bout!.present!.shut).toBe(true);
    expect(leashes!.of(me)).toBeNull();
    game.race.clock = 41;
    beside(1);
    expect(game.bout!.present!.shut).toBe(false);
    expect(leashes!.of(me)).not.toBeNull();
    expect(game.jobbed).toBe(true);
  });

  it('has blocks and boost in it for a road, and one jump later whoever drives is on that', () => {
    brings(game, 'bone');
    expect(game.bout!.roads.none).toBe(true);
    brings(game, 'road');
    const { me } = game;
    expect(game.bout!.roads.none).toBe(false);
    opens(game, { gas: 1, boost: true });
    expect(me.boost).toBeGreaterThan(0.9);
    run(game, 1.2, { gas: 1 });
    expect(me.load!.n).toBeGreaterThan(150);
    run(game, 0.1, { gas: 1, jump: true });
    run(game, 0.8, { gas: 1, boost: true });
    expect(me.road).not.toBeNull();
    expect(me.up).toBeGreaterThan(40);
  });

  it('comes after whoever went by it, and stands before them there', () => {
    brings(game, 'arms');
    const { me } = game;
    const { arena, present } = game.bout!;
    const [x, y] = [600, -900];
    Object.assign(me, { x, y, a: 0, vx: 0, vy: 0 });
    run(game, 4);
    const at = (present as unknown as { at: readonly number[] }).at as [number, number, number];
    const [dx, dy] = [at[0] - me.x, at[1] - me.y];
    expect(present!.shut).toBe(true);
    expect(Math.hypot(dx, dy)).toBeLessThan(500);
    expect(dx).toBeGreaterThan(100);
    expect(arena.inside(at[0], at[1])).toBeGreaterThan(50);
    // and it can be had there
    run(game, 3, { gas: 1, want: Math.atan2(dy, dx) });
    expect(present!.shut).toBe(false);
  });

  it('opens by itself for whoever never gets there', () => {
    brings(game, 'arms');
    game.bout!.present!.step(0);
    game.race.clock = 39;
    run(game, 0.5);
    expect(game.bout!.present!.shut).toBe(true);
    run(game, 1.5);
    expect(game.bout!.present!.shut).toBe(false);
  });
});
