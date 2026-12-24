/** A stretch of the ground. */
export interface Area {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export const about = (x: number, y: number, r: number): Area => ({
  x0: x - r,
  y0: y - r,
  x1: x + r,
  y1: y + r,
});

export const grown = ({ x0, y0, x1, y1 }: Area, by: number): Area => ({
  x0: x0 - by,
  y0: y0 - by,
  x1: x1 + by,
  y1: y1 + by,
});

export const within = ({ x0, y0, x1, y1 }: Area, x: number, y: number): boolean =>
  x > x0 && x < x1 && y > y0 && y < y1;

/** What two stretches have in common. */
export const clip = (a: Area, b: Area): Area => ({
  x0: Math.max(a.x0, b.x0),
  y0: Math.max(a.y0, b.y0),
  x1: Math.min(a.x1, b.x1),
  y1: Math.min(a.y1, b.y1),
});
