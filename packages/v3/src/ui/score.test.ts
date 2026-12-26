import { beforeAll, expect, test, vi } from 'vitest';
import { TEAMS, type Bout } from '../game/bout';
import { tint } from './ink';
import { Score } from './score';
import { hex, inkOf, line, placesOf } from './testing';

/** What a round comes to just now, as far as the board asks. */
interface Stands {
  teams: boolean;
  late: boolean;
  times: number;
  left: number;
  finish: { run: number };
  twists: { name: string; on: string | null; part: number };
  has: [number, number];
}
const round = (): Stands & { score: (k: number) => number } => ({
  ...{ teams: true, late: false, times: 1, left: 73.2, finish: { run: -1 }, has: [0, 0] },
  twists: { name: '', on: null, part: 1 },
  score(k) {
    return this.has[k]!;
  },
});
const PLACE = { left: 0, right: 750, top: 0, bottom: 32 };
const [BLUE, ORANGE] = TEAMS.map((t) => hex(tint(t.color))) as [string, string];
const [WHITE, YELLOW, GLASS] = ['ffffffff', 'ff1fd2ff', 'd934170b'];

function board(
  team = 0,
  loses = true,
): {
  bout: ReturnType<typeof round>;
  /** The board as it is drawn so many seconds later, at rest by then if that is a while. */
  drawn: (after?: number) => string[];
  spans: ReturnType<typeof placesOf>['spans'];
} {
  const { ink, said } = inkOf();
  const { tops, spans } = placesOf({ '#score': PLACE });
  const bout = round();
  const score = new Score(ink, tops);
  score.begins(bout as unknown as Bout, team, loses);
  const drawn = (after = 1): string[] => {
    score.stands(bout as unknown as Bout, team);
    ink.time += after;
    said();
    score.draw(bout as unknown as Bout);
    return said();
  };
  return { bout, drawn, spans };
}

beforeAll(() => vi.stubGlobal('innerWidth', 750));

test('one side is left of the clock and the other one right of it, as wide as they have to be', () => {
  vi.stubGlobal('innerHeight', 290);
  const { bout, drawn, spans } = board();
  // three times as wide as each is at the least, about the middle
  expect(drawn()).toEqual([
    ...['at 338 0 1', `leans -74 0 74 32 9 0 ${BLUE}`, `0 -38.5 ${line(5.5, 21)} ${WHITE}`],
    ...['at 412 0 1', `leans 0 0 74 32 0 9 ${ORANGE}`, `0 28.5 ${line(5.5, 21)} ${WHITE}`],
    ...['at 338 0 1', `leans 0 0 74 32 0 0 ${GLASS}`, `1:14 17 ${line(6.5, 19)} ${WHITE}`],
  ]);
  expect(spans['#score']).toEqual([264, 486]);
  // with five letters and a crown it takes 100 points, and all of it stays about the middle
  bout.has = [1234, 1240];
  drawn();
  expect(spans['#score']).toEqual([375 - 37 - 77, 375 + 37 + 77]);
});

test('whoever leads has a crown and grows away from the clock, the other one gets smaller', () => {
  vi.stubGlobal('innerHeight', 290);
  const { bout, drawn } = board();
  bout.has = [900, 3000];
  const all = drawn();
  // both corners at the clock stay where they are
  const [ours, theirs] = [all[0]!, all[3]!].map((l) => l.split(' ').map((v) => Number(v)));
  expect(all.filter((l) => l.startsWith('crown'))).toHaveLength(1);
  expect(all.findIndex((l) => l.startsWith('crown'))).toBeGreaterThan(3);
  expect(ours![3]).toBeLessThan(0.8);
  expect(theirs![3]).toBeGreaterThan(1.1);
  expect([ours![2], theirs![2]]).toEqual([0, 0]);
  // who is a little ahead has it no more than who is a little behind
  bout.has = [3000, 3010];
  expect(drawn().findIndex((l) => l.startsWith('crown'))).toBeGreaterThan(3);
  bout.has = [3040, 3010];
  expect(drawn().findIndex((l) => l.startsWith('crown'))).toBeGreaterThan(3);
  bout.has = [3090, 3010];
  expect(drawn().findIndex((l) => l.startsWith('crown'))).toBe(2);
});

test('what comes in is seen as a flash, and what somebody took as a red one', () => {
  vi.stubGlobal('innerHeight', 290);
  const { bout, drawn } = board(1);
  const color = (l: string): number => parseInt(l.split(' ').at(-1)!, 16);
  bout.has = [0, 500];
  // one's own side is on the left whichever it is
  const [, lit] = drawn(0.1);
  expect(lit).toMatch(/^leans -/);
  expect(lit!.endsWith(ORANGE)).toBe(false);
  expect(drawn()[1]!.endsWith(ORANGE)).toBe(true);
  bout.has = [0, 400];
  const [, less] = drawn(0.1);
  const [red, was] = [color(less!), parseInt(ORANGE, 16)];
  // less green in it than before
  expect((red >> 8) & 255).toBeLessThan((was >> 8) & 255);
  expect(drawn()[1]!.endsWith(ORANGE)).toBe(true);
});

test('how many were taken out of the own planet stands beside its count for a while', () => {
  vi.stubGlobal('innerHeight', 290);
  const lost = ({ drawn }: ReturnType<typeof board>): string | undefined =>
    drawn(0.5)
      .find((l) => l.startsWith('\u2212'))
      ?.split(' ')[0];
  const one = board();
  one.bout.has = [2000, 700];
  one.drawn();
  // what is hardly anything is not told of, nor what the others lose
  one.bout.has = [1950, 100];
  expect(lost(one)).toBe(undefined);
  one.drawn(2);
  one.bout.has = [1700, 100];
  expect(lost(one)).toBe('\u2212250');
  // and what goes one after another is one number
  one.bout.has = [1500, 100];
  expect(lost(one)).toBe('\u2212450');
  expect(one.drawn(1.5).some((l) => l.startsWith('\u2212'))).toBe(true);
  expect(one.drawn(1).some((l) => l.startsWith('\u2212'))).toBe(false);
  // where all goes on as it did there is none
  const other = board(0, false);
  other.bout.has = [2000, 0];
  other.drawn();
  other.bout.has = [900, 0];
  expect(lost(other)).toBe(undefined);
});

test('at the end the clock is yellow and says that all counts double, and in the last run how long that is', () => {
  vi.stubGlobal('innerHeight', 290);
  const { bout, drawn } = board();
  Object.assign(bout, { late: true, left: 12.4 });
  const twice = (): boolean => drawn().some((l) => l.startsWith('\u00d72'));
  expect(
    drawn()
      .find((l) => l.startsWith('0:13'))!
      .endsWith(YELLOW),
  ).toBe(true);
  // (in somebody's very first round nothing does)
  expect(twice()).toBe(false);
  bout.times = 2;
  expect(twice()).toBe(true);
  bout.finish.run = 5.2;
  expect(drawn().some((l) => l.startsWith('+6 '))).toBe(true);
});

test('each for themselves there is the clock alone, and nothing counts double', () => {
  vi.stubGlobal('innerHeight', 290);
  const { bout, drawn, spans } = board();
  Object.assign(bout, { teams: false, late: true });
  expect(drawn()).toEqual([
    ...['at 338 0 1', `leans 0 0 74 32 9 9 ${GLASS}`],
    `1:14 17 ${line(6.5, 19)} ${YELLOW}`,
  ]);
  expect(spans['#score']).toEqual([338, 412]);
});

test('what goes on just now stands beside it, and under it on a phone held upright', () => {
  const { bout, drawn } = board();
  bout.twists = { name: 'MOON', on: 'moon', part: 0.5 };
  vi.stubGlobal('innerHeight', 290);
  const [at, box, runs, word] = drawn().slice(-4);
  expect(at).toBe('at 492 0 1');
  // its upper corners are over the edge of the page
  expect(box).toBe(`box 0 -7 52 33 ${YELLOW} 0 00000000`);
  expect(Number(runs!.split(' ')[3])).toBeCloseTo((52 - 14 / 3) / 2, 1);
  expect(word).toMatch(/^MOON in #14213f 10 /);
  vi.stubGlobal('innerHeight', 1000);
  expect(drawn().slice(-4, -2)).toEqual(['at 368 36 1', `box 0 0 52 26 ${YELLOW} 0 00000000`]);
  // and nothing once it is over
  bout.twists = { name: '', on: null, part: 0 };
  expect(drawn().at(-1)).toMatch(/^1:14/);
});
