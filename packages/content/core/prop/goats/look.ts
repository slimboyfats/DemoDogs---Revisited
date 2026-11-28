import type { LookModule } from '@demodogs/shared';
import { beastLook, type Beast } from '../../../src/beasts';

const B: Beast = {
  len: 6.2,
  wid: 3.4,
  deep: 3.4,
  leg: 2.2,
  head: 1.4,
  neck: 1,
  coat: 'birch',
  patch: 'fawn',
  face: 'birch',
  legs: 'hide2',
  ears: 'bark',
  tail: 'birch',
  horn: 1.3,
};

/** A goat: white with fawn patches, long legs, two horns. */
const look: LookModule = { id: 'prop.goats', look: beastLook(B) };
export default look;
