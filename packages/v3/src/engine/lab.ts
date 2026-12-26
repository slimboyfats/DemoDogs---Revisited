import { pow } from './exact';
import { linear, materialOf } from './materials';

/** Where the colour of a material is among all there are, so that as far apart is as easy to tell apart
 * (CIELAB): how light it is, from green to red, and from blue to yellow. Only tests ask for it. */
export function lab(m: number): readonly [light: number, red: number, yellow: number] {
  const [r, g, b] = linear(materialOf(m).color);
  const f = (t: number): number => (t > 0.008856 ? pow(t, 1 / 3) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** How far apart two of them are: under two or three nobody sees it, from forty on nobody mixes them up. */
export function apart(m: number, n: number): number {
  const [p, q] = [lab(m), lab(n)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
