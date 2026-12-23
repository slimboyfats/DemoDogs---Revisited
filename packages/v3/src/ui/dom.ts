export const $ = <T extends HTMLElement = HTMLElement>(q: string): T =>
  document.querySelector<T>(q)!;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  is = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (is) e.className = is;
  return e;
}

/** Do something to the page only when what it shows is not what it showed. */
export function shows<T>(put: (now: T, before: T | undefined) => void): (now: T) => void {
  let was: T | undefined;
  return (now) => {
    if (now === was) return;
    put(now, was);
    was = now;
  };
}

/** A sign drawn in blocks, `#` for each, as the shape of a drawing one point to a block. */
export const blocks = (rows: readonly string[]): string =>
  rows
    .flatMap((row, y) =>
      [...row.matchAll(/#+/g)].map((m) => `M${m.index} ${y}h${m[0].length}v1H${m.index}z`),
    )
    .join('');

const SVG = 'http://www.w3.org/2000/svg';

/** The same as a picture of its own, as large as the page makes it. */
export function sign(rows: readonly string[], is = ''): SVGSVGElement {
  const e = document.createElementNS(SVG, 'svg');
  e.setAttribute('viewBox', `0 0 ${rows[0]!.length} ${rows.length}`);
  e.setAttribute('class', `sign ${is}`);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', blocks(rows));
  e.append(path);
  return e;
}

/** What a mission is worth. */
export const BONE = [
  '.##.......##.',
  '####.....####',
  '#############',
  '.###########.',
  '#############',
  '####.....####',
  '.##.......##.',
] as const;
/** What the dogs have three of on one. */
export const HEART = [
  '.##...##.',
  '####.####',
  '#########',
  '#########',
  '.#######.',
  '..#####..',
  '...###...',
  '....#....',
] as const;

/** What was done on one that was lost. */
export const TICK = [
  '..........##',
  '.........###',
  '........###.',
  '##.....###..',
  '###...###...',
  '.###.###....',
  '..#####.....',
  '...###......',
  '....#.......',
] as const;
/** Who has the say among those who play together. */
export const CROWN = [
  '#....##....#',
  '##...##...##',
  '###.####.###',
  '############',
  '############',
  '.##########.',
  '............',
  '.##########.',
] as const;
/** A paw, for the dogs of others. */
export const PAW = [
  '...##..##...',
  '...##..##...',
  '##.##..##.##',
  '##........##',
  '##..####..##',
  '...######...',
  '..########..',
  '..########..',
  '..###..###..',
] as const;
/** Who is to be driven out on one. */
export const CAT = [
  '##........##',
  '###......###',
  '############',
  '############',
  '##..####..##',
  '##..####..##',
  '############',
  '#####..#####',
  '.##########.',
  '..########..',
] as const;

/** Three bones in a row, those the driver has filled. */
export function bones(has: readonly boolean[]): HTMLElement {
  const row = el('span', '', 'bones');
  row.append(...has.map((b) => sign(BONE, b ? 'on' : '')));
  return row;
}
