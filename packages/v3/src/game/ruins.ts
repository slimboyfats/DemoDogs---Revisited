import { ragged } from '../engine/breaking';
import { clear, M, shatters } from '../engine/materials';
import type { Solid, Told } from '../world/solid';
import type { Game } from './game';
import type { Piece } from './pieces';
import type { Vehicle } from './vehicle';

/** How many blocks a brittle thing must have to go to pieces when it comes down, and how many to a
 * piece of it, before those come down themselves and after. */
export const SLAB = 2600;
const LUMPS = [30000, 5200] as const;
/** How far ahead of a hull a wall gives way, and how much wider and higher than the hull. */
const HOLE = { ahead: 8, wide: 5, high: 8 } as const;
/** How much of a wall's block a block of its windows weighs. */
const LIGHT = 0.12;
/** Seconds a house stands after somebody was in it, one of glass less, and how long it does at the
 * most once it has begun to give. */
const PROP = { for: 0.42, glass: 0.13, most: 1.7 } as const;
/** How far a blast breaks windows, in its own size; how far round a hole in a glass wall the panes
 * go with it, and how many pieces are seen to fly at the most. */
const PANES = { blast: 3.4, hole: 52, seen: 170 } as const;
/** How many seconds water runs from a hydrant. */
const RUNS = 11;

/** Water that comes up out of the ground. */
interface Spring {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly until: number;
}

/**
 * What becomes of the great things that stand about: walls that are driven through, houses that come
 * down behind whoever was in them, towers that go to pieces on the ground, windows, water.
 */
export class Ruins {
  private readonly springs: Spring[] = [];

  constructor(private readonly game: Game) {}

  clear(): void {
    this.springs.length = 0;
  }

  /** What flies off as a bite is taken: one block of `every`, or each of them where they are big. */
  crumbs(s: Solid, every: number, vx: number, vy: number, hard = 1): Told {
    const { scale } = s.model;
    const per = Math.max(1, Math.round(every / scale ** 3));
    let n = 0;
    return (x, y, z, m) => {
      if (n++ % per === 0) this.game.fx.chip(x, y, z, m, vx, vy, hard, scale);
    };
  }

  /** Gone to blocks where it stands. */
  crumble(s: Solid): void {
    if (s.gone) return;
    const { fx, pieces, world } = this.game;
    let n = 0;
    if (fx.seen(s.x, s.y)) {
      const v = s as Partial<Piece>;
      const every = Math.max(1, Math.floor(s.left / 50));
      const { vol, m } = s;
      for (let i = 0; i < vol.cells.length; i++) {
        const stuff = vol.cells[i]!;
        if (!stuff || n++ % every) continue;
        const a = (i % vol.sx) + 0.5;
        const b = (Math.floor(i / vol.sx) % vol.sy) + 0.5;
        const c = Math.floor(i / vol.sx / vol.sy) + 0.5;
        fx.chip(
          m[0]! * a + m[4]! * b + m[8]! * c + m[12]!,
          m[1]! * a + m[5]! * b + m[9]! * c + m[13]!,
          m[2]! * a + m[6]! * b + m[10]! * c + m[14]!,
          stuff,
          (v.vx ?? 0) * 0.7 + s.blowX,
          (v.vy ?? 0) * 0.7 + s.blowY,
          0.8,
          s.model.scale,
        );
      }
    }
    if (!pieces.all.includes(s as Piece)) {
      if (s.model.kind.spouts) this.spout(s);
      world.remove(s);
    }
    s.gone = true;
  }

  /** Something struck the ground hard: a bit of it breaks off there. */
  struck(p: Piece, x: number, y: number, z: number, speed: number): void {
    if (p.gone) return;
    if (p.model.kind.brittle && p.bulk > SLAB) {
      this.smash(p, x, y, z, speed);
      return;
    }
    const { fx, mender } = this.game;
    const seen = fx.seen(x, y);
    if (seen) for (let i = 0; i < 4; i++) fx.dust(x, y, z, M.puffDark, 5.5, 0.45);
    fx.jolt(x, y, Math.min(3, speed * p.mass * 0.012));
    if (p.bulk < 260 || speed < 120) return;
    const fly = seen ? this.crumbs(p, 5, p.vx * 0.5, p.vy * 0.5, 0.7) : undefined;
    if (p.bite(x, y, z + 0.5, 1.6 + speed / 75, fly)) mender.mend(p, 'most');
  }

  /** Half an arch or a tower came down: it goes to pieces with a great cloud, and those to smaller
   * ones as they land, until nothing is left that bars the road. */
  smash(p: Piece, x: number, y: number, z: number, speed: number): void {
    if (p.busy) return;
    p.busy = true;
    const { game } = this;
    const { fx, world, pieces, pool } = game;
    const { bulk } = p;
    const huge = bulk > LUMPS[0];
    const much = Math.min(1, bulk / 90000) * Math.min(1, speed / 160);
    fx.jolt(x, y, 2 + much * 9);
    game.noise('fall', x, y, 0.25 + much * 0.75);
    if (huge) world.scare(x, y, 150);
    if (fx.seen(x, y)) {
      // all along what lies there, not only where it struck first
      const n = huge ? 7 : 1;
      for (let i = 0; i < n; i++) {
        const k = n > 1 ? i / (n - 1) : 0;
        const [u, v] = this.within(p) ?? [x, y];
        const m = this.colour(p);
        fx.cloud(x + (u - x) * k, y + (v - y) * k, z, m, huge ? 30 : 12, huge ? 16 : 7);
      }
    }
    const { vol } = p;
    pool.do(
      {
        kind: 'shatter',
        cells: vol.cells.slice(),
        size: [vol.sx, vol.sy, vol.sz],
        n: Math.max(3, Math.min(15, Math.round(bulk / LUMPS[huge ? 0 : 1]))),
        seed: Math.floor(game.time * 100),
      },
      ({ bits }) => {
        if (p.gone) return;
        p.gone = true;
        const { scale } = p.model;
        // the biggest go on as pieces, the rest in blocks
        const order = [...bits].sort((a, b) => b.count - a.count);
        for (const [i, b] of order.entries()) {
          const q = pieces.fromBit(b, p.m, scale, true);
          const [rx, ry, rz] = [q.px - p.px, q.py - p.py, q.pz - p.pz];
          const out = 14 + game.roll() * 46;
          const l = Math.hypot(rx, ry) || 1;
          q.vx = (p.vx + p.wy * rz - p.wz * ry) * 0.7 + (rx / l) * out;
          q.vy = (p.vy + p.wz * rx - p.wx * rz) * 0.7 + (ry / l) * out;
          q.vz = Math.max(-140, p.vz + p.wx * ry - p.wy * rx) * 0.6 + game.roll() * 50;
          q.wx = p.wx * 0.5 + (game.roll() - 0.5) * 5;
          q.wy = p.wy * 0.5 + (game.roll() - 0.5) * 5;
          q.wz = (game.roll() - 0.5) * 4;
          if (!huge && i > 2) this.crumble(q);
        }
      },
    );
  }

  /** Where one of its blocks is, whichever: for what is only there to be looked at. */
  private within(s: Solid): readonly [number, number, number] | null {
    const { vol, m } = s;
    for (let i = 0; i < 24; i++) {
      const at = Math.floor(this.game.chance() * vol.cells.length);
      if (!vol.cells[at]) continue;
      const a = (at % vol.sx) + 0.5;
      const b = (Math.floor(at / vol.sx) % vol.sy) + 0.5;
      const c = Math.floor(at / vol.sx / vol.sy) + 0.5;
      return [
        m[0]! * a + m[4]! * b + m[8]! * c + m[12]!,
        m[1]! * a + m[5]! * b + m[9]! * c + m[13]!,
        m[2]! * a + m[6]! * b + m[10]! * c + m[14]!,
      ];
    }
    return null;
  }

  /** What dust off it is made of: one of its own blocks, whichever. */
  private colour({ vol }: Solid): number {
    for (let i = 0; i < 24; i++) {
      const m = vol.cells[Math.floor(this.game.chance() * vol.cells.length)]!;
      if (m && !shatters(m)) return m;
    }
    return M.puffDark;
  }

  // ---- in through the wall

  /**
   * A vehicle goes through a wall: what is in the way of its hull goes, and a little round it. Gives
   * back how much that was, in blocks of the usual size, windows counting for little.
   */
  bore(v: Vehicle, s: Solid): number {
    const { game } = this;
    const { fx, mender, time } = game;
    const { long, wide, high } = v.spec.hull;
    const [c, d] = [Math.cos(v.a), Math.sin(v.a)];
    const fast = v.speed || 1;
    const x = v.x + (v.vx / fast) * HOLE.ahead;
    const y = v.y + (v.vy / fast) * HOLE.ahead;
    const top = high + HOLE.high;
    const seen = fx.seen(x, y);
    const fly = this.crumbs(s, 40, v.vx * 0.75, v.vy * 0.75, 0.9);
    let load = 0;
    let glass = 0;
    const each = s.model.scale ** 3;
    s.carve(
      x,
      y,
      v.z + top / 2,
      Math.hypot(long, wide + HOLE.wide, top / 2),
      (px, py, pz) => {
        const [a, b] = [px - x, py - y];
        // what the wheels go over stays
        if (pz < v.z + 2 || Math.abs(a * c + b * d) > long + 2) return false;
        const across = (a * d - b * c) / (wide + HOLE.wide);
        const up = (pz - v.z) / top;
        const rough = ragged(Math.floor(px / 3), Math.floor(py / 3), Math.floor(pz / 3));
        return across ** 4 + up ** 4 < 0.75 + rough * 0.6;
      },
      (px, py, pz, m) => {
        load += clear(m) ? each * LIGHT : each;
        if (shatters(m)) glass += each;
        if (seen) fly(px, py, pz, m);
      },
    );
    if (!load) return 0;
    [s.blowX, s.blowY] = [v.vx * 0.3, v.vy * 0.3];
    s.prop = time + (s.model.kind.glass ? PROP.glass : PROP.for);
    mender.mend(s, 'floor');
    if (glass > 60) {
      const r = Math.min(PANES.hole, 14 + glass / 20);
      this.panes(s, x, y, v.z + 12, r, v.vx * 0.5, v.vy * 0.5);
      game.noise('glass', x, y, Math.min(1, glass / 900));
    }
    if (seen && load > 300) fx.cloud(x, y, v.z + 8, this.colour(s), 14, Math.min(9, load / 300));
    return load;
  }

  /** Nobody is buried who is quick: it stands for as long as someone is in there, or nearly. The
   * roof of a hall of glass bursts over whoever drives into it. */
  hold(v: Vehicle, s: Solid): void {
    const { time } = this.game;
    const { glass } = s.model.kind;
    if ((!s.own && !glass) || !s.over(v.x, v.y)) return;
    if (!s.weak || time < s.weak + PROP.most) s.prop = time + (glass ? PROP.glass : PROP.for);
    if (!glass || s.shaken || v.speed < 90) return;
    s.shaken = true;
    this.panes(s, v.x, v.y, v.z + 30, PANES.hole * 1.4, v.vx * 0.5, v.vy * 0.5);
    this.game.noise('glass', v.x, v.y);
  }

  /** Every pane that a blast is near enough to flies out of its frame. */
  shatter(x: number, y: number, z: number, r: number): void {
    const far = r * PANES.blast;
    let all = 0;
    this.game.world.near(x, y, far, (s) => {
      if (s.model.windows) all += this.panes(s, x, y, z, far);
    });
    if (all) this.game.noise('glass', x, y, Math.min(1, 0.3 + all / 2400));
  }

  /** The panes of one thing within `r` of a place burst, and fly on with whatever broke them. Gives
   * back how much glass that was. */
  private panes(s: Solid, x: number, y: number, z: number, r: number, vx = 0, vy = 0): number {
    const { fx, mender } = this.game;
    const at: number[] = [];
    const n = s.carve(
      x,
      y,
      z,
      r,
      (_x, _y, _z, m) => shatters(m),
      (px, py, pz) => at.push(px, py, pz),
    );
    if (!n) return 0;
    if (s.model.kind.glass && n > s.model.count * 0.04) s.shaken = true;
    mender.mend(s, 'floor');
    if (fx.seen(s.x, s.y)) {
      const some = Math.min(n, PANES.seen);
      for (let i = 0; i < some; i++) {
        const k = Math.floor((i / some) * n) * 3;
        const [px, py, pz] = [at[k]!, at[k + 1]!, at[k + 2]!];
        const l = Math.hypot(px - x, py - y) || 1;
        fx.shard(px, py, pz, vx + ((px - x) / l) * 80, vy + ((py - y) / l) * 80);
      }
    }
    return n * s.model.scale ** 3;
  }

  /** A hydrant is off its foot: water comes up there for a while. */
  spout({ x, y }: Solid): void {
    const { world, time } = this.game;
    this.springs.push({ x, y, z: world.height(x, y), until: time + RUNS });
  }

  /** What goes on by itself, some sixty times a second: only to be looked at. */
  step(): void {
    const { fx, mender, time, world } = this.game;
    for (const s of mender.propped) {
      if (!s.weak || !fx.seen(s.x, s.y)) continue;
      // dust out of every crack before it comes down
      const at = this.within(s);
      if (at) fx.dust(...at, this.colour(s), 7, 0.5);
    }
    for (let i = this.springs.length - 1; i >= 0; i--) {
      const s = this.springs[i]!;
      if (time > s.until) this.springs.splice(i, 1);
      else if (fx.seen(s.x, s.y)) fx.water(s.x, s.y, s.z, Math.min(1, (s.until - time) / 2));
    }
    for (const s of world.springs) if (fx.seen(s.x, s.y)) fx.water(s.x, s.y, s.z, 0.5);
  }
}
