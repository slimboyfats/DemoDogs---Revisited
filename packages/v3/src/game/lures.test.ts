import { expect, test } from 'vitest';
import { blankGame } from './testing';
import { unpacked } from './unpacks';
import { idle } from './vehicle';

test('before the first round of somebody new blocks fly on to what they drive, and are gone as it begins', () => {
  const { game } = blankGame('bruiser', undefined, 'arena');
  game.unpacks = () => unpacked(0);
  game.lineUp('bruiser');
  expect(game.waiting).toBe(true);
  const { scrap, teams, brings } = game.bout!;
  const { me } = game;
  let most = 0;
  let blown = 0;
  for (let k = 0, was = 0; k < 120 * 9; k++) {
    game.step(idle());
    const n = me.load!.n;
    if (was > 100 && n === 0) blown++;
    most = Math.max(most, n);
    was = n;
  }
  // nearly all of them were on it, and were blown off again
  expect(most).toBeGreaterThan(140);
  expect(blown).toBeGreaterThan(0);
  // it is a picture and no head start
  expect(teams && brings.every((n) => !n)).toBe(true);
  game.lineUp('bruiser');
  game.begin(1);
  expect(scrap.n).toBeGreaterThanOrEqual(0);
  while (!game.race.running) game.step(idle());
  expect(game.me.load!.n).toBe(0);
  expect(game.bout!.scrap.n).toBe(0);

  // whoever has played has none of that
  game.unpacks = () => unpacked(1);
  game.lineUp('bruiser');
  expect(game.bout!.lure).toBeNull();
});
