import { describe, expect, it } from 'vitest';
import { CUTS, type Stacks } from './stacks';
import { alone, blankGame, party, thumb, type Stage } from './testing';
import type { ArenaName } from '../world/worlds';
import type { Make } from './garage';
import { idle } from './vehicle';

/** A round that is over in a moment, everybody having some. */
function over(make: Make, world: ArenaName, most = 0): Stage {
  const stage = alone(make, world);
  const { game } = stage;
  const { bout, vehicles } = game;
  if (bout!.teams) for (const t of [0, 1]) stage.has(t, 300 + 400 * Number(t === most));
  else
    for (const [i, v] of vehicles.entries()) stage.loads(v, 60 + 40 * i + 500 * Number(i === most));
  bout!.left = 0.01;
  return stage;
}
const steps = ({ game }: Pick<Stage, 'game'>, seconds: number, each?: () => void): void => {
  for (let i = 0; i < seconds * 120; i++) {
    game.step(idle());
    game.news.length = game.noises.length = 0;
    each?.();
  }
};
/** On screens of these shapes: the phone on its side in the Claude app and in a browser, a bigger one,
 * held upright, a window at a desk. */
const SHAPES = [750 / 290, 771 / 306, 986 / 443, 394 / 712, 16 / 9];

describe('how a round came out', () => {
  it('is shown a moment after the time is up, and nothing of the round goes on meanwhile', () => {
    const stage = over('bruiser', 'arena');
    const { game } = stage;
    steps(stage, 0.5);
    expect(game.bout!.over).toBe(true);
    expect(game.stacks).toBeNull();
    steps(stage, CUTS);
    expect(game.stacks).not.toBeNull();
    const [score, places] = [game.bout!.score(0), game.vehicles.map((v) => [v.x, v.y, v.z])];
    steps(stage, 3);
    expect(game.bout!.score(0)).toBe(score);
    expect(game.vehicles.map((v) => [v.x, v.y, v.z])).toEqual(places);
    expect(game.stacks!.won).toBeGreaterThan(0);
  });

  it('is gone with the next round', () => {
    const stage = over('wasp', 'solo');
    const { game } = stage;
    steps(stage, 3);
    game.lineUp('wasp');
    expect(game.stacks).toBeNull();
    game.begin(1);
    steps(stage, 5);
    expect(game.stacks).toBeNull();
    expect(game.bout!.over).toBe(false);
  });

  it('can be skipped, and then one sees at once who has won', () => {
    const stage = over('tank', 'solo', 2);
    const { game } = stage;
    steps(stage, CUTS + 0.6);
    game.stacks!.skip();
    steps(stage, 0.1);
    expect(game.stacks!.won).toBeGreaterThan(0);
    expect(game.stacks!.rises.won).toBe(2);
    // whoever has seen it skips nothing any more
    const { t } = game.stacks!;
    game.stacks!.skip();
    expect(game.stacks!.t).toBe(t);
  });

  it.each([
    ['arena', 'mech', 1],
    ['arena', 'bigpaw', 0],
    ['solo', 'mech', 7],
    ['moon-solo', 'puffer', 3],
  ] as const)('has all of them in the picture on any screen: %s, %s', (world, make, most) => {
    const stage = over(make, world, most);
    const { game } = stage;
    steps(stage, 0.4 + CUTS + 3.5);
    const { cast, foot, rises }: Stacks = game.stacks!;
    const { finery, pups, bout, vehicles } = game;
    // for a while: they hop
    for (let i = 0; i < 40; i++) {
      steps(stage, 0.05);
      const shape = SHAPES[i % SHAPES.length]!;
      game.draw(game.camera(shape));
      for (const [k, v] of cast.entries()) {
        const [u, down] = game.view.spot(v.x, v.y, v.z + 20);
        expect(u).toBeGreaterThan(0);
        expect(u).toBeLessThan(shape < 1 ? 1 : 0.65);
        expect(down).toBeLessThan(0.8);
        // with its dog, and what that has on its head; a mech is on its heels
        const glad = rises.won === (bout!.teams ? vehicles[k]!.team : k);
        const sunk = v.spec.kind === 'mech' ? (glad ? 16 : 37) : 0;
        const high = Math.max(v.high, finery.hats.tall(v, finery.head(v), pups.tall(v))) - sunk;
        expect(high, v.name).toBeGreaterThan(v.high - sunk);
        expect(game.view.spot(v.x, v.y, v.z + high)[1], v.name).toBeGreaterThan(0);
        expect(foot.call(game.stacks, k)[2]).toBeLessThanOrEqual(v.z + 0.01);
      }
    }
  });
});

describe('those who play together', () => {
  it('are told the same, whoever skips it and however it is looked at', () => {
    const one = blankGame('wasp', undefined, 'arena').game;
    const two = blankGame('mule', undefined, 'arena').game;
    for (const [mine, game] of [one, two].entries()) {
      game.lineUp(party(['wasp', 'bruiser'], mine));
      game.begin(1);
      while (!game.race.running) game.step([idle(), idle()]);
      game.bout!.left = 4;
    }
    for (let i = 0; i < 12 * 120; i++) {
      for (const game of [one, two]) {
        game.step([thumb(game, 0, i), thumb(game, 1, i)]);
        game.news.length = game.noises.length = 0;
      }
      if (i % 9 === 0) two.draw(two.camera(0.5, 1.2));
      if (i % 30 === 0) one.draw(one.camera(2.6));
      if (two.stacks && two.stacks.t > 0.6) two.stacks.skip();
      expect(one.print).toBe(two.print);
    }
    expect(one.stacks!.won).toBeGreaterThan(0);
    expect(one.stacks!.rises.when).toEqual(two.stacks!.rises.when);
  });
});
