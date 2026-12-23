import { chain, rotation, translation, type Vec3 } from '../engine/math';
import { M } from '../engine/materials';
import { bang } from '../fx/arena';
import type { Handle, Renderer } from '../engine/renderer';
import { GLOVE } from '../models/gadgets';
import type { Solid } from '../world/solid';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** How a punch goes: seconds out, there, and back; how far out, and how big the glove is. From high
 * up it comes down to this over the ground: low ones are hit, too. */
const PUNCH = { out: 0.15, stays: 0.1, back: 0.36, reach: 230, r: 29, low: 26 } as const;
/** What it does to whoever it finds: how fast they fly on and up, what part of what they carry comes
 * off and what part of that is for whoever threw it, and what their frame has of it. */
const HITS = {
  on: 620,
  up: 150,
  sheds: 0.8,
  least: 24,
  spoils: 0.75,
  harm: 0.3,
  bite: 21,
} as const;

interface Punch {
  readonly by: Vehicle;
  readonly at: number;
  readonly a: number;
  readonly hit: Set<Vehicle | Solid>;
}

/** Boxing gloves on springs: out one goes, and whoever is in the way of it is somewhere else. */
export class Gloves {
  private readonly all: Punch[] = [];

  constructor(
    private readonly game: Game,
    private readonly look: Handle,
    /** Where it is bolted on: a place over a vehicle's nose, as it is now or as it is shown. */
    private readonly nose: (v: Vehicle, shown: boolean) => Vec3,
  ) {}

  clear(): void {
    this.all.length = 0;
  }

  throws(by: Vehicle, a: number): void {
    const { game } = this;
    this.all.push({ by, at: game.time, a, hit: new Set() });
    game.noise('spring', by.x, by.y, by === game.me ? 1 : 0.7);
  }

  /** Whether one of a vehicle's is out just now. */
  out(v: Vehicle): boolean {
    return this.all.some((p) => p.by === v);
  }

  /** How far out it is, 0 to 1. */
  private far({ at }: Punch): number {
    const t = this.game.time - at;
    if (t < PUNCH.out) return t / PUNCH.out;
    return Math.max(0, 1 - Math.max(0, t - PUNCH.out - PUNCH.stays) / PUNCH.back);
  }

  /** Where one starts from, and how far on and down it is. */
  private lies(p: Punch, shown: boolean): readonly [from: Vec3, on: number, down: number] {
    const from = this.nose(p.by, shown);
    const far = this.far(p);
    const { z } = shown ? this.game.shown(p.by) : p.by;
    return [from, far * PUNCH.reach, Math.max(0, from[2] - z - PUNCH.low) * far];
  }

  step(): void {
    const { game } = this;
    for (let i = this.all.length - 1; i >= 0; i--) {
      const p = this.all[i]!;
      const t = game.time - p.at;
      if (t > PUNCH.out + PUNCH.stays + PUNCH.back || !p.by.alive) {
        this.all.splice(i, 1);
        continue;
      }
      if (t > PUNCH.out + PUNCH.stays) continue;
      const [[x, y, z], far, down] = this.lies(p, false);
      const [c, s] = [Math.cos(p.a), Math.sin(p.a)];
      this.meets(p, x + c * far, y + s * far, z - down + 6, c, s);
    }
  }

  private meets(p: Punch, x: number, y: number, z: number, c: number, s: number): void {
    const { game } = this;
    const { bout, fx } = game;
    for (const v of game.vehicles) {
      if (p.hit.has(v) || !game.foes(p.by, v) || !v.alive || v.safe > 0) continue;
      const { long, wide } = v.spec.hull;
      const room = PUNCH.r + (long + wide) / 2 + (v.load?.reach ?? 0) * 0.5;
      if (Math.hypot(v.x - x, v.y - y) > room || Math.abs(v.z + v.spec.mid - z) > 62) continue;
      p.hit.add(v);
      const { mass } = v.spec;
      // that fast and no faster, whichever way it went before
      const hard = Math.max(0, HITS.on / Math.sqrt(mass) - v.vx * c - v.vy * s) * mass;
      v.knock(x, y, c * hard, s * hard);
      v.toss(HITS.up / Math.sqrt(mass), (game.roll() - 0.5) * 4, (game.roll() - 0.5) * 5);
      const n = Math.floor((v.load?.n ?? 0) * HITS.sheds) + HITS.least;
      bout?.sheds(v, n, x, y, z, 330, p.by, HITS.spoils);
      this.bangs(p, v.x, v.y, z);
      if (v === game.me) {
        game.felt = 1;
        fx.shake += 9;
        game.news.push({ text: `PUNCHED BY ${game.called(p.by)}`, tone: 'bad' });
      }
      game.harm(v, HITS.harm, p.by);
    }
    game.world.near(x, y, PUNCH.r, (o) => {
      const { hold, bursts } = o.model.kind;
      if (hold === 'none' || p.hit.has(o)) return;
      p.hit.add(o);
      if (bursts) {
        game.goUp(o, 0.05, p.by);
        return;
      }
      if (hold === 'loose') {
        const q = game.loosen(o);
        q.by = game.who(p.by);
        p.hit.add(q);
        q.vx = c * 560;
        q.vy = s * 560;
        q.vz = 170;
        q.wy = 9;
        this.bangs(p, x, y, z);
        return;
      }
      o.by = game.who(p.by);
      const told = bout?.scrap.from(o, x - c * 14, y - s * 14, z, 260);
      if (!o.bite(x, y, z, HITS.bite, told)) return;
      game.mender.mend(o, 'floor');
      this.bangs(p, x, y, z);
    });
  }

  private bangs(p: Punch, x: number, y: number, z: number): void {
    const { game } = this;
    game.noise('punch', x, y, p.by === game.me ? 1 : 0.8);
    bang(game.fx, x, y, z);
    game.fx.jolt(x, y, 6);
  }

  draw(r: Renderer): void {
    for (const p of this.all) {
      const [[x, y, z], far, down] = this.lies(p, true);
      const [c, s] = [Math.cos(p.a), Math.sin(p.a)];
      // the spring: links that lie one across the other
      const n = 15;
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        const at = k * far;
        const side = i % 2 ? 5 : -5;
        r.cubes.add(
          x + c * at - s * side,
          y + s * at + c * side,
          z - down * k + 9,
          6.4,
          p.a,
          0.8,
          i % 2 ? M.steel : M.chrome,
          0,
          0,
        );
      }
      // it is drawn longer as it flies out
      const k = 1 + 0.22 * Math.max(0, 1 - (this.game.time - p.at) / PUNCH.out);
      r.draw(this.look, stands(x + c * far, y + s * far, z - down - 2, p.a, k));
    }
  }
}

/** The glove with its cuff at a place, so much longer than it is. */
export function stands(
  x: number,
  y: number,
  z: number,
  a: number,
  k = 1,
): ReturnType<typeof chain> {
  const m = chain(translation(x, y, z), rotation(2, a), translation(0, -GLOVE.wide / 2, 0));
  for (let i = 0; i < 3; i++) m[i]! *= k;
  return m;
}
