import { describe, expect, it } from 'vitest';
import { HERE } from './here';
import type { Job } from './jobs';
import { Pool } from './pool';

/** A builder that does nothing until it is told to. */
class Slow {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  readonly has: { id: number; job: { name: string }; looks: boolean }[] = [];
  postMessage(what: { id: number; job: { name: string }; looks: boolean }): void {
    this.has.push(what);
  }
  finishes(): void {
    const { id, job } = this.has.shift()!;
    this.onmessage!({ data: { id, done: job.name } });
  }
}

function pool(n: number): { pool: Pool; all: Slow[]; ask: (name: string, rank: number) => void } {
  const all = Array.from({ length: n }, () => new Slow());
  const p = new Pool(all as unknown as Worker[]);
  const ask = (name: string, rank: number): void =>
    p.do(
      { name } as unknown as Job,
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

  it('asks for many at a time of what only has to be fetched', () => {
    const { all, pool: p } = pool(1);
    p.looks = true;
    for (let i = 0; i < 40; i++)
      p.do(
        { kind: 'thing', name: `${i}` } as Job,
        () => undefined,
        () => -1,
      );
    expect(all[0]!.has.length).toBe(40);
    expect(all[0]!.has.every((h) => h.looks)).toBe(true);
    p.looks = false;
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
});
