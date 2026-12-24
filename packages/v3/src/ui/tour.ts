import { TEAMS } from '../game/bout';
import { arenasOf, rulesOf, table, wonBy, worthOf, type Cup } from '../game/cup';
import type { Make } from '../game/garage';
import { nth } from '../game/game';
import { el } from './dom';
import { pictured } from './where';

/** What a place is worth to look at: gold, silver and bronze, and all the others. */
const MEDALS = ['#ffd21f', '#d5dade', '#e39a55'] as const;
export const medal = (place: number): string => MEDALS[place - 1] ?? '#ffffff';
/** A round that neither side has won. */
const EVEN = '#c9d2e6';

/** The arenas a cup goes through, a small picture of each: where the one who drives this came in
 * there, or which side has won it, which one is next, and that the last one counts double. */
export function strip(cup: Cup, make: Make): HTMLElement {
  const box = el('div', '', 'tour');
  const own = table(cup).find((r) => r.make === make);
  const sides = rulesOf(cup) === 'teams';
  const { length: at } = cup.done;
  box.append(
    ...arenasOf(cup).map((name, i) => {
      const round = cup.done[i];
      const e = el('i', '', round ? 'done' : i === at ? 'next' : '');
      pictured(e, name);
      const place = own?.places[i] ?? 0;
      const by = round && sides ? wonBy(round) : -1;
      if (round) e.style.setProperty('--c', sides ? (TEAMS[by]?.color ?? EVEN) : medal(place));
      if (round && !sides && place) e.append(el('b', nth(place)));
      if (worthOf(i) > 1) e.append(el('small', `×${worthOf(i)}`));
      return e;
    }),
  );
  return box;
}
