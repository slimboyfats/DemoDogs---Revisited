import { STANDS, type Ink, type Print } from './ink';
import type { Box, Clear, Placed } from './clear';

export const hex = (c: number): string => (c >>> 0).toString(16).padStart(8, '0');
const at = (...l: readonly number[]): string => l.map((v) => String(+v.toFixed(2))).join(' ');

/** Ink that writes down what is written and drawn with it, one line each: words by their colour, numbers,
 * boxes and signs. Every letter takes ten points, as small ones eight. */
export function inkOf(low = false): { ink: Ink; said: () => string[] } {
  const said: string[] = [];
  const says = (...l: readonly string[]): void => void said.push(l.join(' '));
  const signs = {
    at: (x: number, y: number, size = 1, turned = 0, much = 1): void =>
      says('at', at(x, y, size), ...(turned || much < 1 ? [at(turned, much)] : [])),
    stamp: (s: { is: string }, x: number, y: number, c = 0xffffffff): void =>
      says(s.is, at(x, y), hex(c)),
    spread: (s: { is: string }, x: number, y: number, w: number, h: number): void =>
      says(s.is, at(x, y, w, h)),
    box: (...[x, y, w, h, , c, edge = 0, rim = 0]: number[]): void =>
      says('box', at(x!, y!, w!, h!), hex(c!), String(edge), hex(rim)),
    leans: (...[x, y, w, h, left, right, c]: number[]): void =>
      says('leans', at(x!, y!, w!, h!, left!, right!), hex(c!)),
    ring: (...[x, y, out, broad, part, c, rest]: number[]): void =>
      says('ring', at(x!, y!, out!, broad!, part!), hex(c!), hex(rest!)),
  };
  const print = (is: string, on = 0): Print => ({ is, on }) as unknown as Print;
  const broad = (n: number | string, _: string, first = ''): number => (first + n).length * 10;
  const own = {
    ...{ signs, big: 1, low, time: 0, broad },
    crown: print('crown'),
    horns: print('horns'),
    bone: print('bone'),
    cube: print('cube'),
    goer: print('goer'),
    fang: print('fang'),
    about: Object.fromEntries(
      ['goer', 'fang', 'broad', 'line', 'bone', 'crown'].map((is) => [is, print(`about-${is}`)]),
    ),
    own: (is: string) => print(is),
    word: (text: string, _: string, c: string) => print(`${text} in ${c}`, text.length * 8),
    number: (n: number | string, _: string, x: number, y: number, c: number, first = ''): void =>
      says(`${first}${n}`, at(x, y), hex(c)),
    spans: (text: string) => text.length * 10,
    says: (text: string, _: string, x: number, y: number, c: string): void =>
      says(text, at(x, y), c),
  };
  return { ink: own as unknown as Ink, said: () => said.splice(0) };
}

/** Where on the page what is drawn there has its place, and from where to where it goes in the end. */
export function placesOf(boxes: Partial<Record<Placed, Box>>): {
  tops: Clear;
  spans: Partial<Record<Placed, readonly [left: number, right: number]>>;
} {
  const spans: Partial<Record<Placed, readonly [number, number]>> = {};
  const own = {
    of: (q: Placed) => boxes[q] ?? null,
    spans: (q: Placed, left: number, right: number): void => void (spans[q] = [left, right]),
  };
  return { tops: own as unknown as Clear, spans };
}

/** How far down letters so high stand in a line that begins there and is as high as they are. */
export const line = (top: number, high: number): number => +(top + STANDS * high).toFixed(2);
