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

/** Have an element that holds nothing but words say this. As `textContent` has it these would be new
 * words, and all over the picture whose looks go by what there is in others (`:has`, `:empty`) would
 * be looked over again; so it is the same ones with other letters. */
export function says(e: Element, text: string): void {
  const words = e.firstChild;
  if (text && words instanceof Text) words.data = text;
  else e.textContent = text;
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

/** What is to be done again from the start at the next picture, and what that is called. */
const anew = new Map<Element, string>();

/** Have something move again from the start, as the class `is` has it: that goes now and comes back
 * with the next picture, and the page need not be laid out in between, right in the middle of one. */
export function again(e: Element, is: string): void {
  e.classList.remove(is);
  anew.set(e, is);
}

/** Once a picture, before anything is put on the page. */
export function moves(): void {
  if (!anew.size) return;
  for (const [e, is] of anew) e.classList.add(is);
  anew.clear();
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

/** What there is to be had in an arena: a cube, seen from a corner, each side in a light of its own; in
 * a box of 24 by 26. */
export const CUBE = [
  ['M12 1 23 7v12l-11 6L1 19V7z', '#14264f'],
  ['M12 3 20.6 7.7 12 12.4 3.4 7.7z', '#fff3a8'],
  ['M2.8 9.3 11 13.8v8.6l-8.2-4.5z', '#ffd21f'],
  ['M21.2 9.3 13 13.8v8.6l8.2-4.5z', '#e08f00'],
] as const;
export function cube(): SVGSVGElement {
  const e = document.createElementNS(SVG, 'svg');
  e.setAttribute('viewBox', '0 0 24 26');
  e.setAttribute('class', 'cube');
  for (const [d, fill] of CUBE) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    e.append(path);
  }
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
/** Over whoever has a price on their head. */
export const STAR = [
  '.....#.....',
  '....###....',
  '....###....',
  '###########',
  '.#########.',
  '..#######..',
  '..#######..',
  '.####.####.',
  '.##.....##.',
] as const;
/** Over whoever has it in for the one here. */
export const HORNS = [
  '##........##',
  '##........##',
  '###......###',
  '.##......##.',
  '.####..####.',
  '..########..',
  '...######...',
] as const;
/** Over whoever is after what they have at home, and over whoever stays about their own. */
export const MASK = [
  '.####..####.',
  '############',
  '#...####...#',
  '##..####..##',
  '############',
  '.####..####.',
] as const;
export const SHIELD = [
  '##########',
  '#####....#',
  '#####....#',
  '#####....#',
  '#....#####',
  '#....#####',
  '.#...####.',
  '..#..###..',
  '...####...',
  '....##....',
] as const;
/** What there is to be won in all the arenas together. */
export const CUP = [
  '..########..',
  '############',
  '#.########.#',
  '#.########.#',
  '##.######.##',
  '.#.######.#.',
  '...######...',
  '....####....',
  '.....##.....',
  '.....##.....',
  '...######...',
  '..########..',
] as const;
/** What there is to be worn: something for the head, on what one drives, out behind it, and to be
 * heard. */
export const HAT = [
  '...######...',
  '...######...',
  '...######...',
  '...######...',
  '............',
  '...######...',
  '############',
  '############',
] as const;
export const PAINT = [
  '.########...',
  '##########..',
  '##########.#',
  '.########..#',
  '...........#',
  '.....#######',
  '.....#......',
  '....###.....',
  '....###.....',
  '....###.....',
] as const;
export const TRAIL = [
  '......##....',
  '####..###...',
  '......#####.',
  '#.#########.',
  '......#####.',
  '####..###...',
  '......##....',
] as const;
export const HORN = [
  '.........##.',
  '......####..',
  '##.#######.#',
  '##.#######.#',
  '##.#######.#',
  '......####..',
  '.........##.',
] as const;
/** None of them. */
export const NOPE = [
  '...#####...',
  '..#######..',
  '.###....##.',
  '#####....##',
  '##.###...##',
  '##..###..##',
  '##...###.##',
  '##....#####',
  '.##....###.',
  '..#######..',
  '...#####...',
] as const;
/** What is not one's own yet. */
export const LOCK = [
  '..####..',
  '.##..##.',
  '.##..##.',
  '########',
  '########',
  '###..###',
  '###..###',
  '########',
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
