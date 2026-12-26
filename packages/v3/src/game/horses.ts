import { chain, rotation, scaling, translation, type Mat4 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang, glints } from '../fx/arena';
import { lands, strews } from '../fx/horses';
import { PONIES, PONY } from '../models/horses';
import { turn } from '../world/course';
import { Solid } from '../world/solid';
import type { Bout } from './bout';
import type { Game } from './game';
import { spares, Turns, type Rests } from './turns';
import type { Vehicle } from './vehicle';
import type { Hoard, Mark, Moving, Offer, Wonder } from './wonder';

/** Whoever drives into a carousel that fast has it fly apart, and so many cubes of it are theirs. */
const BREAKS = { from: 90, worth: 90 } as const;
/** So many horses run off from it, for so many seconds; how many cubes there are in one, and in the
 * one of gold that is among them; how fast somebody has to come to have one burst; and how high over
 * a vehicle one still is in its way: a hop is no way out, or one drove right under them half of the
 * time, but a leap is. */
const HERD = { n: 8, for: 17, worth: 45, gilt: 140, from: 100, over: 34 } as const;
/** How they leap out of it: how far, how high, and for how many seconds; and for how many of those
 * nobody gets at them: right over whoever rammed it they go, all eight of them. */
const OUT = { far: 250, up: 96, takes: 0.95, free: 0.6 } as const;
/** How they go on from there: how high a hop is, how many seconds it takes, and how long they stand
 * after it; how far they rock on their poles; and in what part of a second they have come round. */
const HOPS = { up: 30, takes: 0.5, stands: 0.07, rocks: 0.32, turns: 9 } as const;
/** How fast: with nobody near, and away from somebody who is; how much of that is gone by the time
 * they are tired out, and how much faster the golden one is. */
const RUNS = { calm: 120, flees: 210, tires: 0.42, gilt: 1.25 } as const;
/** From how far they shy at somebody and how much that turns them round; how far from the boards and
 * from a dome they do; how much they like to go on as they went, and how much of a turn is up to the
 * dice. */
const SHIES = { sees: 360, by: 3, edge: 320, home: 150, on: 0.8, wild: 0.7 } as const;
/** With nobody near they come together again: how much that turns them round, and from how far off. */
const FLOCKS = { by: 1.1, from: 130 } as const;
/** What stands in their way they leap over, so much higher than that is, if it is no higher than so
 * much; else they try another way. */
const OVER = {
  more: 16,
  most: 120,
  tries: [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1],
} as const;
/** So many seconds after the last of them is gone the next carousel comes down, if there are as many
 * left of the round. */
const COMES = { after: 15, last: 24 } as const;
/** How long those nobody drives leave a carousel alone (game/turns.ts); what they see in one and in a
 * horse, beside what is in it, how many of a side are after those, for how many seconds one of them has
 * enough of it who ran one down, how fast they think they get there, and how many seconds before the
 * end it is too late. */
const RESTS: Rests = { first: 24, driver: 4, others: 8, own: 16 };
const SEEMS = {
  ...{ ride: 190, horse: 1.8, each: 2, sated: 7 },
  ...{ fast: 520, ahead: 0.7, last: 14 },
} as const;
/** So far about a carousel nothing else comes down. */
const KEEPS = 170;
/** From how far off one is told of it: whoever is further from there has no use for it, as the last of
 * them are tired by the time one gets there. */
const TOLD = 1700;

const TIPS = ['Ram the carousel and run down its horses for blocks'] as const;
const DOES = ['stands', 'runs', 'away', 'comes'] as const;

/** One of them: where it is, which way its nose points and how far that is down. */
export class Horse {
  z = 0;
  pitch = 0;
  readonly lean = 0;
  readonly spin = 0;
  readonly s = 0;
  vx = 0;
  vy = 0;
  /** Its hop: since when, for how many seconds, how high, from what ground to what, and which way. */
  private t = 0;
  private takes = 1;
  private up = 0;
  private from = 0;
  private to = 0;
  heads: number;

  constructor(
    readonly look: string,
    readonly worth: number,
    public x: number,
    public y: number,
    public a: number,
  ) {
    this.heads = a;
  }

  get gilt(): boolean {
    return this.worth === HERD.gilt;
  }

  /** Off it goes that way, so far, up to such a height, and comes down on ground that high. */
  hops(a: number, far: number, up: number, takes: number, to: number): void {
    [this.heads, this.t, this.up, this.takes] = [a, 0, up, takes];
    [this.from, this.to] = [this.to, to];
    [this.vx, this.vy] = [(Math.cos(a) * far) / takes, (Math.sin(a) * far) / takes];
  }

  /** So many seconds on: whether it has come down just now. */
  step(dt: number): boolean {
    const { takes, from, to, up } = this;
    const was = this.t;
    this.t += dt;
    this.a += turn(this.a, this.heads) * Math.min(1, HOPS.turns * dt);
    const k = this.t / takes;
    if (k < 1) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.z = from + (to - from) * k + 4 * up * k * (1 - k);
      this.pitch = HOPS.rocks * (2 * k - 1);
      return false;
    }
    this.z = to;
    this.pitch = HOPS.rocks * (1 - 2 * Math.min(1, (this.t - takes) / HOPS.stands));
    return was < takes;
  }

  /** Whether it stands there, about to hop on. */
  get stands(): boolean {
    return this.t >= this.takes + HOPS.stands;
  }

  /** Where its blocks are. */
  get frame(): Mat4 {
    const { x, y, z, a, pitch } = this;
    return chain(
      translation(x, y, z),
      rotation(2, a),
      rotation(1, pitch),
      scaling(PONY.big),
      translation(-PONY.x, -PONY.y, 0),
    );
  }

  *print(): Generator<number> {
    yield this.x + this.vx;
    yield this.y + this.vy;
    yield this.t;
  }
}

/** One of the carousels, and those who ran off from it. */
interface Ride {
  /** How it stands, and what stands there. */
  readonly m: Mat4;
  s: Solid;
  does: (typeof DOES)[number];
  t: number;
  readonly horses: Horse[];
}

/**
 * The carousels of the fair. Whoever rams one has it fly apart, and its eight horses leap out of it to
 * all sides and hop away on their poles, each full of blocks, one of them of gold. They shy at whoever
 * comes near and leap over what is in their way, and whoever runs one down has what is in it: who is
 * quick has three in a row. After a while they are tired, and what is left of them falls to pieces for
 * anybody; and some time later the next carousel comes down.
 */
export class Horses implements Wonder {
  readonly deed = 'catch';
  readonly tips = TIPS;
  readonly rain = null;
  readonly bound = null;
  readonly rides: readonly Ride[];
  private readonly turns: Turns;
  /** Which of them each of those nobody drives is after, in the order of the game's vehicles. */
  private readonly after: (Horse | null)[] = [];
  /** Until when each of them has enough of it, by the game's clock. */
  private readonly sated: number[] = [];
  private tick = 0;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    all: readonly Solid[],
  ) {
    this.rides = all.map((s) => ({ m: s.m.slice(), s, does: 'stands', t: 0, horses: [] }));
    this.turns = new Turns(game, bout, RESTS, () => true);
  }

  // ---- how it is with them

  private *horses(): Generator<Horse> {
    for (const { horses } of this.rides) yield* horses;
  }

  get movers(): readonly object[] {
    return this.rides.flatMap((r) => r.horses);
  }

  get going(): boolean {
    return this.rides.some((r) => r.does === 'runs');
  }

  get calls(): boolean {
    return this.going;
  }

  /** The one of gold, for as long as it runs. */
  get hoard(): Hoard | null {
    for (const h of this.horses())
      if (h.gilt) return { x: h.x, y: h.y, z: h.z + PONY.high * PONY.big + 14, r: 30, n: h.worth };
    return null;
  }

  *marks(): Generator<Mark> {
    for (const { does, s, horses } of this.rides) {
      if (does === 'stands') yield { x: s.x, y: s.y, r: 3, whose: -1, does: 'waits' };
      for (const { x, y, gilt } of horses)
        yield { x, y, r: gilt ? 2.6 : 1.5, whose: -1, does: 'gold' };
    }
  }

  *moving(): Generator<Moving> {
    yield* this.horses();
  }

  comes(): null {
    return null;
  }
  dodges(): null {
    return null;
  }
  bars(): boolean {
    return false;
  }

  keeps(x: number, y: number): boolean {
    return this.rides.some(({ s }) => Math.hypot(s.x - x, s.y - y) < KEEPS);
  }

  // ---- what those make of it whom nobody drives

  offers(v: Vehicle): Offer | null {
    const { game, bout, after } = this;
    const who = game.vehicles.indexOf(v);
    after[who] = null;
    if (bout.left < SEEMS.last) return null;
    const mates = after.filter((o, i) => o && !bout.foes(v, game.vehicles[i]!));
    let best: Horse | null = null;
    let least = Infinity;
    if (mates.length < SEEMS.each && game.time >= (this.sated[who] ?? 0))
      for (const h of this.horses()) {
        const far = Math.hypot(h.x - v.x, h.y - v.y) * (h.gilt ? 0.6 : 1);
        if (far < least && !mates.includes(h)) [best, least] = [h, far];
      }
    // whoever is behind is the keener on it
    const keen = bout.evens.raids(v);
    if (best) {
      after[who] = best;
      const { x, y, vx, vy, worth } = best;
      const t = Math.min(SEEMS.ahead, least / SEEMS.fast);
      return { x: x + vx * t, y: y + vy * t, cubes: worth * SEEMS.horse * keen, lit: false };
    }
    // there is enough going on
    if (this.going || bout.twists.on || bout.drops.prize) return null;
    for (const { does, s, t } of this.rides) {
      const { x, y } = s;
      if (does !== 'stands' || Math.hypot(x - v.x, y - v.y) > least) continue;
      if (spares(game, x, y, t)) continue;
      const cubes = SEEMS.ride * this.turns.worth(v);
      if (cubes) return { x, y, cubes, lit: false };
    }
    return null;
  }

  still(x: number, y: number): boolean {
    for (const { does, s } of this.rides)
      if (does === 'stands' && Math.hypot(s.x - x, s.y - y) < 40) return true;
    for (const h of this.horses()) if (Math.hypot(h.x - x, h.y - y) < 240) return true;
    return false;
  }

  // ---- who has one fly apart

  /** It is as good as a rock to those whom nobody drives as long as it is not its turn: else they had one
   * go off by driving by, in every other round, and there was no second golden bone. */
  private yields({ does }: Ride, by: Vehicle | null): boolean {
    return does === 'stands' && (Boolean(by?.driven) || this.bout.stage.opens);
  }

  rammed(v: Vehicle, speed: number, s: Solid): boolean {
    const ride = this.rides.find((r) => r.s === s);
    if (!ride || !this.yields(ride, v) || (speed < BREAKS.from && !v.slams)) return false;
    this.breaks(ride, v);
    return true;
  }

  hit(by: Vehicle | null, s: Solid): void {
    const ride = this.rides.find((r) => r.s === s);
    if (ride && this.yields(ride, by)) this.breaks(ride, by);
  }

  /** There was a blast: those that are near enough burst. */
  blown(x: number, y: number, z: number, r: number, by: Vehicle | null): void {
    for (const { t, horses } of this.rides) {
      if (t < OUT.free) continue;
      for (const h of [...horses]) {
        const up = Math.max(0, Math.abs(h.z + PONY.high - z) - PONY.high);
        if (Math.hypot(h.x - x, h.y - y, up) < r + 26) this.bursts(horses, h, by);
      }
    }
  }

  private breaks(ride: Ride, by: Vehicle | null): void {
    const { game, bout } = this;
    const { s, horses } = ride;
    const { x, y } = s;
    [ride.does, ride.t] = ['runs', 0];
    s.per = s.bulk / BREAKS.worth;
    s.by = game.who(by);
    if (by) {
      bout.smash.breaks(by, s, { x, y, z: 60 });
      this.turns.took(by);
    }
    game.ruins.bits(s, 0, 0, 1.5);
    bout.scrap.all(s, 0, 0);
    game.world.remove(s);
    const gilt = Math.floor(game.roll() * HERD.n);
    const from = game.roll() * Math.PI * 2;
    for (let i = 0; i < HERD.n; i++) {
      const a = from + (i / HERD.n) * Math.PI * 2;
      const [c, n] = [Math.cos(a), Math.sin(a)];
      const h =
        i === gilt
          ? new Horse('pony-gold', HERD.gilt, x + c * 40, y + n * 40, a)
          : new Horse(`pony${i % PONIES}`, HERD.worth, x + c * 40, y + n * 40, a);
      this.leads(h, a, 1, OUT);
      horses.push(h);
    }
    if (game.fx.seen(x, y)) {
      bang(game.fx, x, y, 60, 2);
      strews(game.fx, x, y, 60);
    }
    game.fx.jolt(x, y, 8);
    game.world.gust(x, y, 26, game.time);
    game.noise('crash', x, y);
    for (const [k, t] of [0, 0.35, 0.8].entries())
      game.noise('neigh', x, y, 1 - t * 0.4, 1 + k * 0.17);
    const { me, news } = game;
    if (by === me) game.felt = 1;
    if (Math.hypot(me.x - x, me.y - y) < TOLD)
      news.push({ text: 'CATCH THE HORSES!', big: true, tone: 'good' });
  }

  // ---- so many seconds on

  step(dt: number): void {
    this.tick++;
    for (const r of this.rides) {
      r.t += dt;
      if (r.does === 'runs') this.runs(r, dt);
      else if (r.does === 'away') this.sends(r);
      else if (r.does === 'comes' && r.s.stood) {
        [r.does, r.t] = ['stands', 0];
        // and it plays its tune again
        this.game.world.rides.push(r.s);
      }
    }
  }

  private runs(r: Ride, dt: number): void {
    const { game } = this;
    const { horses } = r;
    const tired = Math.min(1, r.t / HERD.for);
    for (const h of [...horses]) {
      if (h.step(dt)) this.comesDown(h);
      const v = r.t < OUT.free ? null : this.catches(h);
      if (v) this.bursts(horses, h, v);
      else if (h.stands && tired === 1) this.bursts(horses, h, null);
      else if (h.stands) this.goes(h, horses, tired);
      else if (h.gilt && this.tick % 7 === 0 && game.fx.seen(h.x, h.y))
        glints(game.fx, h.x, h.y, 26, h.z + 60);
    }
    if (!horses.length) [r.does, r.t] = ['away', 0];
  }

  private comesDown({ x, y, z }: Horse): void {
    const { fx, me } = this.game;
    if (!fx.seen(x, y)) return;
    lands(fx, x, y, z);
    if (Math.hypot(me.x - x, me.y - y) < 420) this.game.noise('boing', x, y, 0.5);
  }

  /** Whoever runs it down now. */
  private catches(h: Horse): Vehicle | null {
    for (const v of this.game.vehicles) {
      if (!v.alive || v.away || v.taken || (v.speed < HERD.from && !v.slams)) continue;
      const [dx, dy] = [h.x - v.x, h.y - v.y];
      if (Math.abs(dx) > 120 || Math.abs(dy) > 120) continue;
      const { long, wide, low, high } = v.spec.hull;
      if (h.z > v.z + high + HERD.over || h.z + PONY.high * PONY.big < v.z + low) continue;
      const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
      if (Math.abs(dx * c + dy * s) < long + 18 && Math.abs(dy * c - dx * s) < wide + 16) return v;
    }
    return null;
  }

  /** The next hop: away from whoever is near, from the boards and the domes, and else on as before and
   * back to the others. */
  private goes(h: Horse, all: readonly Horse[], tired: number): void {
    const { game, bout } = this;
    const { sees, by, edge, home, on, wild } = SHIES;
    const { x, y } = h;
    let [u, w] = [Math.cos(h.heads) * on, Math.sin(h.heads) * on];
    const shies = (px: number, py: number, k: number): void => {
      const far = Math.hypot(x - px, y - py) || 1;
      [u, w] = [u + ((x - px) / far) * k, w + ((y - py) / far) * k];
    };
    let near = 0;
    for (const v of game.vehicles) {
      const k = 1 - Math.hypot(x - v.x, y - v.y) / sees;
      if (k <= 0 || !v.alive || v.away) continue;
      near = Math.max(near, k);
      shies(v.x, v.y, k * by);
    }
    if (!near) {
      const n = all.length;
      const [mx, my] = [all.reduce((m, o) => m + o.x, 0) / n, all.reduce((m, o) => m + o.y, 0) / n];
      if (Math.hypot(mx - x, my - y) > FLOCKS.from) shies(mx, my, -FLOCKS.by);
    }
    const room = bout.arena.inside(x, y);
    if (room < edge) shies(x * 2, y * 2, (1 - room / edge) * by);
    if (bout.teams)
      for (const d of bout.arena.homes) {
        const k = 1 - (Math.hypot(x - d.x, y - d.y) - d.r) / home;
        if (k > 0) shies(d.x, d.y, k * by);
      }
    const a = Math.atan2(w, u) + (game.roll() - 0.5) * wild;
    const fast = near > 0 ? RUNS.flees : RUNS.calm;
    const far = fast * (h.gilt ? RUNS.gilt : 1) * (1 - RUNS.tires * tired) * HOPS.takes;
    this.leads(h, a, 1, { far, up: HOPS.up, takes: HOPS.takes });
  }

  /** It hops off that way, or as near to it as nothing is in the way that it cannot leap over. */
  private leads(
    h: Horse,
    a: number,
    side: number,
    { far, up, takes }: { readonly far: number; readonly up: number; readonly takes: number },
  ): void {
    const { world } = this.game;
    for (const off of OVER.tries) {
      const to = a + off * side;
      const [c, s] = [Math.cos(to), Math.sin(to)];
      let high = this.stands(h, c, s, far);
      let [reach, over, secs] = [far, up, takes];
      if (high) {
        // the higher it goes the longer it is up there, and the further it gets
        over = Math.max(up, high + OVER.more);
        const k = Math.sqrt(over / up);
        [reach, secs] = [far * k, takes * k];
        high = Math.max(high, this.stands(h, c, s, reach, true));
      }
      const [x, y] = [h.x + c * reach, h.y + s * reach];
      if (high > OVER.most || this.bout.arena.inside(x, y) < 40) continue;
      h.hops(to, reach, over, secs, world.height(x, y));
      return;
    }
    h.hops(a, 0, up, takes, world.height(h.x, h.y));
  }

  /** How high the highest thing is that stands in the way of a hop so far; `Infinity` if it would
   * come down on one. */
  private stands(h: Horse, c: number, s: number, far: number, down = false): number {
    let high = 0;
    this.game.world.near(h.x + c * far * 0.5, h.y + s * far * 0.5, far * 0.5 + 90, (o) => {
      const { hold } = o.model.kind;
      if (o.gone || hold === 'none' || hold === 'soft') return;
      const { x0, x1, y0, y1 } = o.floor;
      const wide = Math.max(x1 - x0, y1 - y0) / 2 + 16;
      const [dx, dy] = [(x0 + x1) / 2 - h.x, (y0 + y1) / 2 - h.y];
      const [on, off] = [dx * c + dy * s, Math.abs(dy * c - dx * s)];
      if (off > wide || on < -wide * 0.5 || on > far + wide) return;
      high = Math.max(high, down && on > far - wide ? Infinity : o.top - h.z);
    });
    return high;
  }

  /** It is whoever's ran it down, all that is in it, or anybody's. */
  private bursts(horses: Horse[], h: Horse, by: Vehicle | null): void {
    const { game, bout } = this;
    const { x, y, z, vx, vy } = h;
    horses.splice(horses.indexOf(h), 1);
    const s = new Solid(game.world.model(h.look), h.frame);
    s.per = s.bulk / h.worth;
    s.by = game.who(by);
    const [u, w] = by ? [by.vx * 0.5 + vx * 0.3, by.vy * 0.5 + vy * 0.3] : [vx * 0.3, vy * 0.3];
    if (by) {
      bout.smash.breaks(by, s, { x, y, z: z + 30 });
      this.sated[game.who(by)] = game.time + SEEMS.sated;
      game.did(by, 'catch');
    }
    game.ruins.bits(s, u, w, 1.2);
    bout.scrap.all(s, u, w);
    s.gone = true;
    game.fx.jolt(x, y, h.gilt ? 4 : 2);
    if (game.fx.seen(x, y)) {
      bang(game.fx, x, y, z + 34, h.gilt ? 1 : 0.6);
      if (h.gilt) strews(game.fx, x, y, z + 40, true);
    }
    game.noise('crash', x, y, 0.6);
    game.noise('neigh', x, y, 0.8, by ? 1.25 : 0.7);
    if (by === game.me) game.felt = Math.max(game.felt, 0.7);
  }

  /** The next carousel comes down where it stood. */
  private sends(r: Ride): void {
    const { game, bout } = this;
    if (r.t < COMES.after || bout.over || bout.left < COMES.last) return;
    const s = new Solid(game.world.model('carousel'), r.m);
    if (!bout.drops.brings(s)) return;
    [r.s, r.does, r.t] = [s, 'comes', 0];
  }

  draw(r: Renderer): void {
    const { world } = this.game;
    for (const h of this.horses()) {
      const { x, y, look } = h;
      if (!r.sees(x, y, 0, 90)) continue;
      const model = world.model(look);
      const near = r.knows({ x0: x - 40, x1: x + 40, y0: y - 40, y1: y + 40 }, h.z + 80);
      if (near) r.draw(model.h, h.frame);
      else world.afar(model, model.h, h.frame, x, y);
    }
  }

  *print(): Generator<number> {
    yield* this.turns.print();
    yield this.sated.reduce((n, t) => n + t, 0);
    for (const r of this.rides) {
      yield DOES.indexOf(r.does);
      yield r.t;
      for (const h of r.horses) yield* h.print();
    }
  }
}
