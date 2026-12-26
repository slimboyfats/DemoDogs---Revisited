import { describe, expect, it } from 'vitest';
import type { Bout } from './bout';
import { Evens } from './evens';
import type { Game } from './game';
import { EVERYTHING } from './unpacks';
import type { Vehicle } from './vehicle';
import type { World } from '../world/worlds';

/** A round that stands like this: how many cubes each side has, or each one if they are on their
 * own; the first of them is driven, or so many. */
function stands(
  has: readonly number[],
  teams: boolean,
  many = 1,
  rivals: World['rivals'] = {},
): { evens: Evens; all: Vehicle[] } {
  const each = teams ? [0, 0, 0, 0, 1, 1, 1, 1] : has.map((_, i) => i);
  const all = each.map(
    (team, i) => ({ team, driven: i < many, alive: true, x: 0, y: 0 }) as Vehicle,
  );
  const people = all.slice(0, many);
  const game = {
    time: 1,
    vehicles: all,
    people,
    skill: 1,
    box: EVERYTHING,
    world: { rivals },
  } as unknown as Game;
  const bout = {
    teams,
    rules: teams ? 'teams' : 'solo',
    score: (k: number) => has[k]!,
    arena: { homes: [{ x: -1000 }, { x: 1000 }] },
  } as unknown as Bout;
  const evens = new Evens(game, bout);
  evens.step();
  return { evens, all };
}

describe('each for themselves', () => {
  it('whoever has the most has everybody after them, whether anybody drives it or not', () => {
    const { evens, all } = stands([900, 2600, 700, 600, 400, 300, 200, 100], false);
    const wanted = all.map((v) => evens.hunts(v));
    expect(Math.max(...wanted)).toBe(wanted[1]);
    expect(wanted[1]).toBeGreaterThan(1.3);
    expect(wanted[7]).toBeLessThan(0.8);
  });

  it('the others go all out only while they have a good deal less than whoever drives', () => {
    const { evens, all } = stands([900, 900, 200, 0, 0, 0, 0, 0], false);
    expect(evens.pace(all[0]!)).toBe(1);
    expect(evens.pace(all[1]!)).toBeLessThan(0.9);
    expect(evens.pace(all[2]!)).toBeGreaterThan(1);
  });

  it('whoever drives is robbed less while they are behind, and no less once they lead', () => {
    const behind = stands([100, 1500, 0, 0, 0, 0, 0, 0], false);
    expect(behind.evens.robs(behind.all[0]!, behind.all[1]!)).toBeLessThan(0.5);
    const ahead = stands([1500, 100, 0, 0, 0, 0, 0, 0], false);
    expect(ahead.evens.robs(ahead.all[0]!, ahead.all[1]!)).toBeGreaterThan(1.05);
  });
});

describe('in teams', () => {
  it('nobody is after one of those that nobody drives more than after another', () => {
    const { evens, all } = stands([3000, 200], true);
    expect(all.slice(1).map((v) => evens.hunts(v))).toEqual(Array(7).fill(1));
    expect(evens.hunts(all[0]!)).toBeGreaterThan(1.3);
  });

  it('those against people find the more the further they are behind, and nobody else does', () => {
    const finds = (us: number, them: number): number[] => {
      const { evens, all } = stands([us, them], true);
      expect(all.slice(0, 4).map((v) => evens.finds(v))).toEqual(Array(4).fill(1));
      return all.slice(4).map((v) => evens.finds(v));
    };
    const [behind, even, ahead] = [finds(3000, 500), finds(800, 800), finds(500, 3000)];
    expect(Math.min(...behind)).toBeGreaterThan(Math.max(...even));
    expect(Math.min(...even)).toBeGreaterThan(Math.max(...ahead));
    // and with people on both sides it is nobody
    const { evens, all } = stands([3000, 500], true, 5);
    expect(all.map((v) => evens.finds(v))).toEqual(Array(8).fill(1));
  });

  it('an arena may have rivals who are slower, or who find more, and it is nobody else', () => {
    const look = (rivals: World['rivals']): { pace: number[]; finds: number[] } => {
      const { evens, all } = stands([800, 800], true, 1, rivals);
      return { pace: all.map((v) => evens.pace(v)), finds: all.map((v) => evens.finds(v)) };
    };
    const [as, other] = [look({}), look({ pace: 0.9, finds: 1.5 })];
    for (let i = 0; i < 8; i++) {
      expect(other.pace[i]).toBeCloseTo(as.pace[i]! * (i < 4 ? 1 : 0.9));
      expect(other.finds[i]).toBeCloseTo(as.finds[i]! * (i < 4 ? 1 : 1.5));
    }
  });

  it('the more friends are on a side, the less a blow costs them as long as it is not ahead', () => {
    const [one, two, three] = [1, 2, 3].map((many) => {
      const { evens, all } = stands([500, 500], true, many);
      return evens.robs(all[0]!, all[4]!);
    }) as [number, number, number];
    expect(two).toBeLessThan(one * 0.95);
    expect(three).toBeLessThan(two * 0.95);
  });

  it('and the more once it is ahead', () => {
    const [one, three] = [1, 3].map((many) => {
      const { evens, all } = stands([1900, 500], true, many);
      return evens.robs(all[0]!, all[4]!);
    }) as [number, number];
    expect(three).toBeGreaterThan(one * 1.1);
  });
});

describe('what somebody would see', () => {
  it('is worth more to those that nobody drives, and so are they to one another', () => {
    const { evens, all } = stands([500, 500], true);
    const [me, , , , foe] = all as [Vehicle, Vehicle, Vehicle, Vehicle, Vehicle];
    Object.assign(me, { a: 0, vx: 200, vy: 0 });
    // before whoever drives, behind them, and far off
    const [before, behind, off] = [500, -700, 4000].map((x) => {
      Object.assign(foe, { x, y: 0 });
      return [evens.draws(foe, x, 0), evens.shows(foe)] as const;
    }) as [readonly [number, number], readonly [number, number], readonly [number, number]];
    expect(before[0]).toBeGreaterThan(behind[0] * 1.5);
    expect(before[1]).toBeGreaterThan(3);
    expect(behind[1]).toBe(1);
    expect(off).toEqual([1, 1]);
    expect(evens.shows(me)).toBe(1);
    expect(evens.draws(foe, 500, 0)).toBeLessThanOrEqual(evens.most);
  });

  it('is who comes at them: they are worth less to those behind them', () => {
    const { evens, all } = stands([500, 500], true);
    const [me, , , , foe] = all as [Vehicle, Vehicle, Vehicle, Vehicle, Vehicle];
    me.a = Math.PI / 2;
    const [before, beside, behind] = [
      [0, 400],
      [400, 0],
      [0, -400],
    ].map(([x, y]) => evens.wants(Object.assign(foe, { x, y }), me)) as [number, number, number];
    expect(before).toBeGreaterThan(beside * 1.5);
    expect(beside).toBeGreaterThan(behind * 1.5);
    expect(before).toBeLessThanOrEqual(evens.most);
  });
});
