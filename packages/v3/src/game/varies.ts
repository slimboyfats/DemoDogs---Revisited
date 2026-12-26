import type { Game } from './game';

/** The numbers of these things that are only ever whole ones. */
const WHOLE: ReadonlySet<string> = new Set(
  (
    'hops lands rockets mines mouth team placed tick left whose by dice races first mine rivals ' +
    'all people brief'
  ).split(' '),
);

/** So far off a vehicle at the start there is something that stands. */
const FAR = 800;

/** Each number of a thing has been a fraction once, each yes a no, and nothing something else. */
function vary(o: object): void {
  const all = o as Record<string, unknown>;
  for (const k of Object.keys(all)) {
    const was = all[k];
    if (typeof was === 'number') all[k] = WHOLE.has(k) ? was + 1 : 0.5;
    else if (typeof was === 'boolean') all[k] = !was;
    else if (was === null) all[k] = undefined;
    else continue;
    all[k] = was;
  }
}

/**
 * Tell the browser what will come to change about the things of a game, before it makes quick code for
 * them. It learns that from one of a sort for all of them: a number that was whole so far it keeps as a
 * whole one, and what was never changed counts as something that never does. So as the first vehicle took
 * harm, was held or was shoved, all that was quick and had to do with vehicles was thrown away, a
 * hundred functions and more at once, and made anew while one played.
 */
export function varies(game: Game): void {
  const [v] = game.vehicles;
  const near: object[] = [];
  if (v) game.world.near(v.x, v.y, FAR, (s) => void (near.length || near.push(s)));
  for (const o of [game, game.view, game.bout, v, v?.load, v?.rig.parts[0], ...near])
    if (o) vary(o);
}
