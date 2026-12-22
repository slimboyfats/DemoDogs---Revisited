import { M } from '../engine/materials';
import { apply, chain, mul, rotation, scaling, translation, type Mat4 } from '../engine/math';
import { meshVolume } from '../engine/mesher';
import { PASS, type Area, type Handle, type Renderer } from '../engine/renderer';
import type { Volume } from '../engine/volume';
import { cloud, dice } from '../models/kit';
import { bush, pine, rock, ruin, tree, tuft } from '../models/nature';
import {
  arrows,
  barrel,
  barrier,
  crate,
  fan,
  FANS,
  fence,
  flag,
  kerb,
  KERB,
  seat,
  stand,
  STAND,
  tyres,
} from '../models/trackside';
import { Course, type Place } from './course';
import { Land, LEVEL, SQUARE, type Column } from './land';

/**
 * The first bend of the forest track: a straight past the grandstand, a long right-hander round a
 * wood, and the way out of it. The ground is worked out place by place; what stands on it is laid
 * out along the road.
 */

const RADIUS = 340;
/** As long as so many steps of the bend's own points. */
const STRAIGHT = Math.round(1900 / ((RADIUS * Math.PI) / 16)) * ((RADIUS * Math.PI) / 16);
export const HALF = 68;
/** Where the bend begins and ends, along the road. */
export const BEND = { from: STRAIGHT, to: STRAIGHT + (RADIUS * Math.PI) / 2 } as const;
const KERBS = { from: BEND.from - 150, to: BEND.to + 170 } as const;

export function bendCourse(): Course {
  const points: [number, number][] = [];
  // points as far apart on the straight as in the bend, or the line would kink where they meet
  const step = (RADIUS * Math.PI) / 16;
  for (let x = -Math.round(STRAIGHT / step); x < 0; x++) points.push([x * step, 0]);
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    points.push([RADIUS * Math.sin(a), -RADIUS + RADIUS * Math.cos(a)]);
  }
  for (let y = 1; y < 28; y++) points.push([RADIUS, -RADIUS - y * step]);
  return new Course(points, HALF);
}

/** How the ground is made at each place: road, its worn edges, and the meadow and woods beyond. */
export function bendGround(course: Course): (x: number, y: number, c: Column) => void {
  const p: Place = { s: 0, d: 0 };
  return (x, y, c) => {
    c.crust = 4;
    c.under = M.dirt;
    c.deep = M.stoneDark;
    const near = course.near(x, y, p);
    const off = near ? Math.abs(p.d) - HALF : 999;
    if (near && off < 0) {
      // tarmac, brushed the way the cars go, darker where their tyres run
      c.height = LEVEL;
      c.under = M.asphaltDark;
      c.crust = 3;
      c.deep = M.dirt;
      const line = Math.abs(Math.abs(racing(p.s) - p.d) - 12) + cloud(p.s / 60, 3, 9) * 4;
      const turning = Math.max(
        0,
        1 - Math.abs((p.s - BEND.from) / (BEND.to - BEND.from) - 0.55) / 0.8,
      );
      const worn = 0.2 + (0.35 + turning * 0.9) * Math.max(0, 1 - line / 11);
      const streak = dice(p.s / 11, p.d, 1) * 0.55 + dice(p.s / 3, p.d, 2) * 0.45;
      c.top =
        streak < worn * 0.75 - 0.24
          ? M.rubber
          : streak < worn * 0.62
            ? M.asphaltDark
            : streak > 0.88
              ? M.asphaltLight
              : M.asphalt;
      const straight = p.s < KERBS.from || p.s > KERBS.to;
      if (straight && off > -7 && off < -3) c.top = M.line;
      if (Math.abs(p.d) < 2 && p.s % 84 < 42) c.top = M.line;
      return;
    }
    if (near && off < KERB.wide - 1 && p.s > KERBS.from && p.s < KERBS.to) {
      c.height = LEVEL;
      c.top = M.stoneDark;
      return;
    }
    const n = dice(x, y);
    const lush = cloud(x / 16, y / 16, 5) * 0.6 + cloud(x / 5, y / 5, 9) * 0.4;
    // the meadow swells a little away from the road
    const swell = cloud(x / 110, y / 110, 3) * Math.min(1, Math.max(0, off - 70) / 120) * 7;
    c.height = LEVEL + 1 + Math.floor(swell);
    // bare earth beside the road where wheels have been, sand where cars run wide
    const ends = Math.min(1, (p.s - BEND.from - 190) / 130, (BEND.to + 260 - p.s) / 170);
    const pit =
      p.d > 0 && ends > 0 ? (48 + (cloud(x / 26, y / 26, 8) - 0.5) * 16) * Math.sqrt(ends) : 0;
    if (near && off < pit) {
      const rake = Math.floor(off + cloud(x / 30, y / 30, 2) * 6) % 5 === 0;
      c.top = rake || n > 0.9 ? M.sandDark : M.sand;
      c.under = M.sandDark;
      c.height = LEVEL;
      return;
    }
    if (near && off < 7 + cloud(x / 12, y / 12, 4) * 9 - 4) {
      c.top = n > 0.6 ? M.dirtDark : M.dirt;
      c.height = LEVEL;
      return;
    }
    const tone = lush + (dice(x, y, 7) - 0.5) * 0.35;
    c.top = tone > 0.62 ? M.grassLight : tone < 0.38 ? M.grassDark : M.grass;
    if (n + lush > 1.25) c.height += n + lush > 1.43 ? 2 : 1;
  };
}

/** The line cars take: wide into the bend, over to the inside in the middle, wide out of it. */
export function racing(s: number): number {
  const t = (s - BEND.from) / (BEND.to - BEND.from);
  if (t < -0.75 || t > 1.75) return 0;
  const inside = Math.exp(-((t - 0.52) ** 2) / 0.075);
  const wide = Math.exp(-((t + 0.12) ** 2) / 0.09) + Math.exp(-((t - 1.16) ** 2) / 0.09);
  return wide * 30 - inside * 38;
}

/** How far from the middle of the picture the ground shows on a phone on its side. */
const REACH = { wide: 420, up: 250, down: 170 } as const;
/** How far outside the picture a thing may stand and still throw a shadow into it. */
const ROOM = 80;

/** How many blocks to one of what is only looked at from far above. */
const COARSE = 4;

interface Thing {
  readonly h: Handle;
  readonly m: Mat4;
  /** The place of its middle, and how far it reaches from there. */
  readonly x: number;
  readonly y: number;
  readonly far: number;
}

interface Fan {
  readonly down: Handle;
  readonly up: Handle;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly own: number;
}

export class BendWorld {
  readonly course = bendCourse();
  readonly land: Land;
  private readonly things: Thing[] = [];
  private readonly fans: Fan[] = [];
  private readonly flags: { frames: Handle[]; x: number; y: number; z: number; own: number }[] = [];
  private readonly ground: (x: number, y: number, c: Column) => void;
  private readonly column: Column = { height: 0, top: 0, under: 0, deep: 0, crust: 0 };
  private readonly made = new Map<string, Handle>();

  constructor(private readonly r: Renderer) {
    this.ground = bendGround(this.course);
    this.land = new Land(this.ground);
    this.kerbs();
    this.walls();
    this.stands();
    this.wood();
  }

  /** The height of the ground at a place, the road's own level being 0. */
  height(x: number, y: number): number {
    this.ground(x, y, this.column);
    return this.column.height - LEVEL;
  }

  /** Turned by `a` about the point `px`, `py` of its own, which stands at `x`, `y`, `z`. */
  private stood(x: number, y: number, z: number, a: number, px: number, py: number): Mat4 {
    const m = this.scratch;
    const c = Math.cos(a);
    const s = Math.sin(a);
    m[0] = m[5] = c;
    m[1] = s;
    m[4] = -s;
    m[10] = m[15] = 1;
    m[12] = x - c * px + s * py;
    m[13] = y - s * px - c * py;
    m[14] = z;
    return m;
  }

  private readonly scratch: Mat4 = new Float32Array(16);

  /** The squares of ground seen on the way from `from` to `to` along the road, nearest first. */
  way(from: number, to: number): (readonly [number, number])[] {
    const all = new Map<string, readonly [number, number]>();
    for (let s = from; s <= to; s += SQUARE / 2) {
      const p = this.course.stand(s);
      for (let b = p.y - REACH.down; b <= p.y + REACH.up; b += SQUARE)
        for (let a = p.x - REACH.wide; a <= p.x + REACH.wide; a += SQUARE) {
          const at = [Math.floor(a / SQUARE), Math.floor(b / SQUARE)] as const;
          all.set(at.join(), at);
        }
    }
    return [...all.values()];
  }

  /** Draw what the picture shows of the world, `cheer` (0 to 1) saying how wild the crowd is. */
  draw(t: number, area: Area, cheer: number): void {
    const { r } = this;
    this.land.draw(r, area);
    const x0 = area.x0 - ROOM;
    const x1 = area.x1 + ROOM;
    const y0 = area.y0 - ROOM;
    const y1 = area.y1 + ROOM;
    for (const { h, m, x, y, far } of this.things)
      if (x > area.x0 - far && x < area.x1 + far && y > area.y0 - far && y < area.y1 + far) {
        r.draw(h, m);
        const rough = this.coarse.get(h);
        if (rough) r.draw(rough, mul(m, scaling(COARSE)));
      }
    for (const f of this.fans) {
      if (f.x < x0 || f.x > x1 || f.y < y0 || f.y > y1) continue;
      // each jumps to a beat of its own, higher the nearer the cars are
      const beat = (t * (1.7 + f.own * 0.9) + f.own * 7) % 1;
      const on = f.own < 0.25 + cheer * 0.75;
      const jump = on ? Math.max(0, Math.sin(beat * Math.PI)) * (1 + cheer * 4) : 0;
      r.draw(
        on && beat < 0.62 ? f.up : f.down,
        this.stood(f.x, f.y, f.z + jump, -Math.PI / 2 + (f.own - 0.5) * 0.7, 4.5, 6.5),
      );
    }
    for (const f of this.flags) {
      const n = Math.floor(t * 9 + f.own * f.frames.length) % f.frames.length;
      r.draw(f.frames[n]!, translation(f.x, f.y, f.z));
    }
  }

  private model(name: string, make: () => Volume, passes: number = PASS.all): Handle {
    let h = this.made.get(name);
    if (h) return h;
    const v = make();
    // from far above a big thing in coarse does as well
    const big = passes === PASS.all && Math.min(v.sx, v.sy) > 16;
    h = this.r.upload(meshVolume(v), big ? PASS.picture | PASS.sun : passes);
    if (big)
      this.coarse.set(h, this.r.upload(meshVolume(v.coarse(COARSE), { look: 0 }), PASS.above));
    this.made.set(name, h);
    return h;
  }

  private readonly coarse = new Map<Handle, Handle>();

  private thing(h: Handle, m: Mat4): void {
    const [x, y] = apply(m, h.middle);
    this.things.push({ h, m, x, y, far: h.reach + ROOM });
  }

  /** Stand a thing on the ground with its middle at a place. */
  private put(
    name: string,
    make: () => Volume,
    x: number,
    y: number,
    a = 0,
    sink = 0,
    passes: number = PASS.all,
  ): void {
    const h = this.model(name, make, passes);
    const [mx, my] = h.middle;
    const z = this.height(x, y) - sink;
    this.thing(h, chain(translation(x, y, z), rotation(2, a), translation(-mx, -my, 0)));
  }

  private kerbs(): void {
    const { course } = this;
    for (const side of [1, -1]) {
      let s = KERBS.from;
      for (let i = 0; s < KERBS.to; i++) {
        const red = Math.floor(i / 2) % 2 === 0;
        const h = this.model(`kerb${red}`, () => kerb(red ? M.kerbRed : M.kerbWhite));
        // stones follow one another at their own length along the kerb's own curve
        const long = (KERB.long - 0.6) / Math.max(0.2, 1 - course.bend(s) * side * (HALF + 9));
        const p = course.stand(s + long / 2, side * (HALF - 4));
        this.thing(
          h,
          chain(
            translation(p.x, p.y, 0),
            rotation(2, side > 0 ? p.a : p.a + Math.PI),
            translation(-KERB.long / 2, 0, 0),
          ),
        );
        s += long;
      }
    }
  }

  /** What stands between the road and the woods: tyres, blocks of wall, crates, barrels, fences. */
  private walls(): void {
    const { course } = this;
    const beside = (
      s: number,
      d: number,
      name: string,
      make: () => Volume,
      a = 0,
      sink = 0,
    ): void => {
      const p = course.stand(s, d);
      this.put(name, make, p.x, p.y, p.a + a, sink);
    };
    const along = (s: number, d: number, long: number): number =>
      long / Math.max(0.2, 1 - course.bend(s) * d);
    // outside: runs of wall and tyres one after another, with something loose here and there
    let s = 1000;
    for (let run = 0; s < BEND.to + 900; run++) {
      const inBend = s > BEND.from - 60 && s < BEND.to + 60;
      const d = HALF + (s > BEND.from + 190 && s < BEND.to + 200 ? 66 : 44);
      const kind = run % 4;
      const n = 4 + Math.floor(dice(run, 3) * 4);
      if (kind === 0 || kind === 2) {
        for (let i = 0; i < n; i++) {
          const red = (i + run) % 3 === 0;
          const long = along(s, d, 40);
          beside(s + long / 2, d, `wall${red}`, () =>
            barrier(red ? M.kerbRed : M.stoneLight, red ? M.redDark : M.stone),
          );
          s += long;
        }
      } else if (kind === 1 || inBend) {
        s += 8;
        for (let i = 0; i < n + 3; i++) {
          const high = 2 + Math.floor(dice(run, i) * 2);
          const paint = i % 4 === 0 ? 1 : 0;
          beside(s, d + (i % 2) * 1.5, `tyres${high}${paint}`, () => tyres(high, paint && M.white));
          s += along(s, d, 17.5);
        }
      } else {
        for (let i = 0; i < 3; i++) {
          beside(s + 20, d, `fence${i}`, () => fence(i));
          s += along(s, d, 40);
        }
      }
      if (run % 2 === 0) {
        beside(s + 14, d + 4, 'crate', crate, 0.2 * (dice(run) - 0.5));
        beside(s + 38, d - 2, 'red', () => barrel(M.kerbRed, M.white));
        if (run % 4 === 0) beside(s + 26, d + 27, 'crate', crate, 0.3);
        s += 56;
      } else {
        beside(s + 6, d, 'green', () => barrel(M.green, M.oliveDark));
        beside(s + 23, d + 3, 'red', () => barrel(M.kerbRed, M.white));
        s += 34;
      }
    }
    // boards that show the way round
    for (let i = 0; i < 4; i++)
      beside(BEND.from + 70 + i * 120, HALF + 92, 'arrows', () => arrows(true), 0);
    // inside: a fence, an old wall, tyres where cars would cut the corner
    for (let i = 0; i < 9; i++)
      beside(BEND.from - 420 + i * 41, -(HALF + 38), `fence${i % 3}`, () => fence(i % 3));
    for (let i = 0; i < 9; i++)
      beside(BEND.from + 190 + i * 24, -(HALF + 30), `tyres2${i % 3 ? 0 : 1}`, () =>
        tyres(2, i % 3 ? 0 : M.kerbRed),
      );
    beside(BEND.from + 60, -(HALF + 48), 'ruin1', () => ruin(1), 0.12);
    beside(BEND.from + 120, -(HALF + 96), 'ruin2', () => ruin(2), 1.3);
    beside(BEND.from + 20, -(HALF + 40), 'crate', crate, 0.5);
    beside(BEND.from + 2, -(HALF + 58), 'red', () => barrel(M.kerbRed, M.white));
    beside(BEND.to + 10, -(HALF + 50), 'crate', crate, 0.1);
    beside(BEND.to + 34, -(HALF + 46), 'green', () => barrel(M.green, M.oliveDark));
    for (let i = 0; i < 10; i++)
      beside(BEND.to + 90 + i * 41, -(HALF + 40), `fence${i % 3}`, () => fence(i % 3));
  }

  private stands(): void {
    const looks = Array.from({ length: 10 }, (_, i) => {
      const look = FANS[i % FANS.length]!;
      const shirt = [M.red, M.blue, M.yellow, M.teal, M.white, M.orange, M.green, M.pink, M.purple][
        i % 9
      ]!;
      return [false, true].map((up) =>
        this.model(`fan${i}${up}`, () => fan(look, shirt, up), PASS.picture | PASS.sun),
      ) as [Handle, Handle];
    });
    for (const [k, x] of [-820, -590, -340].entries()) {
      const y = HALF + 74;
      const z = this.height(x + STAND.long / 2, y);
      this.thing(this.model('stand', stand), translation(x, y, z));
      for (let row = 0; row < STAND.rows; row++)
        for (let i = 0; i < 20; i++) {
          const n = dice(i + k * 40, row, 11);
          const at = 9 + i * 10 + (dice(i, row, k) - 0.5) * 3;
          if (n > 0.86 || (at > 58 && at < 74) || (at > 134 && at < 150)) continue;
          const [down, up] = looks[Math.floor(dice(i, row, 20 + k) * looks.length)]!;
          const s = seat(row);
          this.fans.push({
            down,
            up,
            x: x + at,
            y: y + s.y - 3,
            z: z + s.z,
            own: dice(i, row, 30 + k),
          });
        }
      for (const dx of [6, 72, 134, 200]) this.flag(x + dx, y + STAND.deep - 2, z + 46, k + dx);
    }
    // more of them on the grass behind the wall
    for (let i = 0; i < 46; i++) {
      const p = this.course.stand(BEND.from - 90 + i * 9.5, HALF + 76 + dice(i, 5) * 18);
      const [down, up] = looks[i % looks.length]!;
      this.fans.push({
        down,
        up,
        x: p.x,
        y: p.y,
        z: this.height(p.x, p.y),
        own: dice(i, 41),
      });
    }
  }

  private flag(x: number, y: number, z: number, seed: number): void {
    const [a, b] = [
      [M.black, M.white],
      [M.yellow, M.navy],
      [M.kerbRed, M.white],
    ][Math.floor(dice(seed, 9) * 3)]!;
    const frames = Array.from({ length: 6 }, (_, i) =>
      this.model(`flag${a}-${i}`, () => flag(a!, b!, i, 6)),
    );
    this.flags.push({ frames, x, y, z, own: dice(seed, 4) });
  }

  /** The wood: trees in groups, bushes at their feet, rocks, flowers everywhere there is room. */
  private wood(): void {
    const p: Place = { s: 0, d: 0 };
    const clear = (x: number, y: number, room: number, tall: number): boolean => {
      if (y > HALF + 40 && y < HALF + 200 && x > -860 && x < -90) return false;
      const near = this.course.near(x, y, p);
      if (!near) return true;
      const off = Math.abs(p.d) - HALF;
      // what is tall and stands below the road on the picture would hide it
      const low = p.d < 0 && this.course.stand(p.s).a > -0.9;
      const wide = p.d > 0 && p.s > BEND.from + 150 && p.s < BEND.to + 250 ? 26 : 0;
      return off > room + (low ? tall * 0.72 : 0) + (p.d > 0 ? 50 + wide : 22);
    };
    const over = (
      step: number,
      f: (x: number, y: number, n: (k: number) => number) => void,
    ): void => {
      for (let b = -34; b < 16; b++)
        for (let a = -44; a < 24; a++) {
          const k = 48 / step;
          for (let j = 0; j < k; j++)
            for (let i = 0; i < k; i++) {
              const u = a * k + i;
              const v = b * k + j;
              const n = (q: number): number => dice(u, v, q + step);
              f((u + 0.15 + n(0) * 0.7) * step, (v + 0.15 + n(1) * 0.7) * step, n);
            }
        }
    };
    over(48, (x, y, n) => {
      const thick = cloud(x / 170, y / 170, 6);
      if (n(2) > 0.25 + thick * 0.75) return;
      const pines = cloud(x / 260, y / 260, 12) > 0.56;
      const i = Math.floor(n(3) * 4);
      if (pines && clear(x, y, 20, 90))
        this.put(`pine${i}`, () => pine(i + 1, 0.85 + i * 0.1), x, y);
      else if (!pines && clear(x, y, 28, 76))
        this.put(
          `tree${i}`,
          () => tree(i + 1, 0.8 + i * 0.12),
          x,
          y,
          Math.floor(n(4) * 4) * (Math.PI / 2),
        );
    });
    over(32, (x, y, n) => {
      if (n(2) > 0.3 || !clear(x, y, 14, 16)) return;
      const i = Math.floor(n(3) * 6);
      if (n(5) > 0.78)
        this.put(`rock${i % 3}`, () => rock(i % 3, 18 + (i % 3) * 7, 11 + (i % 3) * 6), x, y, 0, 1);
      else this.put(`bush${i}`, () => bush(i), x, y);
    });
    over(16, (x, y, n) => {
      if (n(2) > 0.2 + cloud(x / 60, y / 60, 21) * 0.35 || !clear(x, y, -14, 0)) return;
      const i = Math.floor(n(3) * 8);
      this.put(`tuft${i}`, () => tuft(i), x, y, 0, 0, PASS.picture);
    });
  }
}
