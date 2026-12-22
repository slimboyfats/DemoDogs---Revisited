import type { Course } from '../world/course';

/** The lap from above, small, and a dot for everyone on it. */
export class TrackMap {
  private readonly c: CanvasRenderingContext2D;
  /** The road by itself, drawn once and laid under the dots. */
  private readonly road: HTMLCanvasElement;
  private readonly x0: number;
  private readonly y1: number;
  private readonly k: number;
  private readonly fine: number;

  constructor(canvas: HTMLCanvasElement, course: Course, wide: number, high: number) {
    const way = Array.from({ length: 160 }, (_, i) => course.stand((i / 160) * course.length));
    const [xs, ys] = [way.map((p) => p.x), way.map((p) => p.y)];
    const edge = 9;
    const [x0, y1] = [Math.min(...xs), Math.max(...ys)];
    const w = Math.max(...xs) - x0;
    const h = y1 - Math.min(...ys);
    const k = Math.min((wide - edge * 2) / w, (high - edge * 2) / h);
    this.k = k;
    this.x0 = x0 - edge / k;
    this.y1 = y1 + edge / k;
    this.fine = Math.min(devicePixelRatio || 1, 3);
    const size = [w * k + edge * 2, h * k + edge * 2] as const;
    const sheet = (c: HTMLCanvasElement): CanvasRenderingContext2D => {
      c.width = Math.round(size[0] * this.fine);
      c.height = Math.round(size[1] * this.fine);
      const g = c.getContext('2d')!;
      g.scale(this.fine, this.fine);
      return g;
    };
    canvas.style.width = `${size[0]}px`;
    canvas.style.height = `${size[1]}px`;
    this.c = sheet(canvas);
    this.road = document.createElement('canvas');
    const g = sheet(this.road);
    g.lineJoin = 'round';
    for (const [thick, color] of [
      [11, '#14264f'],
      [6, '#ffffff'],
    ] as const) {
      g.beginPath();
      for (const p of way) g.lineTo(...this.at(p.x, p.y));
      g.closePath();
      g.lineWidth = thick;
      g.strokeStyle = color;
      g.stroke();
    }
    // the line, across the road
    const [a, b] = [course.stand(0, course.half * 1.7), course.stand(0, -course.half * 1.7)];
    g.beginPath();
    g.moveTo(...this.at(a.x, a.y));
    g.lineTo(...this.at(b.x, b.y));
    g.lineWidth = 3;
    g.strokeStyle = '#14264f';
    g.stroke();
  }

  private at(x: number, y: number): [number, number] {
    return [(x - this.x0) * this.k, (this.y1 - y) * this.k];
  }

  /** The last of the dots lies on top. */
  draw(dots: readonly { x: number; y: number; color: string; me: boolean }[]): void {
    const { c, road } = this;
    c.clearRect(0, 0, road.width, road.height);
    c.drawImage(road, 0, 0, road.width / this.fine, road.height / this.fine);
    for (const d of dots) {
      const [x, y] = this.at(d.x, d.y);
      const r = d.me ? 5.5 : 3.5;
      c.fillStyle = d.me ? '#fff' : '#14264f';
      c.fillRect(x - r - 1.5, y - r - 1.5, r * 2 + 3, r * 2 + 3);
      c.fillStyle = d.color;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
}
