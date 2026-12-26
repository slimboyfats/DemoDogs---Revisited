import { expect, test } from 'vitest';
import type { Done, Job } from './jobs';
import { Pool } from './pool';
import { gearOf } from '../tricks/gear';
import { Layout } from '../world/layout';
import { ARENA_NAMES, worldOf } from '../world/worlds';
import { MAKES } from '../game/garage';
import { PRIZES, prizeOf, type Hat } from '../game/prizes';
import { hatOf } from '../game/hats';
import { assembled, clears, fill, isMade, jobOf, needs, soon, stages, thing } from './shelf';
import { work } from './jobs';

/** One that does what it is asked when it is told to. */
class Later extends Pool {
  readonly asked: Job[] = [];
  private readonly waits: (() => void)[] = [];

  override do<J extends Job>(job: J, then: (done: Done[J['kind']]) => void): void {
    this.asked.push(job);
    this.waits.push(() => {
      then(work(job));
    });
  }

  works(): void {
    this.waits.shift()!();
  }
}

const nap = (): Promise<void> => new Promise((next) => setTimeout(next, 0));

test('what is on its way already is not made a second time, and all who asked hear of it', async () => {
  const pool = new Later();
  const heard: string[] = [];
  const both = Promise.all([
    fill(pool, ['barrel-green', 'wasp'], () => heard.push('one')),
    fill(pool, ['barrel-green'], () => heard.push('other')),
  ]);
  expect(pool.asked.length).toBe(2);
  let there = false;
  void soon('barrel-green').then(() => (there = true));
  await nap();
  expect(there).toBe(false);
  pool.works();
  await nap();
  expect(there).toBe(true);
  expect(heard).toEqual(['one', 'other']);
  pool.works();
  await both;
  expect(heard.length).toBe(3);
  // it is on the shelf from now on: nobody makes it again
  expect(thing('barrel-green')).toBe(thing('barrel-green'));
  expect(assembled('wasp').vehicle.parts.length).toBeGreaterThan(3);
  await fill(pool, ['barrel-green', 'wasp'], () => undefined);
  await soon('barrel-green');
  expect(pool.asked.length).toBe(2);
});

test('one that was made without what it looks like from afar is made once more for that', async () => {
  const pool = new Later();
  const near = thing('barrel-green');
  expect(near.distant).toBeNull();
  const made = fill(pool, ['barrel-green'], () => undefined, true);
  expect(pool.asked).toEqual([{ kind: 'thing', name: 'barrel-green', afar: true }]);
  pool.works();
  await made;
  expect(thing('barrel-green', true).distant).not.toBeNull();
  await fill(pool, ['barrel-green'], () => undefined, true);
  await fill(pool, ['barrel-green'], () => undefined);
  expect(pool.asked.length).toBe(1);
});

test('of two worlds all is here, and of one further back only what they have as well', () => {
  const asked = (name: string): (() => boolean) => {
    const was = thing(name);
    return () => thing(name) === was;
  };
  const [bin, crate, mine, cell] = ['barrel-green', 'crate', 'mine', 'cell'] as const;
  clears([bin, crate]);
  const first = [asked(bin), asked(crate)] as const;
  clears([crate, mine]);
  const second = asked(mine);
  // to and fro between the two
  clears([bin, crate]);
  clears([crate, mine]);
  expect([...first, second].map((is) => is())).toEqual([true, true, true]);
  clears([cell]);
  expect([...first, second].map((is) => is())).toEqual([false, true, true]);
});

test.each(ARENA_NAMES)(
  'of %s all is made that is needed, and first what nobody can play without',
  (name) => {
    const layout = new Layout(name);
    const { round, rest } = stages(layout);
    expect([...round, ...rest].sort()).toEqual([...needs(layout)].sort());
    const { laid } = layout;
    // whatever one can touch stands there before a round begins, and what is out of a crate is there too
    for (const { name: what } of laid.spots) expect(round).toContain(what);
    for (const what of ['arms-missile', 'rocket', 'prize-bone']) expect(round).toContain(what);
    expect(rest.filter((n) => /^(arms|cargo|hat|prize|round|crate)/.test(n))).toEqual([]);
    expect(rest).toContain('fan-up0');
    // of what stands there the nearest comes first
    const { x, y } = worldOf(name).arena!.poses;
    const far = (what: string): number =>
      Math.min(
        ...laid.spots.filter((s) => s.name === what).map((s) => Math.hypot(s.x - x, s.y - y)),
      );
    const stood = round.filter((n) => far(n) < Infinity).map(far);
    expect(stood.length).toBeGreaterThan(8);
    expect(stood).toEqual([...stood].sort((a, b) => a - b));
  },
);

test('what is to be seen of whoever drives is made with the rest, and has a name', () => {
  const all = new Set(needs(new Layout('arena')));
  for (const make of MAKES) for (const name of gearOf(make)) expect(all).toContain(name);
  const hats = PRIZES.filter((p) => prizeOf(p).sort === 'hat') as Hat[];
  expect(hats.length).toBeGreaterThan(5);
  for (const name of hats.flatMap(hatOf)) expect(all).toContain(name);
  expect(hatOf(null)).toEqual([]);
});

test('whatever stands in an arena is there as it looks from afar as well, and what one holds or wears is not', () => {
  for (const name of ARENA_NAMES) {
    const { laid } = new Layout(name);
    for (const s of new Set([...laid.spots, ...(laid.scenery ?? [])].map((s) => s.name)))
      expect(jobOf(s, true), s).toMatchObject({ afar: true });
  }
  for (const s of ['arms-missile', 'hat-tophat', 'pup-REX-head'])
    expect(jobOf(s, true), s).toEqual({ kind: 'thing', name: s, afar: false });
  expect(jobOf('pup-REX-whole1', true)).toMatchObject({ afar: true });
  // so it is there once it is made, and nobody makes it a second time for that
  const hat = thing('hat-tophat', true);
  expect(hat.distant).toBeNull();
  expect(isMade('hat-tophat', true)).toBe(true);
  expect(thing('hat-tophat', true)).toBe(hat);
});
