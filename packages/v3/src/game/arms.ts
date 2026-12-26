import { grown, within, type Area } from '../engine/area';
import { M } from '../engine/materials';
import { chain, rotation, translation, apply, type Mat4, type Vec3 } from '../engine/math';
import type { Mesh } from '../engine/mesher';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { BLADE } from '../models/arms';
import { DRUM, LASER, MISSILE, RAILS } from '../models/arsenal';
import { MOUTHS, RACK, TOP } from '../models/gadgets';
import { shot, SIDES } from '../models/liveries';
import type { Arm } from '../models/pickups';
import { thing } from '../work/shelf';
import { turn } from '../world/course';
import { makeModel } from '../world/solid';
import { Balls, hangs } from './balls';
import { Blades } from './blades';
import { Fires } from './fires';
import type { Game } from './game';
import { Gloves, stands } from './gloves';
import { Hooks, lies } from './hooks';
import { Lasers } from './lasers';
import { Missiles, SMALL } from './missiles';
import { Raids } from './raids';
import type { Looks } from './sides';
import { Twisters } from './twisters';
import type { Prey, Vehicle } from './vehicle';
import { Waves } from './waves';
import type { Coming } from './wonder';

/** What they are called. */
export const CALLED: Readonly<Record<Arm, string>> = {
  flame: 'FLAMETHROWER',
  saw: 'SAW BLADES',
  strike: 'AIR STRIKE',
  twister: 'WHIRLWIND',
  salvo: 'SIX ROCKETS',
  glove: 'BIG GLOVE',
  missile: 'MISSILES',
  hook: 'MAGNET HOOK',
  wave: 'SHOCKWAVE',
  laser: 'LASER',
  ball: 'WRECKING BALL',
};
/** What one crate is good for: seconds of what is in `LASTS`, and of anything else so many. */
export const HOLDS: Readonly<Record<Arm, number>> = {
  flame: 3.2,
  saw: 3,
  strike: 1,
  twister: 1,
  salvo: 6,
  glove: 3,
  missile: 3,
  hook: 2,
  wave: 2,
  laser: 3.3,
  ball: 6.5,
};
/** What goes on for so many seconds; and what goes on by itself once it was set off, until there is
 * nothing left of it. */
export const LASTS: ReadonlySet<Arm> = new Set(['flame', 'laser', 'ball']);
const RUNS: ReadonlySet<Arm> = new Set(['salvo', 'laser', 'ball']);
/** Seconds between one and the next of them. */
export const NEXT: Readonly<Record<Arm, number>> = {
  flame: 0.5,
  saw: 0.5,
  strike: 0.5,
  twister: 0.5,
  salvo: 0.085,
  glove: 0.75,
  missile: 0.6,
  hook: 0.9,
  wave: 0.7,
  laser: 0.5,
  ball: 0.5,
};
/** How far off each of them finds somebody it is let go at; nobody where it is not for one alone. */
export const FINDS: Readonly<Partial<Record<Arm, number>>> = {
  missile: 2100,
  hook: 600,
  laser: 900,
  salvo: 900,
  twister: 800,
  glove: 330,
  strike: 700,
};
/** And somebody the ball is let fly at at the end of its time: before that it swings at whoever is near. */
export const FLUNG = 640;
/** How far off one finds somebody with what it has now. */
export const finds = ({ kind, on }: NonNullable<Vehicle['special']>): number | undefined =>
  kind === 'ball' && on ? FLUNG : FINDS[kind];
/** In an arena nobody is without anything for more than so many seconds: then there is a missile on
 * their rail. Later each for themselves, as all the others let theirs go at oneself. */
const LOADS = { teams: 10, solo: 15 } as const;
/** Whoever drives on their own waits no longer than that: they are one against all the others. */
const ALONE = 11;
/** Whoever is behind by so much, 0 to 1, has one more of what is counted out of a crate; and waits so
 * much less for a missile, a part of it if they are all of that behind. */
const LEANS = { from: 0.3, more: new Set<Arm>(['missile', 'hook', 'wave', 'glove']), waits: 0.45 };
/** How long the ball has to have swung before the button lets it fly. */
const SWUNG = 0.7;
/** How far beside the middle each of the rockets out of the rack goes off, in radians. */
const FAN = [-0.55, 0.55, -0.33, 0.33, -0.11, 0.11] as const;
/** The same in a race, where there is hardly any room to the side. */
const NARROW = [0, 0.09, -0.09, 0.24, -0.24, 0.02] as const;
/** How far fire is thrown, how wide it is where it comes out (half of it), and how much wider for
 * each block of its way. */
const FLAME = { reach: 145, wide: 9, spreads: 0.25, turns: 0.5 } as const;
/** How far to the side of a flame's middle it is felt, a part of its width each. */
const TONGUES = [-0.8, 0, 0.8] as const;

/** How high over the nose the magnet on a chain lies; how far behind its lens the laser turns on its
 * foot, and so how far ahead of that the lens is. */
const CLAMPS = 12;
const FOOT = 14;
const LENS = LASER.long - FOOT;
/** How big the ball hangs over the nose before it is let go: it would hide all there is behind it. */
const TUCKED = 0.72;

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
  readonly missiles: Missiles;
  private readonly waves: Waves;
  private readonly hooks: Hooks;
  private readonly lasers: Lasers;
  private readonly balls: Balls;
  private readonly tip: Handle;
  private readonly rail: Handle;
  private readonly looks: Readonly<Record<Arm, Looks>>;
  /** Those that hold the button down in this step. */
  private readonly held = new Set<Vehicle>();
  /** For how many seconds each of them has had nothing. */
  private readonly bare: number[] = [];
  private n = 0;

  constructor(
    r: Renderer,
    private readonly game: Game,
  ) {
    const saw = makeModel(r, 'arms-saw', thing('arms-saw'), { hold: 'loose', mass: 0.1 });
    const look = (name: Arm): Looks => {
      const { mesh } = thing(`arms-${name}`);
      const made = (m: Mesh): Handle => r.upload(m, PASS.picture | PASS.sun);
      return [made(mesh), ...SIDES.map((_, k) => made(shot(mesh, k)))];
    };
    this.looks = {
      flame: look('flame'),
      saw: [saw.h, saw.h, saw.h],
      strike: look('strike'),
      twister: look('twister'),
      salvo: look('salvo'),
      glove: look('glove'),
      missile: look('missile'),
      hook: look('hook'),
      wave: look('wave'),
      laser: look('laser'),
      ball: look('ball'),
    };
    this.tip = r.upload(thing('arms-salvo-tip').mesh, PASS.picture);
    this.rail = r.upload(thing('arms-rail').mesh, PASS.picture);
    this.twisters = new Twisters(game);
    const nose = (v: Vehicle, shown: boolean, on = 0, up = 0): Vec3 => {
      const o = shown ? game.shown(v) : v;
      return this.at(o, on, 0, (o.load?.over ?? 0) + up);
    };
    this.gloves = new Gloves(game, this.looks.glove, nose);
    this.missiles = new Missiles(game, this.looks.missile);
    this.waves = new Waves(game);
    this.hooks = new Hooks(game, this.looks.hook, (v, shown) => nose(v, shown, 0, CLAMPS));
    this.lasers = new Lasers(game, (v, shown) => nose(v, shown, LENS, LASER.eye));
    this.balls = new Balls(game, this.looks.ball);
    this.fires = new Fires(game);
    this.blades = new Blades(game, saw);
    this.raids = new Raids(r, game);
  }

  clear(): void {
    this.n = 0;
    this.held.clear();
    this.bare.length = 0;
    const { fires, blades, raids, twisters, gloves, missiles, waves, hooks, lasers, balls } = this;
    for (const l of [fires, blades, raids, twisters, gloves, missiles, waves, hooks, lasers, balls])
      l.clear();
  }

  /** One has that now, in place of what it had; or `more` of the same, if it was that. */
  give(v: Vehicle, kind: Arm, more?: number): void {
    // while everybody has the same there is nothing else, whatever comes out of a crate
    const same = this.game.bout?.twists.armed;
    if (same && same !== kind) [kind, more] = [same, HOLDS[same]];
    const s = v.special;
    const had = s?.kind === kind && !s.on ? s.left : 0;
    // out of a crate there is a little more for whoever is behind
    const behind = more === undefined && (this.game.bout?.evens.behind(v) ?? 0) > LEANS.from;
    const holds = HOLDS[kind] + Number(behind && LEANS.more.has(kind));
    const left = Math.max(had, Math.min(holds, had + (more ?? holds)));
    v.special = { kind, left, on: false };
    v.reload = Math.max(v.reload, 0.25);
  }

  /** What was let go at somebody and is there first: where from, and in how many seconds. */
  comes(v: Vehicle): Coming | null {
    let first: Coming | null = null;
    const { bout } = this.game;
    for (const l of [this.missiles, this.waves, this.balls, bout?.throws, bout?.tricks]) {
      const c = l?.comes(v);
      if (c && (!first || c.in < first.in)) first = c;
    }
    return first;
  }

  /** The same for what there is no jumping over: a magnet on its chain, a laser. */
  catches(v: Vehicle): Coming | null {
    const [hook, ray] = [this.hooks.comes(v), this.lasers.comes(v)];
    return hook && (!ray || hook.in < ray.in) ? hook : ray;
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
    if (!this.game.bout) return;
    this.loads(dt);
    this.missiles.step(dt);
    this.waves.step();
    this.hooks.step(dt);
    this.lasers.step(dt);
    this.balls.step(dt);
  }

  /** Whoever has had nothing for long has a missile. */
  private loads(dt: number): void {
    const { game, bare } = this;
    const { evens, finish, rules, tricks, twists } = game.bout!;
    const { armed } = twists;
    for (const [i, v] of game.vehicles.entries()) {
      bare[i] = v.special || !v.alive || !game.race.running ? 0 : (bare[i] ?? 0) + dt;
      // whoever has a trick of its own wants nothing else
      if (!armed && (tricks.row(v) || game.lacks('arms'))) continue;
      // `waits` is for those nobody drives
      const less = v.driven ? 1 - LEANS.waits * evens.behind(v) : 1;
      const secs = (v.driven ? Math.min(ALONE, LOADS[rules]) : LOADS[rules]) * finish.loads;
      if (bare[i]! < (armed ? twists.again : secs * evens.waits(v) * less)) continue;
      if (armed) this.give(v, armed);
      else this.give(v, 'missile', 1);
      if (v === game.me) game.noise('crate', v.x, v.y, 0.7);
    }
  }

  private work(v: Vehicle, dt: number): void {
    const s = v.special!;
    const { kind } = s;
    if (kind === 'flame') {
      s.left -= dt;
      this.spew(v);
    } else if (v.reload <= 0) {
      if (RUNS.has(kind)) {
        s.on = true;
        if (kind === 'laser') this.lasers.starts(v);
        else if (kind === 'ball') this.balls.starts(v);
        return;
      }
      v.reload = NEXT[kind];
      s.left--;
      if (kind === 'saw') this.saw(v);
      else if (kind === 'strike') this.call(v);
      else if (kind === 'glove') this.gloves.throws(v, this.way(v));
      else if (kind === 'missile') this.sends(v, s.left);
      else if (kind === 'hook') this.hooks.throws(v, this.way(v));
      else if (kind === 'wave') this.waves.lets(v);
      else this.lets(v);
    }
    this.spends(v);
  }

  /** What goes on once it was set off, whatever its driver does. */
  private runs(v: Vehicle, dt: number): void {
    const s = v.special!;
    if (s.kind === 'ball' && this.balls.lets(v, this.held.has(v), SWUNG)) s.left = 0;
    else if (LASTS.has(s.kind)) s.left -= dt;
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
      if (!game.foes(v, o) || !o.alive || o.safe > 0 || game.bout?.housed(o, o.x, o.y)) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
      if (far < 900 && off < 1.1) all.push({ o, far, off });
    }
    all.sort((a, b) => a.off + a.far / 700 - b.off - b.far / 700);
    const { o = v.prey, far = 320 } = all[k % Math.max(1, all.length)] ?? {};
    if (!game.bout) {
      game.shoot(v, o, far, true, this.way(v) + NARROW[k % NARROW.length]!);
      return;
    }
    const [y, z] = MOUTHS[k % MOUTHS.length]!;
    const from = this.at(v, RACK.long / 2, y, (v.load?.over ?? 0) + z);
    this.missiles.lets(v, from, this.way(v) + FAN[k % FAN.length]!, o, SMALL);
    if (v === game.me) [game.fx.shake, game.felt] = [game.fx.shake + 1.6, Math.max(game.felt, 0.4)];
  }

  /** One of the missiles leaves the rail, `left` are still on it. */
  private sends(v: Vehicle, left: number): void {
    const { game } = this;
    const [y, z] = RAILS[left + 1]?.at(-1) ?? [0, 0];
    const from = this.at(v, MISSILE.long / 2, y, (v.load?.over ?? 0) + z + MISSILE.wide / 2);
    const a = this.way(v);
    this.missiles.lets(v, from, a, v.prey);
    v.knock(v.x, v.y, -Math.cos(a) * 26 * v.spec.mass, -Math.sin(a) * 26 * v.spec.mass);
    for (let i = 0; i < 6; i++)
      game.fx.dust(from[0] - Math.cos(a) * 26, from[1] - Math.sin(a) * 26, from[2], M.puff, 9);
    if (v === game.me) [game.fx.shake, game.felt] = [game.fx.shake + 3, Math.max(game.felt, 0.5)];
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

  /** `eye`: where the picture is taken from, if that is from behind a vehicle. */
  draw(r: Renderer, area: Area, eye: Vec3 | null = null): void {
    const near = grown(area, 60);
    for (const v of this.game.vehicles)
      if (v.special && v.alive && within(near, v.x, v.y) && !this.game.flickers(v))
        // while the button is for one's own trick that is what one wears
        if (!this.game.bout?.tricks.first(v)) this.bolted(r, v, v.special);
    this.blades.draw(r, near);
    this.raids.draw(r, area, eye);
    this.twisters.draw(r, grown(area, 200));
    for (const l of [this.gloves, this.missiles, this.waves, this.hooks, this.lasers, this.balls])
      l.draw(r);
  }

  *print(): Generator<number> {
    for (const l of [this.missiles, this.waves, this.hooks, this.lasers, this.balls])
      yield* l.print();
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
    const h = this.game.sides.look(this.looks[kind], v);
    if (kind === 'twister')
      r.draw(h, chain(on, rotation(2, time * 7), translation(-TOP.wide / 2, -TOP.wide / 2, 0)));
    else if (kind === 'salvo') {
      r.draw(h, chain(on, translation(-RACK.long / 2, -RACK.wide / 2, 0)));
      for (const [y, z] of MOUTHS.slice(0, left))
        r.draw(this.tip, chain(on, translation(2, y - 3.5, z)));
    } else if (kind === 'missile') {
      r.draw(this.rail, chain(on, translation(-11, -15, 0)));
      for (const [y, z] of RAILS[Math.min(left, RAILS.length - 1)]!)
        r.draw(h, chain(on, translation(-MISSILE.long / 2, y - MISSILE.wide / 2, z)));
    } else if (kind === 'hook') {
      if (this.hooks.out(v)) return;
      const [x, y, z] = apply(on, [-10, 0, CLAMPS]);
      r.draw(h, lies(x, y, z, this.game.shown(v).a));
    } else if (kind === 'wave')
      r.draw(h, chain(on, rotation(2, time * 0.8), translation(-DRUM.wide / 2, -DRUM.wide / 2, 0)));
    else if (kind === 'laser')
      r.draw(
        h,
        chain(on, rotation(2, this.lasers.points(v)), translation(-FOOT, -LASER.wide / 2, 0)),
      );
    else if (kind === 'ball') {
      if (s.on) return;
      const [x, y, z] = apply(on, [0, 0, 13]);
      r.draw(h, hangs(x, y, z, this.game.shown(v).a, time * 0.9, TUCKED));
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
}
