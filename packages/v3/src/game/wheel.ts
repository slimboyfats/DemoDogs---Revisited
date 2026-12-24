import { sq } from '../engine/exact';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { quake } from '../fx/cats';
import { WHEEL } from '../models/wheel';
import { turn } from '../world/course';
import { Solid } from '../world/solid';
import { RIM, type Bout } from './bout';
import type { Game } from './game';
import type { Planet } from './planet';
import type { Vehicle } from './vehicle';
import { Look, R, STANDS, THICK } from './wheel-look';
import type { Loose, Offer, Wonder } from './wonder';

/** How fast it turns in there, in radians a second. */
const IDLES = 0.26;
/** Whoever comes at it faster than `from` sends it off: `gives` as fast as they came at each other,
 * but no slower than `least` nor faster than `most`; what it had that way already counts for `keeps`
 * of it. It goes the way they went for so much of it, the rest being away from them. One it comes at
 * itself has to be `over` as fast as it is, or flat out on a boost. They go on after it, `after` as
 * fast, and it is `every` seconds until it counts that they push it again. */
const PUSH = {
  from: 90,
  gives: 1.06,
  least: 360,
  most: 640,
  keeps: 0.35,
  goes: 0.7,
  over: 1.1,
  after: 0.55,
  every: 0.4,
} as const;
/** What burst beside it sends it off that fast. */
const BLOWN = 420;
/** If the way it is pushed is no further than that beside the middle of a dome it is led right there:
 * thumbs are not that exact, and those nobody drives still less. Where there are none it is led to
 * somebody, if they are no further off than `far`. */
const LEADS = { driver: 0.34, other: 0.55, foe: 0.24, far: 1100 } as const;
/** It hops out of its stand, so high, or a little as it is pushed or bounces off something; for how
 * many seconds, and for how many of them it runs over nobody. */
const HOPS = { out: 46, again: 13, takes: 0.5, spares: 0.2 } as const;
/** As it rolls: what part of its speed is gone in a second, and in how much of one its disc has come
 * round to the way it goes; how near it gets to the boards and how much of its speed comes back off
 * them; and how slow it is, or for how many seconds it has rolled, when it falls over. */
const ROLLS = { slows: 0.055, turns: 9, off: 58, back: 0.86, least: 150, for: 13 } as const;
/** Bound for no dome it bends to whoever is before it and not of its own side, so far off at the most
 * and so far beside its way: so much of a turn a second, and less to one that somebody drives. */
const BENDS = { far: 950, aside: 0.7, by: 0.42, driven: 0.6 } as const;
/** How fast it has to be to flatten somebody, and what is left of its speed; and how fast those of
 * its own side are shoved out of its way, for so many seconds at the least. */
const FLATTENS = { from: 95, keeps: 0.97, shoves: 250, spares: 0.5 } as const;
/** Seconds between two bites out of something big that stands in its way, how big they are, how high
 * up, and what each costs it. */
const CUTS = { every: 0.09, r: 46, high: 42, keeps: 0.975, gives: 2 } as const;
/** How far about it skittles fall with the one it hits, how fast, and how many of them make it a
 * strike. */
const PINS = { r: 215, fast: 0.95, wild: 190, up: 210, strike: 6 } as const;
/** What part of what the others have at home it knocks out of there, but no more than `most`, and of
 * that if nobody drives whoever sent it and somebody does over there; what is left of its speed; how
 * near its middle has to be to that; and how many seconds it is until it can do so once more. */
const SMASHES = {
  part: 0.36,
  most: 820,
  gentle: 0.6,
  least: 40,
  keeps: 0.5,
  near: 84,
  every: 6,
} as const;
/** How many cubes are in it if it is brought home, and how far in that is, in the dome's own size. */
const HOME = { n: 380, in: 0.6 } as const;
/** It falls over like a coin: for so many seconds, in a bend that gets tighter, and slower and
 * slower; and then it is so many cubes, for whoever gets there. */
const FALLS = { takes: 1.45, bends: 1.5, slows: 1.4, n: 420, lies: 3 } as const;
/** How many seconds after that the next one comes, from how high, and how many that takes; and how
 * far about it nobody may be as it is down. */
const COMES = { after: 12, from: 820, takes: 5, near: 66 } as const;
/** What those nobody drives see in it: what part of what it would knock out of the others' planet, of
 * what is in it if it went home, and of what lies there if it did neither; and for how many seconds
 * they leave it to whoever drives. */
const SEEMS = { smash: 0.75, home: 0.5, astray: 120, waits: 10 } as const;
/** From how many seconds away one gets out of its way, how much room one leaves, and in what of a
 * quarter turn. */
const SHUNS = { from: 1.7, room: 26, by: 0.92, brave: 260 } as const;

const TIPS = {
  teams: [
    'Ram the giant wheel: it rolls over everybody',
    'Roll it into THEIR planet, or home to yours',
    'It comes at you? BOOST right into it',
  ],
  solo: ['Ram the giant wheel: it rolls over everybody', 'It comes at you? BOOST right into it'],
} as const;

const DOES = ['stands', 'rolls', 'falls', 'away', 'comes'] as const;

/**
 * The giant wheel in the middle of the fair. Whoever rams it has it roll off the way it was pushed,
 * and from then on it is theirs: over whoever is not on their side, through whatever stands there,
 * off the boards and back again, until somebody else pushes it. Rolled into the planet of the others
 * it knocks a good part out of that; rolled home, all it is made of is home. When it gets slow it
 * falls over and goes to cubes, and some time later the next one comes down on balloons.
 */
export class Wheel implements Wonder {
  /** What it is doing, and for how many seconds; as it rolls: since it was last pushed. */
  does: (typeof DOES)[number] = 'stands';
  t = 0;
  /** Where it touches the ground, and how high over that it is just now. */
  x: number;
  y: number;
  high = 0;
  vx = 0;
  vy = 0;
  /** Which way its disc points, how far it has turned about its axle, how far it leans over, and to
   * which side it falls. */
  a = Math.PI / 2;
  spin = 0;
  lean = 0;
  side = 1;
  /** Whose it is, in the order of the game's vehicles, or -1. */
  whose = -1;
  /** For whose dome it is bound, or -1; and until when it goes through the others' for nothing. */
  private to = -1;
  private struck = -99;
  /** How high it hops now. */
  private hops = 0;
  private hopped = 0;
  private tick = 0;
  private cut = 0;
  private fell = -99;
  /** Until when each of them does not push it once more, nor is run over. */
  private readonly rests: number[] = [];
  /** How far it has rolled since it was last pushed or bounced off something. */
  gone = 0;
  private readonly m: Solid['m'];
  private readonly look: Look;
  /** How each of the skittles stands there, while it does. */
  private readonly pins: Solid['m'][] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    /** What it hangs in. */
    private s: Solid,
  ) {
    [this.x, this.y] = [s.x, s.y];
    this.m = s.m.slice();
    this.look = new Look(game, this, this.m, [s.x, s.y]);
    const { whole } = bout.arena;
    game.world.near(0, 0, whole.x1, (o) => {
      if (o.model.name === 'skittle') this.pins.push(o.m.slice());
    });
  }

  // ---- how it is with it

  get tips(): readonly string[] {
    return this.bout.teams ? TIPS.teams : TIPS.solo;
  }

  get ready(): boolean {
    return this.does === 'stands';
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }

  /** Whoever pushed it last. */
  private get by(): Vehicle | null {
    return this.game.vehicles[this.whose] ?? null;
  }

  /** How far it is down on its balloons, 0 to 1. */
  get down(): number {
    return this.does === 'comes' ? Math.min(1, this.t / COMES.takes) : 1;
  }

  /** How high up the next one still is. */
  get above(): number {
    const { down } = this;
    return COMES.from * sq(1 - down) * (1 + down * 0.6);
  }

  /** How high its axle lies over the ground, whether it stands, rolls or lies there. */
  get axle(): number {
    if (this.does === 'stands' || this.does === 'comes') return STANDS + this.above * +!this.ready;
    const lean = Math.abs(this.lean);
    return this.high + R * Math.cos(lean) + THICK * Math.sin(lean);
  }

  /** Where its middle is over the ground: beside where it touches that, as far as it leans. */
  get middle(): readonly [number, number] {
    const off = -R * Math.sin(this.lean);
    return [this.x - Math.sin(this.a) * off, this.y + Math.cos(this.a) * off];
  }

  get loose(): Loose | null {
    if (this.does !== 'rolls') return null;
    const { x, y, vx, vy, speed, whose, to } = this;
    return { x, y, a: Math.atan2(vy, vx), speed, whose, to };
  }

  /** Where it falls over, and what it was made of lies about for a while. */
  get rain(): { readonly x: number; readonly y: number } | null {
    if (this.does !== 'falls' && this.game.time > this.fell + FALLS.lies) return null;
    const [x, y] = this.middle;
    return { x, y };
  }

  /** Whether somebody has to look out for it. */
  threatens(v: Vehicle): boolean {
    const { by } = this;
    return !by || this.bout.foes(by, v);
  }

  // ---- what those make of it whom nobody drives

  offers(v: Vehicle): Offer | null {
    const { bout, rain, x, y } = this;
    if (rain) return { ...rain, cubes: FALLS.n * SEEMS.home, lit: true };
    if (!this.ready || this.t < SEEMS.waits) return null;
    const to = this.leads(v, Math.atan2(y - v.y, x - v.x)).to;
    const p = bout.planets[to];
    const cubes = !p
      ? SEEMS.astray * (bout.teams ? 1 : 2)
      : to === v.team
        ? HOME.n * SEEMS.home
        : Math.min(SMASHES.most, p.n * SMASHES.part) * SEEMS.smash + SEEMS.astray;
    return { x, y, cubes, lit: false };
  }

  /** How far along its way somebody is, and how far off to the left of that; null for one it does not
   * get to as things are. */
  private finds(v: Vehicle): readonly [on: number, off: number] | null {
    if (this.does !== 'rolls' || !this.threatens(v)) return null;
    const { vx, vy } = this;
    const speed = this.speed || 1;
    const [c, s] = [vx / speed, vy / speed];
    const [dx, dy] = [v.x - this.x, v.y - this.y];
    const [on, off] = [dx * c + dy * s, dy * c - dx * s];
    if (on < 0 || Math.abs(off) > THICK + v.spec.hull.long + SHUNS.room) return null;
    return [on, off];
  }

  comes(v: Vehicle): number | null {
    const at = this.finds(v);
    return at && Math.max(0, at[0] - R) / (this.speed || 1);
  }

  dodges(v: Vehicle, brave: boolean): { readonly a: number; readonly flat: boolean } | null {
    const at = this.finds(v);
    if (!at) return null;
    const [on, off] = at;
    if (on > R + this.speed * SHUNS.from) return null;
    if (brave && on > SHUNS.brave) return { a: Math.atan2(this.y - v.y, this.x - v.x), flat: true };
    const side = off < 0 ? -1 : 1;
    return { a: Math.atan2(this.vy, this.vx) + (side * SHUNS.by * Math.PI) / 2, flat: false };
  }

  bars([x, y, z]: Vec3, [tx, ty, tz]: Vec3): boolean {
    if (this.does === 'away') return false;
    const { a, axle, middle } = this;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const n = 12;
    for (let i = 1; i <= n; i++) {
      const [dx, dy] = [x + ((tx - x) * i) / n - middle[0], y + ((ty - y) * i) / n - middle[1]];
      const dz = z + ((tz - z) * i) / n - axle;
      if (Math.abs(dy * c - dx * s) < THICK && Math.hypot(dx * c + dy * s, dz) < R) return true;
    }
    return false;
  }

  // ---- who sets it off

  /** Somebody drives into what it hangs in. */
  rammed(v: Vehicle, speed: number): boolean {
    if (!this.ready || speed < PUSH.from) return false;
    this.pushed(v, speed);
    return true;
  }

  hit(by: Vehicle | null): void {
    if (!this.ready) return;
    const { game, x, y } = this;
    const a = by ? Math.atan2(y - by.y, x - by.x) : game.roll() * Math.PI * 2;
    this.sets(by ? this.leads(by, a) : { a, to: -1 }, BLOWN, game.who(by));
  }

  /** Which way it goes if one pushes it that way, and into whose dome that takes it, or -1. */
  private leads(v: Vehicle, a: number): { a: number; to: number } {
    const { bout, x, y, game } = this;
    let is = { a, to: -1 };
    let least: number = v.driven ? LEADS.driver : LEADS.other;
    if (bout.teams) {
      for (const [k, h] of bout.arena.homes.entries()) {
        const way = Math.atan2(h.y - y, h.x - x);
        const off = Math.abs(turn(a, way));
        if (off < least) [is, least] = [{ a: way, to: k }, off];
      }
      return is;
    }
    least = LEADS.foe;
    for (const o of game.vehicles) {
      if (!o.alive || !bout.foes(v, o)) continue;
      const far = Math.hypot(o.x - x, o.y - y);
      const t = far / 520;
      const way = Math.atan2(o.y + o.vy * t - y, o.x + o.vx * t - x);
      const off = Math.abs(turn(a, way));
      if (far < LEADS.far && off < least) [is, least] = [{ a: way, to: -1 }, off];
    }
    return is;
  }

  /** One drives into it, so fast that it gives way. */
  private pushed(v: Vehicle, speed: number): void {
    const { game, x, y } = this;
    const [dx, dy] = [x - v.x, y - v.y];
    const [far, fast] = [Math.hypot(dx, dy) || 1, v.speed || 1];
    const { goes, gives, least, most, keeps } = PUSH;
    const way = Math.atan2(
      (v.vy / fast) * goes + (dy / far) * (1 - goes),
      (v.vx / fast) * goes + (dx / far) * (1 - goes),
    );
    const to = this.leads(v, way);
    const old = Math.max(0, this.vx * Math.cos(to.a) + this.vy * Math.sin(to.a));
    this.sets(to, Math.max(least, Math.min(most, speed * gives + old * keeps)), game.who(v));
    const after = Math.min(1, (this.speed * PUSH.after) / fast);
    v.vx *= after;
    v.vy *= after;
    if (game.fx.seen(x, y)) game.fx.sparks(v.x + dx * 0.6, v.y + dy * 0.6, 26, 14, v.vx, v.vy);
    if (v === game.me) game.felt = 1;
  }

  /** Those of the skittles that are down are set up again at the end of the lane it is bound for: it
   * takes it so long to get there that nobody sees where they came from. */
  private racks(): void {
    const { game, pins, vx, vy } = this;
    const { world, fx } = game;
    let first = true;
    for (const m of pins) {
      const s = new Solid(world.model('skittle'), m.slice());
      if (s.x * vx + s.y * vy < 0) continue;
      let there = false;
      world.near(s.x, s.y, 6, (o) => {
        there ||= o.model.name === 'skittle' && !o.gone;
      });
      if (there) continue;
      world.adds(s);
      if (fx.seen(s.x, s.y))
        for (let i = 0; i < 4; i++) fx.dust(s.x, s.y, 0, world.land.top(s.x, s.y), 6);
      if (first) game.noise('pins', s.x, s.y, 0.3);
      first = false;
    }
  }

  /** Off it goes, that way and that fast, and is theirs from now on. */
  private sets({ a, to }: { a: number; to: number }, fast: number, who: number): void {
    const { game, bout, x, y } = this;
    const { fx, me } = game;
    const by = game.vehicles[who];
    const saved =
      this.to >= 0 && by?.team === this.to && this.whose >= 0 && this.by?.team !== this.to;
    [this.vx, this.vy] = [Math.cos(a) * fast, Math.sin(a) * fast];
    if (this.ready) {
      // what it hung in goes to pieces
      this.s.by = who;
      [this.s.blowX, this.s.blowY] = [this.vx * 0.5, this.vy * 0.5];
      game.ruins.crumble(this.s);
      this.racks();
      this.hop(HOPS.out);
    } else this.hop(HOPS.again);
    this.does = 'rolls';
    this.t = this.cut = this.gone = 0;
    [this.whose, this.to] = [who, to];
    if (who >= 0) this.rests[who] = game.time + PUSH.every;
    fx.jolt(x, y, 7);
    if (fx.seen(x, y)) bang(fx, x, y, 44, 1.7);
    game.world.scare(x, y, 160);
    game.world.gust(x, y, 20, game.time);
    game.noise('punch', x, y);
    game.noise('gong', x, y);
    if (!by) return;
    const ours = !bout.foes(by, me);
    if (saved)
      game.news.push({
        text: ours ? 'SAVED!' : 'SENT BACK!',
        big: true,
        tone: ours ? 'good' : 'bad',
      });
    else if (to === me.team && !ours)
      game.news.push({ text: 'WHEEL COMING!', big: true, tone: 'bad' });
    else if (by === me) game.news.push({ text: 'LET IT ROLL!', big: true, tone: 'good' });
    if (to === me.team && !ours) game.noise('alarm', me.x, me.y, 0.8);
  }

  private hop(high: number): void {
    [this.hops, this.hopped] = [high, 0];
  }

  private now(does: Wheel['does']): void {
    [this.does, this.t] = [does, 0];
  }

  // ---- so many seconds on

  step(dt: number): void {
    this.t += dt;
    this.tick++;
    const { does, t, game } = this;
    if (does === 'stands') {
      this.spin += IDLES * dt;
      this.touches();
    } else if (does === 'rolls') this.rolls(dt);
    else if (does === 'falls') this.falls(dt);
    else if (does === 'away') {
      if (t < COMES.after) return;
      this.now('comes');
      [this.x, this.y] = this.look.at;
      [this.a, this.lean, this.high, this.whose, this.to] = [Math.PI / 2, 0, 0, -1, -1];
      this.vx = this.vy = 0;
      game.noise('whistle', this.x, this.y);
    } else if (t >= COMES.takes) this.lands();
  }

  private rolls(dt: number): void {
    const { game, bout } = this;
    const keep = 1 - ROLLS.slows * dt;
    this.vx *= keep;
    this.vy *= keep;
    if (this.to < 0) this.bends(dt);
    this.goes(dt);
    this.bounces();
    this.touches();
    // that may have been the end of it, or a new beginning
    if (this.does !== 'rolls') return;
    if (this.tick % 4 === 0) this.ploughs();
    if (this.tick % 12 === 0) {
      const { x, y, vx, vy, speed } = this;
      bout.scrap.blast(x + (vx / speed) * 44, y + (vy / speed) * 44, 0, 16, this.by);
    }
    if (bout.teams && this.homes()) return;
    if (this.speed > ROLLS.least && this.t < ROLLS.for) return;
    this.now('falls');
    // over to where somebody is
    this.side = this.heavier();
    game.noise('creak', this.x, this.y);
    game.news.push({ text: 'TIMBER!', big: true });
  }

  /** It comes round to whoever of the others is the nearest before it. */
  private bends(dt: number): void {
    const { game, x, y, vx, vy } = this;
    const way = Math.atan2(vy, vx);
    let least: number = BENDS.far;
    let by = 0;
    for (const v of game.vehicles) {
      if (!v.alive || v.away || v.safe > 0 || !this.threatens(v)) continue;
      const far = Math.hypot(v.x - x, v.y - y);
      if (far > least || far < R) continue;
      const off = turn(way, Math.atan2(v.y - y, v.x - x));
      if (Math.abs(off) > BENDS.aside) continue;
      [least, by] = [far, off * (v.driven ? BENDS.driven : 1)];
    }
    if (!by) return;
    const a = Math.sign(by) * Math.min(Math.abs(by), BENDS.by * dt * Math.min(1, Math.abs(by) * 8));
    const [c, s] = [Math.cos(a), Math.sin(a)];
    [this.vx, this.vy] = [vx * c - vy * s, vx * s + vy * c];
  }

  /** It is so much further on, has turned that much, and its disc comes round to the way it goes. */
  private goes(dt: number): void {
    const { game, hops } = this;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.gone += this.speed * dt;
    // its back is as good as its front
    let off = turn(this.a, Math.atan2(this.vy, this.vx));
    if (Math.abs(off) > Math.PI / 2) off -= Math.sign(off) * Math.PI;
    this.a += off * Math.min(1, dt * ROLLS.turns);
    const was = this.spin;
    this.spin += ((this.vx * Math.cos(this.a) + this.vy * Math.sin(this.a)) / R) * dt;
    if (this.does === 'rolls') this.lean += (off * 0.3 - this.lean) * Math.min(1, dt * 7);
    if (hops) {
      this.hopped += dt / HOPS.takes;
      const k = this.hopped;
      this.high = Math.max(0, 4 * hops * k * (1 - k));
      if (k < 1) return;
      this.hops = this.high = 0;
      game.fx.jolt(this.x, this.y, 2 + hops * 0.1);
      game.noise('land', this.x, this.y, 0.4 + hops * 0.013);
      if (hops > 20) quake(game.fx, this.x, this.y, 0, 14, game.world.land.top(this.x, this.y));
    }
    // it is heard to roll: one thud for each of the gondolas as it goes by under it
    const eighth = (Math.PI * 2) / WHEEL.gondolas;
    if (Math.floor(was / eighth) === Math.floor(this.spin / eighth)) return;
    game.noise('rolls', this.x, this.y, Math.min(1, 0.45 + this.speed / 900));
    game.fx.jolt(this.x, this.y, 1.1);
  }

  /** Off the boards, and back into the arena. */
  private bounces(): void {
    const { game, x, y } = this;
    const { inside } = this.bout.arena;
    const deep = inside(x, y) - ROLLS.off;
    if (deep >= 0) return;
    const [dx, dy] = [inside(x + 1, y) - inside(x - 1, y), inside(x, y + 1) - inside(x, y - 1)];
    const l = Math.hypot(dx, dy) || 1;
    const [c, s] = [dx / l, dy / l];
    this.x -= c * deep;
    this.y -= s * deep;
    const out = this.vx * c + this.vy * s;
    if (out >= 0) return;
    this.vx = (this.vx - c * out * 2) * ROLLS.back;
    this.vy = (this.vy - s * out * 2) * ROLLS.back;
    this.to = -1;
    this.gone = 0;
    this.hop(HOPS.again);
    const [px, py] = [x - c * ROLLS.off, y - s * ROLLS.off];
    if (game.fx.seen(px, py)) bang(game.fx, px, py, 50, 1.3);
    game.fx.jolt(x, y, 5);
    game.noise('crash', x, y);
    game.noise('gong', x, y, 0.7);
    game.world.scare(px, py, 190);
    game.world.gust(px, py, 18, game.time);
  }

  // ---- it and those who drive about

  private touches(): void {
    const { vehicles } = this.game;
    for (let i = 0; i < vehicles.length; i++) this.meets(vehicles[i]!, i);
  }

  /** Where a vehicle is in it, if it is: which way out that is, and how far. */
  private touch(v: Vehicle): { nx: number; ny: number; deep: number } | null {
    const { long, wide, low, high } = v.spec.hull;
    if (Math.abs(v.x - this.x) > R * 1.5 || Math.abs(v.y - this.y) > R * 1.5) return null;
    // how long it is up there where that one is, as it is round
    const up = v.z + (low + high) / 2 - (this.axle - R);
    if (up < 0 || up > R * 2) return null;
    const half = Math.sqrt(up * (R * 2 - up));
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const [cv, sv] = [Math.cos(v.a), Math.sin(v.a)];
    const d = Math.max(0, long - wide);
    let best: { nx: number; ny: number; deep: number } | null = null;
    for (const k of [-d, 0, d]) {
      const [dx, dy] = [v.x + cv * k - this.x, v.y + sv * k - this.y];
      const [on, off] = [dx * c + dy * s, dy * c - dx * s];
      // away from what of it is nearest; or if one is in there with one's middle, by the shorter way
      let [ex, ey] = [
        on - Math.max(-half, Math.min(half, on)),
        off - Math.max(-THICK, Math.min(THICK, off)),
      ];
      let l = Math.hypot(ex, ey);
      let deep = wide - l;
      if (!l) {
        const [ends, sides] = [half - Math.abs(on), THICK - Math.abs(off)];
        [ex, ey] = ends < sides ? [on < 0 ? -1 : 1, 0] : [0, off < 0 ? -1 : 1];
        [l, deep] = [1, wide + Math.min(ends, sides)];
      }
      if (deep <= (best?.deep ?? 0)) continue;
      best = { nx: (ex * c - ey * s) / l, ny: (ex * s + ey * c) / l, deep };
    }
    return best;
  }

  /** It and a vehicle: if they touch, one of them gives way. */
  private meets(v: Vehicle, who: number): void {
    const { game } = this;
    if (!v.alive || v.away || v.safe > 0 || game.time < (this.rests[who] ?? 0)) return;
    const t = this.touch(v);
    if (!t) return;
    const into = -(v.vx * t.nx + v.vy * t.ny);
    const onto = this.vx * t.nx + this.vy * t.ny;
    const loose = this.does === 'rolls';
    const foe = loose && this.threatens(v);
    const hard =
      into > PUSH.from && (onto < 40 || into > onto * PUSH.over || this.bout.smash.hot(v));
    // one of their own whom nobody drives does not get into its way
    if (hard && (!loose || foe || v.driven)) {
      this.pushed(v, into + Math.max(0, onto));
      return;
    }
    if (loose && onto > FLATTENS.from) {
      if (this.t < HOPS.spares) return;
      if (foe) this.flattens(v);
      else this.shoves(v, who, t.nx, t.ny);
      return;
    }
    v.x += t.nx * t.deep * 0.6;
    v.y += t.ny * t.deep * 0.6;
    if (into > 0) {
      v.vx += t.nx * into;
      v.vy += t.ny * into;
    }
  }

  /** Over somebody. */
  private flattens(v: Vehicle): void {
    const { game, by } = this;
    if (game.fx.seen(v.x, v.y)) bang(game.fx, v.x, v.y, v.z + 10, 1.4);
    game.noise('punch', v.x, v.y);
    // what they were made of flies on ahead of it
    [v.vx, v.vy] = [this.vx * 0.9, this.vy * 0.9];
    game.wreck(v, by, 'FLATTENED');
    if (by === game.me) game.felt = 1;
    this.vx *= FLATTENS.keeps;
    this.vy *= FLATTENS.keeps;
  }

  /** One of its own side is only thrown out of its way. */
  private shoves(v: Vehicle, who: number, nx: number, ny: number): void {
    const { game, vx, vy } = this;
    const speed = this.speed || 1;
    const [c, s] = [vx / speed, vy / speed];
    const side = ny * c - nx * s < 0 ? -1 : 1;
    v.vx = vx * 0.6 - s * side * FLATTENS.shoves;
    v.vy = vy * 0.6 + c * side * FLATTENS.shoves;
    v.toss(70, 0, side * 1.2);
    this.rests[who] = game.time + FLATTENS.spares;
    game.noise('crash', v.x, v.y, 0.6);
    if (v === game.me) game.felt = Math.max(game.felt, 0.6);
  }

  // ---- it and what stands there

  /** Whatever is in its way goes to pieces, and that is whoever's that pushed it. */
  private ploughs(): void {
    const { game, whose, by } = this;
    const speed = this.speed || 1;
    const [c, s] = [this.vx / speed, this.vy / speed];
    const long = R * 0.55;
    const met: Solid[] = [];
    const walls: Solid[] = [];
    const inWay = (o: { x: number; y: number }, half: number): boolean => {
      const [dx, dy] = [o.x - this.x, o.y - this.y];
      return (
        Math.abs(dx * c + dy * s) < long + half && Math.abs(dy * c - dx * s) < THICK + half * 0.9
      );
    };
    game.world.near(this.x, this.y, R, (o) => {
      const { hold, bursts, snaps, tough } = o.model.kind;
      if (hold === 'none' || RIM.test(o.model.name)) return;
      const { x0, x1, y0, y1 } = o.floor;
      // a tree is only as thick as its trunk
      const half = snaps ? 8 : Math.min(x1 - x0, y1 - y0) / 2;
      if (!inWay(o, half)) return;
      if (hold === 'fixed' && !snaps && (tough || !bursts)) walls.push(o);
      else met.push(o);
    });
    for (const p of game.pieces.all)
      if (!p.gone && p.age > 0.5 && inWay({ x: p.px, y: p.py }, 8)) met.push(p);
    for (const o of met) {
      if (o.gone) continue;
      o.by = whose;
      [o.blowX, o.blowY] = [this.vx * 0.8, this.vy * 0.8];
      if (o.model.name.startsWith('skittle')) this.bowls(o);
      else if (o.model.kind.bursts) game.goUp(o, 0.03, by);
      else {
        game.noise('crash', o.x, o.y, Math.min(1, 0.3 + o.bulk / 40000));
        game.ruins.crumble(o);
      }
    }
    if (game.time < this.cut) return;
    for (const o of walls) this.cuts(o, c, s);
  }

  /** Through something big: a piece as broad as it is goes with it, and the rest comes down. */
  private cuts(o: Solid, c: number, s: number): void {
    const { game, bout, x, y, vx, vy } = this;
    o.by = this.whose;
    if (o.model.kind.tough) {
      game.ruins.batter(o, 1e3, this.by);
      return;
    }
    const z = CUTS.high;
    let first = 2;
    let side = 0;
    for (const k of [0, -1, 1]) {
      const [px, py] = [x - s * k * THICK * 0.8, y + c * k * THICK * 0.8];
      const [ax, ay] = [px - c * R * 0.5, py - s * R * 0.5];
      const met = o.way(ax, ay, z, ax + c * R * 1.4, ay + s * R * 1.4, z);
      if (met && met.t < first) [first, side] = [met.t, k];
    }
    if (first > 1) return;
    this.cut = game.time + CUTS.every;
    const on = R * (first * 1.4 - 0.5) + CUTS.r * 0.5;
    const [px, py] = [x + c * on - s * side * 12, y + s * on + c * side * 12];
    [o.blowX, o.blowY] = [vx * 0.5, vy * 0.5];
    const fly = game.fx.seen(px, py) ? game.ruins.crumbs(o, 60, vx * 0.6, vy * 0.6) : undefined;
    const told = bout.scrap.along(o, vx * 0.7, vy * 0.7, fly, CUTS.gives);
    if (!o.bite(px, py, z, CUTS.r, told)) return;
    game.mender.mend(o, 'floor');
    this.vx *= CUTS.keeps;
    this.vy *= CUTS.keeps;
    game.fx.jolt(px, py, 3);
    game.noise('crash', px, py, 0.8);
  }

  /** Into the skittles: they all go over, one knocks down the next. */
  private bowls(first: Solid): void {
    const { game, whose, vx, vy } = this;
    const all: Solid[] = [];
    game.world.near(first.x, first.y, PINS.r, (o) => {
      if (o.model.name === first.model.name) all.push(o);
    });
    for (const o of all) {
      if (o.gone) continue;
      o.by = whose;
      const p = game.loosen(o);
      const [dx, dy] = [p.px - this.x, p.py - this.y];
      const far = Math.hypot(dx, dy) || 1;
      const on = PINS.fast * (0.6 + game.roll() * 0.6);
      const out = PINS.wild * (0.6 + game.roll());
      p.vx = vx * on + (dx / far) * out;
      p.vy = vy * on + (dy / far) * out;
      p.vz = PINS.up * (0.6 + game.roll() * 0.8);
      p.wx = (game.roll() - 0.5) * 16;
      p.wy = (game.roll() - 0.5) * 16;
      p.wz = (game.roll() - 0.5) * 6;
    }
    game.noise('pins', first.x, first.y);
    game.fx.jolt(first.x, first.y, 4);
    if (all.length >= PINS.strike)
      game.news.push({ text: 'STRIKE!', big: true, tone: this.ours ? 'good' : 'bad' });
  }

  /** Whether it is of the same side as the one here. */
  private get ours(): boolean {
    return !this.threatens(this.game.me);
  }

  // ---- it and the domes

  /** It is in one of them: whether that was the end of it. */
  private homes(): boolean {
    const { bout, x, y } = this;
    const team = this.by?.team;
    for (const [k, h] of bout.arena.homes.entries()) {
      const far = Math.hypot(h.x - x, h.y - y);
      const p = bout.planets[k]!;
      if (k === team) {
        if (far > h.r * HOME.in) continue;
        this.brings(p);
        return true;
      }
      if (this.game.time > this.struck && far < p.r + SMASHES.near) this.smashes(p);
    }
    return false;
  }

  /** Through what they have brought home. */
  private smashes(p: Planet): void {
    const { game, bout, by, vx, vy, x, y } = this;
    const { me, fx } = game;
    this.struck = game.time + SMASHES.every;
    this.to = -1;
    const theirs = game.vehicles.some((v) => v.driven && v.team === p.k);
    const part = by && !by.driven && theirs ? SMASHES.gentle : 1;
    const most = Math.min(SMASHES.most, p.n * SMASHES.part) * part;
    const n = most < SMASHES.least ? 0 : bout.scrap.bowls(p, vx, vy, Math.floor(most), this.whose);
    // there is nothing yet: right through the empty dome
    if (!n) return;
    this.vx *= SMASHES.keeps;
    this.vy *= SMASHES.keeps;
    if (fx.seen(p.x, p.y)) {
      bang(fx, p.x, p.y, p.high, 2.4);
      bang(fx, p.x, p.y, p.high + 20, 1.4);
    }
    fx.jolt(x, y, 8);
    game.noise('blast', x, y);
    game.noise('spill', x, y);
    game.noise('gong', x, y);
    if (by === me) {
      game.felt = 1;
      if (Math.hypot(me.x - x, me.y - y) < 900) game.behold(0.5);
      game.noise('jackpot', me.x, me.y);
    }
    const [text, tone] =
      p.k === me.team
        ? (['YOUR PLANET IS SMASHED!', 'bad'] as const)
        : ([`PLANET SMASHED! ${n}`, 'good'] as const);
    game.news.push({ text, big: true, tone });
  }

  /** All of it is home. */
  private brings(p: Planet): void {
    const { game, whose, x, y } = this;
    this.bits(HOME.n, ([a, b, c], m) => p.takes(a, b, c, m, Math.floor(game.roll() * 256)));
    this.bout.rolled(whose, HOME.n);
    game.noise('jackpot', x, y);
    game.noise('crash', x, y);
    if (game.fx.seen(x, y)) bang(game.fx, x, y, R, 2.4);
    game.fx.jolt(x, y, 5);
    const { ours } = this;
    const text = ours ? `WHEEL HOME! +${HOME.n}` : `THEY ROLLED IT HOME: ${HOME.n}`;
    game.news.push({ text, big: true, tone: ours ? 'good' : 'bad' });
    this.now('away');
  }

  // ---- the end of it, and the next one

  /** On which side of it there are more whom it would fall on. */
  private heavier(): number {
    const { game, a, x, y } = this;
    let n = (game.roll() - 0.5) * 0.5;
    for (const v of game.vehicles) {
      const [dx, dy] = [v.x - x, v.y - y];
      if (v.alive && this.threatens(v) && Math.hypot(dx, dy) < R * 2.4)
        n += Math.sign(dy * Math.cos(a) - dx * Math.sin(a));
    }
    return n < 0 ? 1 : -1;
  }

  private falls(dt: number): void {
    const { side, t } = this;
    const k = Math.min(1, t / FALLS.takes);
    const keep = 1 - FALLS.slows * dt;
    this.vx *= keep;
    this.vy *= keep;
    // it leans into a bend that gets tighter and tighter
    const by = -side * FALLS.bends * k * dt;
    const [c, s] = [Math.cos(by), Math.sin(by)];
    [this.vx, this.vy] = [this.vx * c - this.vy * s, this.vx * s + this.vy * c];
    this.goes(dt);
    this.lean = side * (Math.PI / 2) * k * k * (0.35 + 0.65 * k);
    if (k >= 1) this.bursts();
  }

  /** There it lies, on whoever was under it, and is only cubes. */
  private bursts(): void {
    const { game, bout, by } = this;
    const { fx } = game;
    const [x, y] = this.middle;
    for (const v of game.vehicles) {
      if (!v.alive || v.away || v.safe > 0 || Math.hypot(v.x - x, v.y - y) > R || v.up > 40)
        continue;
      if (this.threatens(v)) this.flattens(v);
      else v.toss(110, 0, 0);
    }
    this.bits(FALLS.n, (at, m) => {
      const [dx, dy] = [at[0] - x, at[1] - y];
      const far = Math.hypot(dx, dy) || 1;
      const v = 40 + game.roll() * 260;
      bout.scrap.throws(at, [(dx / far) * v, (dy / far) * v, 90 + game.roll() * 230], m);
    });
    quake(fx, x, y, 0, 40, game.world.land.top(x, y));
    fx.jolt(x, y, 8);
    game.world.gust(x, y, 28, game.time);
    game.world.scare(x, y, 240);
    game.noise('fall', x, y);
    game.noise('land', x, y);
    game.noise('gong', x, y);
    if (by === game.me) game.felt = 1;
    this.fell = game.time;
    this.now('away');
  }

  /** So many of its blocks, wherever they are on it now. */
  private bits(n: number, told: (at: Vec3, m: number) => void): void {
    const { game } = this;
    const { cells, sx, sy } = game.world.model('wheel').vol;
    const at = this.look.places();
    for (let i = 0; i < n; i++) {
      let k = 0;
      for (let q = 0; q < 60; q++) {
        k = Math.floor(game.roll() * cells.length);
        if (cells[k]) break;
      }
      const p = at((k % sx) + 0.5, (Math.floor(k / sx) % sy) + 0.5, Math.floor(k / sx / sy) + 0.5);
      told([p[0], p[1], Math.max(3, p[2])], cells[k] || 1);
    }
  }

  /** The next one is down: nothing is left where it stands. */
  private lands(): void {
    const { game, bout, x, y } = this;
    const { world } = game;
    const under: Solid[] = [];
    world.near(x, y, COMES.near, (o) => {
      if (o.model.kind.hold === 'loose') under.push(o);
    });
    for (const o of game.pieces.all)
      if (!o.gone && Math.hypot(o.px - x, o.py - y) < COMES.near) under.push(o);
    for (const o of under) game.ruins.crumble(o);
    for (const v of game.vehicles) {
      const [dx, dy] = [v.x - x || 0.01, v.y - y || 0.01];
      const far = Math.hypot(dx, dy);
      if (!v.alive || v.away || far > COMES.near + v.spec.hull.long) continue;
      v.vx += (dx / far) * 300;
      v.vy += (dy / far) * 300;
      v.toss(60, 0, 0);
    }
    world.land.fill(x, y, COMES.near);
    bout.scrap.blast(x, y, 0, 34, null);
    this.s = new Solid(world.model('wheel-stand'), this.m.slice());
    world.adds(this.s);
    this.now('stands');
    this.look.lets();
    quake(game.fx, x, y, 0, 18, world.land.top(x, y));
    game.fx.jolt(x, y, 5);
    game.noise('land', x, y);
  }

  draw(r: Renderer): void {
    this.look.draw(r);
  }

  *print(): Generator<number> {
    yield DOES.indexOf(this.does);
    yield this.t + this.x + this.y;
    yield this.vx + this.vy + this.whose;
  }
}
