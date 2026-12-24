import { about } from '../engine/area';
import { MARK } from '../engine/marks';
import { chain, rotation, scaling, translation } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { comesUp } from '../fx/rocks';
import { WAY } from '../models/wheel';
import type { Game } from './game';
import type { Next, Row, Tower } from './tower';
import { ownerOf } from './wheel-look';

/** The arrows on the ground along the way a row will go: how far apart they lie, how far from the foot
 * of a tower the first one is, and how big they are; and how many of them go after the last tower, to
 * where that comes down. */
const WAYS = { apart: 70, first: 26, big: 3.4 } as const;
/** How long the marks are that one leaves where it came down, how broad and how dark. */
const SCAR = { wide: 40, dark: 0.3 } as const;

/** What there is to be seen of the towers that do not just stand there: those that fall, and those
 * that come up again; and which way a row goes that has begun. */
export class Look {
  /** Those that have left their mark on the ground. */
  private readonly lie = new Set<Tower>();

  constructor(
    private readonly game: Game,
    /** How far one is up out of the ground again, 0 to 1. */
    private readonly up: (w: Tower) => number,
  ) {}

  draw(r: Renderer, busy: readonly Tower[], rows: readonly Row[]): void {
    const { world, time, fx } = this.game;
    for (const w of busy) {
      if (w.does === 'gone') {
        if (!this.lie.has(w)) this.scars(r, w);
        this.lie.add(w);
        continue;
      }
      this.lie.delete(w);
      const falls = w.does === 'falls';
      const { x, y, high } = w;
      const near = r.knows(about(x, y, high), high);
      r.cut = near && r.before(x, y, high);
      let m = falls ? w.leaning() : w.m;
      if (!falls) {
        const k = this.up(w);
        // it shakes as it comes
        const shake = (n: number): number => Math.sin(time * n + x) * 1.3 * (1 - k);
        m = chain(translation(shake(71), shake(83), -high * (1 - k)), w.m);
        comesUp(fx, x, y, w.half * 1.1);
      }
      const model = world.model(w.name);
      if (near) r.draw(model.h, m);
      else world.afar(model, model.h, m, x, y);
      r.cut = false;
    }
    for (const row of rows) this.ways(r, row);
  }

  /** Where one came down the ground is darker. */
  private scars(r: Renderer, { x, y, a, half, high }: Tower): void {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const far = half + high * 0.9;
    r.marks.lay(x, y, x + c * far, y + s * far, SCAR.wide, SCAR.dark, MARK.earth);
  }

  /** From each to the one after it, and to where the last of them comes down. */
  private ways(r: Renderer, { whose, last, goes }: Row): void {
    const look = this.game.world.model(`wheel-way${ownerOf(this.game, whose)}`).h;
    let from: Pick<Next, 'w' | 'a'> = { w: last, a: last.a };
    for (const to of goes) {
      const far = Math.hypot(to.w.x - from.w.x, to.w.y - from.w.y) - to.w.half;
      this.lays(r, look, from, far - WAYS.first / 2);
      from = to;
    }
    this.lays(r, look, from, from.w.half + from.w.high * 0.94);
  }

  private lays(
    r: Renderer,
    look: Parameters<Renderer['draw']>[0],
    { w, a }: Pick<Next, 'w' | 'a'>,
    far: number,
  ): void {
    const { world, bout } = this.game;
    const { apart, first, big } = WAYS;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    for (let on = w.half + first; on < far; on += apart) {
      const [px, py] = [w.x + c * on, w.y + s * on];
      if (bout!.arena.inside(px, py) < 24) return;
      r.draw(
        look,
        chain(
          translation(px, py, world.height(px, py) + 0.5),
          rotation(2, a),
          scaling(big, big, 1),
          translation(-WAY.long / 2, -WAY.wide / 2, 0),
        ),
      );
    }
  }
}
