import type { Course } from '../world/course';
import { worldOf, type World, type WorldName } from '../world/worlds';
import { fine } from './fine';

export const NAVY = '#14264f';

/** A track from above, as large as goes into so much of the page: its road, the way across where it
 * has one, and the line. */
export class Chart {
  readonly wide: number;
  readonly high: number;
  private readonly way: readonly { x: number; y: number }[];
  private readonly k: number;
  private readonly x0: number;
  private readonly y1: number;

  constructor(
    private readonly course: Course,
    private readonly cut: World['cut'],
    wide: number,
    high: number,
    /** How thick the road is drawn, its edges not counted. */
    private readonly road = 6,
    /** From where to where along it one goes, when that is not all the way round. */
    private readonly stretch?: readonly [from: number, to: number],
    /** It is an arena: what lies inside of the road counts, and the road is only its edge. */
    private readonly arena = false,
  ) {
    const n = 160;
    const [from, to] = stretch ?? [0, course.length];
    this.way = Array.from({ length: n }, (_, i) => course.stand(from + (i / n) * (to - from)));
    const [xs, ys] = [this.way.map((p) => p.x), this.way.map((p) => p.y)];
    const [x0, y1] = [Math.min(...xs), Math.max(...ys)];
    const [w, h] = [Math.max(...xs) - x0, y1 - Math.min(...ys)];
    // on a mission there is something to be found beside the road as well
    const edge = road / 2 + (stretch ? 14 : 6);
    const k = (this.k = Math.min((wide - edge * 2) / w, (high - edge * 2) / h));
    this.x0 = x0 - edge / k;
    this.y1 = y1 + edge / k;
    this.wide = w * k + edge * 2;
    this.high = h * k + edge * 2;
  }

  /** Where on the sheet a place of the world is. */
  at(x: number, y: number): [number, number] {
    return [(x - this.x0) * this.k, (this.y1 - y) * this.k];
  }

  /** Make a canvas as large as the chart, a point of the page the pen's unit. */
  sheet(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const k = fine();
    canvas.width = Math.round(this.wide * k);
    canvas.height = Math.round(this.high * k);
    canvas.style.width = `${this.wide}px`;
    canvas.style.height = `${this.high}px`;
    const c = canvas.getContext('2d')!;
    c.scale(k, k);
    return c;
  }

  paint(c: CanvasRenderingContext2D, color = '#fff', edge = NAVY): void {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    if (this.arena) {
      c.beginPath();
      for (const { x, y } of this.way) c.lineTo(...this.at(x, y));
      c.closePath();
      c.fillStyle = '#0b173480';
      c.fill();
      c.lineWidth = this.road;
      c.strokeStyle = color;
      c.stroke();
      return;
    }
    const line = (l: readonly (readonly [number, number])[], thick: number, is: string): void => {
      c.beginPath();
      for (const [x, y] of l) c.lineTo(...this.at(x, y));
      if (l.length > 2 && !this.stretch) c.closePath();
      c.lineWidth = thick;
      c.strokeStyle = is;
      c.stroke();
    };
    const { course, cut, road } = this;
    const round = this.way.map(({ x, y }) => [x, y] as const);
    if (cut) line(cut, road * 0.6 + 5, edge);
    line(round, road + 5, edge);
    if (cut) line(cut, road * 0.6, '#ffd21f');
    line(round, road, color);
    if (this.stretch) return;
    // the line, across the road
    const across = [1.7, -1.7].map((d) => {
      const p = course.stand(0, course.half * d);
      return [p.x, p.y] as const;
    });
    c.lineCap = 'butt';
    line(across, 3, edge);
  }

  /** Somebody or something on it: a square, an arrow, or a wheel. */
  dot(c: CanvasRenderingContext2D, { r, color, edge, ...d }: Dot): void {
    const [x, y] = this.at(d.x, d.y);
    if (d.a !== undefined) {
      const [u, v] = [Math.cos(d.a) * r, -Math.sin(d.a) * r];
      c.beginPath();
      c.moveTo(x + u * 1.7, y + v * 1.7);
      c.lineTo(x - u * 1.2 - v * 1.15, y - v * 1.2 + u * 1.15);
      c.lineTo(x - u * 1.2 + v * 1.15, y - v * 1.2 - u * 1.15);
      c.closePath();
      c.strokeStyle = edge;
      c.lineWidth = this.arena ? 2.4 : 4;
      c.stroke();
      c.fillStyle = color;
      c.fill();
      return;
    }
    const rim = this.arena ? 0.8 : 1.5;
    if (d.round) {
      const disc = (wide: number, is: string): void => {
        c.fillStyle = is;
        c.beginPath();
        c.arc(x, y, wide, 0, Math.PI * 2);
        c.fill();
      };
      disc(r + rim * 1.4, edge);
      disc(r, color);
      disc(r * 0.36, edge);
      return;
    }
    c.fillStyle = edge;
    c.fillRect(x - r - rim, y - r - rim, (r + rim) * 2, (r + rim) * 2);
    c.fillStyle = color;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** Somebody or something on the map, `r` half as wide as it is drawn. */
export interface Dot {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly r: number;
  readonly edge: string;
  /** Which way it goes, for one that is an arrow. */
  readonly a?: number;
  /** It is a wheel. */
  readonly round?: boolean;
  /** Somebody in an arena, and whether they are with whoever is here: a disc, or it comes to a point. */
  readonly friend?: boolean;
  /** The golden bone. */
  readonly bone?: boolean;
}

/** The lap from above, small, and a dot for everyone on it. */
export class TrackMap {
  private readonly c: CanvasRenderingContext2D;
  /** The road by itself, drawn once and laid under the dots. */
  private readonly road = document.createElement('canvas');

  constructor(
    canvas: HTMLCanvasElement,
    private readonly chart: Chart,
  ) {
    this.c = chart.sheet(canvas);
    chart.paint(chart.sheet(this.road));
  }

  /** The last of the dots lies on top. */
  draw(dots: Iterable<Dot>): void {
    const { c, chart } = this;
    c.clearRect(0, 0, chart.wide, chart.high);
    c.drawImage(this.road, 0, 0, chart.wide, chart.high);
    for (const d of dots) chart.dot(c, d);
  }
}

/** The road of a world as large as goes into so much of the page: all the way round to race on, and
 * as far as one goes on a mission, if that is not all the way as well. */
export function chartOf(name: WorldName, wide: number, high: number, road?: number): Chart {
  const { course, cut, orders, arena } = worldOf(name);
  const way = course();
  if (arena) return new Chart(way, undefined, wide, high, 1.6, undefined, true);
  const from = orders?.start ?? 0;
  const to = orders?.round ? from + way.length : orders?.crates.at(-1);
  return new Chart(way, cut, wide, high, road, orders && [from, to!]);
}
