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
/** Where the picture is from behind the vehicle it goes round that instead, flat on the ground: how
 * far off its end is, by the lesser side of the page, and how much of that up and down it; how long it
 * is itself, as it must not lie over the vehicle; how near its tip may come to the lower edge; and how
 * far under the vehicle's foot it is at the least, by the lesser side of the page: what is counted
 * beside it stands over that. */
const ROUND = { far: 0.17, flat: 0.55, long: 40, low: 14, under: 0.07 } as const;
/** How far down the page the tip of one that stands over something is at the least, and how much
 * further while there are words where it would be: in an arena those stand in the middle, so far to
 * both sides. */
const DOWN = { least: 62, words: 26, wide: 130 } as const;

function arrow(is: string): HTMLElement | SVGElement {
  const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  e.setAttribute('viewBox', '0 0 30 28');
  e.setAttribute('class', `goal ${is}`);
  e.innerHTML = ARROW;
  e.style.display = 'none';
  return e;
}

/** A place an arrow stands over, and how high up. */
interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly high: number;
}
/** How many cubes on one's vehicle it takes for the way home to be shown. */
const LOADED = 150;
/** Something great that comes rolling at one is told of so many seconds before it is there, and the
 * sign for that blinks so many times a second. */
const COMES = { from: 2.6, blinks: 5 } as const;

/**
 * Shows where the things are that have to go on a mission, or where home is with what one carries:
 * an arrow over each that is in the picture, and while none is, one near its edge that points the
 * way there.
 */
export class Goals {
  private readonly over = Array.from({ length: MOST }, () => arrow('over'));
  private readonly way = arrow('way');
  private readonly beware = arrow('way beware');
  private readonly on = new Set<Element>();
  private readonly tells = $('#tells');
  /** How much of the way down out of the way of words they are. */
  private clear = 0;

  constructor(private readonly game: Game) {
    $('#goals').append(...this.over, this.way, this.beware);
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

  /** Home, for one that carries enough to go there. */
  private get home(): Place | null {
    const { bout, me } = this.game;
    const home = bout?.home(me);
    if (!home || bout!.over || !me.alive || bout!.housed(me, me.x, me.y, 0)) return null;
    if ((me.load?.n ?? 0) < LOADED) return null;
    return { x: home.x, y: home.y, z: 0, high: home.r + 6 };
  }

  /** What everybody goes for now: the golden bone, on its way or there. */
  private get prize(): Place | null {
    const { bout, me } = this.game;
    const p = bout?.gold;
    return p && me.alive && !bout!.over ? { x: p.x, y: p.y, z: 0, high: p.top } : null;
  }

  /** Whoever gets away with a piece of the planet at home. */
  private get thief(): Place | null {
    const v = this.game.bout?.thief;
    return v
      ? { x: v.x, y: v.y, z: v.z, high: Math.max(v.spec.hull.high, v.load!.box[3]) + 16 }
      : null;
  }

  /** What there is to go for now. */
  private get places(): Iterable<Place> {
    const { mission, bout } = this.game;
    if (bout) return [this.home, this.thief, this.prize].filter((p) => p !== null);
    return mission?.task && !mission.over ? mission.targets(mission.task.tag) : [];
  }

  /** Where the one that points the way points to. */
  private get lead(): { readonly x: number; readonly y: number } | null {
    const { mission, bout, me } = this.game;
    if (bout) return this.home ?? this.thief ?? this.prize;
    return mission?.task && !mission.over && me.alive ? mission.lead(me) : null;
  }

  /** What comes rolling at whoever drives, if they do not see it: where it is. */
  private get danger(): { readonly x: number; readonly y: number } | null {
    const { bout, me, view, time } = this.game;
    const it = bout?.wonder?.loose;
    if (!it || !me.alive || bout!.over) return null;
    const soon = bout!.wonder!.comes(me);
    if (soon === null || soon > COMES.from || (time * COMES.blinks) % 1 > 0.7) return null;
    const [u, v] = view.spot(it.x, it.y, 60);
    return u > 0.04 && u < 0.96 && v > 0 && v < 1 ? null : it;
  }

  draw(w: number, h: number): void {
    const danger = this.danger;
    if (danger) this.points(this.beware, danger, w, h);
    else this.none(this.beware);
    const { view, time, bout } = this.game;
    const words = bout !== null && this.tells.childElementCount > 0;
    this.clear += (Number(words) - this.clear) * 0.25;
    let n = 0;
    for (const t of this.places) {
      if (n === MOST) break;
      const [u, foot] = view.spot(t.x, t.y, t.z);
      if (u < 0.02 || u > 0.98 || foot < 0 || foot > 1.04) continue;
      const [, top] = view.spot(t.x, t.y, t.z + t.high + 5);
      const under = Math.abs(u - 0.5) * w < DOWN.wide ? this.clear * DOWN.words : 0;
      const y = Math.max(top * h, DOWN.least + under) + Math.sin(time * 6 + n) * 4;
      this.put(this.over[n++]!, u * w, y);
    }
    for (let i = n; i < MOST; i++) this.none(this.over[i]!);
    const to = n || danger ? null : this.lead;
    if (to) this.points(this.way, to, w, h);
    else this.none(this.way);
  }

  /** Show the way to a place that is not in the picture. */
  private points(
    is: HTMLElement | SVGElement,
    to: { readonly x: number; readonly y: number },
    w: number,
    h: number,
  ): void {
    const { me, view, time } = this.game;
    // which way it is on the picture, which may have turned
    const [ex, ey] = [to.x - me.x, to.y - me.y];
    const a = view.behind ? view.chase.a : Math.PI / 2;
    // it looks down at a slant: up and down it things are nearer than they are
    const dx = ex * Math.sin(a) - ey * Math.cos(a);
    const dy = -(ex * Math.cos(a) + ey * Math.sin(a)) * 0.74;
    const far = Math.hypot(dx, dy) || 1;
    const [c, s] = [dx / far, dy / far];
    const beat = Math.sin(time * 8) * 5;
    const turned = (Math.atan2(s, c) * 180) / Math.PI - 90;
    if (view.behind) {
      const [u, v] = view.spot(me.x, me.y, me.z);
      const r = Math.min(w, h) * ROUND.far;
      const long = ROUND.long + beat;
      const down = Math.max(ROUND.under * Math.min(w, h), s * (r * ROUND.flat + long));
      const y = v * h + down;
      this.put(is, u * w + c * (r + long), Math.min(y, h - ROUND.low), turned);
      return;
    }
    const box = w < h ? UPRIGHT : ASIDE;
    const [x0, x1, y0, y1] = [box.left, w - box.right, box.top, h - box.bottom];
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    // from the middle of what is free as far as its edge
    const k = Math.min((x1 - x0) / 2 / Math.abs(c || 1e-6), (y1 - y0) / 2 / Math.abs(s || 1e-6));
    this.put(is, mx + c * (k + beat), my + s * (k + beat), turned);
  }
}
