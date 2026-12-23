import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { normalize } from '../engine/math';
import { ARCH, HEWN } from '../models/canyon';
import { cloud, clouds, dice, waves } from '../models/kit';
import { Course, type Corner, type Place } from './course';
import { LEVEL, type Ground, type Patch } from './ground';
import { HALF, LEAD, sharp, trackGround, type Country } from './track';
import { Yard, type Laid, type Lie } from './yard';

/** The canyon: sand between walls of rock in layers, two arches over the road, and oil. */

/** The track's corners, the first of them at the end of the straight past the grandstand. */
const CORNERS: readonly Corner[] = [
  [500, 0, 420],
  [1500, -1000, 520],
  [1500, -2300, 420],
  [200, -2300, 380],
  [-400, -1350, 420],
  [-1500, -1350, 420],
  [-2500, -1900, 420],
  [-2500, 0, 450],
];

export const canyonCourse = (): Course => new Course(CORNERS, HALF, 520, LEAD);

/** A sun that is on its way down, over rock that is red already. */
export const CANYON_DAY: Light = {
  ...NOON,
  from: normalize([-0.74, -0.36, 0.86]),
  sun: [1, 0.87, 0.67],
  zenith: [0.28, 0.5, 0.98],
  horizon: [1.16, 1.12, 1.08],
  bright: 1.82,
};

export const canyonGround = (course: Course): Ground =>
  trackGround(course, {
    road: { top: M.pitch, worn: M.pitchWorn, under: M.pitchDark, deep: M.rust1 },
    lines: { edge: M.line, middle: M.lineYellow },
    verge: { wide: 4, some: M.desertDark, most: M.desertLight },
    pit: { top: M.sand, under: M.desertDark },
    country: (course) => new Desert(course),
  });

/** Sand in dunes no higher than a wheel, rippled by the wind here, baked hard there, a pebble or a
 * tuft of dry grass on it now and then. */
export class Desert implements Country {
  private readonly sheets = new Map<number, readonly [Float32Array, Float32Array, Float32Array]>();
  private readonly plant: Place = { s: 0, d: 0 };
  private p!: Patch;
  private f!: readonly [Float32Array, Float32Array, Float32Array];
  private x0 = 0;
  private y0 = 0;

  constructor(private readonly course: Course) {}

  begin(p: Patch, x0: number, y0: number): void {
    const { n } = p;
    let f = this.sheets.get(n);
    const row = (): Float32Array => new Float32Array(n * n);
    if (!f) this.sheets.set(n, (f = [row(), row(), row()]));
    [this.p, this.f, this.x0, this.y0] = [p, f, x0, y0];
    p.stem = M.dryGrass;
    p.root = M.desert;
    clouds(f[0], x0, y0, n, 120, 3);
    clouds(f[1], x0, y0, n, 70, 5);
    clouds(f[2], x0, y0, n, 9, 9);
  }

  column(k: number, x: number, y: number, off: number, near: boolean): void {
    const { p, f } = this;
    const [swell, dry, fine] = [f[0][k]!, f[1][k]!, f[2][k]!];
    const roll = dice(x, y);
    const away = near ? Math.min(1, Math.max(0, off - 60) / 130) : 1;
    // ragged where it steps up, or one would see a line drawn over the sand
    p.height[k] = LEVEL + Math.floor(Math.max(0, swell * 7.5 + (fine - 0.5) * 1.5) * away);
    p.under[k] = M.desertDark;
    p.crust[k] = 5;
    p.deep[k] = M.rust1;
    // ripples lie across the wind, closer together where the sand is loose
    const wind = y * 0.86 + x * 0.24 + waves(x / 46, y / 30, 2) * 26;
    const ripple = (((wind / 7.5) % 1) + 1) % 1;
    const loose = Math.min(1, Math.max(0, (dry - 0.42) * 5));
    const t = dry * 0.7 + fine * 0.3 + (roll - 0.5) * 0.12;
    p.top[k] = t > 0.6 ? M.desertLight : t < 0.34 ? M.desertDark : M.desert;
    const lines = ripple < 0.3 ? -5.5 : ripple < 0.6 ? 2 : 0;
    p.shade[k] = Math.max(0, Math.min(15, 5.5 + fine * 5 + roll * 2.5 + lines * loose));
  }

  end(): void {
    this.pebbles();
    this.tufts();
  }

  private pebbles(): void {
    const { p, x0, y0 } = this;
    const { n } = p;
    for (let b = Math.floor(y0 / 11) - 1; b * 11 < y0 + n; b++)
      for (let a = Math.floor(x0 / 11) - 1; a * 11 < x0 + n; a++) {
        if (dice(a, b, 31) > 0.14) continue;
        const x = a * 11 + Math.floor(dice(a, b, 32) * 8);
        const y = b * 11 + Math.floor(dice(a, b, 33) * 8);
        const wide = 1 + Math.floor(dice(a, b, 34) * 3);
        const m = [M.rust1, M.rust2, M.rust3][Math.floor(dice(a, b, 35) * 3)]!;
        for (let j = Math.max(0, y - y0); j < Math.min(n, y - y0 + wide); j++)
          for (let i = Math.max(0, x - x0); i < Math.min(n, x - x0 + wide); i++) {
            const k = i + j * n;
            if (p.crust[k] !== 5) continue;
            p.height[k]!++;
            p.top[k] = m;
            p.shade[k] = 6 + dice(i + x0, j + y0, 36) * 6;
          }
      }
  }

  private tufts(): void {
    const { p, x0, y0, course } = this;
    const { n } = p;
    const reach = 4;
    for (let b = Math.floor((y0 - reach) / 22); b * 22 < y0 + n + reach; b++)
      for (let a = Math.floor((x0 - reach) / 22); a * 22 < x0 + n + reach; a++) {
        const roll = dice(a, b, 18);
        const x = Math.floor((a + 0.15 + dice(a, b, 16) * 0.7) * 22);
        const y = Math.floor((b + 0.15 + dice(a, b, 17) * 0.7) * 22);
        if (roll > 0.08 + waves(x / 80, y / 80, 21) * 0.4) continue;
        const near = course.near(x, y, this.plant);
        if (near && Math.abs(near.d) - HALF < 14) continue;
        const kind = Math.floor(dice(a, b, 19) * 6);
        for (let i = 0; i < 8; i++) {
          const [u, v] = [Math.floor(dice(kind, i) * 7) - 3, Math.floor(dice(kind, i, 1) * 7) - 3];
          const [c, r] = [x + u - x0, y + v - y0];
          if (c < 0 || r < 0 || c >= n || r >= n) continue;
          const k = c + r * n;
          if (p.crust[k] !== 5) continue;
          p.tall[k] = Math.max(2, Math.round(6 - Math.hypot(u, v) * 0.9 + dice(kind, i, 2) * 2));
          p.top[k] = M.dryGrass;
          p.shade[k] = 4 + dice(kind, i, 3) * 9;
        }
      }
  }
}

export const layCanyon = (course: Course, land: Lie): Laid => new Race(course, land).laid;

/** How far apart the lengths of the walls are along the road, and how far each reaches. */
const WALL = { step: 112, r: 52 } as const;

/** What the canyon is made of, whatever goes on in it: rock, sand, oil. */
export class Canyon extends Yard {
  /** An arch over the road, what brings it down at its feet. */
  protected arch(s: number, seed: number): void {
    const p = this.course.stand(s);
    this.put(`arch${seed % 2}`, p.x, p.y, p.a);
    const [half, leg] = [(ARCH.deep * HEWN.arch) / 2, ((ARCH.open + ARCH.leg) / 2) * HEWN.arch];
    for (const side of [1, -1]) {
      const { x, y } = this.course.stand(s, side * leg);
      this.space(x, y, 62);
      for (const k of [1, -1]) this.beside(s + k * (half + 13), side * (leg - 8), 'tnt', 0.1 * k);
    }
  }

  /** Where people get at the oil: a tower or two, tanks full of fuel, water high up. */
  protected oil(s: number, side: 1 | -1): void {
    const low = this.below(s, side);
    const stand = (u: number, off: number, name: string, r: number, a = 0): void => {
      const d = side * (HALF + off + low * 90);
      const { x, y } = this.course.stand(s + u, d);
      if (this.away(x, y) > Math.abs(d) - 12 && this.space(x, y, r)) this.beside(s + u, d, name, a);
    };
    stand(0, 96, 'derrick', 34);
    stand(150, 100, 'water-tower', 36);
    stand(250, 88, 'derrick', 34);
    stand(66, 74, 'fuel', 30, 0.12);
    stand(200, 66, 'fuel', 30, -0.08);
    for (const [u, off, name] of [
      [34, 46, 'crate'],
      [58, 42, 'barrel-red'],
      [100, 44, 'crate'],
      [118, 50, 'barrel-green'],
      [136, 42, 'barrel-red'],
      [228, 40, 'crate'],
    ] as const)
      this.beside(s + u, side * (HALF + off), name, dice(u, 4) - 0.5);
  }

  /** All there is by nature: walls of rock, tables and needles of it out in the sand, cacti. */
  protected wilds(): void {
    // vultures: they are up there all the time, and wait
    for (const [i, b] of this.course.bends.entries()) {
      // over the rocks, never over the road
      const { x, y } = this.course.stand(b.mid + 240, -b.way * 250);
      if (i % 2 === 0)
        this.laid.flocks.push({ kind: 'vulture', x, y, r: 105, n: 3 + (i % 3), does: 'soars' });
    }
    this.walls();
    this.rocks();
    this.sands();
  }

  /** The walls of the canyon: a low row of rock beside the road, a higher one behind it, wherever
   * they do not hide the road. */
  private walls(): void {
    const { course } = this;
    for (const side of [1, -1])
      for (let s = 40, i = 0; s < course.length - 40; s += WALL.step, i++) {
        if (this.below(s, side) > 0.2) continue;
        const seat = this.seats.some((t) => {
          const u = course.gap(t.s, s);
          return t.side === side && u > -100 && u < 310;
        });
        const bend = course.bends.some((b) => {
          const half = (b.to - b.from) / 2;
          return side === -b.way && Math.abs(course.gap(b.mid, s)) < half + 200;
        });
        const gap = cloud(s / 420, side * 3 + 5, 7);
        const near = HALF + (seat ? 236 : bend ? 168 : 92 + gap * 60);
        for (const [row, off] of [0, 78, 160].entries()) {
          if (dice(i, side, row) < (row ? 0.05 : gap * 0.5)) continue;
          const d = side * (near + off + dice(i, side, row + 4) * 22);
          const { x, y, a } = course.stand(s + dice(i, side, row + 8) * 34, d);
          if (this.away(x, y) < Math.abs(d) - 8 || !this.space(x, y, WALL.r)) continue;
          const high = Math.min(2, Math.floor(dice(i, side, row + 12) * 2) + (row ? 1 : 0));
          const which = high + (dice(i, side, row + 16) > 0.5 ? 3 : 0);
          this.put(
            `cliff${which}`,
            x,
            y,
            a + (side > 0 ? 0 : Math.PI) + (dice(i, side) - 0.5) * 0.3,
            1,
          );
        }
      }
  }

  /** Tables and needles of rock out in the sand. */
  private rocks(): void {
    this.scatter(170, (x, y, n) => {
      if (n(2) > 0.62) return;
      const off = this.room(x, y);
      if (off < 0 && this.course.near(x, y, this.p)) return;
      const big = n(3) > 0.45;
      const [r, tall] = big ? [68, 100] : [34, 125];
      if (off >= 0 && !this.clear(off, r, tall)) return;
      if (!this.free(x, y, r) || !this.space(x, y, r)) return;
      const which = Math.floor(n(5) * 3);
      this.put(`${big ? 'mesa' : 'spire'}${which}`, x, y, Math.floor(n(4) * 4) * (Math.PI / 2), 1);
    });
  }

  /** What there is on the sand: cacti, boulders. */
  private sands(): void {
    this.scatter(56, (x, y, n) => {
      if (n(2) > 0.34) return;
      const off = this.room(x, y);
      if (off < 0 || !this.free(x, y, 16) || !this.space(x, y, 12, false)) return;
      const i = Math.floor(n(3) * 4);
      if (n(5) > 0.5) {
        if (this.clear(off, 12, 48)) this.put(`cactus${i}`, x, y, (n(4) - 0.5) * 1.2);
      } else if (this.clear(off, 14, 18)) this.put(`boulder${i % 3}`, x, y, n(4) * 6, 2);
    });
  }
}

/** The canyon as it is raced in. */
class Race extends Canyon {
  constructor(course: Course, land: Lie) {
    super(course, land);
    const { bends } = course;
    this.seats = [
      ...[300, 530, 780].map((s) => ({ s, side: 1 as const })),
      { s: bends[2]!.to + 420, side: -1 },
    ];
    this.start();
    this.kerbs();
    this.bends();
    this.stands(this.seats, (k) => (k === 0 ? 40 : 12));
    for (const k of [1, 6]) this.arch(this.between(k), k);
    this.oil(bends[3]!.to + 330, 1);
    this.oil(bends[7]!.from - 420, -1);
    this.oil(bends[4]!.to + 260, -1);
    this.wilds();
  }

  /** Halfway from one bend to the next. */
  private between(k: number): number {
    const { bends } = this.course;
    return (bends[k]!.to + bends[k + 1]!.from) / 2;
  }

  private bends(): void {
    for (const [i, b] of this.course.bends.entries()) {
      const out = -b.way as 1 | -1;
      if (sharp(b)) {
        this.run(b, out, b.from - 160, b.to + 280, i * 7);
        this.boards(b);
      } else this.run(b, out, b.from, b.to + 60, i * 7);
      this.inside(b, i, 'boulder');
    }
    this.run(this.course.bends[0]!, 1, 80, LEAD - 200, 100);
  }
}
