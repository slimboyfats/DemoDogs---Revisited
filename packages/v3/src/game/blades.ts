import { within, type Area } from '../engine/area';
import { cube, sq } from '../engine/exact';
import { tough } from '../engine/materials';
import { chain, rotation, translation, type Mat4 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { BLADE } from '../models/arms';
import { turn } from '../world/course';
import { Solid, type Model } from '../world/solid';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** How a saw blade goes: how much faster than whoever throws it, for how long, how high over the
 * ground and how thick a slit it cuts, half of it. */
const GOES = { fast: 350, lasts: 2.4, high: 9, thick: 1.7, spin: 26 } as const;
/** How sharply it turns to what it is after, and how far to the side it looks for that. */
const SEEKS = { turns: 1.8, sees: 0.8, far: 520 } as const;
/** What it does to a frame, how many blocks it takes out of a vehicle before it glances off, and for
 * how long after it leaves that one alone. */
const HARM = 0.36;
const DEEP = 420;
const AGAIN = 0.45;
/** How many rounds a step through it is worth against what is built to last. */
const SAWS = 1.4;
/** How fast a loose thing gets by being gone through. */
const DRAGS = 170;
/** So many hard blocks at once throw it back, and so often that may happen. */
const STONE = 1500;
const BOUNCES = 4;

interface Blade {
  x: number;
  y: number;
  z: number;
  a: number;
  readonly fast: number;
  readonly by: Vehicle;
  readonly until: number;
  /** How far it has turned about itself. */
  spin: number;
  /** What it is going through: the blocks of it, falling off as it comes out. */
  load: number;
  bounces: number;
  /** What it took out of each vehicle, and when it was through with it. */
  readonly cut: Map<Vehicle, { n: number; until: number }>;
}

/**
 * Saw blades that fly flat over the ground: trees come down behind them, crates and cars go on in
 * two halves. What is as hard as rock throws them back.
 */
export class Blades {
  private readonly all: Blade[] = [];

  constructor(
    private readonly game: Game,
    private readonly model: Model,
  ) {}

  clear(): void {
    this.all.length = 0;
  }

  throw(by: Vehicle, x: number, y: number, z: number, a: number): void {
    this.all.push({
      x,
      y,
      z,
      a,
      fast: Math.max(0, by.ahead) + GOES.fast,
      by,
      until: this.game.time + GOES.lasts,
      spin: 0,
      load: 0,
      bounces: 0,
      cut: new Map(),
    });
  }

  step(dt: number): void {
    for (let i = this.all.length - 1; i >= 0; i--) {
      const b = this.all[i]!;
      this.go(b, dt);
      if (this.game.time < b.until && b.bounces <= BOUNCES) continue;
      this.all.splice(i, 1);
      this.drop(b);
    }
  }

  private go(b: Blade, dt: number): void {
    const { game } = this;
    const { world, fx } = game;
    this.seek(b, dt);
    const [c, s] = [Math.cos(b.a), Math.sin(b.a)];
    b.x += c * b.fast * dt;
    b.y += s * b.fast * dt;
    b.z += (world.height(b.x, b.y) + GOES.high - b.z) * Math.min(1, dt * 11);
    b.spin += GOES.spin * dt;
    b.load *= 0.55;
    // a bank that is too steep
    const up = (x: number, y: number): number => world.height(b.x + x, b.y + y) - b.z;
    if (up(c * BLADE * 0.8, s * BLADE * 0.8) > 0)
      this.back(b, up(-6, 0) - up(6, 0), up(0, -6) - up(0, 6));
    const met = { n: 0, hard: 0, x: 0, y: 0 };
    world.near(b.x, b.y, BLADE + 1, (t) => {
      const { hold, bursts, tough: lasts } = t.model.kind;
      if (hold === 'none') return;
      if (!this.slit(b, t, met)) return;
      if (lasts && game.ruins.batter(t, SAWS, b.by)) return;
      if (bursts && !lasts) game.goUp(t, 0.06, b.by);
      else game.mender.mend(t, 'floor');
    });
    for (const p of game.pieces.all) {
      if (p.gone || p.age < 0.1 || Math.hypot(p.x - b.x, p.y - b.y) > p.reach + BLADE) continue;
      if (!this.slit(b, p, met)) continue;
      // it takes along what it goes through, as fast as that may get
      if (p.vx * c + p.vy * s < DRAGS) p.push(b.x, b.y, b.z, c * 40, s * 40, 12);
      if (p.model.kind.bursts) p.fuse = Math.min(p.fuse, 0.06);
      else game.mender.mend(p, 'most');
    }
    for (const m of game.mines.all)
      if (Math.hypot(m.x - b.x, m.y - b.y) < BLADE) m.fuse = Math.min(m.fuse, game.time);
    b.load += met.hard;
    if (met.n) {
      const [x, y] = [met.x / met.n, met.y / met.n];
      game.noise('cut', x, y, Math.min(1, 0.3 + met.n / 700));
      if (fx.seen(x, y)) fx.sparks(x, y, b.z, 4, -c * 60, -s * 60);
      if (b.load > STONE) this.back(b, b.x - x, b.y - y);
    }
    for (const v of game.vehicles) this.through(b, v);
    if (fx.seen(b.x, b.y)) {
      fx.sparks(b.x + s * BLADE * 0.9, b.y - c * BLADE * 0.9, b.z, 1, c * 160, s * 160);
      fx.whirl(b.x, b.y, b.z - 7, world.land.top(b.x, b.y));
    }
  }

  /** It turns a little to whoever is ahead of it. */
  private seek(b: Blade, dt: number): void {
    let best: number | null = null;
    let least: number = SEEKS.far;
    for (const v of this.game.vehicles) {
      if (!this.game.foes(b.by, v) || !v.alive || v.safe > 0 || this.rests(b, v)) continue;
      const far = Math.hypot(v.x - b.x, v.y - b.y);
      const t = far / b.fast;
      const off = turn(b.a, Math.atan2(v.y + v.vy * t - b.y, v.x + v.vx * t - b.x));
      if (Math.abs(off) > SEEKS.sees || far > least) continue;
      [best, least] = [off, far];
    }
    if (best !== null) b.a += Math.max(-SEEKS.turns * dt, Math.min(SEEKS.turns * dt, best));
  }

  /** Whether it leaves one alone, as it has just been through with it. */
  private rests(b: Blade, v: Vehicle): boolean {
    return (b.cut.get(v)?.until ?? 0) > this.game.time;
  }

  /** Whatever of a thing is where the blade is goes. Gives back whether anything did. */
  private slit(
    b: Blade,
    s: Solid,
    met: { n: number; hard: number; x: number; y: number },
    most = Infinity,
  ): number {
    const { game } = this;
    const { scale } = s.model;
    const each = cube(scale);
    // whatever the size of its blocks, a row of them goes
    const half = Math.max(GOES.thick, scale * 0.52);
    const [c, d] = [Math.cos(b.a) * 90, Math.sin(b.a) * 90];
    const fly = game.fx.seen(b.x, b.y) ? game.ruins.crumbs(s, 14, c, d, 0.8) : null;
    let left = most;
    const n = s.carve(
      b.x,
      b.y,
      b.z,
      BLADE + 1,
      (x, y, z) =>
        left > 0 && Math.abs(z - b.z) < half && sq(x - b.x) + sq(y - b.y) < BLADE * BLADE,
      (x, y, z, m) => {
        left--;
        met.n += each;
        met.x += x * each;
        met.y += y * each;
        if (tough(m) > 1.1) met.hard += each;
        fly?.(x, y, z, m);
      },
    );
    if (n) [s.blowX, s.blowY] = [c, d];
    return n;
  }

  /** Into a vehicle: wheels come off, a notch in its side, and the blade glances off. */
  private through(b: Blade, v: Vehicle): void {
    const { game } = this;
    if (!game.foes(b.by, v) || !v.alive || v.safe > 0 || this.rests(b, v)) return;
    const { long, high } = v.spec.hull;
    if (Math.hypot(v.x - b.x, v.y - b.y) > long + BLADE + 12) return;
    if (b.z < v.z - 2 || b.z > v.z + Math.max(high, v.spec.mid) + 10) return;
    const met = { n: 0, hard: 0, x: 0, y: 0 };
    const cut = b.cut.get(v) ?? { n: 0, until: 0 };
    for (const s of v.settle().parts) {
      if (s.gone || v.spec.safe.includes(s.part.name)) continue;
      const lost = this.slit(b, s, met, DEEP);
      if (!lost) continue;
      const main = s.part.name === v.spec.core.part || v.spec.vital.includes(s.part.name);
      // a wheel or a barrel that it goes into is off
      if (!main && lost > s.model.count * 0.05) game.tear(v, s, 1.2);
      else game.hurt(v, s);
    }
    if (!met.n) return;
    const [x, y] = [met.x / met.n, met.y / met.n];
    const [c, d] = [Math.cos(b.a), Math.sin(b.a)];
    if (!cut.n) {
      game.noise('cut', x, y);
      v.knock(x, y, c * 90, d * 90);
      v.toss(46 / v.spec.mass, 0, (game.roll() - 0.5) * 3);
      game.fx.jolt(x, y, 5);
      if (v === game.me) game.felt = Math.max(game.felt, 0.8);
    }
    if (game.fx.seen(x, y)) game.fx.sparks(x, y, b.z, 12, -c * 40, -d * 40);
    b.cut.set(v, cut);
    const first = !cut.n;
    cut.n += met.n;
    if (cut.n > DEEP) {
      [cut.n, cut.until] = [0, game.time + AGAIN];
      this.back(b, b.x - v.x, b.y - v.y);
    }
    if (first) game.harm(v, HARM, b.by);
  }

  /** Thrown back off something, away from it along `nx`, `ny`. */
  private back(b: Blade, nx: number, ny: number): void {
    const l = Math.hypot(nx, ny);
    if (l < 1e-3) return;
    const [x, y] = [nx / l, ny / l];
    const [c, s] = [Math.cos(b.a), Math.sin(b.a)];
    const into = c * x + s * y;
    if (into >= 0) return;
    b.a = Math.atan2(s - 2 * into * y, c - 2 * into * x);
    b.load = 0;
    b.bounces++;
    const { game } = this;
    game.noise('clang', b.x, b.y);
    if (game.fx.seen(b.x, b.y))
      game.fx.sparks(b.x - x * BLADE, b.y - y * BLADE, b.z, 14, x * 90, y * 90);
  }

  private stands({ x, y, z, spin }: Blade): Mat4 {
    const wobble = Math.sin(spin * 0.31) * 0.07;
    return chain(
      translation(x, y, z),
      rotation(0, wobble),
      rotation(1, wobble),
      rotation(2, spin),
      translation(-BLADE, -BLADE, -1.5),
    );
  }

  /** Its time is over: it tumbles, and lies there. */
  private drop(b: Blade): void {
    const p = this.game.pieces.fromSolid(new Solid(this.model, this.stands(b)));
    p.vx = Math.cos(b.a) * b.fast * 0.5;
    p.vy = Math.sin(b.a) * b.fast * 0.5;
    p.vz = 70;
    p.wx = 5;
    p.wz = 9;
  }

  draw(r: Renderer, area: Area): void {
    for (const b of this.all) if (within(area, b.x, b.y)) r.draw(this.model.h, this.stands(b));
  }
}
