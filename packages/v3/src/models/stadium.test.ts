import { expect, test } from 'vitest';
import { board, BOARDS, type Board } from './stadium';

test('what is written on a board is all there where two of its blocks are drawn as one', () => {
  for (let i = 0; i < BOARDS; i++) {
    const near = board(`board${i}` as Board);
    const far = near.halved();
    // the words alone, between the bones
    for (let z = 6; z < 20; z++)
      for (let x = 24; x < 132; x++) expect(far.get(x >> 1, 0, z >> 1)).toBe(near.get(x, 0, z));
  }
});
