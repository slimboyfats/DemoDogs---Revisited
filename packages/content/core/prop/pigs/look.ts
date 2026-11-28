import type { LookModule } from '@demodogs/shared';
import { beastLook, type Beast } from '../../../src/beasts';

const B: Beast = {
  len: 6.4,
  wid: 4.2,
  deep: 3.8,
  leg: 1.2,
  head: 1.6,
  neck: 0,
  coat: 'pig',
  face: 'pig',
  legs: 'pig2',
  ears: 'pig2',
  tail: 'pig2',
};

/** A pig: pink and round on short legs. */
const look: LookModule = {
  id: 'prop.pigs',
  look: {
    ...beastLook(B),
    materials: {
      pig: ['#d98a9a', '#f7aebb', '#ffd6dd'],
      pig2: ['#b86a7c', '#dc8c9c', '#f4b4c0'],
    },
  },
};
export default look;
