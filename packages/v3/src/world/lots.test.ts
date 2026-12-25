import { describe, expect, test } from 'vitest';
import { about } from '../engine/area';
import type { Renderer } from '../engine/renderer';
import { Blank } from '../game/testing';
import { work, type Done, type Job } from '../work/jobs';
import type { Pool } from '../work/pool';
import { jobsFor } from '../work/stock';
import { LEVEL } from './ground';
import { Land } from './land';
import { lotsOf, stripsOf } from './lots';
import { looksAt } from './pitch';
import { ARENA_NAMES, worldOf, type WorldName } from './worlds';

interface Asked {
  readonly job: Job;
  readonly then: (done: Done[Job['kind']]) => void;
}

/** What a page asks for of an arena's ground as it opens there: builders that never do anything hear of
 * it. `laid`: the worlds that its phone has kept. */
function opens(name: WorldName, ...laid: WorldName[]) {
  const all: Asked[] = [];
  const pool = {
    many: true,
    load: 9,
    laid: new Set(laid),
    do: (job: Job, then: Asked['then']) => all.push({ job, then }),
  };
  const { ground, course, arena, lies } = worldOf(name);
  const { sees, poses } = arena!;
  const r = new Blank() as unknown as Renderer;
  const land = new Land(name, ground(course()), r, pool as unknown as Pool, sees, lies);
  land.brings();
  /** One looks at it from so far beside where one stands. */
  const wants = (aside: number): void => {
    const heading = looksAt(poses.a, poses.round);
    const x = poses.x + Math.cos(heading) * aside;
    const y = poses.y - Math.sin(heading) * aside;
    land.want(about(x, y, sees!), x, y, { at: [x, y, 0], away: 60, heading });
  };
  return { land, all, wants };
}

describe.each(ARENA_NAMES)('%s', (name) => {
  test('has in its lots all that one sees of it first, and little more', () => {
    const lots = lotsOf(name).flat().map(String);
    expect(new Set(lots).size).toBe(lots.length);
    const { all, wants } = opens(name);
    expect(all).toEqual([]);
    // as it is looked at with a phone upright, and with a very broad one
    wants(0);
    wants(60);
    const asked = all.map(({ job }) => job as Extract<Job, { kind: 'square' }>);
    expect(asked.length).toBeGreaterThan(350);
    for (const { a, b } of asked) expect(lots).toContain(`${a},${b}`);
    expect(lots.length).toBeLessThan(asked.length * 1.15);
  });

  test('is looked over from afar in strips that are all of it, each row once', () => {
    const { whole } = worldOf(name).arena!;
    const rows = stripsOf(whole).flatMap((s) =>
      Array.from({ length: s.rows }, (_, k) => s.from + k),
    );
    expect(rows).toEqual(rows.map((_, k) => k));
    expect(rows.length * 4).toBe(whole.y1 - whole.y0);
  });
});

test('what one sees first is brought by the lot where the phone has kept it', () => {
  const lots = lotsOf('moon');
  const { land, all, wants } = opens('moon', 'lake', 'moon');
  // nobody has to build any of it
  wants(60);
  expect(all.map(({ job }) => job.kind)).toEqual(lots.map(() => 'lot'));
  // the phone has it by the same name
  const laid = new Set(jobsFor('moon').map((j) => JSON.stringify(j)));
  for (const { job } of all) expect(laid.has(JSON.stringify(job))).toBe(true);
  const n = 3;
  const { job, then } = all[n]!;
  const lot = lots[n]!;
  expect(land.soil(...lot[0]!)).toBeNull();
  then(work(job));
  let level = 0;
  for (const [a, b] of lot) {
    const { soil, heights, mesh } = work({ kind: 'square', world: 'moon', a, b, digs: [] });
    expect(land.soil(a, b)).toEqual(soil);
    const high = heights[heights.length > 1 ? 9 + 7 * 64 : 0]!;
    expect(land.height(a * 64 + 9, b * 64 + 7)).toBe(high - LEVEL);
    if (!mesh) level++;
  }
  expect(level).toBeGreaterThan(lot.length / 2);
  // what is dug there later is built as ever
  const before = all.length;
  const [a, b] = lot[0]!;
  land.dig({ x: a * 64 + 30, y: b * 64 + 30, z: 4, r: 12 });
  const dug = all.slice(before).map((l) => l.job);
  expect(dug.some((j) => j.kind === 'square' && j.digs.length === 1)).toBe(true);
});
