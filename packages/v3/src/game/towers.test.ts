import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tower } from './tower';
import type { Towers } from './towers';
import { alone, aside, foeOf, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

/** Flat out, straight on. */
const on = (): Partial<Controls> => ({ gas: 1 });
const still = (): Partial<Controls> => ({});

describe('the towers of rock', () => {
  let stage: Stage;
  let me: Vehicle;
  let foe: Vehicle;
  let mate: Vehicle;
  beforeAll(() => {
    stage = alone('bruiser', 'gulch');
  });
  beforeEach(() => {
    stage.again('bruiser');
    const { game } = stage;
    me = game.me;
    foe = foeOf(game);
    mate = mateOf();
  });
  const towers = (): Towers => stage.game.bout!.wonder as Towers;
  /** The heavier one of the own side: it neither hops as it likes nor floats. */
  const mateOf = (): Vehicle =>
    stage.game.vehicles
      .filter((v) => v !== me && v.team === me.team)
      .reduce((a, b) => (b.spec.mass > a.spec.mass ? b : a));
  /** Those that stand in the long line, from one's own home on. */
  const line = (): Tower[] => {
    const { all } = towers();
    const { x } = stage.game.bout!.arena.homes[me.team]!;
    const way = [all.find((w) => w.domes.some((d) => d.to === me.team))!];
    for (;;) {
      const next = way.at(-1)!.near.find(({ w }) => !way.includes(w));
      if (!next) break;
      way.push(next.w);
    }
    expect(Math.abs(way[0]!.x - x)).toBeLessThan(250);
    return way;
  };
  /** Which way it is from one to another. */
  const from = (a: Tower, b: Tower): number => Math.atan2(b.y - a.y, b.x - a.x);
  /** The driver comes at one, along that way. */
  const rams = (w: Tower, a: number, speed = 430): void => {
    stage.put(me, w.x - Math.cos(a) * 90, w.y - Math.sin(a) * 90, a, speed);
    stage.goes(0.25, on);
    // and stays where nobody is hit by any of them
    stage.put(me, 0, -2100, 0);
  };
  /** One of the others blows one over, that way. */
  const blows = (v: Vehicle, w: Tower, a: number): void => {
    [w.s!.blowX, w.s!.blowY] = [Math.cos(a), Math.sin(a)];
    towers().hit(v, w.s!);
  };
  /** So many seconds on, with everybody out of the way but the one that stays there. */
  const waits = (v: Vehicle, x: number, y: number, seconds: number): void => {
    for (let t = 0; t < seconds && v.alive && v.z < 4; t += 0.05) {
      stage.put(v, x, y, 0);
      for (const [k, o] of stage.game.vehicles.entries()) if (o !== v) aside(o, k);
      stage.goes(0.05, still, false);
    }
  };

  it('stand if somebody only leans on them, and fall if they are rammed', () => {
    const w = line()[2]!;
    stage.put(me, w.x - 70, w.y, 0, 20);
    stage.goes(1, () => ({ gas: 0.1 }));
    expect(w.does).toBe('stands');
    rams(w, 0.4);
    expect(w.does).toBe('falls');
    expect(me.alive).toBe(true);
  });

  it('fall one against the next, from one end of the canyon to the other', () => {
    const way = line();
    expect(way.length).toBeGreaterThan(18);
    rams(way[1]!, from(way[1]!, way[2]!));
    const [row] = towers().rows;
    expect(row!.goes).toHaveLength(way.length - 2);
    expect(row!.to).toBe(1 - me.team);
    stage.goes(3, still);
    expect(way.filter((w) => w.does !== 'stands').length).toBeGreaterThan(5);
    expect(towers().rows).toHaveLength(1);
    stage.goes(8.5, still);
    expect(towers().rows).toHaveLength(0);
    // all but the one that was behind it, and none of those that stand elsewhere
    expect(way.filter((w) => w.does === 'stands')).toHaveLength(1);
    expect(towers().busy).toHaveLength(way.length - 1);
    const { deeds } = stage.game;
    expect(deeds.of('row')).toBe(way.length - 1);
  });

  it('knock the more out of a planet the longer the row was, and never most of it', () => {
    const theirs = 1 - me.team;
    const lost = (n: number): number => {
      stage.again('bruiser');
      me = stage.game.me;
      const planet = stage.has(theirs, 2000);
      const way = line();
      const w = way.at(-n)!;
      rams(w, n > 1 ? from(w, way.at(1 - n)!) : w.domes[0]!.a);
      expect(towers().bound).toBe(theirs);
      stage.goes(0.6 * n + 1, still);
      return 2000 - planet.n;
    };
    const [one, four, twelve] = [lost(1), lost(4), lost(12)];
    expect(one).toBeGreaterThan(60);
    expect(four).toBeGreaterThan(one * 1.5);
    expect(twelve).toBeGreaterThan(four * 1.5);
    expect(twelve).toBeLessThan(900);
  });

  it('squash whoever is under one, but none of those whose row it is', () => {
    const way = line();
    const [a, b] = [way[6]!, way[7]!];
    const [x, y] = [a.x + (b.x - a.x) * 0.5, a.y + (b.y - a.y) * 0.5];
    rams(way[5]!, from(way[5]!, a));
    // whoever sees it come may hop, and is back under it at once
    for (let t = 0; t < 2.5 && foe.alive; t += 0.1) {
      foe.z = 0;
      waits(foe, x, y, 0.1);
    }
    expect(foe.alive).toBe(false);
    expect(stage.game.deeds.of('squash')).toBe(1);

    stage.again('bruiser');
    me = stage.game.me;
    mate = mateOf();
    rams(line()[5]!, from(way[5]!, a));
    // thrown up, and soon down again
    let up = 0;
    for (let t = 0; t < 2.5; t += 0.05) {
      waits(mate, x, y, 0.05);
      up = Math.max(up, mate.z);
    }
    expect(mate.alive).toBe(true);
    expect(up).toBeGreaterThan(2);
  });

  it('are seen to come, and there is time to get out from under them', () => {
    const way = line();
    const [a, b] = [way[9]!, way[10]!];
    const [x, y] = [a.x + (b.x - a.x) * 0.5, a.y + (b.y - a.y) * 0.5 + 6];
    blows(foe, way[14]!, from(way[14]!, way[13]!));
    expect(towers().bound).toBe(me.team);
    stage.put(me, x, y, 0);
    const is = towers().comes(me)!;
    expect(is.in).toBeGreaterThan(1.5);
    expect(is.in).toBeLessThan(3.5);
    // too early to run, and then out to the side
    expect(towers().dodges(me)).toBeNull();
    stage.put(me, 0, -2100, 0);
    stage.goes(is.in - 1, still);
    stage.put(me, x, y, 0);
    const out = towers().dodges(me)!;
    expect(Math.abs(Math.sin(out.a - from(b, a)))).toBeGreaterThan(0.9);
    stage.put(me, x + Math.cos(out.a) * 90, y + Math.sin(out.a) * 90, 0);
    expect(towers().comes(me)).toBeNull();
    // whoever sent them has nothing to fear
    stage.put(foe, x, y, 0);
    expect(towers().comes(foe)).toBeNull();
  });

  it('come down on somebody who is right behind one', () => {
    const w = line()[8]!;
    // away from the others of the row, and a little beside the way it is pushed
    const a = Math.PI / 2;
    const [x, y] = [w.x + Math.cos(a + 0.3) * 150, w.y + Math.sin(a + 0.3) * 150];
    stage.put(foe, x, y, 0);
    stage.put(me, w.x - Math.cos(a) * 70, w.y - Math.sin(a) * 70, a, 430);
    for (let t = 0; t < 1.2 && foe.alive; t += 0.05) {
      Object.assign(foe, { x, y, z: 0, vx: 0, vy: 0, safe: 0 });
      stage.goes(0.05, on, false);
    }
    expect(foe.alive).toBe(false);
    expect(stage.game.mark.wrecks).toBe(1);
  });

  it('hold if one whom nobody drives runs into them by mistake', () => {
    const w = line()[8]!;
    stage.put(me, 0, -2100, 0);
    stage.put(foe, w.x, w.y - 80, Math.PI / 2, 430);
    stage.goes(0.4, still, false);
    expect(w.does).toBe('stands');
    expect(Math.hypot(foe.x - w.x, foe.y - w.y)).toBeLessThan(90);
  });

  it('stop where one was knocked out of the row', () => {
    const planet = stage.has(me.team, 2000);
    const way = line();
    blows(foe, way[9]!, from(way[9]!, way[8]!));
    expect(towers().bound).toBe(me.team);
    // right against them
    rams(way[4]!, from(way[4]!, way[5]!));
    expect(towers().rows).toHaveLength(2);
    expect(towers().rows.some((r) => r.to === me.team)).toBe(false);
    stage.goes(6, still);
    expect(towers().rows).toHaveLength(0);
    expect(planet.n).toBeGreaterThanOrEqual(2000);
    for (const w of way.slice(0, 4)) expect(w.does).toBe('stands');
  });

  it('are worth what they are made of, twice, at home', () => {
    const planet = stage.has(me.team, 500);
    const way = line();
    rams(way[0]!, way[0]!.domes[0]!.a);
    stage.goes(2, still);
    expect(planet.n).toBeGreaterThan(590);
  });

  it('are cubes when they are down, and half of those are whoever began it', () => {
    const { scrap } = stage.game.bout!;
    const way = line();
    rams(way[12]!, from(way[12]!, way[13]!));
    stage.put(me, way[12]!.x - 60, way[12]!.y + 260, 0);
    stage.goes(4, still);
    expect(scrap.n + me.load!.n).toBeGreaterThan(300);
    expect(me.load!.n).toBeGreaterThan(80);
  });

  it('come up out of the ground again and push aside whoever is there', () => {
    const w = line()[1]!;
    rams(w, from(w, line()[0]!));
    stage.goes(20, still);
    expect(w.does).toBe('gone');
    expect(towers().still(w.x, w.y)).toBe(false);
    stage.put(me, w.x + 5, w.y, 0);
    stage.goes(4, still);
    expect(w.does).toBe('stands');
    expect(towers().still(w.x, w.y)).toBe(true);
    expect(me.alive).toBe(true);
    expect(Math.hypot(me.x - w.x, me.y - w.y)).toBeGreaterThan(40);
  });

  it('are set off by those nobody drives, but not at once, and saved by them', () => {
    const way = line();
    const there = way[way.length - 4]!;
    stage.put(mate, there.x - 200, there.y, 0);
    expect(towers().offers(mate)).toBeNull();
    stage.goes(12, still);
    stage.has(1 - me.team, 2500);
    const [c, s] = [Math.cos(from(there, way.at(-3)!)), Math.sin(from(there, way.at(-3)!))];
    stage.put(mate, there.x - c * 200, there.y - s * 200, 0);
    const is = towers().offers(mate)!;
    expect(is.cubes).toBeGreaterThan(150);
    expect(towers().still(is.x, is.y)).toBe(true);
    // a row of the others comes at what they have at home
    stage.has(me.team, 1500);
    blows(foe, way[12]!, from(way[12]!, way[11]!));
    stage.put(mate, way[4]!.x, way[4]!.y + 150, 0);
    const saves = towers().offers(mate)!;
    expect(way.slice(1, 9).some((w) => w.x === saves.x && w.y === saves.y)).toBe(true);
    // which they may whatever else is on; and none of them begins another one meanwhile
    const { bone, stage: turns } = stage.game.bout!;
    vi.spyOn(bone!, 'out', 'get').mockReturnValue(true);
    expect([turns.yields(mate, 'row'), turns.yields(mate, 'one')]).toEqual([true, false]);
    expect(towers().offers(foe)).toBeNull();
    towers().rows.length = 0;
    expect(turns.yields(mate, 'row')).toBe(false);
    vi.restoreAllMocks();
  });

  it('are in the way of the eye as they fall', () => {
    const w = line()[8]!;
    rams(w, 0);
    stage.goes(0.3, still);
    const [c, s] = [Math.cos(w.a), Math.sin(w.a)];
    const beside = (off: number): [number, number, number] => [
      w.x + c * 40 - s * off,
      w.y + s * 40 + c * off,
      30,
    ];
    expect(towers().bars(beside(200), beside(-200))).toBe(true);
    expect(towers().bars(beside(200), beside(90))).toBe(false);
  });
});
