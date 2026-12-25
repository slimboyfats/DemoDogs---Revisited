import { expect, it } from 'vitest';
import type { WorldName } from '../world/worlds';
import { blankGame } from './testing';

it.each<WorldName>(['arena', 'solo', 'gulch', 'lake', 'lake-solo'])(
  'the golden bone of the %s never comes down where a great thing is, or will be again',
  (world) => {
    const { game } = blankGame('bruiser', undefined, world);
    game.lineUp('bruiser');
    game.begin(1);
    const { drops, great, evens, left } = game.bout!;
    const from = new Set<number>();
    // however far to the side of whoever is behind
    let bone = 0;
    Object.defineProperty(evens, 'bone', { get: () => bone });
    for (let i = 0; i < 80; i++) {
      bone = ((i % 9) - 4) * 105;
      drops.prize = null;
      drops.falling.length = 0;
      game.bout!.left = 10;
      drops.step(0, 100);
      const { x, y } = drops.prize!;
      // it sticks in the ground at a slant, a few blocks beside the place
      const beside = [-12, 0, 12].flatMap((u) => [-12, 0, 12].map((v) => [x + u, y + v] as const));
      expect(
        beside.some(([u, v]) => !great!.keeps!(u, v)),
        `${x} ${y}`,
      ).toBe(true);
      from.add(Math.round(y / 100));
    }
    game.bout!.left = left;
    expect(from.size).toBeGreaterThan(9);
  },
);
