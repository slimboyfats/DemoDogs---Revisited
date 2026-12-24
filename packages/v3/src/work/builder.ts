import './here';
import '../engine/exact';
import { owned, work, type Job } from './jobs';

/** One builder: takes a job, does it, sends back what came of it. */
const me = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; job: Job }>) => void;
  postMessage: (m: unknown, owned: Transferable[]) => void;
};

me.onmessage = ({ data: { id, job } }) => {
  const done = work(job);
  me.postMessage({ id, done }, owned(done));
};
