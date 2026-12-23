import type { Game } from '../game/game';
import { $ } from './dom';

/** How many of them are shown at once at the most. */
const MOST = 5;
/** An arrow with its tip where it is put, a dark edge round a light one. */
const ARROW = '<path d="M10 2h10v10h8L15 26 2 12h8z"/><path d="M10 2h10v10h8L15 26 2 12h8z"/>';
/** How far from the edges of the page the one that points the way keeps, for a phone on its side and
 * for one held upright: clear of the buttons, the map and the count. */
const ASIDE = { left: 52, right: 262, top: 106, bottom: 52 } as const;
const UPRIGHT = { left: 44, right: 44, top: 210, bottom: 330 } as const;

function arrow(is: string): HTMLElement | SVGElement {
  const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  e.setAttribute('viewBox', '0 0 30 28');
  e.setAttribute('class', `goal ${is}`);
  e.innerHTML = ARROW;
  e.style.display = 'none';
  return e;
}

/**
 * Shows where the things are that have to go on a mission: an arrow over each that is in the
 * picture, and while none is, one near its edge that points the way there.
 */
export class Goals {
  private readonly over = Array.from({ length: MOST }, () => arrow('over'));
  private readonly way = arrow('way');
  private readonly on = new Set<Element>();

  constructor(private readonly game: Game) {
    $('#goals').append(...this.over, this.way);
  }

  /** The tip of one goes there, turned so many degrees from pointing down. */
  private put(a: HTMLElement | SVGElement, x: number, y: number, turned = 0): void {
    if (!this.on.has(a)) {
      this.on.add(a);
      a.style.display = '';
    }
    const by = turned ? ` rotate(${turned.toFixed(1)}deg)` : '';
    a.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)${by}`;
  }

  private none(a: HTMLElement | SVGElement): void {
    if (this.on.delete(a)) a.style.display = 'none';
  }

  draw(w: number, h: number): void {
    const { game } = this;
    const { mission, me, view, time } = game;
    const task = mission?.task;
    let n = 0;
    if (task && !mission.over)
      for (const t of mission.targets(task.tag)) {
        if (n === MOST) break;
        const [u, foot] = view.spot(t.x, t.y, t.z);
        if (u < 0.02 || u > 0.98 || foot < 0 || foot > 1.04) continue;
        const [, top] = view.spot(t.x, t.y, t.z + t.high + 5);
        const y = Math.max(top * h, 62) + Math.sin(time * 6 + n) * 4;
        this.put(this.over[n++]!, u * w, y);
      }
    for (let i = n; i < MOST; i++) this.none(this.over[i]!);
    const to = !n && task && !mission.over && me.alive ? mission.lead(me) : null;
    if (!to) {
      this.none(this.way);
      return;
    }
    // the picture looks down at a slant: up and down it things are nearer than they are
    const [dx, dy] = [to.x - me.x, (me.y - to.y) * 0.74];
    const far = Math.hypot(dx, dy) || 1;
    const [c, s] = [dx / far, dy / far];
    const box = w > h ? ASIDE : UPRIGHT;
    const [x0, x1, y0, y1] = [box.left, w - box.right, box.top, h - box.bottom];
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    // from the middle of what is free as far as its edge
    const k = Math.min((x1 - x0) / 2 / Math.abs(c || 1e-6), (y1 - y0) / 2 / Math.abs(s || 1e-6));
    const beat = Math.sin(time * 8) * 5;
    const turned = (Math.atan2(s, c) * 180) / Math.PI - 90;
    this.put(this.way, mx + c * (k + beat), my + s * (k + beat), turned);
  }
}
