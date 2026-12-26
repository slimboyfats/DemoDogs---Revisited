import { describe, expect, it } from 'vitest';
import { Errands } from './errands';
import { HERE } from './here';
import type { Job } from './jobs';
import { Pool } from './pool';

/** A builder that has what it is sent as another thread has it, and is told when to be done. */
class Far {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  readonly has: { id: number; job: Job }[] = [];
  postMessage(what: { id: number; job: Job }, transfer: ArrayBuffer[]): void {
    this.has.push(structuredClone(what, { transfer }));
  }
  finishes(done: unknown): void {
    this.onmessage!({ data: { id: this.has.shift()!.id, done } });
  }
}
const setUp = (after: number) => {
  const far = new Far();
  const errands = new Errands(new Pool([far as unknown as Worker]));
  far.onmessage!({ data: HERE });
  errands.after = after;
  const cells = new Uint8Array(216).fill(3);
  const job: Job = { kind: 'shatter', cells, size: [6, 6, 6], n: 2, seed: 1 };
  const came: number[] = [];
  errands.do(job, ({ bits }) => came.push(bits.length));
  return { far, errands, cells, came };
};
const blocks = ({ has }: Far): number => (has[0]!.job as { cells: Uint8Array }).cells.length;

describe('an errand', () => {
  it('alone hands over the blocks it is about, and counts as soon as it is done', () => {
    const { far, cells, came } = setUp(0);
    expect([cells.length, blocks(far)]).toEqual([0, 216]);
    far.finishes({ bits: [1, 2, 3] });
    expect(came).toEqual([3]);
  });

  it('with others keeps them until it counts, and has no more use for them then', () => {
    const { far, errands, cells, came } = setUp(3);
    expect([cells.length, blocks(far)]).toEqual([216, 216]);
    far.finishes({ bits: [1, 2, 3] });
    errands.step();
    errands.step();
    expect([came, cells.length]).toEqual([[], 216]);
    errands.step();
    expect([came, cells.length]).toEqual([[3], 0]);
  });

  it('that no builder got to in time is done on the spot, and the blocks are still there for one', () => {
    const { errands, cells, came } = setUp(1);
    errands.step();
    expect(came).toEqual([2]);
    expect(cells.length).toBe(216);
  });

  it('about something as big as a grandstand counts later than what was asked for after it', () => {
    const { errands, came } = setUp(2);
    const cells = new Uint8Array(1_000_000);
    cells.fill(3, 0, 40);
    const big: Job = { kind: 'shatter', cells, size: [100, 100, 100], n: 1, seed: 1 };
    errands.do(big, ({ bits }) => came.push(10 + bits.length));
    const cells2 = new Uint8Array(216).fill(3);
    errands.do({ ...big, cells: cells2, size: [6, 6, 6] }, ({ bits }) => came.push(bits.length));
    for (let i = 0; i < 5; i++) errands.step();
    expect(came).toEqual([2, 1]);
    errands.step();
    expect(came).toEqual([2, 1, 11]);
  });
});
