import { describe, expect, it } from 'vitest';
import { Volume } from '../engine/volume';
import { Cellar, isKept, type Vault } from './cellar';
import { owned, work, type Job } from './jobs';
import { packed, unpacked, type Crate } from './pack';

/** A phone's database that forgets everything with the page. */
class Shelf implements Vault {
  readonly all = new Map<string, Crate>();
  has(name: string): Promise<boolean> {
    return Promise.resolve(this.all.has(name));
  }
  get(name: string): Promise<Crate | undefined> {
    // (what goes into a real one is a copy, and so is what comes out)
    return Promise.resolve(structuredClone(this.all.get(name)));
  }
  put(name: string, what: Crate): Promise<void> {
    this.all.set(name, structuredClone(what));
    return Promise.resolve();
  }
  only(begins: string): Promise<void> {
    for (const name of this.all.keys()) if (!name.startsWith(begins)) this.all.delete(name);
    return Promise.resolve();
  }
}

const CRATE: Job = { kind: 'thing', name: 'barrel-green', afar: true };

describe('what is put away', () => {
  it.each<Job>([
    CRATE,
    { kind: 'thing', name: 'stand', afar: true },
    { kind: 'vehicle', make: 'tank' },
    { kind: 'fine', name: 'wasp@1', n: 2 },
    { kind: 'beyond', world: 'lake' },
    // (there is a hollow in one of these, that has a picture of its own)
    { kind: 'lot', world: 'moon', n: 3 },
    { kind: 'plain', world: 'arena', from: 300, rows: 6, quick: false },
  ])('comes out again the very same: $kind $name', async (job) => {
    // (what a builder sent to the page is gone from there, and none of that may be missing now)
    const gone = work(job);
    structuredClone(gone, { transfer: owned(gone) });
    const [was, again] = [work(job), await unpacked(await packed(work(job)))];
    // (a volume is a plain thing after it was sent by a builder, too)
    expect(structuredClone(again)).toEqual(structuredClone(was));
  });

  it('keeps what is in it twice as one, and gives each list a place of its own', async () => {
    const wheel = new Volume(2, 2, 2);
    const [a, b] = [new Uint8Array([1, 2, 3]), new Float32Array([0.5])];
    const all = new Map([[wheel, a]]);
    const out = (await unpacked(await packed({ parts: [wheel, wheel], all, a, b }))) as {
      parts: Volume[];
      all: Map<Volume, Uint8Array>;
      a: Uint8Array;
      b: Float32Array;
    };
    expect(out.parts[0]).toBe(out.parts[1]);
    expect(out.all.get(out.parts[0]!)).toBe(out.a);
    expect([...out.a, ...out.b]).toEqual([1, 2, 3, 0.5]);
    expect(out.a.buffer.byteLength).toBe(3);
  });

  it('is nothing one could not put together again', async () => {
    await expect(packed({ at: new Date(0) })).rejects.toThrow('Date');
  });
});

describe('the cellar', () => {
  it('has what was made another time, and says so if it has not', async () => {
    const vault = new Shelf();
    const cellar = new Cellar(() => vault, 'one');
    expect(await cellar.finds(CRATE)).toBeNull();
    let made = 0;
    const does = () => (made++, work(CRATE));
    expect(await cellar.keeps(CRATE, does)).toBe(true);
    expect(await cellar.keeps(CRATE, does)).toBe(true);
    expect(made).toBe(1);
    expect(await new Cellar(() => vault, 'one').finds(CRATE)).not.toBeNull();
    // seen from near alone it is another one
    expect(await cellar.finds({ kind: 'thing', name: 'barrel-green', afar: false })).toBeNull();
  });

  it('gives whoever is in a hurry the finer look at the ground', async () => {
    const vault = new Shelf();
    const cellar = new Cellar(() => vault, 'one');
    const fine: Job = { kind: 'plain', world: 'lake', from: 200, rows: 4, quick: false };
    const quick: Job = { ...fine, quick: true };
    // that is looked for as somebody is; the finer one is only made once it was not there
    expect([isKept(quick), isKept(fine)]).toEqual([true, false]);
    expect(await cellar.finds(quick)).toBeNull();
    await cellar.keeps(fine, () => work(fine));
    expect(await cellar.finds(quick)).toEqual(work(fine));
  });

  it('has the ground of a place once, however it is played there', async () => {
    const vault = new Shelf();
    const cellar = new Cellar(() => vault, 'one');
    const [teams, solo] = (['lake', 'lake-solo'] as const).map((world): Job => ({
      kind: 'plain',
      world,
      from: 200,
      rows: 2,
      quick: false,
    })) as [Job, Job];
    await cellar.keeps(teams, () => work(teams));
    expect(
      await cellar.keeps(solo, () => {
        throw new Error('made twice');
      }),
    ).toBe(true);
    expect(await cellar.finds(solo)).toEqual(work(solo));
    expect(vault.all.size).toBe(1);
  });

  it('has nothing of another build, and clears that out before it puts its own there', async () => {
    const vault = new Shelf();
    await new Cellar(() => vault, 'old').keeps(CRATE, () => work(CRATE));
    const cellar = new Cellar(() => vault, 'new');
    expect(await cellar.finds(CRATE)).toBeNull();
    expect(vault.all.size).toBe(1);
    await cellar.keeps(CRATE, () => work(CRATE));
    expect([...vault.all.keys()]).toEqual([`new ${JSON.stringify(CRATE)}`]);
  });

  it('is done without where nobody said which build this is, or the phone has none', async () => {
    const cellar = new Cellar(() => new Shelf(), '');
    expect(await cellar.keeps(CRATE, () => work(CRATE))).toBe(false);
    const none = new Cellar(() => {
      throw new Error('not here');
    }, 'one');
    expect(await none.finds(CRATE)).toBeNull();
    expect(await none.keeps(CRATE, () => work(CRATE))).toBe(false);
  });

  it('takes nothing that was spoilt', async () => {
    const vault = new Shelf();
    const cellar = new Cellar(() => vault, 'one');
    await cellar.keeps(CRATE, () => work(CRATE));
    const [[name, { tree, heap }]] = [...vault.all] as [[string, Crate]];
    vault.all.set(name, { tree, heap: heap.slice(0, heap.byteLength / 2) });
    expect(await cellar.finds(CRATE)).toBeNull();
  });

  it('waits once for a phone that never answers, and never again', async () => {
    const vault = new Shelf();
    vault.get = () => new Promise(() => undefined);
    const cellar = new Cellar(() => vault, 'one', 20);
    expect(await cellar.finds(CRATE)).toBeNull();
    const from = performance.now();
    for (let i = 0; i < 50; i++) expect(await cellar.finds(CRATE)).toBeNull();
    expect(performance.now() - from).toBeLessThan(200);
  });

  it('is for what comes out the same each time, and not for what was hurt', () => {
    const jobs: Job[] = [CRATE, { kind: 'square', world: 'arena', a: 0, b: 0, digs: [] }];
    expect(jobs.map(isKept)).toEqual([true, false]);
  });
});
