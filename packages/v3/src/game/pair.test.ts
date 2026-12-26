import { expect, it } from 'vitest';
import type { WorldName } from '../world/worlds';
import { blankGame } from './testing';

it.each<WorldName>(['arena', 'solo', 'gulch', 'lake', 'lake-solo'])(
  'the golden bone of the %s never comes down where a great thing is, or will be again',
  (world) => {
    const { game } = blankGame('bruiser', undefined, world);
    game.lineUp('bruiser');
    game.begin(1);
    const { great, evens, left } = game.bout!;
    const own = game.bout!.bone!;
    const from = new Set<number>();
    // however far to the side of whoever is behind
    let bone = 0;
    Object.defineProperty(evens, 'bone', { get: () => bone });
    for (let i = 0; i < 80; i++) {
      bone = ((i % 9) - 4) * 105;
      Object.assign(own, { state: 'none', next: left });
      own.step(1 / 60);
      const { state, x, y } = own;
      expect(state).toBe('comes');
      expect(great!.keeps!(x, y), `${x} ${y}`).toBe(false);
      from.add(Math.round(y / 100));
    }
    expect(from.size).toBeGreaterThan(5);
  },
);
