import type { Game } from '../game/game';
import { GARAGE } from '../game/garage';
import type { Vehicle } from '../game/vehicle';
import { $, el } from './dom';

/** How far over the middle of a vehicle its name is, in blocks, and how far over a hat. */
const OVER = 30;
const HAT = 5;

/** What those are called who drive along, over their vehicles. */
export class Names {
  private readonly tags: HTMLElement[] = [];
  private was: readonly Vehicle[] = [];

  constructor(private readonly game: Game) {}

  /** Nobody has one any more. */
  clear(): void {
    $('#names').replaceChildren();
    this.tags.length = 0;
    this.was = [];
  }

  /** `there`: over whom there is to be a name. */
  draw(there: readonly Vehicle[]): void {
    const { game, tags, was } = this;
    if (there.length !== was.length || there.some((v, i) => v !== was[i])) {
      this.clear();
      this.was = [...there];
      for (const v of there) {
        const tag = el('b', game.called(v));
        tag.style.setProperty('--c', GARAGE[v.name].color);
        tags.push(tag);
      }
      $('#names').append(...tags);
    }
    if (!there.length) return;
    const [w, h] = [innerWidth, innerHeight];
    for (const [i, v] of there.entries()) {
      const tag = tags[i]!;
      const up = Math.max(v.spec.mid + OVER, game.finery.top(v) + HAT);
      const [u, t] = game.view.spot(v.x, v.y, v.z + up);
      const seen = v.alive && u > -0.05 && u < 1.05 && t > 0 && t < 1.1;
      tag.style.display = seen ? '' : 'none';
      if (!seen) continue;
      const y = Math.max(28, t * h);
      tag.style.transform = `translate(${(u * w).toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }
}
