import type { Solid } from '../world/solid';
import type { Game } from './game';

/** What is under something great as it comes down: about a place, no further off than `r`, and
 * whether something there that reaches so far to its sides is. */
export interface Under {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly is: (x: number, y: number, half: number) => boolean;
}

/** How big a bite it takes out of a house, how high up, and how many rounds it is worth to what is
 * built to last. */
export interface Bite {
  readonly r: number;
  readonly high: number;
  readonly hard: number;
}

/** What stands or lies where something great comes down goes to pieces, that way and that fast, and is
 * `whose` that sent it there, in the order of the game's vehicles. Out of a house it takes a great
 * bite, about the place that `into` has for it, and the rest of that comes down by itself. */
export function crushes(
  game: Game,
  whose: number,
  under: Under,
  { r, high, hard }: Bite,
  [vx, vy]: readonly [number, number],
  into: (o: Solid) => readonly [number, number] = (o) => [o.x, o.y],
): void {
  const { ruins, fx } = game;
  const bout = game.bout!;
  const by = game.vehicles[whose] ?? null;
  const met: Solid[] = [];
  game.world.near(under.x, under.y, under.r, (o) => {
    const { hold, launches } = o.model.kind;
    if (hold === 'none' || launches || bout.rim(o)) return;
    if (under.is(o.x, o.y, o.reach * 0.55)) met.push(o);
  });
  for (const p of game.pieces.all) if (!p.gone && under.is(p.px, p.py, 8)) met.push(p);
  for (const o of met) {
    if (o.gone) continue;
    o.by = whose;
    [o.blowX, o.blowY] = [vx * 0.45, vy * 0.45];
    const { hold, bursts, tough, snaps } = o.model.kind;
    if (tough) ruins.batter(o, hard, by);
    else if (bursts) game.goUp(o, 0.03 + game.roll() * 0.12, by);
    else if (hold !== 'fixed' || snaps) ruins.crumble(o);
    else {
      const [px, py] = into(o);
      const fly = fx.seen(px, py) ? ruins.crumbs(o, 60, vx * 0.6, vy * 0.6) : undefined;
      const told = bout.scrap.along(o, vx, vy, fly, 2);
      if (o.bite(px, py, high, r, told)) game.mender.mend(o, 'floor');
    }
  }
}
