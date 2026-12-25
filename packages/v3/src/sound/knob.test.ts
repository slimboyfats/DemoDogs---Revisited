import { expect, it } from 'vitest';
import { dips, turn } from './knob';

/** A knob that writes down what it is told. */
function knob(): { p: AudioParam; told: string[] } {
  const told: string[] = [];
  const setTargetAtTime = (v: number, t: number, lag: number): void => {
    told.push(`${v} from ${t} in ${lag}`);
  };
  return { p: { setTargetAtTime } as unknown as AudioParam, told };
}

it('is turned only when it is to stand elsewhere', () => {
  const { p, told } = knob();
  for (const [i, v] of [0, 0, 100, 100.1, 101, 0].entries()) turn(p, v, i, 0.1);
  expect(told).toEqual([
    '0 from 0 in 0.1',
    '100 from 2 in 0.1',
    '101 from 4 in 0.1',
    '0 from 5 in 0.1',
  ]);
});

it('comes back from where it was let go to, and is known to stand there again', () => {
  const { p, told } = knob();
  dips(p, 0.2, 0.8, 1);
  expect(told.map((l) => l.split(' ')[0])).toEqual(['0.2', '0.8']);
  turn(p, 0.8, 2, 0.1);
  expect(told).toHaveLength(2);
});
