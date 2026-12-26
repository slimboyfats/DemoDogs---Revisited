import type { Bit } from '../engine/breaking';
import { cube, pow } from '../engine/exact';
import { about, type Mat4, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { sent, spent } from '../engine/spent';
import type { Volume } from '../engine/volume';
import type { Pool } from '../work/pool';
import { isMade } from '../work/shelf';
import type { Model, Solid } from '../world/solid';
import type { Game } from './game';
import { LOOMS } from './pieces';

/** What goes to pieces goes to a few big blocks, if no more of it than that was gone before: to one for so many
 * blocks of the cube it would be, at the least and at the most. What has fewer blocks of the usual size does
 * not; and so many of them fly about at once at the most. */
const CHOPS = { each: 5, n: [4, 12], whole: 0.55, least: 900, most: 150 } as const;
/** How they fly: on, with so much of the speed of what hit it, that the air takes of them slowly; out from its
 * middle so far, all but at once, and up; how fast they turn over; how much bigger they get by that; for how
 * long they are there, and how soon they are gone at the end of that; what they keep of their speed as they
 * hop. */
const FLIES = {
  on: [0.6, 0.98],
  slows: 0.8,
  out: [36, 104],
  soon: 7,
  up: [70, 190],
  turns: [4, 11],
  swells: 0.25,
  life: [0.45, 0.75],
  ends: 0.16,
  hops: 0.38,
} as const;
/** A picture of a kind of thing that comes later than that is of no use any more, in seconds. */
const LATE = 0.12;
/** Nobody waits for those: whatever is missing in the picture, or broke, goes first. */
const RANK = 4e4;
/** As far as an arena goes. */
const FAR = 6000;

/** One of the blocks a kind of thing goes to. */
interface Block {
  readonly h: Handle;
  /** Its middle in the thing's own blocks, and in its own. */
  readonly at: Vec3;
  readonly middle: Vec3;
}

/** One on its way. */
interface Flies {
  readonly block: Block;
  /** The way it lay, and how big it is: the turn of what it is of. */
  readonly lay: Mat4;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  /** How far out it goes. */
  readonly ox: number;
  readonly oy: number;
  /** What it turns about, and how fast. */
  readonly ax: number;
  readonly ay: number;
  readonly spin: number;
  readonly fall: number;
  /** When it is on the ground first, and how fast it goes up again from there. */
  readonly lands: number;
  readonly hops: number;
  readonly low: number;
  readonly reach: number;
  readonly since: number;
  readonly life: number;
}

/**
 * What one sees of it when something small is smashed: it goes to a few big blocks of what it was, that
 * tumble on with whoever hit it and out to both sides, and are gone within a second. The builders cut up one
 * of each kind there is as a round begins. It is looks alone: what there is to get of it is loose cubes as
 * ever (scrap.ts).
 */
export class Bursts {
  /** `?burst=none`: without. */
  on = true;
  private readonly lots = new Map<Volume, readonly Block[] | null>();
  private readonly all: Flies[] = [];
  private readonly turn: Mat4 = new Float32Array(16);
  private readonly m: Mat4 = new Float32Array(16);

  constructor(
    private readonly game: Game,
    private readonly r: Renderer,
    private readonly pool: Pool,
  ) {}

  clear(): void {
    this.all.length = 0;
  }

  /** Nobody is there any more to see it: another arena. */
  leaves(): void {
    this.clear();
    for (const lot of this.lots.values()) for (const b of lot ?? []) this.r.release(b.h);
    this.lots.clear();
  }

  /** Have all kinds cut up that stand there, but for what is only there to be looked at. */
  readies(): void {
    const { bout, world } = this.game;
    if (!this.on || !bout || !this.pool.many) return;
    world.near(0, 0, FAR, (s) => {
      const { model } = s;
      if (this.lots.has(model.vol) || !this.suits(model) || bout.rim(s)) return;
      this.asks(model, RANK);
    });
  }

  private suits({ name, kind, count, scale }: Model): boolean {
    const { hold, hollow, tough } = kind;
    if (hollow || tough || hold === 'none' || hold === 'soft') return false;
    return count * cube(scale) >= CHOPS.least && isMade(name);
  }

  private asks({ vol, scale }: Model, rank: number, then?: (lot: readonly Block[]) => void): void {
    const { lots } = this;
    lots.set(vol, null);
    const size = [vol.sx, vol.sy, vol.sz] as const;
    const {
      each,
      n: [least, most],
    } = CHOPS;
    const n = Math.round((pow(vol.cells.length, 1 / 3) * scale) / each);
    this.pool.do(
      { kind: 'chop', cells: vol.cells.slice(), size, n: Math.max(least, Math.min(most, n)) },
      ({ bits }) => {
        if (lots.get(vol) !== null) return sent(...bits.map((b) => b.mesh));
        const lot = bits.map((b) => this.block(b));
        lots.set(vol, lot);
        then?.(lot);
      },
      () => (lots.get(vol) === null ? rank : Infinity),
    );
  }

  private block({ mesh, middle, at, cells }: Bit): Block {
    const h = this.r.upload(mesh, PASS.picture | PASS.sun);
    sent(mesh);
    spent(cells);
    return {
      h,
      at: [at[0] + middle[0], at[1] + middle[1], at[2] + middle[2]],
      middle: [middle[0], middle[1], middle[2]],
    };
  }

  /** Something goes to pieces, hit that way. Whether that is to be seen here; else there are crumbs. */
  goes(s: Solid, vx: number, vy: number): boolean {
    const { game, lots } = this;
    const { model } = s;
    if (!this.on || !game.bout || s.left < model.count * CHOPS.whole) return false;
    if (!this.suits(model)) return false;
    if (!game.fx.seen(s.x, s.y)) return true;
    const lot = lots.get(model.vol);
    if (lot) this.flies(s, lot, vx, vy);
    else if (lot === undefined) {
      const { time } = game;
      this.asks(model, -Infinity, (l) => {
        if (game.time < time + LATE) this.flies(s, l, vx, vy, time);
      });
    }
    return lot !== null;
  }

  private flies(
    s: Solid,
    lot: readonly Block[],
    vx: number,
    vy: number,
    since = this.game.time,
  ): void {
    const { game, all } = this;
    const m = s.m.slice();
    const roll = (): number => game.chance();
    const some = ([a, b]: readonly [number, number]): number => a + (b - a) * roll();
    const fall = game.world.air.fall;
    const g = Math.sqrt(300 / fall);
    for (const block of lot) {
      const [a, b, c] = block.at;
      const x = m[0]! * a + m[4]! * b + m[8]! * c + m[12]!;
      const y = m[1]! * a + m[5]! * b + m[9]! * c + m[13]!;
      const z = m[2]! * a + m[6]! * b + m[10]! * c + m[14]!;
      // out from its middle, whichever way if it is right in there
      const w = Math.atan2(y - s.y, x - s.x) + (roll() - 0.5) * 1.2;
      const [out, on] = [some(FLIES.out), some(FLIES.on)];
      const [ox, oy] = [Math.cos(w) * out, Math.sin(w) * out];
      const vz = some(FLIES.up) / g;
      const reach = block.h.reach * s.model.scale;
      const low = game.world.height(x, y) + reach * 0.55;
      const lands = (vz + Math.sqrt(vz * vz + 2 * fall * Math.max(0, z - low))) / fall;
      // over the way it flies
      const over = Math.atan2(vy * on * 0.3 + oy, vx * on * 0.3 + ox);
      all.push({
        block,
        lay: m,
        ...{ x, y, z },
        vx: vx * on,
        vy: vy * on,
        ...{ vz, ox, oy },
        ax: -Math.sin(over),
        ay: Math.cos(over),
        spin: some(FLIES.turns),
        ...{ fall, lands, low, reach, since },
        hops: (fall * lands - vz) * FLIES.hops,
        life: some(FLIES.life),
      });
    }
    if (all.length > CHOPS.most) all.splice(0, all.length - CHOPS.most);
  }

  /** `eye`: where the picture is taken from, if that is from behind a vehicle. */
  draw(eye: Vec3 | null): void {
    const { all, r, m, turn, game } = this;
    let k = 0;
    for (const f of all) {
      const t = game.time - f.since;
      if (t > f.life) continue;
      all[k++] = f;
      const e = (1 - Math.exp(-FLIES.slows * t)) / FLIES.slows;
      const out = 1 - Math.exp(-FLIES.soon * t);
      const x = f.x + f.vx * e + f.ox * out;
      const y = f.y + f.vy * e + f.oy * out;
      const u = t - f.lands;
      const z =
        u < 0
          ? f.z + f.vz * t - (f.fall * t * t) / 2
          : f.low + Math.max(0, f.hops * u - (f.fall * u * u) / 2);
      let big = Math.min(1, (f.life - t) / FLIES.ends) * (1 + FLIES.swells * out);
      if (eye)
        big = Math.min(big, (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) * LOOMS) / f.reach);
      about(f.ax, f.ay, 0, f.spin * t, turn);
      const { lay, block } = f;
      for (let c = 0; c < 12; c += 4)
        for (let i = 0; i < 3; i++)
          m[c + i] =
            big * (turn[i]! * lay[c]! + turn[4 + i]! * lay[c + 1]! + turn[8 + i]! * lay[c + 2]!);
      const [p, q, o] = block.middle;
      m[12] = x - (m[0]! * p + m[4]! * q + m[8]! * o);
      m[13] = y - (m[1]! * p + m[5]! * q + m[9]! * o);
      m[14] = z - (m[2]! * p + m[6]! * q + m[10]! * o);
      m[15] = 1;
      r.cut = r.before(x, y, f.reach);
      r.draw(block.h, m);
    }
    all.length = k;
    r.cut = false;
  }
}
