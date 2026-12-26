import { ragged } from '../engine/breaking';
import { cube, pow, sq } from '../engine/exact';
import { clear, M, panes, shatters } from '../engine/materials';
import { splash } from '../fx/cats';
import { LEAFY } from '../fx/effects';
import type { Kind } from '../world/kinds';
import type { Solid, Told } from '../world/solid';
import { Turned } from '../world/turned';
import type { Game } from './game';
import type { Piece } from './pieces';
import type { Vehicle } from './vehicle';

/** How many blocks a brittle thing must have to go to pieces when it comes down, and how many to a
 * piece of it, before those come down themselves and after. */
export const SLAB = 2600;
const LUMPS = [30000, 5200] as const;
/** How far ahead of a hull a wall gives way, and how much wider and higher than the hull; and in an
 * arena, how much more than any other of its blocks each that goes there gives. */
const HOLE = { ahead: 8, wide: 5, high: 8, gives: 3 } as const;
/** What a hull takes out of a wall lies in here. */
const hull = new Turned();
/** How much of a wall's block a block of its windows weighs, and a leaf. */
const LIGHT = 0.12;
const LEAF = 0.02;
/** Seconds a house stands after somebody was in it, one of glass less, and how long it does at the
 * most once it has begun to give. */
const PROP = { for: 0.42, glass: 0.13, most: 1.7 } as const;
/** How far a blast breaks windows, in its own size; how far round a hole in a glass wall the panes
 * go with it. How many pieces are seen to fly at the most, how big they are and how fast they go
 * out: many small ones, or `few` in an arena, where one sees whoever drives through them. */
const PANES = {
  blast: 3.4,
  hole: 52,
  many: { n: 420, big: 1, out: 80 },
  few: { n: 40, big: 2.6, out: 170 },
} as const;
/** How many bits are seen to fly off what goes to blocks, one for so many of its own: at the least, and
 * at the most; one of so many is a lump, up to so big off a house; how hard they fly out from its middle. */
const BITS = { each: 34, least: 60, most: 1100, lumps: 4, big: 7, out: 150 } as const;
/** So many times as many bits as whoever asks for them says: they cost next to nothing (fx/bits.ts). */
const FEAST = 2.5;
/** What is built to last goes up in so many blasts, one every so many seconds. */
const RAZED = { blasts: 5, every: 0.13, r: 15 } as const;
/** What is left of it is only stones. */
const RUBBLE: Kind = { hold: 'loose', brittle: true };
/** How many blocks taken out of it by whoever drives through it are worth a round. */
const BORED = 220;
/** How much of what is built to last may go before it is over with it, whatever it was that took it. */
const FALLS = 0.55;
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
    const per = Math.max(1, Math.round(every / FEAST / cube(scale)));
    let n = 0;
    return (x, y, z, m) => {
      if (n++ % per === 0) this.game.fx.chip(x, y, z, m, vx, vy, hard, scale);
    };
  }

  /** Bits fly off all over a thing, the more the bigger it is: some of its blocks, whichever, so that
   * nobody has to look all of a house through. */
  bits(s: Solid, vx: number, vy: number, hard: number): void {
    const { fx } = this.game;
    if (!fx.seen(s.x, s.y)) return;
    const { cells } = s.vol;
    const { scale } = s.model;
    const house = Math.min(1, s.bulk / 24000);
    let n = Math.min(s.left, Math.max(BITS.least, Math.min(BITS.most, s.bulk / BITS.each)));
    n = Math.round(n * fx.much(s.x, s.y));
    for (let i = n * 30; i > 0 && n > 0; i--) {
      const at = Math.floor(this.game.chance() * cells.length);
      if (!cells[at]) continue;
      n--;
      const [x, y, z] = s.place(at);
      const lump = n % BITS.lumps ? 0 : (0.4 + 0.6 * this.game.chance()) * BITS.big * house;
      const out = (BITS.out * house * hard) / s.reach;
      const [ox, oy] = [(x - s.x) * out, (y - s.y) * out];
      fx.chip(x, y, z, cells[at]!, vx + ox, vy + oy, hard * (1 + house), Math.max(scale, lump));
    }
  }

  /** Gone to blocks where it stands. */
  crumble(s: Solid): void {
    if (s.gone) return;
    const { pieces, world } = this.game;
    const { vx = 0, vy = 0, unseen } = s as Partial<Piece>;
    const [x, y] = [vx * 0.7 + s.blowX, vy * 0.7 + s.blowY];
    if (!unseen && !this.game.bursts.goes(s, x, y)) this.bits(s, x, y, 0.8);
    this.game.bout?.scrap.all(s, x, y);
    if (!pieces.all.includes(s as Piece)) {
      if (s.model.kind.spouts) this.spout(s);
      world.remove(s);
    }
    s.gone = true;
  }

  /** Something struck the ground hard: a bit of it breaks off there. */
  struck(p: Piece, x: number, y: number, z: number, speed: number): void {
    if (p.gone) return;
    if (this.game.bout && p.bulk < LUMPS[0]) {
      this.falls(p, x, y, z, speed);
      return;
    }
    if (p.model.kind.brittle && p.bulk > SLAB) {
      this.smash(p, x, y, z, speed);
      return;
    }
    const { fx, mender } = this.game;
    const seen = fx.seen(x, y);
    if (seen) for (let i = 0; i < 4; i++) fx.dust(x, y, z, M.puffDark, 5.5);
    fx.jolt(x, y, Math.min(3, speed * p.mass * 0.012));
    if (p.bulk < 260 || speed < 120) return;
    const fly = seen ? this.crumbs(p, 5, p.vx * 0.5, p.vy * 0.5, 0.7) : undefined;
    if (p.bite(x, y, z + 0.5, 1.6 + speed / 75, fly)) mender.mend(p, 'most');
  }

  /** In an arena whatever comes down goes to cubes where it does. */
  private falls(p: Piece, x: number, y: number, z: number, speed: number): void {
    const { fx } = this.game;
    const much = Math.min(1, p.bulk / 20000);
    fx.jolt(x, y, much * 3);
    if (p.bulk > SLAB) this.game.noise('fall', x, y, 0.2 + much * 0.5);
    if (fx.seen(x, y)) for (let i = 0; i < 3; i++) fx.dust(x, y, z, this.colour(p), 9);
    [p.blowX, p.blowY] = [0, 0];
    p.vz = speed * 0.4;
    this.crumble(p);
  }

  /** Half an arch or a tower came down: it goes to pieces with a great cloud, and those to smaller
   * ones as they land, until nothing is left that bars the road. */
  smash(p: Piece, x: number, y: number, z: number, speed: number): void {
    if (p.busy) return;
    p.busy = true;
    const { game } = this;
    const { fx, world, pieces, errands } = game;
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
        const of = (): number => this.colour(p);
        fx.cloud(x + (u - x) * k, y + (v - y) * k, z, of, huge ? 30 : 12, huge ? 16 : 7);
      }
    }
    const { vol } = p;
    errands.do(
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
          const q = pieces.fromBit(b, p.m, scale, p.model.kind, p.under);
          [q.per, q.by, q.unseen] = [p.per, p.by, p.unseen];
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
  within(s: Solid): readonly [number, number, number] | null {
    const { cells } = s.vol;
    for (let i = 0; i < 24; i++) {
      const at = Math.floor(this.game.chance() * cells.length);
      if (cells[at]) return s.place(at);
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

  // ---- what a mission is after

  /**
   * What is built to last takes a good many rounds, wherever they hit it: `much` more of them.
   * Gives back whether that was the end of it. What the cats do to it themselves hardly counts.
   */
  batter(s: Solid, much: number, by: Vehicle | null): boolean {
    if (s.gone) return true;
    const { tough = 1, launches } = s.model.kind;
    if (launches) {
      const { bout } = this.game;
      if (bout?.stage.yields(by, launches)) bout.great?.hit(by, s);
      return s.gone;
    }
    s.strain += (much * (by?.cat ? 0.1 : 1)) / tough;
    if (s.strain < 1 && s.left > s.model.count * FALLS) return false;
    this.raze(s, by);
    return true;
  }

  /** Up it goes, blast after blast, and comes down in pieces. */
  private raze(s: Solid, by: Vehicle | null): void {
    const { game } = this;
    const { bursts, milk, opens } = s.model.kind;
    const { x, y, z, reach } = s;
    if (game.bout && bursts) {
      // in an arena it is what everybody is there for: all of it flies off
      game.goUp(s, 0.02, by);
      // (paper would look like more of that)
      if (!game.fx.brief(x, y)) game.fx.confetti(x, y, z, 70);
      return;
    }
    const p = game.loosen(s, RUBBLE);
    game.mission?.razed(s, by);
    if (opens) {
      game.world.free(x, y, reach);
      game.fx.confetti(x, y, z, 90);
      game.noise('freed', x, y);
      this.smash(p, x, y, z, 160);
      return;
    }
    for (let i = 0; i < RAZED.blasts; i++) {
      const [a, far] = [game.roll() * Math.PI * 2, reach * (0.2 + game.roll() * 0.4)];
      const [px, py] = [x + Math.cos(a) * far, y + Math.sin(a) * far * 0.7];
      const up = game.world.height(px, py) + 6 + game.roll() * z;
      game.later(0.04 + i * RAZED.every, px, py, up, RAZED.r + game.roll() * 4, by);
    }
    if (bursts) game.later(0.02, x, y, Math.min(z, bursts), bursts, by);
    if (milk) {
      splash(game.fx, x, y, z, 1.5);
      game.noise('splash', x, y);
    }
    this.smash(p, x, y, z, 260);
  }

  // ---- in through the wall

  /**
   * A vehicle goes through a wall: what is in the way of its hull goes, and a little round it. Gives
   * back how much that was, in blocks of the usual size, windows counting for little. `ahead`: how
   * far before the hull it goes; `prop`: whether the rest stays up for as long as one is in there.
   */
  bore(v: Vehicle, s: Solid, ahead: number = HOLE.ahead, prop = true): number {
    const { game } = this;
    const { fx, mender, time } = game;
    const { long, wide, high } = v.spec.hull;
    const [c, d] = [Math.cos(v.a), Math.sin(v.a)];
    const fast = v.speed || 1;
    const x = v.x + (v.vx / fast) * ahead;
    const y = v.y + (v.vy / fast) * ahead;
    const top = high + HOLE.high;
    const seen = fx.seen(x, y);
    const fly = this.crumbs(s, 40, v.vx * 0.75, v.vy * 0.75, 0.9);
    s.by = game.who(v);
    const cubes = game.bout?.scrap.along(s, v.vx * 0.9, v.vy * 0.9, undefined, HOLE.gives);
    let load = 0;
    let glass = 0;
    const each = cube(s.model.scale);
    s.carve(
      x,
      y,
      v.z + top / 2,
      Math.hypot(long, wide + HOLE.wide, top / 2),
      (px, py, pz) => {
        // what the wheels go over stays
        if (pz < v.z + 2) return false;
        const a = px - x;
        const b = py - y;
        if (Math.abs(a * c + b * d) > long + 2) return false;
        const across = (a * d - b * c) / (wide + HOLE.wide);
        const up = (pz - v.z) / top;
        // its shape with corners rounded off, and a ragged edge: that only matters to what is there
        const out = sq(sq(across)) + sq(sq(up));
        if (out > 1.36) return false;
        if (out < 0.74) return true;
        const rough = ragged(Math.floor(px / 3), Math.floor(py / 3), Math.floor(pz / 3));
        return pow(across, 4) + pow(up, 4) < 0.75 + rough * 0.6;
      },
      (px, py, pz, m) => {
        load += each * (clear(m) ? LIGHT : LEAFY.has(m) ? LEAF : 1);
        cubes?.(px, py, pz, m);
        if (shatters(m)) glass += each;
        if (seen) fly(px, py, pz, m);
      },
      { box: hull.at(x, y, v.a, long + 2, (wide + HOLE.wide) * 1.08, v.z + 2, v.z + top * 1.08) },
    );
    if (!load) return 0;
    [s.blowX, s.blowY] = [v.vx * 0.3, v.vy * 0.3];
    if (prop) {
      s.prop = time + (s.model.kind.glass ? PROP.glass : PROP.for);
      game.splits.enters(v, s, wide + HOLE.wide, top);
    }
    if (s.model.kind.tough && this.batter(s, load / BORED, v)) return load;
    mender.mend(s, 'floor');
    if (glass > 60) {
      const r = Math.min(PANES.hole, 14 + glass / 20);
      this.panes(s, x, y, v.z + 12, r, v.vx * 0.5, v.vy * 0.5);
      game.noise('glass', x, y, Math.min(1, glass / 900));
    }
    if (seen && prop && load > 300)
      fx.cloud(x, y, v.z + 8, () => this.colour(s), 14, Math.min(9, load / 300));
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
      () => true,
      (px, py, pz) => at.push(px, py, pz),
      { of: panes },
    );
    if (!n) return 0;
    if (s.model.kind.glass && n > s.model.count * 0.04) s.shaken = true;
    mender.mend(s, 'floor');
    if (fx.seen(s.x, s.y)) {
      const fly = fx.brief(s.x, s.y) ? PANES.few : PANES.many;
      const some = Math.min(n, fly.n);
      for (let i = 0; i < some; i++) {
        const k = Math.floor((i / some) * n) * 3;
        const [px, py, pz] = [at[k]!, at[k + 1]!, at[k + 2]!];
        const l = Math.hypot(px - x, py - y) || 1;
        const [ox, oy] = [((px - x) / l) * fly.out, ((py - y) / l) * fly.out];
        fx.shard(px, py, pz, vx + ox, vy + oy, fly.big);
      }
    }
    return n * cube(s.model.scale);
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
      if (at) fx.dust(...at, this.colour(s), 7);
    }
    for (let i = this.springs.length - 1; i >= 0; i--) {
      const s = this.springs[i]!;
      if (time > s.until) this.springs.splice(i, 1);
      else if (fx.seen(s.x, s.y)) fx.water(s.x, s.y, s.z, Math.min(1, (s.until - time) / 2));
    }
    for (const s of world.springs) if (fx.seen(s.x, s.y)) fx.water(s.x, s.y, s.z, 0.5);
  }
}
