import { describe, expect, it } from 'vitest';
import { Beat } from '../beat';
import { STEP, type Game } from './game';
import { blankGame, party } from './testing';
import { idle } from './vehicle';

/** Some seconds of a round in the stadium on a screen with so many pictures a second, by itself. */
function plays(game: Game, hz: number, seconds: number, each: (t: number) => void): void {
  const beat = new Beat();
  const ms = 1000 / hz;
  for (let i = 1; i <= seconds * hz; i++) {
    const n = beat.due(ms, ms, 8);
    for (let k = 0; k < n; k++) game.step({ ...idle(), gas: 1 });
    beat.took(n);
    game.between.shows(beat.ahead, () => {
      game.draw(game.camera(2.2));
      each(i / hz);
    });
  }
}

/** One that is lined up, a rival at every wheel. */
function round(world: 'arena' | 'gulch' | 'lake' = 'arena'): Game {
  const { game } = blankGame('bruiser', undefined, world);
  game.begin(1);
  game.autopilot = game.bout!.mind(game.vehicles.indexOf(game.me));
  return game;
}

/** So long for a round that is played three times, where other tests want the same builders. */
const LONG = 180_000;

describe('what is shown between two steps', () => {
  it(
    'changes nothing about the round, whatever screen it is on',
    () => {
      const plain = round();
      for (let i = 0; i < 14 / STEP; i++) plain.step({ ...idle(), gas: 1 });
      for (const hz of [90, 144]) {
        const game = round();
        plays(game, hz, 14, () => undefined);
        while (game['tick'] < plain['tick']) game.step({ ...idle(), gas: 1 });
        expect(game.print, `${hz}`).toBe(plain.print);
      }
    },
    LONG,
  );

  it('goes as far with each picture as there is time from one to the next', () => {
    const game = round();
    const at: number[][] = [];
    plays(game, 90, 8, () => at.push(game.vehicles.flatMap((v) => [v.x, v.y])));
    let [rough, n] = [0, 0];
    for (let i = 3; i < at.length; i++)
      for (let k = 0; k < at[i]!.length; k++) {
        const [a, b, c] = [at[i - 2]![k]!, at[i - 1]![k]!, at[i]![k]!];
        rough += Math.abs(c - 2 * b + a);
        n++;
      }
    // a third of a step at full speed is ten times that
    expect(rough / n).toBeLessThan(0.06);
  });

  it('knows of no time before the start', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    const { time } = game;
    game.between.shows(0.5, () => expect(game.time).toBeGreaterThanOrEqual(0));
    expect(game.time).toBe(time);
  });

  it('finds out nothing that the rules do not know yet', () => {
    // among friends a body goes to pieces some steps after all that it hung on has come off
    const { game } = blankGame('mech', undefined, 'arena');
    game.lineUp(party(['mech', 'tank']));
    const hands = [idle(), idle()];
    game.step(hands);
    game.wreck(game.me);
    const { rig } = game.me;
    expect(rig.part('hips').gone && !rig.part('torso').gone).toBe(true);
    for (let i = 0; i < 20; i++) {
      game.step(hands);
      const { print } = game;
      game.draw(game.camera(2.2));
      expect(game.print, `step ${i}`).toBe(print);
    }
  });
});
