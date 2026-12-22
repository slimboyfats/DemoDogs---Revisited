import { M } from '../engine/materials';
import { apply, chain, mul, rotation, translation, type Mat4 } from '../engine/math';
import { meshVolume } from '../engine/mesher';
import { PASS, type Area, type Handle, type Renderer } from '../engine/renderer';
import { Volume } from '../engine/volume';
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
import { LAMPS, tower } from '../models/pickups';
import type { Pool } from '../work/pool';
import type { Bend, Course, Place } from './course';
import { Land } from './land';
import { makeModel, Solid, type Kind, type Model } from './solid';
import { forestCourse, forestGround, HALF, kerbRuns, LEAD, racingLine, sharp } from './track';

/**
 * What stands round the forest track, laid out along the road: kerbRuns and walls at the bends, the
 * grandstands with their crowd, the woods. Each thing is blocks that can be shot out of it.
 */

/** How things take being driven into, by the first part of their name. */
const KINDS: readonly (readonly [string, Kind])[] = [
  ['kerb', { hold: 'none' }],
  ['tuft', { hold: 'none' }],
  ['bush', { hold: 'soft' }],
  ['crate', { hold: 'loose', mass: 0.16 }],
  ['red', { hold: 'loose', mass: 0.12, bursts: true }],
  ['green', { hold: 'loose', mass: 0.12 }],
  ['tyres', { hold: 'loose', mass: 0.14 }],
  ['fence', { hold: 'loose', mass: 0.07 }],
  ['arrows', { hold: 'loose', mass: 0.08 }],
  ['wall', { hold: 'loose', mass: 0.8 }],
];
const FIXED: Kind = { hold: 'fixed' };
const kindOf = (name: string): Kind => KINDS.find(([n]) => name.startsWith(n))?.[1] ?? FIXED;

/** How far outside the picture a thing may stand and still throw a shadow into it. */
const ROOM = 80;
/** The squares things are sorted into, to find those about a place. */
const CELL = 128;
/** The furthest any thing reaches from its middle. */
const FAR = 130;

interface Fan {
  readonly down: Handle;
  readonly up: Handle;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly a: number;
  readonly own: number;
  /** When it took to its heels, and which way. */
  fled?: { at: number; vx: number; vy: number };
}

interface Flag {
  readonly frames: Handle[];
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly own: number;
}

/** Things kept by where they are. */
class Grid<T extends { readonly x: number; readonly y: number }> {
  private readonly cells = new Map<number, T[]>();

  private static key(x: number, y: number): number {
    return (Math.floor(x / CELL) + 512) * 1024 + Math.floor(y / CELL) + 512;
  }

  add(t: T): void {
    const k = Grid.key(t.x, t.y);
    const l = this.cells.get(k);
    if (l) l.push(t);
    else this.cells.set(k, [t]);
  }

  /** Empty it, `f` being told of each thing that was in it. */
  clear(f?: (t: T) => void): void {
    if (f) for (const l of this.cells.values()) l.forEach(f);
    this.cells.clear();
  }

  remove(t: T): void {
    const l = this.cells.get(Grid.key(t.x, t.y));
    const i = l?.indexOf(t) ?? -1;
    if (i >= 0) l!.splice(i, 1);
  }

  /** Every thing whose middle is in a stretch, or a little outside it. */
  each({ x0, y0, x1, y1 }: Area, f: (t: T) => void): void {
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++)
      for (let b = Math.floor(y0 / CELL); b <= Math.floor(y1 / CELL); b++) {
        const l = this.cells.get((a + 512) * 1024 + b + 512);
        // from the back, so that some may be taken out on the way
        if (l)
          for (let i = l.length - 1; i >= 0; i--) {
            const t = l[i];
            if (t) f(t);
          }
      }
  }
}

const about = (x: number, y: number, r: number): Area => ({
  x0: x - r,
  y0: y - r,
  x1: x + r,
  y1: y + r,
});
const grown = ({ x0, y0, x1, y1 }: Area, by: number): Area => ({
  x0: x0 - by,
  y0: y0 - by,
  x1: x1 + by,
  y1: y1 + by,
});

export class Forest {
  readonly course: Course = forestCourse();
  readonly racing = racingLine(this.course);
  readonly land: Land;
  private readonly things = new Grid<Solid>();
  private readonly details = new Grid<Solid>();
  private readonly fans = new Grid<Fan>();
  private readonly flags = new Grid<Flag>();
  private readonly made = new Map<string, Model>();
  private readonly scratch: Mat4 = new Float32Array(16);
  /** Everything as it was laid out, to put it back for the next race. */
  private readonly laid: { model: Model; m: Mat4; small: boolean }[] = [];
  private readonly crowd: Fan[] = [];
  private readonly poles: Flag[] = [];
  private towers: Solid[] = [];
  private readonly lit: { readonly red: Handle; readonly green: Handle };
  private now = 0;

  constructor(
    private readonly r: Renderer,
    pool: Pool,
  ) {
    this.land = new Land(forestGround(this.course), r, pool);
    const lamp = (m: number): Handle => {
      const v = new Volume(LAMPS.size, 2, LAMPS.size);
      v.shape((x, _, z) => (Math.min(x, 8 - x) + Math.min(z, 8 - z) < 1.6 ? 0 : m));
      return r.upload(meshVolume(v), PASS.picture);
    };
    this.lit = { red: lamp(M.tail), green: lamp(M.go) };
    this.start();
    this.kerbs();
    this.walls();
    this.stands();
    this.wood();
  }

  /** Stand a thing in the world, and note where, for when it is all put back. */
  private lay(model: Model, m: Mat4, small = false): Solid {
    this.laid.push({ model, m, small });
    const s = new Solid(model, m);
    (small ? this.details : this.things).add(s);
    return s;
  }

  /** Everything back where it was and whole, every hole filled. */
  restore(): void {
    this.things.clear((s) => {
      s.free(this.r);
    });
    for (const g of [this.details, this.fans, this.flags]) g.clear();
    this.towers = [];
    for (const { model, m, small } of this.laid) {
      const s = new Solid(model, m);
      (small ? this.details : this.things).add(s);
      if (model.name === 'tower') this.towers.push(s);
    }
    for (const f of this.crowd) {
      delete f.fled;
      this.fans.add(f);
    }
    for (const f of this.poles) this.flags.add(f);
    this.land.heal();
  }

  /** Two towers with lamps, one each side of the line. */
  private start(): void {
    for (const d of [-1, 1]) {
      const p = this.course.stand(6, d * (HALF + 31));
      this.towers.push(this.put('tower', tower, p.x, p.y, p.a));
    }
  }

  /** Light so many of the towers' lamps. */
  lamps(n: number, go: boolean): void {
    if (!n) return;
    for (const t of this.towers) {
      // one that was shot to pieces lights nothing
      if (t.gone || t.left < t.model.count * 0.7) continue;
      for (let i = 0; i < (go ? 3 : n); i++)
        this.r.draw(
          go ? this.lit.green : this.lit.red,
          mul(t.m, translation(LAMPS.x, LAMPS.y, LAMPS.z[i]!)),
          0,
          0.6,
        );
    }
  }

  height(x: number, y: number): number {
    return this.land.height(x, y);
  }

  /** Every thing that may touch a place or come within `r` of it. */
  near(x: number, y: number, r: number, f: (s: Solid) => void): void {
    this.things.each(about(x, y, r + FAR), (s) => {
      const far = r + s.reach;
      if (!s.gone && (s.x - x) ** 2 + (s.y - y) ** 2 < far * far) f(s);
    });
  }

  /** Take a thing out of the world: it is somewhere else now, or nowhere. */
  remove(s: Solid): void {
    this.things.remove(s);
    s.free(this.r);
  }

  /** Flowers and grass within a blast are gone. */
  mow(x: number, y: number, r: number): void {
    this.details.each(about(x, y, r), (s) => {
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < r * r) this.details.remove(s);
    });
  }

  /** The crowd near a blast leaps out of the way, and flags near it come down. */
  scare(x: number, y: number, r: number): void {
    this.fans.each(about(x, y, r), (f) => {
      const [dx, dy] = [f.x - x, f.y - y];
      const far = Math.hypot(dx, dy) || 1;
      if (far > r || f.fled) return;
      f.fled = {
        at: this.now + f.own * 0.12,
        vx: (dx / far) * (60 + f.own * 70),
        vy: (dy / far) * (60 + f.own * 70) + 30,
      };
    });
    this.flags.each(about(x, y, r * 0.8), (f) => {
      if (Math.hypot(f.x - x, f.y - y) < r * 0.8) this.flags.remove(f);
    });
  }

  /** Draw what the picture shows of the world, `cheer` (0 to 1) saying how wild the crowd is. */
  draw(t: number, area: Area, cheer: number): void {
    const { r } = this;
    this.now = t;
    this.land.draw(area);
    this.things.each(grown(area, ROOM + FAR), (s) => {
      const far = s.reach + ROOM;
      if (s.x < area.x0 - far || s.x > area.x1 + far || s.y < area.y0 - far || s.y > area.y1 + far)
        return;
      if (s.gone) this.remove(s);
      else s.draw(r);
    });
    this.details.each(area, (s) => {
      r.draw(s.h, s.m);
    });
    this.fans.each(grown(area, ROOM), (f) => {
      if (f.fled) {
        this.flee(f, t - f.fled.at);
        return;
      }
      // each jumps to a beat of its own, higher the nearer the cars are
      const beat = (t * (1.7 + f.own * 0.9) + f.own * 7) % 1;
      const on = f.own < 0.25 + cheer * 0.75;
      const jump = on ? Math.max(0, Math.sin(beat * Math.PI)) * (1 + cheer * 4) : 0;
      r.draw(
        on && beat < 0.62 ? f.up : f.down,
        this.stood(f.x, f.y, f.z + jump, f.a + (f.own - 0.5) * 0.7, 4.5, 6.5),
      );
    });
    this.flags.each(grown(area, ROOM), (f) => {
      const n = Math.floor(t * 9 + f.own * f.frames.length) % f.frames.length;
      r.draw(f.frames[n]!, translation(f.x, f.y, f.z));
    });
  }

  /** One of the crowd on its way: a leap, then off through the grass and out of the story. */
  private flee(f: Fan, t: number): void {
    const { vx, vy } = f.fled!;
    if (t > 2.6) {
      this.fans.remove(f);
      return;
    }
    const s = Math.max(0, t);
    const x = f.x + vx * s;
    const y = f.y + vy * s;
    const floor = this.height(x, y);
    const leap = f.z + 110 * s - 130 * s * s;
    const hop = Math.abs(Math.sin(s * 11 + f.own * 6)) * 6;
    const z = Math.max(leap, floor + hop) - Math.max(0, s - 2.2) * 50;
    this.r.draw(
      Math.floor(s * 8 + f.own * 4) % 2 ? f.up : f.down,
      this.stood(x, y, z, Math.atan2(vy, vx), 4.5, 6.5),
    );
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

  private model(name: string, make: () => Volume): Model {
    let m = this.made.get(name);
    if (!m)
      this.made.set(
        name,
        (m = makeModel(this.r, name, make(), kindOf(name), name.startsWith('tuft'))),
      );
    return m;
  }

  /** Stand a thing on the ground with its middle at a place. */
  private put(name: string, make: () => Volume, x: number, y: number, a = 0, sink = 0): Solid {
    const model = this.model(name, make);
    const [mx, my] = model.h.middle;
    const z = this.height(x, y) - sink;
    const m = chain(translation(x, y, z), rotation(2, a), translation(-mx, -my, 0));
    return this.lay(model, m, name.startsWith('tuft'));
  }

  private kerbs(): void {
    const { course } = this;
    for (const { from, to } of kerbRuns(course))
      for (const side of [1, -1]) {
        let s = from;
        for (let i = 0; s < to; i++) {
          const red = Math.floor(i / 2) % 2 === 0;
          const model = this.model(`kerb${red}`, () => kerb(red ? M.kerbRed : M.kerbWhite));
          // stones follow one another at their own length along the kerb's own curve
          const long = (KERB.long - 0.6) / Math.max(0.2, 1 - course.bend(s) * side * (HALF + 9));
          const p = course.stand(s + long / 2, side * (HALF - 4));
          this.lay(
            model,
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

  /** Something beside the road: `s` along it, `d` to its left. */
  private beside(s: number, d: number, name: string, make: () => Volume, a = 0, sink = 0): void {
    const p = this.course.stand(s, d);
    this.put(name, make, p.x, p.y, p.a + a, sink);
  }

  /** A length of fence on the grass, where nothing stands yet. */
  private fence(s: number, d: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const p = this.course.stand(s + i * 41, d);
      const on = this.land.top(p.x, p.y);
      let free = on !== M.sand && on !== M.sandDark;
      this.near(p.x, p.y, 0, (o) => {
        if (o.model.kind.hold !== 'none') free = false;
      });
      if (free) this.put(`fence${i % 3}`, () => fence(i % 3), p.x, p.y, p.a);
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
            () => arrows(true),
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
        this.beside(s, d, 'crate', crate, dice(i, 75));
        this.beside(s + 24, d + side * 3, 'red', () => barrel(M.kerbRed, M.white));
        this.beside(s + 10, d + side * 25, 'crate', crate, dice(i, 76));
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
      const kind = run % 4;
      const n = 4 + Math.floor(dice(run + seed, 3) * 4);
      if (kind === 0 || kind === 2) {
        for (let i = 0; i < n; i++) {
          const red = (i + run) % 3 === 0;
          const long = along(s, d, 40);
          this.beside(s + long / 2, d, `wall${red}`, () =>
            barrier(red ? M.kerbRed : M.stoneLight, red ? M.redDark : M.stone),
          );
          s += long;
        }
      } else {
        s += 8;
        for (let i = 0; i < n + 3; i++) {
          const high = 2 + Math.floor(dice(run + seed, i) * 2);
          const paint = i % 4 === 0 ? 1 : 0;
          this.beside(s, d + (i % 2) * 1.5, `tyres${high}${paint}`, () =>
            tyres(high, paint && M.white),
          );
          s += along(s, d, 17.5);
        }
      }
      if (run % 2 === 0) {
        this.beside(s + 14, d + 4 * side, 'crate', crate, 0.2 * (dice(run) - 0.5));
        this.beside(s + 38, d - 2 * side, 'red', () => barrel(M.kerbRed, M.white));
        if (run % 4 === 0) this.beside(s + 26, d + 27 * side, 'crate', crate, 0.3);
        s += 56;
      } else {
        this.beside(s + 6, d, 'green', () => barrel(M.green, M.oliveDark));
        this.beside(s + 23, d + 3 * side, 'red', () => barrel(M.kerbRed, M.white));
        s += 34;
      }
    }
  }

  /** On a bend's inner side: an old wall, tyres where cars would cut the corner. */
  private inside(b: Bend, seed: number): void {
    const w = b.way;
    const n = Math.min(12, Math.floor((b.to - b.from - 240) / 24));
    for (let i = 0; i < n; i++)
      this.beside(b.mid - 70 + i * 24, w * (HALF + 30), `tyres2${i % 3 ? 0 : 1}`, () =>
        tyres(2, i % 3 ? 0 : M.kerbRed),
      );
    const old = 1 + (seed % 3);
    this.beside(b.from + 60, w * (HALF + 48), `ruin${old}`, () => ruin(old), 0.12);
    if (seed % 2 === 0) this.beside(b.from + 120, w * (HALF + 96), 'ruin2', () => ruin(2), 1.3);
    this.beside(b.from + 20, w * (HALF + 40), 'crate', crate, 0.5);
    this.beside(b.from + 2, w * (HALF + 58), 'red', () => barrel(M.kerbRed, M.white));
    this.beside(b.to + 10, w * (HALF + 50), 'crate', crate, 0.1);
    this.beside(b.to + 34, w * (HALF + 46), 'green', () => barrel(M.green, M.oliveDark));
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
    const looks = Array.from({ length: 10 }, (_, i) => {
      const look = FANS[i % FANS.length]!;
      const shirt = [M.red, M.blue, M.yellow, M.teal, M.white, M.orange, M.green, M.pink, M.purple][
        i % 9
      ]!;
      return [false, true].map(
        (up) => this.model(`fan${i}${up}`, () => fan(look, shirt, up)).h,
      ) as [Handle, Handle];
    });
    const add = (n: number, x: number, y: number, z: number, a: number, own: number): void => {
      const [down, up] = looks[Math.floor(n * looks.length)]!;
      const f = { down, up, x, y, z, a, own };
      this.crowd.push(f);
      this.fans.add(f);
    };
    for (const [k, { s, side }] of this.seats.entries()) {
      const p = this.course.stand(s, side * (HALF + 74));
      const a = side > 0 ? p.a : p.a + Math.PI;
      const mid = this.course.stand(s + STAND.long / 2, side * (HALF + 74 + STAND.deep / 2));
      const z = this.height(mid.x, mid.y);
      const model = this.model('stand', stand);
      const m = chain(
        translation(mid.x, mid.y, z),
        rotation(2, a),
        translation(-STAND.long / 2, -STAND.deep / 2, 0),
      );
      this.lay(model, m);
      for (let row = 0; row < STAND.rows; row++)
        for (let i = 0; i < 20; i++) {
          const n = dice(i + k * 40, row, 11);
          const at = 9 + i * 10 + (dice(i, row, k) - 0.5) * 3;
          if (n > 0.86 || (at > 58 && at < 74) || (at > 134 && at < 150)) continue;
          const c = seat(row);
          const [fx, fy, fz] = apply(m, [at, c.y - 3, c.z]);
          add(dice(i, row, 20 + k), fx, fy, fz, a - Math.PI / 2, dice(i, row, 30 + k));
        }
      for (const dx of [6, 72, 134, 200]) {
        const [fx, fy] = apply(m, [dx, STAND.deep - 2, 0]);
        this.flag(fx, fy, z + 46, k + dx);
      }
    }
    // more of them on the grass behind the walls of the bends
    for (const [k, b] of this.course.bends.entries()) {
      if (!sharp(b)) continue;
      const n = k === 0 ? 46 : 16;
      for (let i = 0; i < n; i++) {
        const s = b.from - 90 + i * 9.5 + (k ? 160 : 0);
        const p = this.course.stand(s, -b.way * (HALF + 76 + dice(i, 5, k) * 18));
        const face = p.a + (b.way * Math.PI) / 2;
        add(((i + k) % 10) / 10, p.x, p.y, this.height(p.x, p.y), face, dice(i, 41, k));
      }
    }
  }

  private flag(x: number, y: number, z: number, seed: number): void {
    const [a, b] = [
      [M.black, M.white],
      [M.yellow, M.navy],
      [M.kerbRed, M.white],
    ][Math.floor(dice(seed, 9) * 3)]!;
    const frames = Array.from(
      { length: 6 },
      (_, i) => this.model(`flag${a}-${i}`, () => flag(a!, b!, i, 6)).h,
    );
    const f = { frames, x, y, z, own: dice(seed, 4) };
    this.poles.push(f);
    this.flags.add(f);
  }

  /** The wood: trees in groups, bushes at their feet, rocks, flowers everywhere there is room. */
  private wood(): void {
    const p: Place = { s: 0, d: 0 };
    const { course, seats } = this;
    const clear = (x: number, y: number, room: number, tall: number): boolean => {
      const near = course.near(x, y, p);
      if (!near) return false;
      const off = Math.abs(p.d) - HALF;
      const side = Math.sign(p.d);
      for (const t of seats) {
        const s = course.gap(t.s, p.s) * t.side;
        if (side === t.side && s > -40 && s < STAND.long + 40 && off < 200) return false;
      }
      // what is tall and stands below the road on the picture would hide it
      const down = -Math.cos(course.stand(p.s).a) * side;
      const low = Math.max(0, (down - 0.25) / 0.75);
      const wide = course.bends.some((b) => {
        const s = course.gap(b.mid, p.s);
        const half = (b.to - b.from) / 2;
        return sharp(b) && side === -b.way && s > 150 - half && s < half + 250;
      });
      const outer = course.bends.some(
        (b) => side === -b.way && Math.abs(course.gap(b.mid, p.s)) < (b.to - b.from) / 2 + 200,
      );
      return off > room + low * tall * 0.72 + (outer ? 78 : 22) + (wide ? 26 : 0);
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
    const bare = (x: number, y: number): boolean => {
      let free = true;
      for (const up of [0, 30, 58])
        this.near(x, y + up, up ? 14 : 24, (o) => {
          if (o.model.kind.hold === 'loose') free = false;
        });
      return free;
    };
    over(48, (x, y, n) => {
      const thick = cloud(x / 170, y / 170, 6);
      if (n(2) > 0.25 + thick * 0.75) return;
      const pines = cloud(x / 260, y / 260, 12) > 0.56;
      const i = Math.floor(n(3) * 4);
      const turned = Math.floor(n(4) * 4) * (Math.PI / 2);
      if (!clear(x, y, pines ? 20 : 28, pines ? 90 : 76) || !bare(x, y)) return;
      if (pines) this.put(`pine${i}`, () => pine(i + 1, 0.85 + i * 0.1), x, y, turned);
      else this.put(`tree${i}`, () => tree(i + 1, 0.8 + i * 0.12), x, y, turned);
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
      this.put(`tuft${i}`, () => tuft(i), x, y);
    });
  }
}
