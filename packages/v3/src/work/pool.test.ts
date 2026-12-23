import { describe, expect, it } from 'vitest';
import type { Job } from './jobs';
import { Pool } from './pool';

/** A builder that does nothing until it is told to. */
class Slow {
  onmessage: ((e: { data: { id: number; done: unknown } }) => void) | null = null;
  readonly has: { id: number; job: { name: string } }[] = [];
  postMessage(what: { id: number; job: { name: string } }): void {
    this.has.push(what);
  }
  finishes(): void {
    const { id, job } = this.has.shift()!;
    this.onmessage!({ data: { id, done: job.name } });
  }
}

function pool(n: number): { pool: Pool; all: Slow[]; ask: (name: string, rank: number) => void } {
  const all: Slow[] = [];
  const make = (): Worker => {
    all.push(new Slow());
    return all.at(-1) as unknown as Worker;
  };
  const p = new Pool(make, n);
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
});
