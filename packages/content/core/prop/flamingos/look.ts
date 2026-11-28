import type { LookModule } from '@demodogs/shared';
import { bird, type Wing } from '../../../src/beasts';

const W: Wing = { len: 4.8, span: 5.4, coat: 'flam', tip: 'black', beak: 'black' };

/** A flamingo: pink all over, black tips to its wings. */
const look: LookModule = {
  id: 'prop.flamingos',
  look: {
    kind: 'prop',
    part: bird(W, 'stand'),
    alts: [bird(W, 'up'), bird(W, 'down')],
    materials: { flam: ['#e0558c', '#ff86b4', '#ffc4dc'] },
  },
};
export default look;
