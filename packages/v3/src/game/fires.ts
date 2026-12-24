import { ragged } from '../engine/breaking';
import { M } from '../engine/materials';
import { LEAFY } from '../fx/effects';
import type { Volume } from '../engine/volume';
import type { Solid } from '../world/solid';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** What fire takes: all that grows, and all that is made of wood. */
const BURNS: ReadonlySet<number> = new Set<number>([
  ...LEAFY,
  M.wood,
  M.woodDark,
  M.woodLight,
  M.bark,
  M.barkDark,
  M.moss,
  M.canvas,
  M.leather,
  M.cactus,
  M.cactusDark,
  M.dryGrass,
]);
/** Seconds in the fire until a thing goes on burning by itself, and until one that bursts does. */
const CATCHES = { fire: 0.16, bursts: 0.24 } as const;
/** Seconds it burns, between two bites the fire takes, and how many things burn at once. */
const LASTS = 3.4;
const BITES = 0.12;
const MOST = 12;
/** What a second in the fire does to a frame, and a second of burning after it. */
const HARM = { in: 0.5, after: 0.13 } as const;
/** How many rounds a second in the fire is worth against what is built to last. */
const MELTS = 9;
/** For how long a vehicle burns on once it is out of the fire. */
const AFTER = 1.8;

/** A thing that is on fire, or about to be. */
interface Fire {
  heat: number;
  /** When it goes out; 0 as long as it has not caught. */
  until: number;
  next: number;
}

/**
 * What the flamethrower leaves behind: trees that lose their leaves to the fire and stand there
 * black, crates that fall in, vehicles that burn on for a while.
 */
export class Fires {
  private readonly all = new Map<Solid, Fire>();
  /** How much of a thing burns, by its blocks. */
  private readonly shares = new WeakMap<Volume, number>();
  private n = 0;

  constructor(private readonly game: Game) {}

  clear(): void {
    this.all.clear();
    this.n = 0;
  }

  private share({ model }: Solid): number {
    const { vol, count } = model;
    let s = this.shares.get(vol);
    if (s === undefined) {
      let n = 0;
      for (const m of vol.cells) if (BURNS.has(m)) n++;
      this.shares.set(vol, (s = n / Math.max(1, count)));
    }
    return s;
  }

  /** A flame licks at a thing at a place for `dt` seconds. */
  heat(s: Solid, x: number, y: number, z: number, dt: number, by: Vehicle): void {
    const { game, all } = this;
    const { time } = game;
    const { bursts, hold, tough } = s.model.kind;
    let f = all.get(s);
    if (!f) {
      f = { heat: 0, until: 0, next: 0 };
      all.set(s, f);
      // the one that has burnt longest goes out for it
      if (all.size > MOST) all.delete(all.keys().next().value!);
    }
    f.heat += dt;
    if (tough) {
      if (game.ruins.batter(s, dt * MELTS, by)) return;
    } else if (bursts) {
      if (f.heat > CATCHES.bursts) game.goUp(s, 0.05, by);
      return;
    }
    if (f.heat > CATCHES.fire && !f.until && this.share(s) > 0.5)
      f.until = time + (hold === 'loose' ? LASTS * 0.45 : LASTS);
    if (f.next > time) return;
    f.next = time + BITES;
    this.blacken(s, x, y, z, 5 + s.model.scale * 2);
  }

  /** What burns of it there goes, or is left black. */
  private blacken(s: Solid, x: number, y: number, z: number, r: number): void {
    const { fx, mender } = this.game;
    const seen = fx.seen(x, y);
    const { scale } = s.model;
    const salt = this.n++;
    let changed = false;
    s.alter(x, y, z, r, (px, py, pz, m) => {
      if (m === M.char) return m;
      const dice = ragged(Math.floor(px), Math.floor(py) + salt, Math.floor(pz));
      if (dice > 0.62) return m;
      changed = true;
      if (!LEAFY.has(m)) return M.char;
      if (seen && dice < 0.05) fx.ember(px, py, pz, scale);
      return 0;
    });
    if (changed) mender.mend(s, 'floor');
  }

  /** Some seconds in the fire for a vehicle; it burns on when it is out of it. */
  singe(v: Vehicle, much: number, by: Vehicle): void {
    if (v.safe > 0) return;
    v.ablaze = AFTER;
    v.lit = by;
    this.game.harm(v, HARM.in * much, by);
  }

  /** So many seconds on. */
  step(dt: number): void {
    const { game } = this;
    const { time, fx, ruins } = game;
    for (const [s, f] of this.all) {
      if (s.gone) {
        this.all.delete(s);
        continue;
      }
      if (!f.until) continue;
      if (time > f.until) {
        this.all.delete(s);
        // boards that burnt through do not hold together any more
        if (s.model.kind.hold === 'loose') ruins.crumble(s);
        continue;
      }
      const [a, b, c] = [game.roll() - 0.5, game.roll() - 0.5, game.roll() - 0.3];
      if (time > f.next) {
        f.next = time + BITES;
        const r = s.reach;
        this.blacken(s, s.x + a * r, s.y + b * r, s.z + c * r, r * 0.42);
      }
      if (!fx.seen(s.x, s.y)) continue;
      for (let i = 0; i < 3; i++) {
        const at = ruins.within(s);
        if (at) fx.burn(...at, 0, 0, s.model.scale > 1 ? 1.5 : 1);
      }
    }
    for (const v of game.vehicles) if (v.ablaze > 0 && v.alive) this.along(v, dt);
  }

  /** A vehicle that burns: its paint goes black, patch by patch, and flames fly behind it. */
  private along(v: Vehicle, dt: number): void {
    const { game } = this;
    v.ablaze -= dt;
    game.harm(v, HARM.after * dt, v.lit);
    if (!v.alive) return;
    const { fx, mender } = game;
    const seen = fx.seen(v.x, v.y);
    const { long, wide, high } = v.spec.hull;
    if (seen)
      for (let i = 0; i < 2; i++) {
        const [a, b] = [(fx.cubes.roll() * 2 - 1) * long, (fx.cubes.roll() * 2 - 1) * wide];
        const [c, d] = [Math.cos(v.a), Math.sin(v.a)];
        const up = v.z + high * (0.5 + fx.cubes.roll() * 0.7);
        fx.burn(v.x + a * c - b * d, v.y + a * d + b * c, up, v.vx * 0.85, v.vy * 0.85, 1.1);
      }
    if (this.n++ % 7) return;
    const { parts } = v.settle();
    const part = parts[Math.floor(game.roll() * parts.length)]!;
    if (part.gone || v.spec.safe.includes(part.part.name)) return;
    const { vol } = part;
    // one of its blocks, whichever: there it goes black
    for (let i = 0; i < 9; i++) {
      const at = Math.floor(game.roll() * vol.cells.length);
      if (!vol.cells[at]) continue;
      const [x, y, z] = part.place(at);
      const salt = this.n;
      part.alter(x, y, z, 6.5, (px, py, pz, m) =>
        ragged(Math.floor(px), Math.floor(py) + salt, Math.floor(pz)) < 0.7 ? M.char : m,
      );
      mender.mend(part, 'most');
      return;
    }
  }
}
