import './here';
import '../engine/exact';
import { empties } from '../engine/shaped';
import { spent } from '../engine/spent';
import type { WorldName } from '../world/worlds';
import { Cellar, isKept } from './cellar';
import { given, owned, work, type Done, type Job } from './jobs';
import { Pile } from './pile';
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

/** What was made here for whoever waited for it, to be put away as well. */
const pile = new Pile(cellar);

/** What is needed for each world that is laid in. */
const lists = new Map<WorldName, readonly Job[]>();

async function lays(world: WorldName, n: number): Promise<Done['stock']> {
  let list = lists.get(world);
  if (!list) lists.set(world, (list = jobsFor(world)));
  const job = list[n]!;
  // (it may be here already)
  await pile.goes();
  return { many: list.length, kept: await cellar.keeps(job, () => work(job)) };
}

/** Do a job. */
function does(job: Job): Done[Job['kind']] {
  const done = work(job);
  // (what is sent is gone from here)
  pile.adds(job, done);
  return done;
}

/** After so long without a job, in ms, a builder gives back the room that the last ones took. */
const RESTS = 1500;
let rests: ReturnType<typeof setTimeout> | undefined;

me.onmessage = ({ data: { id, job, looks } }) => {
  clearTimeout(rests);
  pile.stops();
  const sends = (done: Done[Job['kind']]): void => {
    me.postMessage({ id, done }, owned(done));
    // (the blocks that came with it were for this alone)
    spent(...given(job));
    clearTimeout(rests);
    rests = setTimeout(empties, RESTS);
    pile.waits();
  };
  if (job.kind === 'stock') void lays(job.world, job.n).then(sends);
  else if (looks && isKept(job)) void cellar.finds(job).then((done) => sends(done ?? does(job)));
  else sends(does(job));
};
