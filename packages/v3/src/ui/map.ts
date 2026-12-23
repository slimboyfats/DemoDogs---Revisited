import type { Course } from '../world/course';
import type { World } from '../world/worlds';

const NAVY = '#14264f';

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
  ) {
    const n = 160;
    this.way = Array.from({ length: n }, (_, i) => course.stand((i / n) * course.length));
    const [xs, ys] = [this.way.map((p) => p.x), this.way.map((p) => p.y)];
    const [x0, y1] = [Math.min(...xs), Math.max(...ys)];
    const [w, h] = [Math.max(...xs) - x0, y1 - Math.min(...ys)];
    const edge = road / 2 + 6;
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
    const fine = Math.min(devicePixelRatio || 1, 3);
    canvas.width = Math.round(this.wide * fine);
    canvas.height = Math.round(this.high * fine);
    canvas.style.width = `${this.wide}px`;
    canvas.style.height = `${this.high}px`;
    const c = canvas.getContext('2d')!;
    c.scale(fine, fine);
    return c;
  }

  paint(c: CanvasRenderingContext2D, color = '#fff', edge = NAVY): void {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const line = (l: readonly (readonly [number, number])[], thick: number, is: string): void => {
      c.beginPath();
      for (const [x, y] of l) c.lineTo(...this.at(x, y));
      if (l.length > 2) c.closePath();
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
    // the line, across the road
    const across = [1.7, -1.7].map((d) => {
      const p = course.stand(0, course.half * d);
      return [p.x, p.y] as const;
    });
    c.lineCap = 'butt';
    line(across, 3, edge);
  }
}

/** The lap from above, small, and a dot for everyone on it. */
export class TrackMap {
  private readonly chart: Chart;
  private readonly c: CanvasRenderingContext2D;
  /** The road by itself, drawn once and laid under the dots. */
  private readonly road = document.createElement('canvas');

  constructor(canvas: HTMLCanvasElement, course: Course, cut: World['cut'], w: number, h: number) {
    this.chart = new Chart(course, cut, w, h);
    this.c = this.chart.sheet(canvas);
    this.chart.paint(this.chart.sheet(this.road));
  }

  /** The last of the dots lies on top. */
  draw(dots: readonly { x: number; y: number; color: string; me: boolean }[]): void {
    const { c, chart } = this;
    c.clearRect(0, 0, chart.wide, chart.high);
    c.drawImage(this.road, 0, 0, chart.wide, chart.high);
    for (const d of dots) {
      const [x, y] = chart.at(d.x, d.y);
      const r = d.me ? 5.5 : 3.5;
      c.fillStyle = d.me ? '#fff' : NAVY;
      c.fillRect(x - r - 1.5, y - r - 1.5, r * 2 + 3, r * 2 + 3);
      c.fillStyle = d.color;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
}
