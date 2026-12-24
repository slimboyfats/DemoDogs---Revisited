import type { Sitter } from '../models/portraits';
import type { Pool } from '../work/pool';

/** How broad the dark line round what is on them is, in points of the page. */
const LINE = 1.6;
/** So many of them are kept: beyond that the oldest is painted anew when it is asked for. */
const KEEPS = 150;

/** Small pictures of what there is to win: the builders paint each of them once, and it is kept. */
export class Portraits {
  private readonly done = new Map<string, ImageData>();
  /** What each canvas is to show, for as long as nothing else is asked of it. */
  private readonly wants = new WeakMap<HTMLCanvasElement, string>();

  constructor(private readonly pool: Pool) {}

  /** Have one on a canvas so many points of the page wide and high, as soon as it is there. */
  put(on: HTMLCanvasElement, who: Sitter, w: number, h: number): void {
    const fine = Math.min(devicePixelRatio || 1, 3);
    const [wide, high] = [Math.round(w * fine), Math.round(h * fine)];
    // there is no room for it where nobody sees it
    if (wide < 1 || high < 1) return;
    // only what is on a vehicle, or comes out of it, is another one for each of them
    const name = `${who.of} ${who.make} ${wide} ${high}`;
    if (this.wants.get(on) === name) return;
    this.wants.set(on, name);
    const has = this.done.get(name);
    if (has) return show(on, has);
    const line = Math.round(LINE * fine);
    this.pool.do({ kind: 'portrait', who, w: wide, h: high, line }, ({ dots }) => {
      const all = new ImageData(wide, high);
      all.data.set(dots);
      this.done.set(name, all);
      const [oldest] = this.done.keys();
      if (this.done.size > KEEPS) this.done.delete(oldest!);
      if (this.wants.get(on) === name) show(on, all);
    });
  }
}

function show(on: HTMLCanvasElement, all: ImageData): void {
  [on.width, on.height] = [all.width, all.height];
  on.getContext('2d')!.putImageData(all, 0, 0);
}
