import { M } from '../engine/materials';
import { cloud, dice } from '../models/kit';
import { TREES } from '../models/nature';
import { FLAGS, LOOKS } from '../models/things';
import { KERB, seat, STAND } from '../models/trackside';
import type { Bend, Course, Place } from './course';
import { HALF, kerbRuns, LEAD, sharp } from './track';

/**
 * What stands round the forest track, laid out along the road: kerbs and walls at the bends, the
 * grandstands with their crowd, the woods. Only what stands where; nothing is built or drawn here.
 */

/** Something that stands in the world: what it is, where its middle is, and which way it is turned. */
export interface Spot {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly a: number;
}

/** Someone in the crowd: which of the looks there are, and a number of their own, 0 to 1. */
export interface Watcher extends Omit<Spot, 'name'> {
  readonly look: number;
  readonly own: number;
}

/** The foot of a flag's pole. */
export interface Pole extends Omit<Spot, 'name' | 'a'> {
  readonly look: number;
  readonly own: number;
}

export interface Laid {
  readonly spots: readonly Spot[];
  readonly crowd: readonly Watcher[];
  readonly poles: readonly Pole[];
}

/** What the ground is like where something is to stand. */
export interface Country {
  height(x: number, y: number): number;
  top(x: number, y: number): number;
}

/** The squares what stands beside the road is sorted into, and how much room each of it takes. */
const CELL = 64;
const WIDE = 20;

export function layForest(course: Course, land: Country): Laid {
  return new Yard(course, land).laid;
}

class Yard {
  readonly laid: { spots: Spot[]; crowd: Watcher[]; poles: Pole[] } = {
    spots: [],
    crowd: [],
    poles: [],
  };
  /** What stands beside the road and is not to be hidden or stood on. */
  private readonly loose = new Map<number, Spot[]>();

  constructor(
    private readonly course: Course,
    private readonly land: Country,
  ) {
    this.start();
    this.kerbs();
    this.walls();
    this.stands();
    this.wood();
  }

  private put(name: string, x: number, y: number, a = 0, sink = 0): Spot {
    const s = { name, x, y, z: this.land.height(x, y) - sink, a };
    this.laid.spots.push(s);
    return s;
  }

  /** Something beside the road: `s` along it, `d` to its left. */
  private beside(s: number, d: number, name: string, a = 0): void {
    const p = this.course.stand(s, d);
    const spot = this.put(name, p.x, p.y, p.a + a);
    const k = cell(p.x, p.y);
    const l = this.loose.get(k);
    if (l) l.push(spot);
    else this.loose.set(k, [spot]);
  }

  /** Whether nothing beside the road is within `r` of a place. */
  private free(x: number, y: number, r: number): boolean {
    const far = r + WIDE;
    for (let v = y - CELL; v <= y + CELL; v += CELL)
      for (let u = x - CELL; u <= x + CELL; u += CELL)
        for (const o of this.loose.get(cell(u, v)) ?? [])
          if ((o.x - x) ** 2 + (o.y - y) ** 2 < far * far) return false;
    return true;
  }

  /** Two towers with lamps, one each side of the line. */
  private start(): void {
    for (const d of [-1, 1]) {
      const p = this.course.stand(6, d * (HALF + 31));
      this.put('tower', p.x, p.y, p.a);
    }
  }

  private kerbs(): void {
    const { course, laid } = this;
    for (const { from, to } of kerbRuns(course))
      for (const side of [1, -1]) {
        let s = from;
        for (let i = 0; s < to; i++) {
          // stones follow one another at their own length along the kerb's own curve
          const long = (KERB.long - 0.6) / Math.max(0.2, 1 - course.bend(s) * side * (HALF + 9));
          const p = course.stand(s + long / 2, side * (HALF - 4 + KERB.wide / 2));
          laid.spots.push({
            name: Math.floor(i / 2) % 2 ? 'kerb-white' : 'kerb-red',
            x: p.x,
            y: p.y,
            z: 0,
            a: side > 0 ? p.a : p.a + Math.PI,
          });
          s += long;
        }
      }
  }

  /** A length of fence on the grass, where nothing stands yet. */
  private fence(s: number, d: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const p = this.course.stand(s + i * 41, d);
      const on = this.land.top(p.x, p.y);
      if (on !== M.sand && on !== M.sandDark && this.free(p.x, p.y, 0))
        this.beside(s + i * 41, d, `fence${i % 3}`);
    }
  }

  /** What stands between the road and the woods: tyres, blocks of wall, crates, barrels, fences. */
  private walls(): void {
    const { course } = this;
    for (const [i, b] of course.bends.entries()) {
      const out = -b.way as 1 | -1;
      if (sharp(b)) {
        this.run(b, out, b.from - 200, b.to + 330, i * 7);
        this.inside(b, i);
        // boards that show the way round
        const n = Math.max(3, Math.round((b.to - b.from) / 150));
        for (let k = 0; k < n; k++)
          this.beside(
            b.from + 70 + (k * (b.to - b.from - 60)) / n,
            out * (HALF + 92),
            'arrows',
            out > 0 ? 0 : Math.PI,
          );
      } else this.run(b, out, b.from, b.to + 60, i * 7);
    }
    // the straight past the stands has its wall all the way, the others a crate here and there
    this.run(course.bends[0]!, 1, 80, LEAD - 200, 100);
    for (let s = LEAD + 1000, i = 0; s < course.length - 200; s += 260 + dice(i, 71) * 240, i++) {
      if (course.bends.some((b) => Math.abs(course.gap(b.mid, s)) < (b.to - b.from) / 2 + 380))
        continue;
      const side = dice(i, 72) > 0.5 ? 1 : -1;
      const d = side * (HALF + 36 + dice(i, 73) * 14);
      if (dice(i, 74) < 0.5) {
        this.beside(s, d, 'crate', dice(i, 75));
        this.beside(s + 24, d + side * 3, 'barrel-red');
        this.beside(s + 10, d + side * 25, 'crate', dice(i, 76));
      } else this.fence(s, d, 4);
    }
    // fences last, where there is room left for them
    for (const b of course.bends) {
      if (!sharp(b)) continue;
      this.fence(b.from - 300, b.way * (HALF + 38), 6);
      this.fence(b.to + 90, b.way * (HALF + 40), 5);
    }
  }

  /** Runs of wall and tyres one after another along one side, something loose here and there. */
  private run(b: Bend, side: 1 | -1, from: number, to: number, seed: number): void {
    const { course } = this;
    const along = (s: number, d: number, long: number): number =>
      long / Math.max(0.2, 1 - course.bend(s) * d);
    let s = from;
    for (let run = 0; s < to; run++) {
      const t = course.gap(b.mid, s);
      const half = (b.to - b.from) / 2;
      const d = side * (HALF + (sharp(b) && t > 190 - half && t < half + 200 ? 66 : 44));
      const n = 4 + Math.floor(dice(run + seed, 3) * 4);
      if (run % 2 === 0) {
        for (let i = 0; i < n; i++) {
          const long = along(s, d, 40);
          this.beside(s + long / 2, d, (i + run) % 3 ? 'wall-grey' : 'wall-red');
          s += long;
        }
        this.beside(s + 14, d + 4 * side, 'crate', 0.2 * (dice(run) - 0.5));
        this.beside(s + 38, d - 2 * side, 'barrel-red');
        if (run % 4 === 0) this.beside(s + 26, d + 27 * side, 'crate', 0.3);
        s += 56;
      } else {
        s += 8;
        for (let i = 0; i < n + 3; i++) {
          const high = 2 + Math.floor(dice(run + seed, i) * 2);
          this.beside(s, d + (i % 2) * 1.5, `tyres-${high}${i % 4 ? '' : '-white'}`);
          s += along(s, d, 17.5);
        }
        this.beside(s + 6, d, 'barrel-green');
        this.beside(s + 23, d + 3 * side, 'barrel-red');
        s += 34;
      }
    }
  }

  /** On a bend's inner side: an old wall, tyres where cars would cut the corner. */
  private inside(b: Bend, seed: number): void {
    const w = b.way;
    const n = Math.min(12, Math.floor((b.to - b.from - 240) / 24));
    for (let i = 0; i < n; i++)
      this.beside(b.mid - 70 + i * 24, w * (HALF + 30), i % 3 ? 'tyres-2' : 'tyres-2-white');
    this.beside(b.from + 60, w * (HALF + 48), `ruin${seed % 3}`, 0.12);
    if (seed % 2 === 0) this.beside(b.from + 120, w * (HALF + 96), 'ruin1', 1.3);
    this.beside(b.from + 20, w * (HALF + 40), 'crate', 0.5);
    this.beside(b.from + 2, w * (HALF + 58), 'barrel-red');
    this.beside(b.to + 10, w * (HALF + 50), 'crate', 0.1);
    this.beside(b.to + 34, w * (HALF + 46), 'barrel-green');
  }

  /** Where the grandstands' left ends are along the road, and on which side of it they stand. */
  private get seats(): readonly { s: number; side: 1 | -1 }[] {
    const { bends } = this.course;
    // always on the far side of the road from the eye, or one would see only their backs
    const back = bends[3]!.to + 330;
    return [
      ...[280, 510, 760].map((s) => ({ s, side: 1 as const })),
      ...[back, back + 230].map((s) => ({ s, side: -1 as const })),
      { s: bends[5]!.to + 420, side: -1 },
    ];
  }

  private stands(): void {
    const { course, land, laid } = this;
    const add = (n: number, x: number, y: number, z: number, a: number, own: number): void => {
      laid.crowd.push({ look: Math.floor(n * LOOKS), x, y, z, a, own });
    };
    for (const [k, { s, side }] of this.seats.entries()) {
      const a = course.stand(s, side * (HALF + 74)).a + (side > 0 ? 0 : Math.PI);
      const mid = course.stand(s + STAND.long / 2, side * (HALF + 74 + STAND.deep / 2));
      const { z } = this.put('stand', mid.x, mid.y, a);
      const [c, n] = [Math.cos(a), Math.sin(a)];
      /** A place on the stand, from its front left corner. */
      const on = (u: number, v: number): [number, number] => {
        const [p, q] = [u - STAND.long / 2, v - STAND.deep / 2];
        return [mid.x + p * c - q * n, mid.y + p * n + q * c];
      };
      for (let row = 0; row < STAND.rows; row++)
        for (let i = 0; i < 20; i++) {
          const who = dice(i + k * 40, row, 11);
          const at = 9 + i * 10 + (dice(i, row, k) - 0.5) * 3;
          if (who > 0.86 || (at > 58 && at < 74) || (at > 134 && at < 150)) continue;
          const up = seat(row);
          const [x, y] = on(at, up.y - 3);
          add(dice(i, row, 20 + k), x, y, z + up.z, a - Math.PI / 2, dice(i, row, 30 + k));
        }
      for (const u of [6, 72, 134, 200]) {
        const [x, y] = on(u, STAND.deep - 2);
        const seed = k + u;
        const look = Math.floor(dice(seed, 9) * FLAGS);
        laid.poles.push({ look, x, y, z: z + 46, own: dice(seed, 4) });
      }
    }
    // more of them on the grass behind the walls of the bends
    for (const [k, b] of course.bends.entries()) {
      if (!sharp(b)) continue;
      const n = k === 0 ? 46 : 16;
      for (let i = 0; i < n; i++) {
        const s = b.from - 90 + i * 9.5 + (k ? 160 : 0);
        const p = course.stand(s, -b.way * (HALF + 76 + dice(i, 5, k) * 18));
        const face = p.a + (b.way * Math.PI) / 2;
        add(((i + k) % 10) / 10, p.x, p.y, land.height(p.x, p.y), face, dice(i, 41, k));
      }
    }
  }

  /** The wood: trees in groups, bushes at their feet, rocks, flowers everywhere there is room. */
  private wood(): void {
    const p: Place = { s: 0, d: 0 };
    const { course, seats } = this;
    /** How far the road's edge is, less than nothing where neither tree nor bush may stand. */
    const room = (x: number, y: number): number => {
      if (!course.near(x, y, p)) return -1;
      const off = Math.abs(p.d) - HALF;
      const side = Math.sign(p.d);
      if (off < 36) return -1;
      for (const t of seats) {
        const s = course.gap(t.s, p.s);
        if (side === t.side && s > -40 && s < STAND.long + 40 && off < 200) return -1;
      }
      return off;
    };
    const clear = (off: number, own: number, tall: number): boolean => {
      const side = Math.sign(p.d);
      if (off > own + tall * 0.72 + 104) return true;
      // what is tall and stands below the road on the picture would hide it
      const down = -Math.cos(course.stand(p.s).a) * side;
      const low = Math.max(0, (down - 0.25) / 0.75);
      let more = 22;
      for (const b of course.bends) {
        if (side !== -b.way) continue;
        const s = course.gap(b.mid, p.s);
        const half = (b.to - b.from) / 2;
        if (Math.abs(s) < half + 200) more = Math.max(more, 78);
        if (sharp(b) && s > 150 - half && s < half + 250) more += 26;
      }
      return off > own + low * tall * 0.72 + more;
    };
    const over = (
      step: number,
      f: (x: number, y: number, n: (k: number) => number) => void,
    ): void => {
      for (let v = Math.floor(-2700 / step); v < 560 / step; v++)
        for (let u = Math.floor(-2860 / step); u < 1900 / step; u++) {
          const n = (q: number): number => dice(u, v, q + step);
          f((u + 0.15 + n(0) * 0.7) * step, (v + 0.15 + n(1) * 0.7) * step, n);
        }
    };
    // nor may one stand on what is beside the road, or right below it on the picture and hide it
    const bare = (x: number, y: number): boolean =>
      this.free(x, y, 24) && this.free(x, y + 30, 14) && this.free(x, y + 58, 14);
    over(48, (x, y, n) => {
      if (n(2) > 0.25 + cloud(x / 170, y / 170, 6) * 0.75) return;
      const off = room(x, y);
      if (off < 0) return;
      const pines = cloud(x / 260, y / 260, 12) > 0.56;
      if (!clear(off, pines ? 20 : 28, pines ? 90 : 76) || !bare(x, y)) return;
      const i = Math.floor(n(3) * 4);
      const turned = Math.floor(n(4) * 4) * (Math.PI / 2);
      if (pines) {
        this.put(`pine${i}`, x, y, turned);
        return;
      }
      // young ones stand together, one in bloom by itself here and there
      const { green, young, all } = TREES;
      const lone = n(6) < 0.045 ? all - 1 : null;
      const light = cloud(x / 130, y / 130, 15) > 0.6 ? green + Math.floor(n(3) * young) : null;
      this.put(`tree${lone ?? light ?? i}`, x, y, turned);
    });
    over(32, (x, y, n) => {
      if (n(2) > 0.3) return;
      const off = room(x, y);
      if (off < 0 || !clear(off, 14, 16)) return;
      const i = Math.floor(n(3) * 6);
      if (n(5) > 0.78) this.put(`rock${i % 3}`, x, y, 0, 1);
      else this.put(`bush${i}`, x, y);
    });
  }
}

const cell = (x: number, y: number): number =>
  (Math.floor(x / CELL) + 512) * 1024 + Math.floor(y / CELL) + 512;
