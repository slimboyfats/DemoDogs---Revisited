import { M } from '../engine/materials';
import { clouds, dice, waves } from '../models/kit';
import type { Course, Place } from './course';
import { LEVEL, type Patch } from './ground';
import { HALF, type Country } from './track';

/** How thick the earth under grass is: told from all else by that. */
const GRASS = 5;

/** The tables grass is worked out in, for patches of `n` a side. */
class Sheets {
  readonly swell: Float32Array;
  readonly lush: Float32Array;
  readonly fine: Float32Array;

  constructor(n: number) {
    const row = (): Float32Array => new Float32Array(n * n);
    [this.swell, this.lush, this.fine] = [row(), row(), row()];
  }
}

/** Grass that swells a little away from the road, in soft patches of three greens, with clumps of
 * it that stand higher and flowers. */
export class Meadow implements Country {
  private readonly sheets = new Map<number, Sheets>();
  private readonly plant: Place = { s: 0, d: 0 };
  private p!: Patch;
  private f!: Sheets;
  private x0 = 0;
  private y0 = 0;
  /** Whether there is any in this patch. */
  private green = false;

  constructor(private readonly course: Course) {}

  begin(p: Patch, x0: number, y0: number): void {
    const { n } = p;
    let f = this.sheets.get(n);
    if (!f) this.sheets.set(n, (f = new Sheets(n)));
    [this.p, this.f, this.x0, this.y0, this.green] = [p, f, x0, y0, false];
    clouds(f.swell, x0, y0, n, 110, 3);
    clouds(f.lush, x0, y0, n, 26, 5);
    clouds(f.fine, x0, y0, n, 7, 9);
  }

  /** `flat`: a lawn, that swells nowhere. */
  column(k: number, x: number, y: number, off: number, near: boolean, flat = false): void {
    const { p, f } = this;
    const roll = dice(x, y);
    const swell = flat ? 0 : near ? Math.min(1, Math.max(0, off - 70) / 120) : 1;
    p.height[k] = LEVEL + 1 + Math.floor(f.swell[k]! * swell * 7);
    const tone = f.lush[k]! * 0.68 + f.fine[k]! * 0.32;
    const t = tone + (roll - 0.5) * 0.1;
    p.top[k] = t > 0.6 ? M.grassLight : t < 0.36 ? M.grassDark : M.grass;
    p.shade[k] = Math.max(0, Math.min(15, 1.5 + tone * 11 + roll * 3));
    p.crust[k] = GRASS;
    this.green = true;
  }

  end(): void {
    if (!this.green) return;
    this.clumps();
    this.tufts();
  }

  /** Clumps of longer grass, a few blocks each, thicker where it is lush. */
  private clumps(): void {
    const { p, x0, y0 } = this;
    const { lush } = this.f;
    const { n } = p;
    for (let b = Math.floor(y0 / 3); b * 3 < y0 + n; b++)
      for (let a = Math.floor(x0 / 3); a * 3 < x0 + n; a++) {
        const roll = dice(a, b, 31);
        if (roll > 0.42) continue;
        const i0 = a * 3 - x0;
        const j0 = b * 3 - y0;
        const mid = Math.max(0, Math.min(n - 1, i0 + 1)) + Math.max(0, Math.min(n - 1, j0 + 1)) * n;
        if (roll > 0.05 + lush[mid]! * 0.34) continue;
        const look = dice(a, b, 32);
        const wide = look < 0.25 ? 1 : look < 0.7 ? 2 : 3;
        const deep = (look * 7.3) % 1 < 0.5 ? 1 : 2;
        const tone = (look * 13.7) % 1;
        for (let j = Math.max(0, j0); j < Math.min(n, j0 + deep); j++)
          for (let i = Math.max(0, i0); i < Math.min(n, i0 + wide); i++) {
            const k = i + j * n;
            if (p.crust[k] !== GRASS) continue;
            p.tall[k] = tone > 0.86 ? 2 : 1;
            p.top[k] = tone > 0.3 ? M.grassLight : M.grass;
            p.shade[k] = 7 + tone * 6 + dice(i + x0, j + y0, 33) * 2;
          }
      }
  }

  /** Tufts of blades, some with flowers, here and there where there is room. */
  private tufts(): void {
    const { p, x0, y0, course } = this;
    const { n } = p;
    const reach = 5;
    for (let b = Math.floor((y0 - reach) / 16); b * 16 < y0 + n + reach; b++)
      for (let a = Math.floor((x0 - reach) / 16); a * 16 < x0 + n + reach; a++) {
        const roll = dice(a, b, 18);
        if (roll > 0.55) continue;
        const x = Math.floor((a + 0.15 + dice(a, b, 16) * 0.7) * 16);
        const y = Math.floor((b + 0.15 + dice(a, b, 17) * 0.7) * 16);
        if (roll > 0.12 + waves(x / 60, y / 60, 21) * 0.35) continue;
        const near = course.near(x, y, this.plant);
        if (near && Math.abs(near.d) - HALF < 14) continue;
        const kind = Math.floor(dice(a, b, 19) * 8);
        const flower = [M.petalWhite, M.petalYellow, M.petalRed, 0][kind % 4]!;
        for (let i = 0; i < 9; i++) {
          const [u, v] = [Math.floor(dice(kind, i) * 8) - 4, Math.floor(dice(kind, i, 1) * 8) - 4];
          const [c, r] = [x + u - x0, y + v - y0];
          if (c < 0 || r < 0 || c >= n || r >= n) continue;
          const k = c + r * n;
          if (p.crust[k] !== GRASS) continue;
          const high = Math.max(2, Math.round(5.6 - Math.hypot(u, v) * 0.7 + dice(kind, i, 2) * 2));
          const bloom = flower && i % 3 === 0;
          p.tall[k] = bloom ? high + 1 : high;
          p.top[k] = bloom ? flower : i % 2 ? M.leafLight : M.grassLight;
          p.shade[k] = 6 + dice(kind, i, 3) * 6;
        }
      }
  }
}
