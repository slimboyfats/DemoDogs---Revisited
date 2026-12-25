import { beforeEach, expect, test, vi } from 'vitest';
import type { Bout } from '../game/bout';
import type { Game } from '../game/game';
import { MAKES } from '../game/garage';
import { Haul } from './haul';
import { tint } from './ink';
import { NAVY } from './map';
import { hex, inkOf, placesOf } from './testing';

const [WHITE, YELLOW, GREEN, PINK, REST] = [
  ...['ffffffff', 'ff1fd2ff', 'ff6bff7d', 'ff7e2fff'],
  hex(tint('#0b1734', 0.55)),
] as [string, string, string, string, string];
const box = (left: number, top: number, wide: number, high: number) => ({
  ...{ left, top, right: left + wide, bottom: top + high },
});
const PLACES = {
  '#haul': box(14, 10, 138, 140),
  '#pile': box(14, 10, 96, 25),
  '#room': box(14, 39, 96, 6),
  '#stake': box(14, 49, 96, 20),
  '#ladder': box(14, 76, 138, 73),
};

/** Eight of them with so much each, the first one of them is the one here. */
function field(has: readonly number[], teams: boolean, low = false) {
  const { ink, said } = inkOf(low);
  const { '#ladder': ladder, ...others } = PLACES;
  // where there are two sides there is no list on the page
  const { tops, spans } = placesOf(teams ? others : { ...others, '#ladder': ladder });
  const vehicles = has.map((n, i) => ({
    ...{ name: MAKES[i]!, team: teams ? i % 2 : i, alive: true, load: { n }, x: 0, y: 0 },
  }));
  const at = [0, 0];
  const bout = {
    ...{ teams, over: false, left: 90, times: 1 },
    stakes: { wanted: null as { who: number; left: number } | null, pays: () => 0 },
    score: (k: number) => (teams ? at[k]! : vehicles[k]!.load.n),
    get order() {
      return vehicles.map((_, i) => i).sort((a, b) => vehicles[b]!.load.n - vehicles[a]!.load.n);
    },
    housed: () => false,
  };
  const heat: { field: string[] } | null = null;
  const game = {
    ...{ vehicles, me: vehicles[0]!, bout, heat: heat as { field: string[] } | null },
    called: (v: { name: string }) => v.name,
  };
  const haul = new Haul(game as unknown as Game, ink, tops);
  haul.begins(bout as unknown as Bout);
  ink.time = 5;
  const drawn = (after = 1): string[] => {
    haul.stands(bout as unknown as Bout);
    ink.time += after;
    said();
    haul.draw();
    return said();
  };
  return { vehicles, bout, game, drawn, spans };
}

beforeEach(() => vi.stubGlobal('document', { querySelector: () => ({ hidden: false }) }));

test('it says how many there are, and under that how far it is to where more is paid', () => {
  const { drawn, spans, vehicles } = field([37, 0, 0, 0], true);
  const [, cube, , count, , rest, has] = drawn();
  expect(cube).toBe('cube 0 0 ffffffff');
  expect(count).toMatch(new RegExp(`^37 -10 .* ${WHITE}$`));
  expect(rest).toBe(`box 0 0 96 6 ${REST} 0 00000000`);
  const wide = Number(has!.split(' ')[3]);
  expect(wide).toBeGreaterThan(0);
  expect(wide).toBeLessThan(96);
  expect(spans['#haul']).toEqual([14, 110]);
  // nothing at all, and none of the line is full
  vehicles[0]!.load.n = 0;
  expect(drawn()).toHaveLength(6);
});

test('the number swells and is green as it goes up, but not for a few', () => {
  const { drawn, vehicles } = field([100, 0, 0, 0], true);
  drawn();
  const size = (l: string[]): number => Number(l[2]!.split(' ')[3]);
  const color = (l: string[]): string => l[3]!.split(' ').at(-1)!;
  vehicles[0]!.load.n = 140;
  const all = drawn(0.12);
  expect(size(all)).toBeGreaterThan(1.3);
  expect(color(all)).toBe(GREEN);
  expect([size(drawn()), color(drawn())]).toEqual([1, WHITE]);
  vehicles[0]!.load.n = 144;
  expect(size(drawn(0.12))).toBe(1);
  // and as some go it only says so
  vehicles[0]!.load.n = 60;
  expect(size(drawn(0.12))).toBe(1);
});

test('what is at stake stands under it for as long as it is, and names keep off that', () => {
  const { bout, drawn, spans } = field([100, 0, 0, 0], true);
  bout.stakes.wanted = { who: 0, left: 8.2 };
  const says = 'WANTED! GET AWAY: 9';
  const [at, chip, words] = drawn().slice(-3);
  expect(at).toBe('at 14 49 1');
  expect(chip).toBe(`box 0 0 ${says.length * 10 + 14} 20 ${PINK} 0 00000000`);
  expect(words!.startsWith(`${says} 7 `)).toBe(true);
  expect(spans['#haul']![1]).toBe(14 + says.length * 10 + 14);
  bout.stakes.wanted = null;
  expect(drawn().some((l) => l.includes('WANTED'))).toBe(false);
});

test('each for themselves the first three are told, and whoever is here, who shares a place', () => {
  const { drawn, vehicles, game } = field([90, 500, 90, 300, 90, 10, 0, 0], false);
  const rows = (l: string[]): string[] => l.filter((s) => s.includes(' in '));
  const all = drawn();
  // three share the third place: the one here is told of among the first
  expect(rows(all).map((l) => l.split(' ')[0])).toEqual([MAKES[1], MAKES[3], MAKES[0]]);
  expect(rows(all)[2]).toContain(`in ${NAVY}`);
  expect(all.filter((l) => l.startsWith(`3 9 `))).toHaveLength(1);
  // and among those of nothing they are the fourth line, with the place they have
  vehicles[0]!.load.n = 0;
  const last = drawn();
  expect(rows(last)).toHaveLength(4);
  expect(last.filter((l) => l.startsWith('6 9 '))).toHaveLength(1);
  const mine = last.filter((l) => l.startsWith('box 0 '));
  // the line under what one carries, and a box and an edge for each of the four
  expect(mine.at(-2)).toMatch(new RegExp(`${YELLOW} 0 00000000$`));
  // whoever has the most points in the cup has a crown
  expect(last.some((l) => l.startsWith('crown'))).toBe(false);
  game.heat = { field: [MAKES[3]!] };
  expect(drawn().filter((l) => l.startsWith('crown'))).toHaveLength(1);
});
