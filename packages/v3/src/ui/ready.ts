import type { Game } from '../game/game';
import { COUNT } from '../game/race';
import { STARTS } from '../game/starts';
import { el, shows } from './dom';

/** By the clock of a race: when each of the lights comes on, the green one last. */
const LIGHTS = [-COUNT, 0.8 - COUNT, 1.6 - COUNT, 2.4 - COUNT, 0] as const;
/** How much wider than the button the ring sets out, and after the last of them for how long it flies
 * off again, and how far: further if one is off with it. */
const RING = { from: 1.25, leaves: 0.45, off: 0.9, misses: 0.12 } as const;

/**
 * There is something to do with BOOST while the lights count (game/starts.ts). A ring closes on that
 * button, and is there with each of them: so one has the beat by the last one, which is when to press.
 */
export class Ready {
  private readonly ring = el('s');
  private readonly is = shows<string>((now) => {
    this.ring.className = now;
    this.ring.hidden = !now;
  });

  constructor(
    private readonly game: Game,
    button: HTMLElement,
  ) {
    button.append(this.ring);
    this.is('');
  }

  /** Once a picture. */
  draw(): void {
    const { game, ring } = this;
    const { clock } = game.race;
    const on = game.bout && !game.waiting && clock > -COUNT && clock < RING.leaves;
    if (!on) return this.is('');
    const off = game.starts.has(game.me) && clock > 0;
    // green for as long as it is time
    const time = clock > -STARTS.before && clock < STARTS.after;
    const k = LIGHTS.findLastIndex((at) => clock >= at);
    this.is(off ? 'off' : time ? 'now' : k === 3 ? 'last' : 'beat');
    const last = LIGHTS[k + 1] === undefined;
    const part = last ? clock / RING.leaves : (clock - LIGHTS[k]!) / (LIGHTS[k + 1]! - LIGHTS[k]!);
    const wide = last ? part * (off ? RING.off : RING.misses) : (1 - part) * RING.from;
    ring.style.transform = `scale(${(1 + wide).toFixed(3)})`;
    ring.style.opacity = (last ? 1 - part : Math.min(1, 0.25 + part * 1.4)).toFixed(2);
  }
}
