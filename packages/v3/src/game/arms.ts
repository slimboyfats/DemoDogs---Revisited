import { grown, within, type Area } from '../engine/area';
import { chain, rotation, translation, apply, type Mat4, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { BLADE } from '../models/arms';
import type { Arm } from '../models/pickups';
import { thing } from '../work/shelf';
import { makeModel } from '../world/solid';
import { Blades } from './blades';
import { Fires } from './fires';
import type { Game } from './game';
import { GARAGE } from './garage';
import { Raids } from './raids';
import type { Vehicle } from './vehicle';

/** What they are called. */
export const CALLED: Readonly<Record<Arm, string>> = {
  flame: 'FLAMETHROWER',
  saw: 'SAW BLADES',
  strike: 'AIR STRIKE',
};
/** What one crate is good for: seconds of fire, so many blades, one flight of the plane. */
export const HOLDS: Readonly<Record<Arm, number>> = { flame: 3.2, saw: 3, strike: 1 };
/** Seconds between two blades. */
export const RELOAD = 0.5;
/** How far fire is thrown, how wide it is where it comes out (half of it), and how much wider for
 * each block of its way. */
const FLAME = { reach: 145, wide: 9, spreads: 0.25, turns: 0.5 } as const;
/** How far to the side of a flame's middle it is felt, a part of its width each. */
const TONGUES = [-0.8, 0, 0.8] as const;

/**
 * The weapons out of the black crates. Whoever has one has it bolted over the nose for all to see,
 * and the button for rockets works it until it is spent.
 */
export class Arms {
  readonly fires: Fires;
  private readonly blades: Blades;
  private readonly raids: Raids;
  private readonly looks: Readonly<Record<Arm, Handle>>;
  /** Those that hold the button down in this step. */
  private readonly held = new Set<Vehicle>();
  private n = 0;

  constructor(
    r: Renderer,
    private readonly game: Game,
  ) {
    const saw = makeModel(r, 'arms-saw', thing('arms-saw'), { hold: 'loose', mass: 0.1 });
    const look = (name: Arm): Handle =>
      r.upload(thing(`arms-${name}`).mesh, PASS.picture | PASS.sun);
    this.looks = { flame: look('flame'), saw: saw.h, strike: look('strike') };
    this.fires = new Fires(game);
    this.blades = new Blades(game, saw);
    this.raids = new Raids(r, game);
  }

  clear(): void {
    this.n = 0;
    this.held.clear();
    for (const l of [this.fires, this.blades, this.raids]) l.clear();
  }

  give(v: Vehicle, kind: Arm): void {
    v.special = { kind, left: HOLDS[kind] };
    v.reload = Math.max(v.reload, 0.25);
  }

  /** The button is down. */
  hold(v: Vehicle): void {
    this.held.add(v);
  }

  /** So many seconds on. */
  step(dt: number): void {
    this.n++;
    // in the order they stood on the grid, not in the one they pressed in
    for (const v of this.game.vehicles) if (this.held.has(v) && v.alive) this.work(v, dt);
    this.held.clear();
    this.fires.step(dt);
    this.blades.step(dt);
    this.raids.step(dt);
  }

  private work(v: Vehicle, dt: number): void {
    const s = v.special;
    if (!s) return;
    if (s.kind === 'flame') {
      s.left -= dt;
      this.spew(v);
    } else if (v.reload <= 0) {
      v.reload = RELOAD;
      s.left--;
      if (s.kind === 'saw') this.saw(v);
      else this.call(v);
    }
    if (s.left > 0) return;
    v.special = null;
    v.spent = true;
  }

  /** A place on the weapon over a vehicle's nose: ahead of its foot, to its left, up. */
  private at(v: Vehicle, x: number, y: number, z: number): Vec3 {
    const { core, nose } = v.spec;
    return apply(v.settle().part(core.part).m, [nose[0] + x, nose[1] + y, nose[2] + z]);
  }

  private saw(v: Vehicle): void {
    const { game } = this;
    const [x, y, z] = this.at(v, 10, 0, 3);
    const a = v.a + Math.max(-FLAME.turns, Math.min(FLAME.turns, v.aim));
    this.blades.throw(v, x, y, z, a);
    game.noise('saw', x, y, v === game.me ? 1 : 0.6);
    v.knock(v.x, v.y, -Math.cos(a) * 18, -Math.sin(a) * 18);
    if (v === game.me) game.fx.shake += 1.4;
  }

  private call(v: Vehicle): void {
    const { game } = this;
    const from = this.at(v, 0, 0, 14);
    this.raids.call(v, from);
    game.noise('flare', from[0], from[1], v === game.me ? 1 : 0.7);
    if (v === game.me) game.news.push({ text: 'AIR STRIKE!', big: true, tone: 'good' });
    else if (Math.hypot(v.x - game.me.x, v.y - game.me.y) < 900)
      game.news.push({ text: `AIR STRIKE BY ${GARAGE[v.name].dog}`, tone: 'bad' });
  }

  /** Fire out of both mouths; all that is in it gets hotter. */
  private spew(v: Vehicle): void {
    const { game, n } = this;
    const a = v.a + Math.max(-FLAME.turns, Math.min(FLAME.turns, v.aim));
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [x, y, z] = this.at(v, 16, 0, 5);
    if (game.fx.seen(x, y))
      for (const side of [-1, 1]) {
        const [px, py, pz] = this.at(v, 15, side * 5, 5);
        game.fx.flame(px, py, pz, c * 380 + v.vx * 0.9, s * 380 + v.vy * 0.9);
      }
    if (n % 6 === 0) game.noise('flame', x, y, v === game.me ? 1 : 0.7);
    if (n % 3 === 0) this.scorch(v, x, y, z, a);
  }

  /** Everything in the way of the fire, twenty times a second. */
  private scorch(v: Vehicle, x: number, y: number, z: number, a: number): void {
    const { game, fires } = this;
    const { world } = game;
    const { reach: r } = FLAME;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    /** How deep in the fire a place is, 0 to 1. */
    const deep = (px: number, py: number, room: number): number => {
      const [dx, dy] = [px - x, py - y];
      const along = dx * c + dy * s;
      if (along < -room || along > r + room) return 0;
      const off = Math.abs(dy * c - dx * s) - room;
      return off > FLAME.wide + Math.max(0, along) * FLAME.spreads
        ? 0
        : 1 - 0.45 * Math.max(0, along / r);
    };
    for (const o of game.vehicles) {
      if (!game.foes(v, o) || !o.alive || o.safe > 0 || o.z > v.z + 40) continue;
      const k = deep(o.x, o.y, o.spec.hull.wide);
      if (k > 0) fires.singe(o, k * 0.05, v);
    }
    for (const p of game.pieces.all)
      if (!p.gone && p.model.kind.bursts && deep(p.x, p.y, 8) > 0) p.fuse = Math.min(p.fuse, 0.15);
    for (const m of game.mines.all)
      if (deep(m.x, m.y, 4) > 0) m.fuse = Math.min(m.fuse, game.time + 0.1);
    for (const t of TONGUES) {
      const off = t * (FLAME.spreads + FLAME.wide / r) + (game.roll() - 0.5) * 0.12;
      const [ex, ey] = [x + Math.cos(a + off) * r, y + Math.sin(a + off) * r];
      const ez = z + (game.roll() - 0.3) * 40;
      world.near((x + ex) / 2, (y + ey) / 2, r / 2, (o) => {
        if (o.model.kind.hold === 'none') return;
        const h = o.way(x, y, z, ex, ey, ez);
        if (!h) return;
        const k = h.t;
        fires.heat(o, x + (ex - x) * k, y + (ey - y) * k, z + (ez - z) * k, 0.05, v);
      });
    }
    world.scare(x + c * r * 0.6, y + s * r * 0.6, 70);
    // the ground is black where it went over it
    const from = 30 + game.chance() * (r - 50);
    const side = (game.chance() - 0.5) * 2 * from * FLAME.spreads;
    const [gx, gy] = [x + c * from - s * side, y + s * from + c * side];
    const long = 10 + game.chance() * 16;
    if (Math.abs(world.height(gx, gy)) < 3)
      game.tracks.scorch(gx, gy, gx + c * long, gy + s * long, 5 + game.chance() * 6);
  }

  draw(r: Renderer, area: Area): void {
    const near = grown(area, 60);
    for (const v of this.game.vehicles)
      if (v.special && v.alive && within(near, v.x, v.y)) this.bolted(r, v, v.special);
    this.blades.draw(r, near);
    this.raids.draw(r, area);
  }

  /** What one has over its nose. */
  private bolted(r: Renderer, v: Vehicle, { kind, left }: { kind: Arm; left: number }): void {
    const { time } = this.game;
    const { core, nose } = v.spec;
    const on: Mat4 = chain(v.settle().part(core.part).m, translation(...nose));
    const h = this.looks[kind];
    if (kind === 'flame') r.draw(h, chain(on, translation(-12, -10, 0)));
    else if (kind === 'strike')
      r.draw(h, chain(on, rotation(2, time * 1.7), translation(-7, -11, 0)));
    else
      for (let i = 0; i < left; i++)
        r.draw(
          h,
          chain(
            on,
            translation(0, 0, 1 + i * 4),
            rotation(2, time * (i % 2 ? -9 : 9) + i),
            translation(-BLADE, -BLADE, 0),
          ),
        );
  }
}
