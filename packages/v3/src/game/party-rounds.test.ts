import { expect, test } from 'vitest';
import { phones } from './testing';

test('a party gets the same round in the arena on every phone', () => {
  const [one, two, three] = phones('arena', ['bruiser', 'mule', 'mech'], 7);
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test.each(['rain', 'moon', 'arms', 'raid'])('and while there is %s in it', (twist) => {
  const [one, two, three] = phones('arena', ['bruiser', 'mule', 'mech'], 6, (game) => {
    // what another phone has seen before, or throws in for a round by itself, is not to matter
    game.luck = game.people.indexOf(game.me) / 3;
    game.twist = [twist];
    game.bout!.left = 93.5;
  });
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});
