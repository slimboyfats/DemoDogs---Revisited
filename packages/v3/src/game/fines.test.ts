import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mesh } from '../engine/mesher';
import type { Handle, Renderer } from '../engine/renderer';
import { THINGS } from '../models/things';
import { gearOf } from '../tricks/gear';
import type { Done, Job } from '../work/jobs';
import type { Pool } from '../work/pool';
import { besides, coatsFor, Fines, GRAIN, HATTED, lookOf } from './fines';
import { MAKES } from './garage';

/** What was asked for of the builders, and has not been done yet. */
interface Asked {
  readonly job: Job & { kind: 'fine' };
  readonly rank: () => number;
  /** It is done, in so many parts with so many faces each. */
  readonly does: (many?: number, faces?: number) => void;
}

/** A chip, and builders that do nothing until they are told to. */
function there(): {
  fines: Fines;
  r: Renderer;
  jobs: Asked[];
  /** All there are pictures of on the chip. */
  chip: Set<Handle>;
  asked: () => string[];
} {
  const chip = new Set<Handle>();
  const jobs: Asked[] = [];
  const mesh = (faces: number): Mesh =>
    ({ quads: new Uint32Array(4), faces: new Uint8Array(4), faceCount: faces }) as unknown as Mesh;
  const r = {
    upload: ({ faceCount }: Mesh): Handle => {
      const h = { faces: faceCount } as unknown as Handle;
      chip.add(h);
      return h;
    },
    release: (h: Handle): void => void chip.delete(h),
  } as unknown as Renderer;
  const pool = {
    many: true,
    // (somebody lays in what the arenas are built of meanwhile)
    get load(): number {
      return jobs.length + 1;
    },
    do: (job: Asked['job'], then: (done: Done['fine']) => void, rank: () => number): void => {
      const is: Asked = {
        ...{ job, rank },
        does: (many = 1, faces = 1000) => {
          jobs.splice(jobs.indexOf(is), 1);
          then({ fine: Array.from({ length: many }, () => mesh(faces)) });
        },
      };
      jobs.push(is);
    },
  } as unknown as Pool;
  const fines = new Fines(pool);
  fines.on = true;
  return { fines, r, jobs, chip, asked: () => jobs.map((j) => j.job.name) };
}

const TRUCK = ['bigpaw', 'arms-spike', 'hat-tophat'];

describe('who stands before one’s eyes', () => {
  it('is there in finer blocks from the first picture on, with all they have on', () => {
    const { fines, r, jobs, asked } = there();
    fines.readies(TRUCK);
    expect(asked()).toEqual(TRUCK);
    expect(jobs.every((j) => j.job.n === GRAIN && j.rank() < 0)).toBe(true);
    for (const j of [...jobs]) j.does(j.job.name === 'bigpaw' ? 3 : 1);
    const seen = fines.stands(r, [TRUCK]);
    expect([...seen.keys()]).toEqual([
      'bigpaw#0',
      'bigpaw#1',
      'bigpaw#2',
      'arms-spike',
      'hat-tophat',
    ]);
    expect(fines.stands(r, [TRUCK])).toBe(seen);
  });

  it('is never another one before one’s eyes: what comes late is for the next time', () => {
    const { fines, r, jobs } = there();
    fines.readies(TRUCK);
    const [truck, spike, hat] = [...jobs];
    truck!.does(3);
    spike!.does();
    // the hat is not there yet, and stays as it is
    expect(fines.stands(r, [TRUCK]).size).toBe(4);
    hat!.does();
    for (let i = 0; i < 9; i++) expect(fines.stands(r, [TRUCK]).has('hat-tophat')).toBe(false);
    // one looks at another, and comes back
    expect(fines.stands(r, [['mule']]).size).toBe(0);
    expect(fines.stands(r, [TRUCK]).size).toBe(5);
  });

  it('is seen in what was made while it came down as it sits down on its springs', () => {
    const { fines, r, jobs } = there();
    fines.readies(TRUCK);
    const [truck, spike, hat] = [...jobs];
    spike!.does();
    expect(fines.stands(r, [TRUCK]).size).toBe(1);
    truck!.does(3);
    expect(fines.stands(r, [TRUCK]).size).toBe(1);
    fines.sits();
    expect(fines.stands(r, [TRUCK]).size).toBe(4);
    // and what is not there then either stays as it is
    hat!.does();
    expect(fines.stands(r, [TRUCK]).size).toBe(4);
  });

  it('keeps what it has as it puts on a hat, and has that finer as well if it is there', () => {
    const { fines, r, jobs } = there();
    fines.readies(['mule', 'hat-crown']);
    for (const j of [...jobs]) j.does();
    const names = (l: readonly string[]): string[] => [...fines.stands(r, [l]).keys()];
    expect(names(['mule'])).toEqual(['mule#0']);
    expect(names(['mule', 'hat-crown'])).toEqual(['mule#0', 'hat-crown']);
    // nobody has made that one
    expect(names(['mule', 'hat-party'])).toEqual(['mule#0']);
    expect(jobs.map((j) => j.job.name)).toEqual(['hat-party']);
  });

  it('may be many, and one that is late is so by itself', () => {
    const { fines, r, jobs } = there();
    fines.readies(['mule', 'wasp@1']);
    jobs[0]!.does(2);
    expect([...fines.stands(r, [['mule'], ['wasp@1']]).keys()]).toEqual(['mule#0', 'mule#1']);
  });

  it('is as it always is if nobody asks for more', () => {
    const { fines, r, jobs } = there();
    fines.on = false;
    fines.readies(TRUCK);
    fines.may(TRUCK);
    expect(fines.stands(r, [TRUCK]).size).toBe(0);
    expect(jobs).toHaveLength(0);
  });
});

describe('whoever waits for it', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('goes on as soon as all of it is made, or when it is too late for that', async () => {
    const { fines, jobs } = there();
    const told: string[] = [];
    void fines.soon(TRUCK).then(() => told.push('truck'));
    void fines.soon(['mule'], 300).then(() => told.push('mule'));
    const [, , , mule] = jobs;
    for (const j of jobs.slice(0, 2)) j.does();
    await vi.advanceTimersByTimeAsync(100);
    expect(told).toEqual([]);
    jobs[0]!.does();
    await vi.advanceTimersByTimeAsync(1);
    expect(told).toEqual(['truck']);
    await vi.advanceTimersByTimeAsync(300);
    expect(told).toEqual(['truck', 'mule']);
    mule!.does();
    // what is there already nobody waits for
    void fines.soon([...TRUCK, 'mule']).then(() => told.push('all'));
    await vi.advanceTimersByTimeAsync(0);
    expect(told).toEqual(['truck', 'mule', 'all']);
  });
});

it('is made one after another for all others while nobody has anything else to do', () => {
  const { fines, r, jobs, chip, asked } = there();
  fines.may(['wasp', 'skitter', 'wasp', 'mule']);
  const looks = (): unknown => fines.stands(r, [['hat-cone']]);
  looks();
  // what one looks at comes first
  expect(asked()).toEqual(['hat-cone']);
  jobs[0]!.does();
  looks();
  looks();
  looks();
  expect(asked()).toEqual(['wasp']);
  expect(jobs[0]!.rank()).toBeGreaterThan(0);
  jobs[0]!.does(4);
  looks();
  expect(chip.size).toBe(5);
  looks();
  expect(asked()).toEqual(['skitter']);
  // somebody picks that one now
  void fines.soon(['skitter']);
  expect(jobs).toHaveLength(1);
  expect(jobs[0]!.rank()).toBeLessThan(0);
});

it('gives back the room as a round begins, but for what one drives oneself', () => {
  const { fines, r, jobs, chip } = there();
  fines.may(['wasp', 'mule']);
  fines.readies(TRUCK);
  for (const j of [...jobs]) j.does();
  fines.stands(r, [TRUCK]);
  fines.stands(r, [TRUCK]);
  jobs[0]!.does();
  fines.stands(r, [TRUCK]);
  fines.readies(['mule']);
  expect(chip.size).toBe(4);
  fines.leaves(r, TRUCK);
  expect(chip.size).toBe(3);
  // that is of no use to anybody now
  expect(jobs[0]!.rank()).toBe(Infinity);
  jobs[0]!.does();
  expect(chip.size).toBe(3);
  // and it is there at once when one is back
  expect(fines.stands(r, [TRUCK]).size).toBe(3);
  expect(jobs).toHaveLength(0);
});

describe('whoever is in a round', () => {
  it('has its own blocks in that light: made before all one may look at, and all of it there as it begins', () => {
    const { fines, r, jobs, asked } = there();
    fines.may(['wasp']);
    fines.drives(r, ['bigpaw', 'mule@1', 'tank@0', 'mule@1']);
    // one looks at somebody else on the first screen meanwhile
    const looks = (): unknown => fines.stands(r, []);
    looks();
    expect(asked()).toEqual(['bigpaw']);
    expect([jobs[0]!.job.n, jobs[0]!.rank() > 0]).toEqual([1, true]);
    jobs[0]!.does(3);
    looks();
    looks();
    expect(asked()).toEqual(['mule@1']);
    // off to the lights: that presses now, and so does what nobody was asked for yet
    fines.leaves(r, []);
    fines.drives(r, ['bigpaw', 'mule@1', 'tank@0'], true);
    expect(asked()).toEqual(['mule@1', 'tank@0']);
    expect(jobs.every((j) => j.rank() < 0)).toBe(true);
    const seen = fines.fights(r);
    expect([...seen.keys()]).toEqual(['bigpaw#0', 'bigpaw#1', 'bigpaw#2']);
    expect([...seen.values()].every((f) => f.small === null)).toBe(true);
    expect(fines.fights(r)).toBe(seen);
    // one more a picture goes to the chip
    for (const j of [...jobs]) j.does();
    expect([fines.fights(r).size, fines.fights(r).size]).toEqual([4, 5]);
    expect(jobs).toHaveLength(0);
  });

  it('keeps that for as long as it is in one after another, and nobody else does', () => {
    const { fines, r, jobs, chip } = there();
    fines.drives(r, ['mule@1', 'tank@0'], true);
    const [mule, tank] = [...jobs];
    mule!.does();
    fines.fights(r);
    fines.drives(r, ['mule@1', 'wasp@0']);
    expect([...fines.fights(r).keys()]).toEqual(['mule@1#0']);
    // that one is of no use to anybody now
    expect(tank!.rank()).toBe(Infinity);
    tank!.does();
    fines.drives(r, ['wasp@0'], true);
    expect([fines.fights(r).size, chip.size]).toEqual([0, 0]);
  });

  it('is as it always is if nobody asks for more', () => {
    const { fines, r, jobs } = there();
    fines.on = false;
    fines.drives(r, TRUCK, true);
    expect([fines.fights(r).size, jobs.length]).toEqual([0, 0]);
  });
});

it('has no more on the chip than there is room for, and what is looked at stays', () => {
  const { fines, r, jobs, chip } = there();
  const sees = (name: string): void => {
    fines.readies([name]);
    for (const j of [...jobs]) j.does(1, 9e5);
    fines.stands(r, [[name]]);
    fines.stands(r, [[name]]);
  };
  for (const m of MAKES) sees(m);
  expect(chip.size).toBeLessThan(5);
  expect(fines.stands(r, [[MAKES.at(-1)!]]).size).toBe(1);
});

it('is made of the vehicle in its paint, its dog, gear and hat; first of those one gets to first', () => {
  expect(lookOf('bigpaw', 'tophat')).toEqual(['bigpaw', 'pup-TINY', 'arms-spike', 'hat-tophat']);
  expect(lookOf('bigpaw', 'propeller', 'bigpaw+tiger')).toEqual([
    'bigpaw+tiger',
    'pup-TINY',
    'arms-spike',
    'hat-propeller',
    'hat-blades',
  ]);
  const all = besides('bruiser').filter((n) => (MAKES as readonly string[]).includes(n));
  expect(all.slice(0, 3)).toEqual([MAKES[1], MAKES.at(-1), MAKES[2]]);
  expect(new Set(all).size).toBe(MAKES.length - 1);
  expect(besides('bruiser')).toEqual(expect.arrayContaining([...gearOf('bigpaw')]));
  // whoever wears a coat of paint has it on whatever they pick
  expect(besides('bruiser', 'tiger')[0]).toBe(`${MAKES[1]}+tiger`);
});

it('is asked for as somebody tries it on: all the hats, and all the coats for what they drive', () => {
  const some = ['hat-tophat', 'hat-propeller', 'hat-blades', 'hat-cone'];
  expect(HATTED).toEqual(expect.arrayContaining(some));
  expect(coatsFor('mule')).toContain('mule+tiger');
  expect(HATTED.every((name) => name in THINGS)).toBe(true);
});
