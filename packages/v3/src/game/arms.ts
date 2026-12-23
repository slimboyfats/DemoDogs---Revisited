import { grown, within, type Area } from '../engine/area';
import { M } from '../engine/materials';
import { chain, rotation, translation, apply, type Mat4, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { BLADE } from '../models/arms';
import { MAGNET, MOUTHS, RACK, TOP } from '../models/gadgets';
import type { Arm } from '../models/pickups';
import { thing } from '../work/shelf';
import { turn } from '../world/course';
import { makeModel } from '../world/solid';
import { Blades } from './blades';
import { Fires } from './fires';
import type { Game } from './game';
import { Gloves, stands } from './gloves';
import { Raids } from './raids';
import { Twisters } from './twisters';
import type { Prey, Vehicle } from './vehicle';

/** What they are called. */
export const CALLED: Readonly<Record<Arm, string>> = {
  flame: 'FLAMETHROWER',
  saw: 'SAW BLADES',
  strike: 'AIR STRIKE',
  magnet: 'BIG MAGNET',
  twister: 'WHIRLWIND',
  salvo: 'SIX ROCKETS',
  glove: 'BIG GLOVE',
};
/** What one crate is good for: seconds of fire or of the big magnet, so many blades, rockets or
 * punches, one flight of the plane. */
export const HOLDS: Readonly<Record<Arm, number>> = {
  flame: 3.2,
  saw: 3,
  strike: 1,
  magnet: 7,
  twister: 1,
  salvo: 6,
  glove: 3,
};
/** Seconds between two blades, two rockets out of the rack, and two punches. */
export const RELOAD = 0.5;
export const NEXT = { salvo: 0.085, glove: 0.75 } as const;
/** How far beside the middle each of the rockets out of the rack goes off, in radians. */
const FAN = [0, 0.09, -0.09, 0.24, -0.24, 0.02] as const;
/** How far fire is thrown, how wide it is where it comes out (half of it), and how much wider for
 * each block of its way. */
const FLAME = { reach: 145, wide: 9, spreads: 0.25, turns: 0.5 } as const;
/** How far to the side of a flame's middle it is felt, a part of its width each. */
const TONGUES = [-0.8, 0, 0.8] as const;

/** What is drawn in by a big magnet, to be looked at: so many streaks, from so far, from so high. */
const STREAKS = { n: 40, far: 190, up: 120 } as const;

/**
 * The weapons out of the black crates. Whoever has one has it bolted over the nose for all to see,
 * and the button for rockets works it until it is spent.
 */
export class Arms {
  readonly fires: Fires;
  private readonly blades: Blades;
  private readonly raids: Raids;
  private readonly twisters: Twisters;
  private readonly gloves: Gloves;
  private readonly tip: Handle;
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
    this.looks = {
      flame: look('flame'),
      saw: saw.h,
      strike: look('strike'),
      magnet: look('magnet'),
      twister: look('twister'),
      salvo: look('salvo'),
      glove: look('glove'),
    };
    this.tip = r.upload(thing('arms-salvo-tip').mesh, PASS.picture);
    this.twisters = new Twisters(game);
    this.gloves = new Gloves(game, this.looks.glove, (v, shown) => {
      const o = shown ? game.shown(v) : v;
      return this.at(o, 0, 0, o.load?.over ?? 0);
    });
    this.fires = new Fires(game);
    this.blades = new Blades(game, saw);
    this.raids = new Raids(r, game);
  }

  clear(): void {
    this.n = 0;
    this.held.clear();
    for (const l of [this.fires, this.blades, this.raids, this.twisters, this.gloves]) l.clear();
  }

  give(v: Vehicle, kind: Arm): void {
    v.special = { kind, left: HOLDS[kind], on: false };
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
    for (const v of this.game.vehicles) {
      if (!v.alive || !v.special) continue;
      if (v.special.on) this.runs(v, dt);
      else if (this.held.has(v)) this.work(v, dt);
    }
    this.held.clear();
    this.fires.step(dt);
    this.blades.step(dt);
    this.raids.step(dt);
    this.twisters.step(dt);
    this.gloves.step();
  }

  private work(v: Vehicle, dt: number): void {
    const s = v.special!;
    if (s.kind === 'flame') {
      s.left -= dt;
      this.spew(v);
    } else if (v.reload <= 0) {
      if (s.kind === 'magnet' || s.kind === 'salvo') {
        // these go on by themselves until there is nothing left of them
        s.on = true;
        if (s.kind === 'magnet') this.game.noise('magnet', v.x, v.y, v === this.game.me ? 1 : 0.7);
        return;
      }
      v.reload = s.kind === 'glove' ? NEXT.glove : RELOAD;
      s.left--;
      if (s.kind === 'saw') this.saw(v);
      else if (s.kind === 'strike') this.call(v);
      else if (s.kind === 'glove') this.gloves.throws(v, this.way(v));
      else this.lets(v);
    }
    this.spends(v);
  }

  /** What goes on once it was set off, whatever its driver does. */
  private runs(v: Vehicle, dt: number): void {
    const s = v.special!;
    if (s.kind === 'magnet') s.left -= dt;
    else if (v.reload <= 0) {
      v.reload = NEXT.salvo;
      s.left--;
      this.looses(v, s.left);
    }
    this.spends(v);
  }

  /** Whether there is anything left of it: if not, the button is for rockets again. */
  private spends(v: Vehicle): void {
    if (v.special!.left > 0) return;
    v.special = null;
    v.spent = true;
  }

  /** The way it goes that is thrown ahead: where the gun points, but not far to the side. */
  private way(v: Vehicle): number {
    return v.a + Math.max(-FLAME.turns, Math.min(FLAME.turns, v.aim));
  }

  /** One of the rockets out of the rack: each goes for somebody else, if there are so many. */
  private looses(v: Vehicle, k: number): void {
    const { game } = this;
    const all: { o: Prey; far: number; off: number }[] = [];
    for (const o of game.vehicles) {
      if (!game.foes(v, o) || !o.alive || o.safe > 0) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
      if (far < 900 && off < 1.1) all.push({ o, far, off });
    }
    all.sort((a, b) => a.off + a.far / 700 - b.off - b.far / 700);
    const { o = v.prey, far = 320 } = all[k % Math.max(1, all.length)] ?? {};
    game.shoot(v, o, far, true, this.way(v) + FAN[k % FAN.length]!);
  }

  private lets(v: Vehicle): void {
    const { game } = this;
    this.twisters.lets(v, this.way(v));
    this.warns(v, 'WHIRLWIND');
    game.noise('saw', v.x, v.y, v === game.me ? 0.8 : 0.5);
  }

  /** Everybody near is told of something great that somebody lets go. */
  private warns(v: Vehicle, what: string): void {
    const { game } = this;
    if (v === game.me) game.news.push({ text: `${what}!`, big: true, tone: 'good' });
    else if (Math.hypot(v.x - game.me.x, v.y - game.me.y) < 900)
      game.news.push({ text: `${what} BY ${game.called(v)}`, tone: 'bad' });
  }

  /** A place on the weapon over a vehicle's nose: ahead of its foot, to its left, up. */
  private at(v: Vehicle, x: number, y: number, z: number): Vec3 {
    const { core, nose } = v.spec;
    return apply(v.settle().part(core.part).m, [nose[0] + x, nose[1] + y, nose[2] + z]);
  }

  private saw(v: Vehicle): void {
    const { game } = this;
    const [x, y, z] = this.at(v, 10, 0, 3);
    const a = this.way(v);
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
    this.warns(v, 'AIR STRIKE');
  }

  /** Fire out of both mouths; all that is in it gets hotter. */
  private spew(v: Vehicle): void {
    const { game, n } = this;
    const a = this.way(v);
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
    this.twisters.draw(r, grown(area, 200));
    this.gloves.draw(r);
  }

  /** What one has over its nose. */
  private bolted(r: Renderer, v: Vehicle, s: NonNullable<Vehicle['special']>): void {
    const { time } = this.game;
    const { kind, left } = s;
    const { core, nose } = v.spec;
    const [nx, ny, nz] = nose;
    // what is stacked up over the nose lifts it
    const on: Mat4 = chain(
      this.game.shown(v).settle().part(core.part).m,
      translation(nx, ny, nz + (v.load?.over ?? 0)),
    );
    const h = this.looks[kind];
    if (kind === 'magnet') this.pulls(r, v, on, s.on);
    else if (kind === 'twister')
      r.draw(h, chain(on, rotation(2, time * 7), translation(-TOP.wide / 2, -TOP.wide / 2, 0)));
    else if (kind === 'salvo') {
      r.draw(h, chain(on, translation(-RACK.long / 2, -RACK.wide / 2, 0)));
      for (const [y, z] of MOUTHS.slice(0, left))
        r.draw(this.tip, chain(on, translation(2, y - 3.5, z)));
    } else if (kind === 'glove') {
      if (this.gloves.out(v)) return;
      const [x, y, z] = apply(on, [0, 0, -2]);
      r.draw(h, stands(x, y, z, this.game.shown(v).a));
    } else if (kind === 'flame') r.draw(h, chain(on, translation(-12, -10, 0)));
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

  /** The great magnet: it stands over the nose, and when it is on it spins, and all about it is drawn
   * in, streak after streak. */
  private pulls(r: Renderer, v: Vehicle, on: Mat4, works: boolean): void {
    const { time } = this.game;
    const spin = works ? time * 9 : Math.sin(time * 1.4) * 0.25;
    const swell = works ? 1.18 + Math.sin(time * 26) * 0.06 : 1;
    const m = chain(
      on,
      rotation(2, spin),
      translation((-MAGNET.thick / 2) * swell, (-MAGNET.wide / 2) * swell, 0),
    );
    for (let i = 0; i < 12; i++) m[i]! *= swell;
    r.draw(this.looks.magnet, m);
    if (!works) return;
    const [x, y, z] = apply(on, [0, 0, 26]);
    for (let i = 0; i < STREAKS.n; i++) {
      // each comes in from its own side, faster and faster, and begins again
      const a = i * 2.399 + (i % 7) * 0.3;
      const t = (time * 1.35 + i * 0.381) % 1;
      const far = STREAKS.far * (1 - t * t);
      const up = (((i * 7) % 11) / 11 - 0.25) * STREAKS.up * (1 - t);
      const size = 2.2 + 3.4 * t;
      for (let k = 0; k < 4; k++) {
        const on = far + k * (3 + 14 * t);
        r.cubes.add(
          x + Math.cos(a) * on,
          y + Math.sin(a) * on,
          Math.max(3, z + up),
          size * (1 - k * 0.2),
          a,
          0,
          i % 3 ? M.white : i % 2 ? M.sky : M.coral,
          0,
          3,
        );
      }
    }
  }
}
