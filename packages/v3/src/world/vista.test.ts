import { expect, test } from 'vitest';
import type { Hills } from '../engine/afar';
import { about, type Area } from '../engine/area';
import type { Rows } from '../engine/plain';
import type { Renderer } from '../engine/renderer';
import { Blank } from '../game/testing';
import type { Done, Job } from '../work/jobs';
import { Pool } from '../work/pool';
import { LEVEL, SQUARE } from './ground';
import { Land } from './land';
import { Vista } from './vista';
import { worldOf } from './worlds';

interface Asked {
  readonly job: Job;
  readonly rank: () => number;
  readonly then: (done: unknown) => void;
}

/** Builders that never do anything: what they were asked for lies here. */
class Asks extends Pool {
  all: Asked[] = [];

  override get many(): boolean {
    return true;
  }

  override do<J extends Job>(
    job: J,
    then: (done: Done[J['kind']]) => void,
    rank: () => number = () => 0,
  ): void {
    this.all.push({ job, rank, then: then as (done: unknown) => void });
  }

  /** All of a kind that nobody has taken yet, and that press most first. */
  takes(kind: Job['kind']): Asked[] {
    const l = this.all.filter((a) => a.job.kind === kind);
    this.all = this.all.filter((a) => a.job.kind !== kind);
    return l.sort((a, b) => a.rank() - b.rank());
  }
}

const arena = worldOf('arena').arena!;

test('the ground in the picture is built before all that lies beside and behind it', () => {
  const pool = new Asks();
  const sees = 640;
  const land = new Land(
    'arena',
    () => undefined,
    new Blank() as unknown as Renderer,
    pool,
    sees,
    () => LEVEL,
  );
  const [x, y] = [300, -200];
  // from the west one looks east
  const cam = { at: [x, y, 0], away: 100, heading: Math.PI / 2 } as const;
  const all = about(x, y, sees);
  land.want(all, x, y, cam);
  expect(land.ready(all, x, y)).toBe(0);
  const squares = pool.takes('square');
  expect(squares.length).toBeGreaterThan(300);
  /** How far before the eye a square is, and how far to a side. */
  const seen = ({ job }: Asked): [number, number] => {
    const { a, b } = job as Extract<Job, { kind: 'square' }>;
    return [(a + 0.5) * SQUARE - x + 100, Math.abs((b + 0.5) * SQUARE - y)];
  };
  const plainly = (s: Asked): boolean => {
    const [off, aside] = seen(s);
    return off > 0 && aside < off * 1.3;
  };
  const last = squares.findLastIndex(plainly);
  for (const s of squares.slice(0, last + 1)) {
    const [off, aside] = seen(s);
    expect(off).toBeGreaterThan(-SQUARE * 2);
    expect(aside).toBeLessThan(Math.max(0, off) * 1.45 + SQUARE * 2);
  }
  expect(last).toBeLessThan(squares.length * 0.55);
  // it is all there once those are, whatever is still missing behind one
  const bytes = (): Uint8Array => new Uint8Array(SQUARE * SQUARE);
  const mesh = { size: [SQUARE, SQUARE, 8], quads: bytes(), faces: bytes() };
  for (const s of squares.slice(0, last + 1))
    s.then({ mesh, heights: bytes(), tops: bytes(), soil: bytes() });
  expect(land.ready(all, x, y)).toBeGreaterThan(0.93);
  // and after one has turned round the others press more
  const press = squares.find((s) => seen(s)[0] < -300 && seen(s)[1] < 60)!;
  const was = press.rank();
  land.want(all, x, y, { ...cam, heading: -Math.PI / 2 });
  expect(press.rank()).toBeLessThan(was);
});

test('a world is looked over from afar in a hurry first, and better when there is time', () => {
  const pool = new Asks();
  const put: number[] = [];
  const refined: number[] = [];
  const shaded: Area[] = [];
  let hills: unknown = null;
  let rounds = 0;
  const plain = {
    lay: () => (put.length = 0),
    anew: () => rounds++,
    put: ({ from }: Rows) => put.push(from),
    refine: ({ from }: Rows) => refined.push(from),
  };
  let mirrors = 0;
  const r = {
    plain,
    mirror: { clear: () => mirrors++ },
    beyond: (_: unknown, h: Hills | null) => (hills = h && [h.corners.byteLength, h.order.length]),
    rises: () => undefined,
  };
  const vista = new Vista(r as unknown as Renderer, pool, 'arena', arena, (a) => shaded.push(a));
  const [far] = pool.takes('beyond');
  const quick = pool.takes('plain');
  const jobs = quick.map((q) => q.job as Extract<Job, { kind: 'plain' }>);
  expect(jobs.every((j) => j.quick)).toBe(true);
  // they take turns at all of it: no row is missing and none is done twice
  const rows = jobs.flatMap((j) => Array.from({ length: j.rows }, (_, k) => j.from + k));
  expect(rows.sort((a, b) => a - b)).toEqual(rows.map((_, k) => k));
  expect(rows.length * 4).toBe(arena.whole.y1 - arena.whole.y0);
  const wide = (arena.whole.x1 - arena.whole.x0) / 4;
  const strip = (a: Asked): void => {
    const { from, rows, quick } = a.job as Extract<Job, { kind: 'plain' }>;
    a.then({ from, colours: new Uint8Array(wide * rows * 4), quick });
  };
  quick.slice(1).forEach(strip);
  const land: Hills = { corners: new ArrayBuffer(8), order: new Uint32Array(6), cake: [] };
  far!.then(land);
  expect(vista.there).toBe(false);
  expect(pool.all.length).toBe(0);
  strip(quick[0]!);
  expect(vista.there).toBe(true);
  const fine = pool.takes('plain');
  expect(fine.map((a) => (a.job as Extract<Job, { kind: 'plain' }>).quick)).not.toContain(true);
  expect(fine.length).toBe(quick.length);
  // nobody waits for the better look
  expect(Math.min(...fine.map((a) => a.rank()))).toBeGreaterThan(1000);
  // nothing of it is on the chip before that world is the one that is looked at
  expect([put.length, hills]).toEqual([0, null]);
  vista.shows();
  expect([put.length, shaded.length, hills]).toEqual([quick.length, quick.length, [8, 6]]);
  // that is on the chip now, and nobody has a use for it here any more
  expect(land.corners.byteLength + land.order.length).toBe(0);
  strip(fine[0]!);
  expect(refined.length).toBe(1);
  // for the next round the renderer has it all, and only the shadows are worked out again
  vista.shows();
  expect([put.length, rounds, shaded.length]).toEqual([quick.length, 1, quick.length + 1]);
  expect([hills, mirrors]).toEqual([[8, 6], 1]);
  expect(shaded.at(-1)).toEqual(arena.whole);
  vista.leave();
  expect(fine[1]!.rank()).toBe(Infinity);
  strip(fine[1]!);
  expect(refined.length).toBe(1);
});

test('what a phone kept of the finer look is not looked at again', () => {
  const pool = new Asks();
  const r = {} as unknown as Renderer;
  const vista = new Vista(r, pool, 'arena', arena, () => undefined);
  pool.takes('beyond')[0]!.then('hills');
  const strips = pool.takes('plain');
  const wide = (arena.whole.x1 - arena.whole.x0) / 4;
  strips.forEach((a, k) => {
    const { from, rows } = a.job as Extract<Job, { kind: 'plain' }>;
    // it had all but two of them
    a.then({ from, colours: new Uint8Array(wide * rows * 4), quick: k === 3 || k === 7 });
  });
  expect(vista.there).toBe(true);
  const again = pool.takes('plain').map(({ job }) => job as Extract<Job, { kind: 'plain' }>);
  expect(again.map((j) => j.quick)).toEqual([false, false]);
  expect(again.map((j) => j.from)).toEqual(
    [3, 7].map((k) => (strips[k]!.job as Extract<Job, { kind: 'plain' }>).from),
  );
});

test('where one is there before all of it is made there is a rough look first, and the hills come up', () => {
  const pool = new Asks();
  const put: number[] = [];
  const rises: number[] = [];
  const beyond: boolean[] = [];
  const plain = { lay: () => undefined, put: ({ from }: Rows) => put.push(from) };
  const r = {
    ...{ plain, mirror: { clear: () => undefined } },
    beyond: (_: unknown, h: Hills | null) => beyond.push(h !== null),
    rises: (up: number) => rises.push(up),
  };
  const vista = new Vista(r as unknown as Renderer, pool, 'arena', arena, () => undefined, true);
  const rows = (a: Asked): Extract<Job, { kind: 'plain' }> =>
    a.job as Extract<Job, { kind: 'plain' }>;
  const [first, ...strips] = pool.takes('plain');
  expect(rows(first!).rough).toBe(true);
  expect(rows(first!).rows * 4).toBe(arena.whole.y1 - arena.whole.y0);
  expect(strips.every((s) => !rows(s).rough)).toBe(true);
  const [far] = pool.takes('beyond');
  // one looks at it already: the sky is known, and nothing else
  vista.shows();
  expect([beyond, vista.flat, put.length]).toEqual([[false], false, 0]);
  const wide = (arena.whole.x1 - arena.whole.x0) / 4;
  const done = (a: Asked): Rows => ({
    ...{ from: rows(a).from, colours: new Uint8Array(wide * rows(a).rows * 4), quick: true },
  });
  first!.then(done(first!));
  expect([vista.flat, vista.there, put]).toEqual([true, false, [0]]);
  strips[2]!.then(done(strips[2]!));
  expect(put).toEqual([0, rows(strips[2]!).from]);
  far!.then({ corners: new ArrayBuffer(8), order: new Uint32Array(6), cake: [] } satisfies Hills);
  expect([beyond, rises]).toEqual([[false, true], [0]]);
  for (let i = 0; i < 90; i++) vista.step(1 / 60);
  expect(rises.at(-1)).toBeCloseTo(1, 9);
  // (a little too high for a moment, and once they are there nobody says it any more)
  expect(Math.max(...rises)).toBeGreaterThan(1.001);
  expect(rises.length).toBeLessThan(60);
  // the rough look is no better than what came before it
  vista.leave();
  expect(rises.at(-1)).toBe(1);
});

test('a rough look that is late lies under nothing that is better', () => {
  const pool = new Asks();
  const put: number[] = [];
  const plain = { lay: () => undefined, put: ({ from }: Rows) => put.push(from) };
  const r = { plain, beyond: () => undefined, rises: () => undefined };
  const vista = new Vista(r as unknown as Renderer, pool, 'arena', arena, () => undefined, true);
  const [first, strip] = pool.takes('plain');
  vista.shows();
  const wide = (arena.whole.x1 - arena.whole.x0) / 4;
  const does = (a: Asked): void => {
    const { from, rows } = a.job as Extract<Job, { kind: 'plain' }>;
    a.then({ from, colours: new Uint8Array(wide * rows * 4), quick: true });
  };
  does(strip!);
  const was = put.length;
  does(first!);
  expect(put.length).toBe(was);
});
