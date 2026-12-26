import './here';
import '../engine/exact';
import { empties } from '../engine/shaped';
import { spent } from '../engine/spent';
import type { WorldName } from '../world/worlds';
import { Cellar, isKept } from './cellar';
import { given, owned, work, type Done, type Job } from './jobs';
import { jobsFor } from './stock';
import { LOOKS } from './stocked';

/** One builder: takes a job, does it, sends back what came of it. */
const me = self as unknown as {
  readonly name: string;
  onmessage: (e: MessageEvent<{ id: number; job: Job; looks: boolean }>) => void;
  postMessage: (m: unknown, owned: Transferable[]) => void;
};

/** Where what was made before lies: whether there is anything one is told as one is sent for, and with
 * each job. */
const cellar = new Cellar();
if (me.name === LOOKS) cellar.opens();

/** What is needed for each world that is laid in. */
const lists = new Map<WorldName, readonly Job[]>();

async function lays(world: WorldName, n: number): Promise<Done['stock']> {
  let list = lists.get(world);
  if (!list) lists.set(world, (list = jobsFor(world)));
  const job = list[n]!;
  return { many: list.length, kept: await cellar.keeps(job, () => work(job)) };
}

/** Do a job. The finer look at the ground from afar takes so long that it is put away there and then: to
 * be laid in it would have to be made once more. So is a vehicle as it looks from right before it, as nobody
 * knows which one that will be. */
function does(job: Job): Done[Job['kind']] {
  const done = work(job);
  if (job.kind === 'fine' || (job.kind === 'plain' && !job.quick)) {
    // (what is sent is gone from here)
    const own = structuredClone(done);
    void cellar.keeps(job, () => own);
  }
  return done;
}

/** After so long without a job, in ms, a builder gives back the room that the last ones took. */
const RESTS = 1500;
let rests: ReturnType<typeof setTimeout> | undefined;

me.onmessage = ({ data: { id, job, looks } }) => {
  clearTimeout(rests);
  const sends = (done: Done[Job['kind']]): void => {
    me.postMessage({ id, done }, owned(done));
    // (the blocks that came with it were for this alone)
    spent(...given(job));
    clearTimeout(rests);
    rests = setTimeout(empties, RESTS);
  };
  if (job.kind === 'stock') void lays(job.world, job.n).then(sends);
  else if (looks && isKept(job)) void cellar.finds(job).then((done) => sends(done ?? does(job)));
  else sends(does(job));
};
