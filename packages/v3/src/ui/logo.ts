/** The game's name, a row a string from the top: letters two blocks thick, two blocks open. */
const ROWS = {
  DEMO: [
    '#####..######.##...##..####.',
    '##..##.##.....###.###.##..##',
    '##..##.##.....#######.##..##',
    '##..##.#####..##.#.##.##..##',
    '##..##.##.....##...##.##..##',
    '##..##.##.....##...##.##..##',
    '#####..######.##...##..####.',
  ],
  DOGS: [
    '#####...####...####...####.',
    '##..##.##..##.##..##.##..##',
    '##..##.##..##.##.....##....',
    '##..##.##..##.##.###..####.',
    '##..##.##..##.##..##.....##',
    '##..##.##..##.##..##.##..##',
    '#####...####...####...####.',
  ],
} as const;
/** The two words' colours: the face of their blocks, the light on its edge, and the side. */
const WORDS = [
  { rows: ROWS.DEMO, at: 0, face: '#ffffff', light: '#ffffff', side: '#6f8fd6' },
  { rows: ROWS.DOGS, at: 30, face: '#ffd21f', light: '#fff3a1', side: '#c96f00' },
] as const;
const WIDE = 57;
const HIGH = 7;
const EDGE = '#14264f';

/** Put it up in blocks, so many points wide. */
export function logo(canvas: HTMLCanvasElement, wide: number): void {
  const fine = Math.min(devicePixelRatio || 1, 3);
  const n = Math.max(2, Math.round((wide * fine) / (WIDE + 3)));
  const rim = Math.round(n * 0.7);
  /** How far its blocks stand out, down and to the right. */
  const deep = Math.round(n * 1.1);
  canvas.width = WIDE * n + deep + rim * 2;
  canvas.height = HIGH * n + deep + rim * 2;
  canvas.style.width = `${canvas.width / fine}px`;
  const c = canvas.getContext('2d')!;
  const each = (put: (x: number, y: number, look: (typeof WORDS)[number]) => void): void => {
    for (const w of WORDS)
      w.rows.forEach((row, y) => {
        [...row].forEach((on, x) => {
          if (on === '#') put(rim + (w.at + x) * n, rim + y * n, w);
        });
      });
  };
  // from the back to the front: a dark rim round all of it, the sides, the faces
  c.fillStyle = EDGE;
  for (let d = 0; d <= deep; d++)
    each((x, y) => c.fillRect(x + d - rim, y + d - rim, n + rim * 2, n + rim * 2));
  for (let d = deep; d > 0; d--)
    each((x, y, w) => {
      c.fillStyle = w.side;
      c.fillRect(x + d, y + d, n, n);
    });
  const line = Math.max(1, Math.round(n * 0.1));
  each((x, y, w) => {
    c.fillStyle = w.face;
    c.fillRect(x, y, n, n);
    // the seams between the blocks, and the light on each
    c.fillStyle = '#14264f26';
    c.fillRect(x + n - line, y, line, n);
    c.fillRect(x, y + n - line, n, line);
    c.fillStyle = w.light;
    c.fillRect(x, y, n - line, line);
  });
}
