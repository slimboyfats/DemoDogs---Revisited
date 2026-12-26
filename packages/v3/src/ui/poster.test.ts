import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Gathering } from '../net/gathering';
import { Poster } from './poster';

/** A part of the page: what is written on it, and what it is. */
class Part {
  hidden = true;
  textContent = '';
  readonly is = new Set<string>();
  readonly classList = {
    remove: (name: string) => this.is.delete(name),
    toggle: (name: string, on: boolean) => (on ? this.is.add(name) : this.is.delete(name)),
  };
  readonly parts = new Map<string, Part>();
  taps: () => void = () => undefined;

  querySelector(of: string): Part {
    if (!this.parts.has(of)) this.parts.set(of, new Part());
    return this.parts.get(of)!;
  }

  addEventListener(_: string, does: () => void): void {
    this.taps = does;
  }

  click(): void {
    this.taps();
  }
}

type Room = Pick<Gathering, 'asking' | 'mine' | 'members' | 'start'>;
/** How it stands in a room: whether it is known by now who is there, whether the one here has the say, and
 * how many there are, the last of whom is the one here; and whether the others play. */
const room = (asking: boolean, mine: boolean, n: number, plays = false): Room => {
  const members = Array.from({ length: n }, (_, i) => {
    const me = i === n - 1;
    return { me, leads: me ? mine : !i, name: me ? '' : 'Anna', make: 'bruiser' };
  });
  return { asking, mine, members, start: plays ? {} : null } as unknown as Room;
};

let page: Part;
let keys: (e: object) => void;
beforeEach(() => {
  vi.useFakeTimers();
  page = new Part();
  vi.stubGlobal('document', page);
  vi.stubGlobal('addEventListener', (_: string, does: typeof keys) => (keys = does));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** What there is to press, and what is said under it. */
const reads = (): [string, string] => {
  const box = page.querySelector('#poster');
  return [box.querySelector('i').textContent, box.querySelector('small').textContent];
};
const presses = (code: string, repeat = false): void =>
  keys({ code, repeat, preventDefault: () => undefined });

test('a tap anywhere on it and any key one may try first do the one thing there is to do', () => {
  const poster = new Poster();
  let gone = 0;
  poster.goes = () => gone++;
  // (it is not there yet)
  presses('Space');
  expect(gone).toBe(0);
  poster.open = true;
  page.querySelector('#poster').click();
  for (const key of ['Space', 'Enter', 'KeyW', 'ArrowUp']) presses(key);
  presses('KeyP');
  presses('Space', true);
  expect(gone).toBe(5);
});

test('whoever comes by a friend’s link is told that they are on their way, and then who sets off', () => {
  const poster = new Poster();
  poster.joins(null);
  expect(reads()).toEqual(['JOINING', 'Your friend waits for you']);
  poster.joins(room(true, false, 1), 'Looking who is there');
  expect(reads()).toEqual(['JOINING', 'Your friend waits for you']);
  poster.joins(room(false, false, 2), 'ANNA picks where to, and when.');
  expect(reads()).toEqual(['PICK A CAR', 'ANNA starts the round']);
  expect(poster.does).toBe('PICK A CAR');
  // they were at it already
  poster.joins(room(false, false, 3, true), 'They are playing. You come along in the next one.');
  expect(reads()[1]).toMatch(/next one/);
});

test('it is not up to them for the moment in which their friend was not heard of yet', () => {
  const poster = new Poster();
  poster.joins(null);
  poster.joins(room(false, true, 1), 'Nobody else yet');
  vi.advanceTimersByTime(2000);
  expect(poster.does).toBe('JOINING');
  poster.joins(room(false, false, 2), 'ANNA picks where to, and when.');
  vi.advanceTimersByTime(60_000);
  expect(poster.does).toBe('PICK A CAR');
});

test('if there is nobody they may play all the same', () => {
  const poster = new Poster();
  poster.joins(room(false, true, 1), 'Nobody else yet');
  vi.advanceTimersByTime(6000);
  expect(reads()).toEqual(['PLAY', 'Nobody else is here yet']);
  // somebody came after them, so they have the say
  poster.joins(room(false, true, 2), 'You pick where to, and when.');
  vi.advanceTimersByTime(6000);
  expect(reads()).toEqual(['PLAY', 'You say when it begins']);
});
