import { describe, expect, it } from 'vitest';
import { SUNS } from '../engine/afar';
import { lights } from '../engine/light';
import { STEP } from '../game/game';
import { alone } from '../game/testing';
import { idle } from '../game/vehicle';
import { Days, HOURS, hourOf, nth, nthOf, sunsOf, type Hours, type Mood } from './moods';

const ALL = Object.entries(HOURS) as [string, Hours][];

/** How much light falls on level ground, all colours of it as an eye takes them. */
const falls = ({ day }: Mood): number => {
  const l = lights(day);
  const at = (o: number): number => 0.21 * l[o]! + 0.72 * l[o + 1]! + 0.07 * l[o + 2]!;
  return at(0) * day.from[2] + at(12);
};

describe('the hours of an arena', () => {
  it.each(ALL)('%s has its sunny day first, and as much light in all of them', (_, hours) => {
    const { all, round } = hours;
    expect(all[0]!.name).toBe('sunny');
    expect(round[0]).toBe(0);
    expect(new Set(round)).toEqual(new Set(all.keys()));
    // (those who play together count in fours)
    expect(4 % round.length).toBe(0);
    expect(new Set(all.map((m) => m.name)).size).toBe(all.length);
    const day = falls(all[0]!);
    for (const m of all) {
      expect(falls(m) / day, m.name).toBeGreaterThan(0.8);
      expect(falls(m) / day, m.name).toBeLessThan(1.35);
      // the slopes that are painted on the ground are lit from where the sun is by day
      const [a, b] = [m.day.from, all[0]!.day.from].map(([x, y]) => Math.atan2(y, x));
      expect(a, m.name).toBeCloseTo(b!, 5);
    }
  });

  it.each(ALL)('%s has a land beyond that knows each of its suns', (_, hours) => {
    const suns = sunsOf(hours);
    expect(suns.length).toBeLessThanOrEqual(SUNS);
    for (const m of hours.all) expect(suns[hourOf(hours, m).which]).toBe(m.day.from);
  });

  it('come round one after another, a round each, wherever one plays', () => {
    const been: Record<string, number> = {};
    const days = new Days(been);
    const plays = (name: string): string => {
      const { name: hour } = days.next(name, HOURS.arena);
      days.passes(name);
      return hour;
    };
    expect(['arena', 'arena', 'solo', 'arena', 'solo', 'arena', 'arena'].map(plays)).toEqual([
      ...['sunny', 'golden', 'sunny', 'sunny', 'golden', 'rainbow', 'sunny'],
    ]);
    // it is kept, and goes on from there another day
    expect(been).toEqual({ arena: 5, solo: 2 });
    expect(new Days(been).next('arena', HOURS.arena).name).toBe('golden');
  });

  it('are the same for all who play together, and it is day while they gather', () => {
    const [here, there] = [new Days({ arena: 3 }), new Days()];
    for (const seed of [1, 77, 1 << 20, 0x7ffffffe]) {
      expect(here.next('arena', HOURS.arena, seed)).toBe(there.next('arena', HOURS.arena, seed));
      const row = [0, 1, 2, 3, 4].map((n) => there.next('arena', HOURS.arena, nth(seed, n)).name);
      expect(row).toEqual(['sunny', 'golden', 'sunny', 'rainbow', 'sunny']);
      expect(nth(seed, nthOf(seed))).toBe(seed);
    }
    expect(here.next('arena', HOURS.arena, 1).name).toBe('sunny');
    const seen = Array.from({ length: 200 }, (_, i) => here.next('arena', HOURS.arena, i * 21));
    expect(new Set(seen).size).toBe(HOURS.arena.all.length);
  });

  it('may be asked for by name, and the plain day as well', () => {
    expect(new Days({}, 'rainbow').next('arena', HOURS.arena, 5).name).toBe('rainbow');
    expect(new Days({ arena: 1 }, 'none').next('arena', HOURS.arena).name).toBe('sunny');
  });
});

it('a round goes the same way at whatever hour it is played', () => {
  const { game } = alone('bruiser', 'gulch');
  const round = (hour: string): readonly [number, string] => {
    game.days = new Days({}, hour);
    game.lineUp({ crew: ['bruiser'], mine: 0, seed: 5, rivals: 1 });
    game.begin(1);
    for (let i = 0; i < 9 / STEP; i++) {
      game.step([{ ...idle(), gas: 1, want: Math.floor(i / 200) * 0.8, boost: i % 500 < 200 }]);
      game.news.length = game.noises.length = 0;
    }
    return [game.print, game.world.mood!.name];
  };
  const [day, red, storm] = [round('none'), round('red'), round('storm')];
  expect([day[1], red[1], storm[1]]).toEqual(['sunny', 'red', 'storm']);
  expect([red[0], storm[0]]).toEqual([day[0], day[0]]);
});
