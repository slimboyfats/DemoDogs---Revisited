import { beforeAll, describe, expect, it } from 'vitest';
import type { Marks } from '../engine/marks';
import { alone, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

let stage: Stage;
beforeAll(() => {
  stage = alone();
});

/** What comes of so many seconds with these hands, out on the open ground at full speed: how many
 * blocks more are on them, once those that fly have come. */
function drives(on: Stage, seconds: number, hands: Partial<Controls>, start = 330): number {
  on.again('bruiser');
  const { me } = on;
  on.goes(0.8, () => ({}));
  on.put(me, -900, 300, 0, start);
  me.boost = 1;
  on.goes(seconds, () => ({ gas: 1, want: null, ...hands }));
  const slid = me.load!.n;
  // and they come to a stop where they are, so that nothing else is in their way
  on.goes(0.8, () => ({ want: null }));
  return Math.max(slid, me.load!.n);
}

const SLIDES: Partial<Controls> = { steer: 0.5, brake: true };

/** Half as broad is the broadest of the marks on the ground. */
function broad({ game }: Stage): number {
  const { marks } = game.tracks as unknown as { marks: Marks };
  return Math.max(0, ...Array.from({ length: marks.n }, (_, i) => marks.at(i)[4]));
}

describe('whoever goes round in a slide in an arena', () => {
  it('tears blocks out of the ground, the more the longer it goes on', () => {
    const [short, long] = [drives(stage, 0.9, SLIDES), drives(stage, 2.4, SLIDES)];
    expect(short).toBeGreaterThan(8);
    expect(long).toBeGreaterThan(short + 25);
    expect(long).toBeLessThan(110);
  });

  it('has none of them for driving on, or for a bend without a slide', () => {
    expect(drives(stage, 1.2, {})).toBe(0);
    expect(drives(stage, 1.2, { steer: 0.4 })).toBe(0);
  });

  it('and leaves furrows where they came out', () => {
    drives(stage, 1.5, SLIDES);
    // the broadest there are
    expect(broad(stage)).toBe(7.5);
    drives(stage, 1.5, { steer: 0.4 });
    expect(broad(stage)).toBeLessThan(6);
  });

  it('nor one who has it switched off', () => {
    stage.game.roads = false;
    expect(drives(stage, 2.4, SLIDES)).toBe(0);
    stage.game.roads = true;
  });

  it('nor one that nobody drives: it is one thing less to watch', () => {
    stage.again('bruiser');
    const { game, me } = stage;
    const { tears } = game.bout!;
    const seen = (v: Vehicle): boolean =>
      tears.does(Object.assign(v, { slid: 1, vx: 300, vy: 0, x: 0, y: 300, z: 0 }));
    expect(seen(me)).toBe(true);
    for (const v of game.vehicles) if (v !== me) expect(seen(v), v.name).toBe(false);
  });
});

it('fewer come out of the ice, where one slides all the while', () => {
  const ice = alone('bruiser', 'lake');
  const n = drives(ice, 2.4, SLIDES);
  expect(n).toBeGreaterThan(5);
  expect(n).toBeLessThan(drives(stage, 2.4, SLIDES));
});
