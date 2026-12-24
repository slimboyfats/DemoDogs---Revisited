import { TEAMS } from '../game/bout';
import { comes, leads, ROUNDS, rulesOf, table, wins, type Cup } from '../game/cup';
import type { Make } from '../game/garage';
import { nth } from '../game/game';

/** Which round is next, in words. */
export const roundOf = ({ done }: Cup): string => `ROUND ${done.length + 1} OF ${ROUNDS}`;

const most = (a: number, b: number): string => `${Math.max(a, b)} to ${Math.min(a, b)}`;

/** How the one who drives this stands in it, in a sentence. */
export function standing(cup: Cup, make: Make, called: (make: Make) => string): string {
  const { length: n } = cup.done;
  const over = n === ROUNDS;
  const more = n === ROUNDS - 1 ? ' The last round counts double.' : '';
  if (rulesOf(cup) === 'teams') {
    const side = leads(cup);
    const { name } = TEAMS[side] ?? {};
    if (over) return name ? `${name} has won the cup.` : 'Nobody has won the cup.';
    const ours = comes(cup, make) === 1;
    const [a, b] = wins(cup);
    if (a !== b) return `${ours ? 'You lead' : `${name!} leads`} ${most(a, b)}.${more}`;
    if (!name) return `It is ${a} all.${more}`;
    // as many rounds each: what is in the domes counts
    return `It is ${a} all, and ${ours ? 'you have' : `${name} has`} more blocks.${more}`;
  }
  const rows = table(cup);
  const own = rows.find((r) => r.make === make);
  if (!own) return '';
  const [first] = rows;
  // whoever leads looks back, and all the others up to the one before them
  const other = rows[own === first ? 1 : own.place - 2];
  if (!other) return '';
  const by = Math.abs(own.all - other.all);
  const who = called(other.make);
  const far = by ? `${by} ${own === first ? 'ahead of' : 'behind'} ${who}` : `level with ${who}`;
  if (over)
    return own === first ? `The cup is yours, ${far}.` : `${called(first!.make)} has won the cup.`;
  return `${nth(own.place)} in the cup, ${far}.${more}`;
}
