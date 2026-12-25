import type { Make } from '../game/garage';
import { WANTS, type Votes, type Want } from '../net/picks';
import { el, shows } from './dom';
import { Face } from './faces';

/** The buttons one goes on by, with everybody's face on the one they have picked, and how much time
 * is left for the others to. */
export class Ballot {
  private readonly rows = new Map<Want, HTMLElement>();
  private faces: readonly Face[] = [];
  private from = 0;

  constructor(private readonly on: Partial<Record<Want, HTMLElement>>) {
    for (const want of WANTS) this.rows.set(want, el('span', '', 'votes'));
  }

  /** Once a picture; null: there is nobody else who picks. */
  draw(votes: Votes | null): void {
    const { on, rows } = this;
    for (const want of WANTS) {
      const [button, row] = [on[want], rows.get(want)!];
      // what stands on the button may have been written anew
      if (button && row.parentElement !== button) button.append(row);
    }
    this.said(votes ? votes.of.map((v) => `${v.make}:${v.wants ?? ''}`).join() : '');
    this.draws(votes?.left ?? null);
    const t = (performance.now() - this.from) / 1000;
    for (const f of this.faces) f.draw('cheers', t);
  }

  /** How much of what was picked is there already. */
  built(done: number): void {
    for (const want of WANTS) this.on[want]?.style.setProperty('--full', done.toFixed(3));
  }

  private readonly said = shows<string>((is) => {
    const all = is ? is.split(',').map((v) => v.split(':') as [Make, Want | '']) : [];
    const faces: Face[] = [];
    this.from = performance.now();
    for (const [want, row] of this.rows) {
      const of = all.filter(([, w]) => w === want).map(([make]) => new Face(make));
      faces.push(...of);
      row.replaceChildren(...of.map((f) => f.box));
      this.on[want]?.classList.toggle('picked', of.length > 0);
    }
    this.faces = faces;
  });

  private readonly draws = shows<number | null>((left) => {
    for (const button of Object.values(this.on)) {
      button.classList.toggle('runs', left !== null);
      if (left !== null) button.style.setProperty('--left', left.toFixed(3));
    }
  });
}
