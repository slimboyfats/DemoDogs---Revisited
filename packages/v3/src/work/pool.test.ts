import { describe, expect, it } from 'vitest';
import { HERE } from './here';
import type { Job } from './jobs';
import { Pool } from './pool';

/** A builder that does nothing until it is told to. */
class Slow {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  readonly has: { id: number; job: { name: string }; looks: boolean }[] = [];
  postMessage(what: { id: number; job: { name: string }; looks: boolean }): void {
    this.has.push(what);
  }
  finishes(): void {
    const { id, job } = this.has.shift()!;
    this.onmessage!({ data: { id, done: job.name } });
  }
}

function pool(n: number): {
  pool: Pool;
  all: Slow[];
  ask: (name: string, rank: number, kind?: string) => void;
} {
  const all = Array.from({ length: n }, () => new Slow());
  const p = new Pool(all as unknown as Worker[]);
  const ask = (name: string, rank: number, kind?: string): void =>
    p.do(
      { name, kind } as unknown as Job,
      () => undefined,
      () => rank,
    );
  return { pool: p, all, ask };
}
const names = (b: Slow): string[] => b.has.map((h) => h.job.name);

describe('the pool of builders', () => {
  it('gives each one job in hand and one to go on with, the most pressing first', () => {
    const { all, ask, pool: p } = pool(2);
    for (const [i, name] of ['a', 'b', 'c', 'd', 'e', 'f', 'g'].entries()) ask(name, 10 - i);
    expect(all.map(names)).toEqual([
      ['a', 'c'],
      ['b', 'd'],
    ]);
    all[1]!.finishes();
    // of those that wait the last asked for presses most
    expect(names(all[1]!)).toEqual(['d', 'g']);
    expect(p.load).toBe(6);
  });

  it('gives them more of what is missed already, and takes turns', () => {
    const { all, ask } = pool(2);
    for (let i = 0; i < 20; i++) ask(`m${i}`, -1);
    expect(all.map((b) => b.has.length)).toEqual([6, 6]);
    expect(names(all[0]!).slice(0, 3)).toEqual(['m0', 'm2', 'm4']);
  });

  it('sends nobody to look for anything where nothing was ever put away', () => {
    const { pool: p, all } = pool(1);
    const does = (job: Job): void => p.do(job, () => undefined);
    const looks = (): boolean[] => all[0]!.has.map((h) => h.looks);
    does({ kind: 'fine', name: 'mule', n: 2 });
    expect(looks()).toEqual([false]);
    all[0]!.finishes();
    p.laid.add('arena');
    does({ kind: 'fine', name: 'mule', n: 2 });
    expect(looks()).toEqual([true]);
  });

  it('has what somebody waits for with nothing else to look at made by whoever is free', () => {
    const { pool: p, all } = pool(3);
    const does = (job: Job, rank: number): void =>
      p.do(
        job,
        () => undefined,
        () => rank,
      );
    does({ kind: 'vehicle', make: 'mule' }, -4e6);
    for (const name of ['mule', 'arms-hoof']) does({ kind: 'fine', name, n: 2 }, -4e6);
    expect(all.map((b) => b.has.length)).toEqual([1, 1, 1]);
    // and all else by whoever made the vehicle
    does({ kind: 'fine', name: 'wasp', n: 1 }, -3e6);
    expect(names(all[0]!)).toContain('wasp');
  });

  it('has all that is seen from near by made by whoever made the vehicle, and the ground by the others', () => {
    const { pool: p, all } = pool(3);
    const does = (job: Job): void =>
      p.do(
        job,
        () => undefined,
        () => -1,
      );
    does({ kind: 'thing', name: 'hat-tophat', afar: true });
    does({ kind: 'vehicle', make: 'mule' });
    for (const name of ['mule', 'arms-hoof', 'hat-tophat']) does({ kind: 'fine', name, n: 2 });
    for (let x = 0; x < 8; x++) does({ kind: 'square', world: 'arena', x, y: 0 } as unknown as Job);
    const kinds = all.map((b) => b.has.map((h) => (h.job as unknown as Job).kind));
    expect(kinds[1]).toEqual(['vehicle', 'fine', 'fine', 'fine']);
    expect(kinds.flat().filter((k) => k === 'square')).toHaveLength(8);
    // one that never comes leaves that to another
    all[1]!.has.length = 0;
    all[1]!.onerror!();
    does({ kind: 'fine', name: 'wasp', n: 2 });
    p.floods();
    expect(all[1]!.has).toHaveLength(0);
    expect(new Set([...names(all[0]!), ...names(all[2]!)])).toContain('wasp');
  });

  it('drops what nobody wants any more', () => {
    const { all, ask, pool: p } = pool(1);
    let wanted = 1;
    let heard = false;
    ask('a', 1);
    ask('b', 1);
    p.do(
      { name: 'c' } as unknown as Job,
      () => undefined,
      () => wanted,
      () => (heard = true),
    );
    ask('d', 5);
    wanted = Infinity;
    expect(heard).toBe(false);
    all[0]!.finishes();
    expect(heard).toBe(true);
    expect(names(all[0]!)).toEqual(['b', 'd']);
    all[0]!.finishes();
    all[0]!.finishes();
    expect(p.load).toBe(0);
  });

  it('counts a job that takes long for more than one, so that no builder sits on a heap of them', () => {
    const { all, ask, pool: p } = pool(2);
    const long = (name: string): void =>
      p.do(
        { kind: 'thing', name } as Job,
        () => undefined,
        () => -1,
      );
    for (const name of ['a', 'b', 'c', 'd', 'e']) long(name);
    expect(all.map(names)).toEqual([
      ['a', 'c'],
      ['b', 'd'],
    ]);
    ask('short', -2);
    expect(all.map((b) => b.has.length)).toEqual([2, 2]);
    all[0]!.finishes();
    expect(names(all[0]!)).toEqual(['c', 'short', 'e']);
  });

  it('keeps half of them free for what breaks in a round, and has the rest done all the same', () => {
    const { all, ask, pool: p } = pool(4);
    const far = (): number => all.flatMap(names).filter((s) => s.startsWith('from afar')).length;
    p.fights = true;
    for (let i = 0; i < 5; i++) ask(`from afar ${i}`, 9e4, 'plain');
    expect(all.map((b) => b.has.length)).toEqual([1, 1, 0, 0]);
    ask('a house', -Infinity);
    ask('the ground', 1);
    expect(all.slice(2).map(names)).toEqual([['a house'], ['the ground']]);
    all[0]!.finishes();
    all[1]!.finishes();
    expect(far()).toBe(2);
    // while one picks a vehicle nothing breaks
    p.fights = false;
    all[0]!.finishes();
    all[2]!.finishes();
    expect([far(), p.load]).toEqual([2, 3]);
  });

  it('gives nothing else to one that is at something long, as the others are done sooner', () => {
    const { all, ask } = pool(2);
    ask('from afar', 9e4, 'plain');
    for (const name of ['here', 'there', 'over there']) ask(name, -1, 'painted');
    ask('a house', -Infinity);
    expect(all.map(names)).toEqual([['from afar'], ['here', 'there']]);
    all[1]!.finishes();
    expect(names(all[1]!)).toEqual(['there', 'a house', 'over there']);
  });

  it('has one of few at it, or it would never be done', () => {
    const { all, ask, pool: p } = pool(1);
    p.fights = true;
    for (const name of ['some day', 'or later']) ask(name, 9e4, 'plain');
    expect(names(all[0]!)).toEqual(['some day']);
    all[0]!.finishes();
    expect(names(all[0]!)).toEqual(['or later']);
  });

  it('asks for many at a time of what only has to be fetched', () => {
    const { all, pool: p } = pool(1);
    p.laid.add('lake');
    for (let i = 0; i < 40; i++)
      p.do(
        { kind: 'thing', name: `${i}` } as Job,
        () => undefined,
        () => -1,
      );
    expect(all[0]!.has.length).toBe(40);
    expect(all[0]!.has.every((h) => h.looks)).toBe(true);
    p.laid.clear();
    // what is on its way as something to fetch is over with as such
    while (all[0]!.has.length) all[0]!.finishes();
    for (let i = 0; i < 40; i++)
      p.do(
        { kind: 'thing', name: `${i}` } as Job,
        () => undefined,
        () => -1,
      );
    expect(all[0]!.has.length).toBe(2);
  });

  it('knows of a world whether what is only to be found there has been put away', () => {
    const strips = (world: string): number => {
      const { all, pool: p } = pool(1);
      p.laid.add('lake');
      for (let from = 0; from < 40; from++)
        p.do(
          { kind: 'plain', world, from, rows: 1, quick: true } as Job,
          () => undefined,
          () => -1,
        );
      expect(all[0]!.has.every((h) => h.looks)).toBe(true);
      return all[0]!.has.length;
    };
    expect([strips('lake'), strips('moon')]).toEqual([40, 2]);
  });

  it('hands out all that is missed when the page will not come to it for a while', () => {
    const { all, ask, pool: p } = pool(2);
    for (let i = 0; i < 20; i++) ask(`m${i}`, -1);
    for (let i = 0; i < 5; i++) ask(`later${i}`, 3);
    p.floods();
    expect(all.map((b) => b.has.length)).toEqual([10, 10]);
    expect(all.flatMap(names).some((n) => n.startsWith('later'))).toBe(false);
  });

  it('tells when all of them are there', async () => {
    const { all, pool: p } = pool(2);
    let there = false;
    void p.there.then(() => (there = true));
    const nap = (): Promise<void> => new Promise((next) => setTimeout(next, 0));
    all[0]!.onmessage!({ data: HERE });
    await nap();
    expect(there).toBe(false);
    all[1]!.onmessage!({ data: HERE });
    await nap();
    expect(there).toBe(true);
    await new Pool().there;
  });

  it('hears of those that were there before anybody listened', async () => {
    const all = [new Slow(), new Slow(), new Slow()] as unknown as Worker[];
    const heard = new Map(all.map((w, i) => [w, i < 2]));
    const p = new Pool(all, heard);
    // the third will never come: nobody waits for it, and it is given nothing
    await p.there;
    p.floods();
    for (let i = 0; i < 9; i++)
      p.do(
        { name: `${i}` } as unknown as Job,
        () => undefined,
        () => -1,
      );
    expect((all as unknown as Slow[]).map((b) => b.has.length)).toEqual([5, 4, 0]);
    expect(new Pool(all, new Map(all.map((w) => [w, false]))).many).toBe(false);
  });

  it('hands blocks over for good only to one that was heard of, and never where they are to stay', () => {
    const gone: boolean[] = [];
    const w = {
      onmessage: null as ((e: { data: unknown }) => void) | null,
      postMessage: (_: unknown, over: readonly ArrayBuffer[]) => gone.push(over.length > 0),
    };
    const p = new Pool([w as unknown as Worker]);
    const ask = (copied: boolean): void => {
      const job: Job = {
        kind: 'shatter',
        cells: new Uint8Array(8),
        size: [2, 2, 2],
        n: 2,
        seed: 1,
      };
      p.do(
        job,
        () => undefined,
        () => -1,
        undefined,
        copied,
      );
    };
    ask(false);
    w.onmessage!({ data: HERE });
    ask(false);
    ask(true);
    expect(gone).toEqual([false, true, false]);
  });

  it('gives what one was to do that cannot come to the others, or does it itself', async () => {
    const { all, ask, pool: p } = pool(2);
    for (const name of ['a', 'b', 'c', 'd']) ask(name, -1);
    let there = false;
    void p.there.then(() => (there = true));
    all[0]!.onerror!();
    expect(names(all[1]!).sort()).toEqual(['a', 'b', 'c', 'd']);
    all[1]!.onmessage!({ data: HERE });
    // whatever goes wrong with one that was there is another matter
    all[1]!.onerror!();
    await new Promise((next) => setTimeout(next, 0));
    expect([there, p.many]).toEqual([true, true]);

    const none = pool(1);
    const crate = new Promise((done) => {
      none.pool.do({ kind: 'thing', name: 'crate', afar: false }, done);
    });
    none.all[0]!.onerror!();
    expect(await crate).toHaveProperty('vol');
    expect(none.pool.many).toBe(false);
  });

  it('has done ahead of time what somebody asks for later, and has it done once', async () => {
    const { all, ask, pool: p } = pool(1);
    const square = (a: number): Job => ({ kind: 'square', world: 'arena', a, b: 0, digs: [] });
    ask('x', 0);
    p.ahead([square(1), square(2)], -5);
    const jobs = (): unknown[] => all[0]!.has.map((h) => h.job);
    expect(jobs().slice(1)).toEqual([square(1), square(2)]);
    const heard: string[] = [];
    // whoever asks first for one of them has that; another one, or a second time, is a job like any other
    p.do(square(2), () => heard.push('two'));
    p.do(square(2), () => heard.push('two again'));
    p.do(square(3), () => heard.push('three'));
    expect(jobs().length).toBe(3);
    all[0]!.finishes();
    all[0]!.finishes();
    all[0]!.finishes();
    await Promise.resolve();
    await Promise.resolve();
    expect(heard).toEqual(['two']);
    expect(jobs()).toEqual([square(2), square(3)]);
  });
});
