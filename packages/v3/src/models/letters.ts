/** Letters five blocks wide and seven high, a row a string from the top, for boards and walls. */
const LETTERS: Record<string, string> = {
  D: '####.|##.##|##..#|##..#|##..#|##.##|####.',
  E: '#####|##...|##...|####.|##...|##...|#####',
  M: '#...#|##.##|#####|#.#.#|#...#|#...#|#...#',
  O: '.###.|##.##|#...#|#...#|#...#|##.##|.###.',
  G: '.####|##...|#....|#.###|#...#|##..#|.####',
  S: '.####|##...|##...|.###.|...##|...##|####.',
  W: '#...#|#...#|#...#|#.#.#|#####|##.##|#...#',
  F: '#####|##...|##...|####.|##...|##...|##...',
};

/** Put a word down block by block: `put` gets each one's place from the word's lower left corner. */
export function write(word: string, wide: number, put: (x: number, z: number) => void): void {
  [...word].forEach((l, i) => {
    LETTERS[l]?.split('|').forEach((row, r) => {
      [...row].forEach((c, k) => {
        if (c !== '#') return;
        for (let a = 0; a < wide; a++) put((i * 6 + k) * wide + a, 6 - r);
      });
    });
  });
}
