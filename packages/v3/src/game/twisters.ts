import { within, type Area } from '../engine/area';
import { pow } from '../engine/exact';
import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { dice } from '../models/kit';
import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** How a whirlwind goes: how fast at its prey and how fast on the way there (whoever drives off flat
 * out gets away from it), from how far off that
 * is so, how sharply it turns to it, for how long it goes on, how far off it looks for somebody, how
 * soon it has grown, and how far ahead of whoever let it go it begins. */
const GOES = {
  fast: 190,
  hurries: 385,
  from: 340,
  turns: 2.6,
  lasts: 7,
  sees: 1500,
  grows: 0.6,
  first: 150,
} as const;
/** How far about it cubes go round with it, and how high it is. */
const WHIRL = { r: 105, high: 250 } as const;
/** What it does to a vehicle: from how near, how fast it lifts it and how far up, how it takes it
 * round, and how many cubes a second it has off it, and what part of all there are; and what part of
 * those come down to whoever let it go. It lets go of one it has had for `had` seconds, or `most` of
 * what was on it, and does not come back for that one. */
const TAKES = {
  r: 96,
  lift: 300,
  high: 115,
  round: 280,
  spin: 15,
  sheds: 90,
  part: 0.34,
  spoils: 0.6,
  had: 2.4,
  most: 0.42,
} as const;
/** The wind about it: from how far off it draws vehicles in, and how hard. */
const WIND = { r: 330, pull: 640 } as const;
/** Every so many seconds it has a bite of what stands there, so big, and up to so high. */
const GNAWS = { every: 0.1, r: 9, reach: 62, high: 130 } as const;
/** What it is made of, to be looked at: so many cubes, from the foot of it to the top. */
const DUST = 300;
const STUFF = [M.puff, M.white, M.puffDark, M.sky, M.white, M.puff, M.dirt, M.stoneLight] as const;

interface Twister {
  readonly by: Vehicle;
  readonly since: number;
  x: number;
  y: number;
  a: number;
  /** How fast it goes. */
  v: number;
  gnaws: number;
  /** Whom it has had so far. */
  readonly had: Held[];
}

/** One that it got hold of: for how long, with how much on it, and how much of that it took. */
interface Held {
  readonly v: Vehicle;
  readonly n: number;
  for: number;
  took: number;
}

/** Whether it is done with somebody. */
const done = (t: Twister, v: Vehicle): boolean => {
  const h = t.had.find((o) => o.v === v);
  return h !== undefined && (h.for > TAKES.had || (h.n > 20 && h.took >= h.n * TAKES.most));
};

/**
 * Whirlwinds that somebody lets go: one wanders off over the arena, after whoever carries the most,
 * and all it comes over goes round with it and up: cubes, vehicles and what is on them, crates and
 * pieces of houses. When it dies down it all comes down again, there for whoever is quick.
 */
export class Twisters {
  private readonly all: Twister[] = [];

  constructor(private readonly game: Game) {}

  clear(): void {
    this.all.length = 0;
  }

  lets(by: Vehicle, a: number): void {
    const far = GOES.first;
    const [x, y] = [by.x + Math.cos(a) * far, by.y + Math.sin(a) * far];
    this.all.push({ by, since: this.game.time, x, y, a, v: GOES.fast, gnaws: 0, had: [] });
    this.game.noise('storm', x, y);
  }

  step(dt: number): void {
    const { game } = this;
    for (let i = this.all.length - 1; i >= 0; i--) {
      const t = this.all[i]!;
      const age = game.time - t.since;
      if (age > GOES.lasts) {
        this.all.splice(i, 1);
        continue;
      }
      this.wanders(t, dt);
      const k = grown(age);
      game.bout?.scrap.whirl(t.x, t.y, WHIRL.r * k, WHIRL.high * k, dt, t.by);
      for (const v of game.vehicles) this.takes(t, v, k, dt);
      for (const p of game.pieces.all) {
        const [dx, dy] = [p.px - t.x, p.py - t.y];
        const far = Math.hypot(dx, dy) || 1;
        if (p.gone || far > WHIRL.r * k) continue;
        p.asleep = false;
        const q = Math.min(1, dt * 5);
        p.vx += ((-dy / far) * 230 - (dx / far) * 60 - p.vx) * q;
        p.vy += ((dx / far) * 230 - (dy / far) * 60 - p.vy) * q;
        p.vz += (p.pz < 140 ? 640 : 200) * dt;
      }
      t.gnaws -= dt;
      if (t.gnaws > 0) continue;
      t.gnaws = GNAWS.every;
      this.gnaw(t, k);
      if (Math.floor(age / 0.55) !== Math.floor((age - GNAWS.every) / 0.55))
        game.noise('storm', t.x, t.y, 0.8);
    }
  }

  /** On, and a little to whoever is worth it. */
  private wanders(t: Twister, dt: number): void {
    const { game } = this;
    let best: number | null = null;
    let most = 0;
    let far = 0;
    for (const v of game.vehicles) {
      if (!game.foes(t.by, v) || !v.alive || v.safe > 0 || done(t, v)) continue;
      const off = Math.hypot(v.x - t.x, v.y - t.y);
      if (off > GOES.sees) continue;
      const much = (60 + (v.load?.n ?? 0)) / (180 + off);
      if (much <= most) continue;
      // not to where they are, to where they will be
      const soon = Math.min(0.7, off / 700);
      const [x, y] = [v.x + v.vx * soon - t.x, v.y + v.vy * soon - t.y];
      [best, most, far] = [Math.atan2(y, x), much, off];
    }
    if (best !== null && far > 30) {
      const by = turn(t.a, best);
      t.a += Math.max(-GOES.turns * dt, Math.min(GOES.turns * dt, by));
    }
    const to = GOES.fast + (GOES.hurries - GOES.fast) * Math.min(1, far / GOES.from);
    t.v += (to - t.v) * Math.min(1, dt * 3);
    const [c, s] = [Math.cos(t.a), Math.sin(t.a)];
    t.x += c * t.v * dt;
    t.y += s * t.v * dt;
    const { bout } = game;
    if (bout && bout.arena.inside(t.x, t.y) < 60) t.a += 2.6 * dt;
  }

  /** A vehicle that it comes over: up it goes, round and round, and leaves a good part of what it
   * has. */
  private takes(t: Twister, v: Vehicle, k: number, dt: number): void {
    const { game } = this;
    if (!game.foes(t.by, v) || !v.alive || v.safe > 0 || done(t, v)) return;
    const [dx, dy] = [v.x - t.x, v.y - t.y];
    const far = Math.hypot(dx, dy) || 1;
    if (v.z > WHIRL.high) return;
    const blows = 1 - far / (WIND.r * k);
    if (blows <= 0) return;
    const draws = (WIND.pull * blows * dt) / Math.sqrt(v.spec.mass);
    v.vx -= (dx / far) * draws;
    v.vy -= (dy / far) * draws;
    const near = 1 - far / (TAKES.r * k);
    if (near <= 0) return;
    const hold = Math.min(1, 0.35 + near * 1.2) / Math.sqrt(v.spec.mass);
    const q = Math.min(1, dt * 4 * hold);
    v.vx += ((-dy / far) * TAKES.round - (dx / far) * 90 + Math.cos(t.a) * t.v - v.vx) * q;
    v.vy += ((dx / far) * TAKES.round - (dy / far) * 90 + Math.sin(t.a) * t.v - v.vy) * q;
    // up it goes, and is held there for as long as it has it
    const up = Math.max(-80, Math.min(TAKES.lift, (TAKES.high - v.z) * 4));
    v.vz += (up - v.vz) * Math.min(1, dt * 9 * hold) + game.world.air.fall * hold * dt;
    if (!v.flying && v.vz > 0) v.z += 2;
    v.spin += TAKES.spin * hold * dt;
    const has = v.load?.n ?? 0;
    let held = t.had.find((o) => o.v === v);
    if (!held) t.had.push((held = { v, n: has, for: 0, took: 0 }));
    held.for += dt;
    const all = (TAKES.sheds + TAKES.part * has) * (game.bout?.mild(v, t.by) ?? 1);
    const n = Math.min(has, Math.floor(all * hold * dt + game.roll()));
    game.bout?.sheds(v, n, t.x, t.y, v.z + 30, 60, t.by, TAKES.spoils);
    held.took += has - (v.load?.n ?? 0);
    if (v === game.me) game.fx.shake = Math.max(game.fx.shake, 2.2 * hold);
  }

  /** It has a bite out of whatever stands there, and what is loose goes along. */
  private gnaw(t: Twister, k: number): void {
    const { game } = this;
    const loose: Solid[] = [];
    game.world.near(t.x, t.y, GNAWS.reach * k, (s) => {
      const { hold, bursts } = s.model.kind;
      if (hold === 'none') return;
      if (hold === 'loose' && !bursts) {
        loose.push(s);
        return;
      }
      const z = 5 + game.roll() * GNAWS.high * k;
      const h = s.way(t.x, t.y, z, s.x, s.y, z);
      if (!h) return;
      const [x, y] = [t.x + (s.x - t.x) * h.t, t.y + (s.y - t.y) * h.t];
      s.by = game.who(t.by);
      const told = game.bout?.scrap.from(s, x, y, z, 120);
      if (!s.bite(x, y, z, GNAWS.r, told)) return;
      if (bursts) game.goUp(s, 0.1, t.by);
      else game.mender.mend(s, 'floor');
    });
    for (const s of loose) {
      const p = game.loosen(s);
      p.vz = 190;
      p.wx = (game.roll() - 0.5) * 9;
      p.wy = (game.roll() - 0.5) * 9;
    }
    game.world.scare(t.x, t.y, 160);
    if (game.fx.seen(t.x, t.y))
      for (let i = 0; i < 2; i++) {
        const a = game.chance() * Math.PI * 2;
        const m = game.world.land.top(t.x, t.y);
        game.fx.dust(t.x + Math.cos(a) * 26, t.y + Math.sin(a) * 26, 3, m, 9);
      }
  }

  draw(r: Renderer, area: Area): void {
    const { time } = this.game;
    for (const t of this.all) {
      if (!within(area, t.x, t.y)) continue;
      const age = time - t.since;
      const k = grown(age);
      const high = WHIRL.high * k;
      for (let i = 0; i < DUST; i++) {
        const own = dice(i, 3, 91);
        // it goes up while it goes round, and there is more of it at the top
        const h = (i / DUST + time * 0.22 * (0.7 + own * 0.6)) % 1;
        const wide = (7 + 92 * pow(h, 1.35)) * k * (0.86 + own * 0.28);
        const a = i * 2.399 + time * (11 - h * 6);
        // its foot stays behind, its top sways
        const [sx, sy] = [
          Math.sin(time * 2.3 + h * 3.4) * 26 * h,
          Math.cos(time * 1.9 + h * 3) * 22 * h,
        ];
        r.cubes.add(
          t.x + sx + Math.cos(a) * wide,
          t.y + sy + Math.sin(a) * wide,
          3 + h * high,
          (4.5 + h * 7.5) * (0.7 + own * 0.6) * k,
          a,
          a * 0.7,
          STUFF[(i * 5) % STUFF.length]!,
          0,
          i & 3,
        );
      }
    }
  }
}

/** How much of itself it is: it grows, and dies down again. */
const grown = (age: number): number =>
  Math.max(0.05, Math.min(1, age / GOES.grows, (GOES.lasts - age) / GOES.grows));
