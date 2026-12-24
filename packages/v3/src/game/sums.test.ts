import { describe, expect, it } from 'vitest';
import type { Game } from './game';
import { Sums } from './sums';
import type { Vehicle } from './vehicle';

const clocked = (): { sums: Sums; game: { time: number } } => {
  const game = { time: 10 };
  return { sums: new Sums(game as unknown as Game), game };
};

describe('what is counted beside a vehicle', () => {
  it('is all that comes in one go, and it is over soon after the last of it', () => {
    const { sums, game } = clocked();
    for (let i = 0; i < 30; i++) {
      sums.add('got', 4, i < 10 ? 'stolen' : null);
      game.time += 1 / 60;
    }
    expect(sums.now('got')).toBe(120);
    expect(sums.all.got).toMatchObject({ stolen: 40, raided: 0 });
    game.time += 1;
    expect(sums.now('got')).toBe(0);
    game.time += 5;
    sums.add('got', 50);
    expect(sums.now('got')).toBe(50);
    expect(sums.all.got.no).toBe(2);
  });

  it('is not one or another that comes by itself, before it or after it', () => {
    const { sums, game } = clocked();
    const trickle = (seconds: number): void => {
      for (let i = 0; i < seconds * 2; i++) {
        sums.add('got', 1);
        game.time += 0.5;
      }
    };
    trickle(3);
    expect(sums.on('got')).toBe(false);
    sums.add('got', 200);
    trickle(3);
    expect(sums.on('got')).toBe(false);
  });

  it('knows who has had most of what was lost', () => {
    const { sums, game } = clocked();
    const [a, b] = [{}, {}] as Vehicle[];
    sums.add('lost', 100);
    sums.takes(a!, 20);
    sums.takes(b!, 60);
    expect(sums.taker).toBe(b);
    game.time += 5;
    sums.add('lost', 100);
    expect(sums.taker).toBeNull();
    sums.takes(a!, 5);
    expect(sums.taker).toBe(a);
  });
});
