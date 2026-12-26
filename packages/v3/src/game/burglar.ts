import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { bursts, spills } from '../fx/saucer';
import { BEAM, SAUCER, TIN } from '../models/saucer';
import { turn } from '../world/course';
import { Solid } from '../world/solid';
import type { Bout } from './bout';
import { PRIZE } from './drops';
import type { Game } from './game';
import { clamp, FLIES, HIGH, Loot, Saucer } from './saucer';
import { Look } from './saucer-look';
import { spares, Turns, type Rests } from './turns';
import { AT } from './twists';
import type { Taker, Vehicle } from './vehicle';
import type { Hoard, Mark, Moving, Offer, Wonder } from './wonder';

/** So many seconds after the start the first one comes, and so many after one is gone the next: but
 * not from `before` to `later` seconds after something else is told, nor with fewer than `last` left of
 * a round as long as they are. One that is there with `leaves` left makes off, and none stays longer
 * than `stays`. */
const COMES = {
  ...{ first: 8, after: 18, before: 5, later: 6, last: 51 },
  ...{ leaves: 35, stays: 25 },
} as const;
/** Where rounds are easy to follow (`Game.calms`) there is one of them in a round, from so many seconds
 * after the start on and as soon as nothing else is told, and it stays for no longer than that: it was
 * there for nearly half of a round before, with a golden arrow over it all the while. As it waits for
 * its turn it may come later than the others, and makes off later. */
const CALM = { first: 22, stays: 16, last: 44, leaves: 26 } as const;
/** It comes in over a long side, from so far out, so high up, so fast. */
const FROM = { off: 1100, high: 460, fast: 560 } as const;
/** How many cubes it has in it as it comes, and with how many it makes off. */
const HOARD = { has: 300, full: 1500 } as const;
/** It draws up what lies no further from under it than `wide`, also as it goes by, and whole houses too
 * if they reach no further than `big`, but never what is about the middle: one thing after another, each
 * so many seconds after the last. It is there once it is so near to where it wants to be. */
const DRAWS = { wide: 88, big: 101, middle: 260, every: 0.13, there: 34 } as const;
/** Where it goes next: a place with so much to be had at the least, one with a lot rather, that is a
 * house above all, and near by; less so in the half it was in before, and rather where somebody drives
 * who is no further off. */
const PICKS = { least: 40, near: 420, house: 1.7, same: 0.4, people: 2.2, by: 1700 } as const;
/** How often it can be struck; how much more it is to come down on it out of the sky, or to hit it on a
 * boost; how long until one can strike it again; and for how many seconds it flies off after that. */
const STRIKES = { lives: 2, hard: 2, every: 1.2, flees: 1.5 } as const;
/** What one has of it who strikes it: they are thrown back so fast, or bounce off its top so high. */
const BACK = { fast: 150, up: 150 } as const;
/** What flies out of it: how fast to its sides, and up. */
const SPILLS = { out: 70, more: 210, up: 60, high: 170 } as const;
/** Whoever is in its light goes up in that as well: how far from the middle one is in it, how fast one
 * goes up, how much faster each second, how soon one is right under it, and how one turns there. */
const LIFTS = { r: 0.94, up: 90, more: 420, in: 7, turns: 2.4 } as const;
/** Whoever leaps at it gets there: so soon they are on the way to where it will be, if somebody drives
 * them and if not, and no slower than that; to its belly or over its top, as high as they would have
 * been by themselves, and down onto it once they are over that part of it; unless it is off meanwhile,
 * and that would take so many seconds. One who slams down is led onto it from so far beside it. */
const LURES = {
  ...{ driver: 5, other: 3, least: 230, low: 0.25, top: 12, in: 0.7, most: 300, gives: 3.4 },
  beside: 150,
} as const;
/** A leap takes one there now if it is so far off, no more than that beside one's way, one goes as fast,
 * and is in the air for so many seconds, but no more, until then. */
const LEAPS = { from: 120, to: 800, beside: 0.5, fast: 120, least: 0.24, most: 2.3 } as const;
/** It comes down: how hard it falls, and how it goes round. Then it goes up in such a blast. */
const FALLS = { up: 70, by: 270, turns: 6.5, leans: 1.7, blast: 30 } as const;
/** For how many seconds there are cubes to be had where it came down. */
const LIES = 5;
/** How long those whom nobody drives leave it alone, and what they see in it. */
const RESTS: Rests = { first: 21, driver: 3, others: 5, own: 11 };
const SEEMS = { more: 60, most: 420, fast: 330, last: 14 } as const;
/** How many blocks of what it stole it keeps in mind, for what flies out of it. */
const KEEPS = 64;

const DOES = ['away', 'comes', 'robs', 'flees', 'falls'] as const;

const TIPS = ['A cat steals the blocks: LEAP into its saucer'] as const;

/** The light that draws things up: whoever is in it goes the same way. */
class Beam implements Taker {
  readonly hides = false;
  readonly deep = 0;
  readonly says = null;

  constructor(private readonly saucer: Saucer) {}

  carries(v: Vehicle, dt: number): void {
    const { saucer } = this;
    v.held += dt;
    const k = Math.min(1, LIFTS.in * dt);
    [v.vx, v.vy, v.vz] = [saucer.vx, saucer.vy, LIFTS.up + LIFTS.more * v.held];
    v.x += (saucer.x - v.x) * k + v.vx * dt;
    v.y += (saucer.y - v.y) * k + v.vy * dt;
    v.z += v.vz * dt;
    v.up = Math.max(0, v.up + v.vz * dt);
    v.a += LIFTS.turns * dt;
    v.flying = true;
  }
}

/**
 * The cat burglar of the moon base. Twice in a round a saucer with ears comes in over the rim, stops over
 * whatever lies about, and draws that up, one thing after another: the more there is in it the lower it
 * hangs and the slower it goes, and with all it can hold it makes off with that. How much that is stands
 * over it. Whoever leaps into it or lets its light lift them up has half of that, and with the second
 * blow it comes down; so it does at once if somebody slams down on it out of the sky.
 */
export class Burglar implements Wonder {
  readonly deed = 'burgle';
  readonly tips = TIPS;
  readonly bound = null;
  does: (typeof DOES)[number] = 'away';
  private t = 0;
  private tick = 0;
  /** Since when it is there, by the clock of the round. */
  private since = 0;
  readonly saucer = new Saucer();
  /** What is on its way up. */
  readonly loots: Loot[] = [];
  /** How many cubes there are in it, some of what those are made of, and how many blows it can take. */
  cubes = 0;
  private readonly of: number[] = [];
  lives = 0;
  /** Where it is going, and when it draws up the next thing. */
  private to: { readonly x: number; readonly y: number } | null = null;
  private next = 0;
  /** It was struck: for how many seconds it is in a hurry yet. */
  private scared = 0;
  private readonly beam: Beam;
  private readonly lifted: Vehicle[] = [];
  /** Until when each does not strike it once more; which of those nobody drives are after it; and, of
   * those in the air, who has leapt at it. */
  private readonly rests: number[] = [];
  private readonly means: boolean[] = [];
  private readonly leapt: (boolean | undefined)[] = [];
  private readonly turns: Turns;
  /** Who struck it last, in the order of the game's vehicles. */
  private last = -1;
  private spilt: { readonly x: number; readonly y: number; readonly till: number } | null = null;
  private readonly look: Look;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {
    this.beam = new Beam(this.saucer);
    this.turns = new Turns(game, bout, RESTS, () => true);
    this.look = new Look(game);
  }

  // ---- how it is with it

  get movers(): readonly object[] {
    return this.does === 'away' ? [] : [this.saucer, ...this.loots];
  }

  /** As long as it is there nobody goes for the rocket whom nobody drives. */
  get going(): boolean {
    return this.does !== 'away';
  }

  get calls(): boolean {
    return this.going || this.rain !== null;
  }

  /** Whether its light is on: not while it is in a hurry. */
  get lit(): boolean {
    return (this.does === 'robs' || this.does === 'comes') && this.scared <= 0;
  }

  /** Whether one can get at it, and at something in it. */
  private get there(): boolean {
    return this.does === 'robs' || this.does === 'flees' || (this.does === 'comes' && this.low);
  }

  private get low(): boolean {
    return this.saucer.z < HIGH.light * 1.4;
  }

  get rain(): { readonly x: number; readonly y: number } | null {
    const { spilt } = this;
    return spilt && this.game.time < spilt.till ? spilt : null;
  }

  get hoard(): Hoard | null {
    if (!this.there) return null;
    const { x, y, z } = this.saucer;
    const [r, high] = [SAUCER.r * TIN, SAUCER.high * TIN];
    return { x, y, z: z + high * 1.35, r, n: Math.round(this.cubes) };
  }

  *marks(): Generator<Mark> {
    const { x, y } = this.saucer;
    if (this.there) yield { x, y, r: 4.4, whose: -1, does: 'gold' };
  }

  *moving(): Generator<Moving> {
    if (this.there) yield this.saucer;
  }

  comes(): null {
    return null;
  }
  dodges(): null {
    return null;
  }
  rammed(): boolean {
    return false;
  }
  hit(): void {
    // nothing of it stands on the ground
  }

  /** Whether it hangs between two places. */
  bars([x, y, z]: Vec3, [tx, ty, tz]: Vec3): boolean {
    const { does, saucer } = this;
    if (does === 'away' || Math.hypot(saucer.x - x, saucer.y - y) > 700) return false;
    const n = 12;
    for (let i = 1; i < n; i++) {
      const k = i / n;
      if (saucer.near(x + (tx - x) * k, y + (ty - y) * k, z + (tz - z) * k, 0, 0) < 1) return true;
    }
    return false;
  }

  // ---- what those make of it whom nobody drives

  offers(v: Vehicle): Offer | null {
    const { game, bout, saucer, means } = this;
    const who = game.vehicles.indexOf(v);
    means[who] = false;
    const { x, y, vx, vy } = saucer;
    if (this.does !== 'robs' || bout.left < SEEMS.last) return null;
    if (spares(game, x, y, game.race.clock - this.since)) return null;
    const cubes = Math.min(SEEMS.most, this.cubes / this.lives + SEEMS.more) * this.turns.worth(v);
    if (!cubes) return null;
    means[who] = true;
    // where it will be by the time they are there
    const t = Math.min(1.6, Math.hypot(x - v.x, y - v.y) / SEEMS.fast);
    return { x: x + vx * t, y: y + vy * t, cubes, lit: false };
  }

  still(x: number, y: number): boolean {
    return this.does === 'robs' && Math.hypot(this.saucer.x - x, this.saucer.y - y) < 380;
  }

  overhead(v: Vehicle): boolean {
    return !v.flying && !v.taken && this.reaches(v);
  }

  /** Whether a leap takes one there now. */
  private reaches(v: Vehicle): boolean {
    const { game, saucer } = this;
    if (!this.there || v.speed < LEAPS.fast) return false;
    const who = game.vehicles.indexOf(v);
    if ((!v.driven && !this.means[who]) || game.time < (this.rests[who] ?? 0)) return false;
    const [dx, dy] = [saucer.x - v.x, saucer.y - v.y];
    const far = Math.hypot(dx, dy);
    if (far < LEAPS.from || far > LEAPS.to) return false;
    if (Math.abs(turn(Math.atan2(v.vy, v.vx), Math.atan2(dy, dx))) > LEAPS.beside) return false;
    const t = (far - SAUCER.r * TIN) / v.speed;
    return t > LEAPS.least && t < LEAPS.most;
  }

  // ---- so many seconds on

  private now(does: Burglar['does']): void {
    [this.does, this.t] = [does, 0];
  }

  step(dt: number): void {
    this.t += dt;
    this.tick++;
    const { does } = this;
    if (does === 'away') {
      if (this.due) this.sets();
      return;
    }
    if (does === 'falls') {
      this.drops(dt);
      return;
    }
    this.scared = Math.max(0, this.scared - dt);
    if (does === 'flees') this.flees(dt);
    else this.robs(dt);
    for (const l of [...this.loots]) if (l.rises(dt, this.saucer)) this.has(l);
    this.lifts();
    this.lures(dt);
    this.meets();
  }

  /** Whether it is time for the next one, and nothing else is about to be told or on its way. */
  private get due(): boolean {
    const { game, bout, t } = this;
    const { left, brief, rules, over } = bout;
    if (over || left < (game.calms ? CALM : COMES).last * brief || bout.wonder?.rain) return false;
    if (game.calms) {
      const { free, opens } = bout.stage;
      return !this.since && game.race.clock > CALM.first && free && opens;
    }
    if (game.race.clock < COMES.first || (this.since && t < COMES.after)) return false;
    return ![...AT[rules], ...PRIZE.at[rules]].some(
      (at) => left < (at + COMES.before) * brief && left > (at - COMES.later) * brief,
    );
  }

  /** The next one comes: over the long side that is nearer to what it is after. */
  private sets(): void {
    const { game, bout, saucer } = this;
    [this.cubes, this.lives, this.scared] = [HOARD.has, STRIKES.lives, 0];
    this.of.length = 0;
    this.since = game.race.clock;
    this.to = null;
    saucer.puts(0, 0, FROM.high, 0);
    const to = this.picks(0);
    this.now(to ? 'comes' : 'away');
    if (!to) return;
    this.to = to;
    const side = to.y < 0 ? -1 : 1;
    const x = to.x * 0.7 + (game.roll() - 0.5) * 500;
    let y = 0;
    while (bout.arena.inside(x, y) > 0) y += side * 40;
    saucer.puts(x, y + side * FROM.off, FROM.high, (-side * Math.PI) / 2);
    game.news.push({ text: 'CAT BURGLAR!', big: true, tone: 'good' });
    game.noise('ufo', x, y, 1);
    game.noise('meow', x, y, 0.9, 0.7);
  }

  /** What it would take along: whatever lies about, and houses that are still whole. */
  private *things(): Generator<{ readonly s: Solid; readonly worth: number }> {
    const { arena, drops, teams } = this.bout;
    for (const { s, worth, gone } of drops.all) {
      const { hold } = s.model.kind;
      if (gone >= 0 || s.gone || hold === 'none' || Math.hypot(s.x, s.y) < DRAWS.middle) continue;
      if (hold === 'fixed' && (s.own || s.busy || s.reach > DRAWS.big)) continue;
      const out = s.reach + 40;
      if (teams && arena.homes.some((h) => Math.hypot(h.x - s.x, h.y - s.y) < h.r + out)) continue;
      yield { s, worth };
    }
  }

  /** Where it goes next, no nearer than so far. */
  private picks(least: number): { readonly x: number; readonly y: number } | null {
    const { game, saucer, to } = this;
    const all = [...this.things()];
    let best = 0;
    let is: { x: number; y: number } | null = null;
    for (const { s } of all) {
      const far = Math.hypot(s.x - saucer.x, s.y - saucer.y);
      if (far < least) continue;
      let [n, x, y] = [0, 0, 0];
      for (const { s: o, worth } of all) {
        if (sq(o.x - s.x) + sq(o.y - s.y) > sq(DRAWS.wide)) continue;
        n += worth;
        x += o.x * worth;
        y += o.y * worth;
      }
      if (n < PICKS.least) continue;
      let near = 0;
      for (const v of game.people)
        near = Math.max(near, 1 - Math.hypot(v.x - s.x, v.y - s.y) / PICKS.by);
      const much =
        (n / (PICKS.near + far)) *
        (s.model.kind.hold === 'fixed' ? PICKS.house : 1) *
        (1 + PICKS.people * near) *
        (to && to.x * s.x > 0 ? PICKS.same : 1) *
        (0.7 + game.roll() * 0.6);
      if (much > best) [best, is] = [much, { x: x / n, y: y / n }];
    }
    return is;
  }

  /** From one place to the next, and there it takes what there is. */
  private robs(dt: number): void {
    const { game, bout, saucer, scared } = this;
    const { to } = this;
    const { left, brief } = bout;
    const full = this.cubes / HOARD.full;
    const { leaves, stays } = game.calms ? CALM : COMES;
    if (!to || full >= 1 || left < leaves * brief || this.stays > stays) {
      this.makesOff();
      return;
    }
    const comes = this.does === 'comes';
    const fast = comes
      ? FROM.fast
      : scared
        ? FLIES.hurry
        : FLIES.light + (FLIES.full - FLIES.light) * full;
    const far = saucer.flies(dt, to.x, to.y, this.high, fast, true);
    if (this.tick % 150 === 0) game.noise('ufo', saucer.x, saucer.y, 0.55);
    if (scared || !this.low) return;
    if (comes && far < DRAWS.wide * 2) this.now('robs');
    if (game.time < this.next) return;
    this.next = game.time + DRAWS.every;
    // what is big goes first
    let next: Solid | null = null;
    let big = 0;
    for (const { s } of this.things())
      if (s.reach > big && Math.hypot(s.x - saucer.x, s.y - saucer.y) < DRAWS.wide)
        [next, big] = [s, s.reach];
    if (next) this.draws(next);
    else if (far < DRAWS.there) this.to = this.picks(DRAWS.wide);
  }

  private get stays(): number {
    return this.game.race.clock - this.since;
  }

  /** The more it has the lower it hangs. */
  private get high(): number {
    return HIGH.light + (HIGH.full - HIGH.light) * Math.min(1, this.cubes / HOARD.full);
  }

  /** Up with it. */
  private draws(s: Solid): void {
    const { game } = this;
    this.loots.push(new Loot(s, this.bout.scrap.worth(s), game.roll()));
    game.world.remove(s);
    game.noise('snatch', s.x, s.y, 0.7);
  }

  /** It is in there. */
  private has(l: Loot): void {
    const { game, saucer, of } = this;
    this.loots.splice(this.loots.indexOf(l), 1);
    this.cubes += l.worth;
    const { cells } = l.of.vol;
    for (let i = 0; i < 6; i++) {
      let m = 0;
      for (let k = 0; k < 20 && !m; k++) m = cells[Math.floor(game.roll() * cells.length)]!;
      if (m) of.push(m);
    }
    if (of.length > KEEPS) of.splice(0, of.length - KEEPS);
    saucer.gulps();
    game.noise('stack', saucer.x, saucer.y, 0.6, Math.min(1, this.cubes / HOARD.full));
  }

  // ---- off with it all

  private makesOff(): void {
    const { game, saucer } = this;
    this.now('flees');
    this.scared = 0;
    game.noise('meow', saucer.x, saucer.y, 1, 1.3);
    game.noise('ufo', saucer.x, saucer.y, 1, 1.3);
    for (const l of this.loots.splice(0)) this.lets(l, null);
  }

  /** Out over the rim, slowly at first: there is still something to be had. */
  private flees(dt: number): void {
    const { saucer, t, bout } = this;
    const { arena } = bout;
    const side = saucer.y < 0 ? -1 : 1;
    const high = this.high + sq(Math.max(0, t - 1.4)) * 40;
    const fast = FLIES.light + Math.max(0, t - 1) * 60;
    saucer.flies(dt, saucer.x * 1.2, side * 9000, high, fast, false);
    if (arena.inside(saucer.x, saucer.y) < -500 || saucer.z > 700) this.now('away');
  }

  // ---- those who get at it

  /** Who is in its light, and who of those is up there by now. */
  private lifts(): void {
    const { game, saucer, lifted, beam } = this;
    for (let i = lifted.length - 1; i >= 0; i--) {
      const v = lifted[i]!;
      v.safe = Math.max(v.safe, 0.05);
      const up = v.z + v.spec.hull.high * 0.7 > saucer.z;
      if (v.alive && this.lit && !up) continue;
      lifted.splice(i, 1);
      [v.taken, v.held, v.spin] = [null, 0, 0];
      if (!v.alive) continue;
      [v.vz, v.hops] = [0, 1];
      if (up) this.strikes(v, 1);
    }
    if (!this.lit) return;
    const r = BEAM.r * TIN * LIFTS.r;
    for (const [i, v] of game.vehicles.entries()) {
      if (!v.alive || v.away || v.taken || v.safe > 0 || game.time < (this.rests[i] ?? 0)) continue;
      if (!v.driven && !this.means[i]) continue;
      if (Math.hypot(v.x - saucer.x, v.y - saucer.y) > r || v.z > saucer.z - 12) continue;
      Object.assign(v, { taken: beam, held: 0, spin: 0, reels: 0, flips: 0, slams: 0, prey: null });
      Object.assign(v, { boosting: false, braking: false, whips: false, gas: 0 });
      lifted.push(v);
      game.noise('snatch', v.x, v.y);
    }
  }

  /** Whoever has leapt at it is led there, and whoever comes down like a stone beside it onto it. */
  private lures(dt: number): void {
    const { game, saucer, leapt } = this;
    const { fall } = game.world.air;
    const [r, high] = [SAUCER.r * TIN, SAUCER.high * TIN];
    for (const [i, v] of game.vehicles.entries()) {
      if (!v.flying) leapt[i] = undefined;
      else if (v.hops === 1) leapt[i] ??= this.reaches(v);
      const falls = v.slams > 0 && v.z > saucer.z + high * 0.6;
      if (!(leapt[i] || falls) || !this.there) continue;
      if (!v.alive || v.away || v.taken || game.time < (this.rests[i] ?? 0)) continue;
      const far = Math.hypot(saucer.x - v.x, saucer.y - v.y);
      const k = Math.min(1, (v.driven ? LURES.driver : LURES.other) * dt);
      if (falls) {
        if (far > r + LURES.beside) continue;
        v.vx += ((saucer.x - v.x) * 4 - v.vx) * k;
        v.vy += ((saucer.y - v.y) * 4 - v.vy) * k;
        continue;
      }
      if (v.slams > 0) continue;
      // where it is by the time one is there, and how high up one would be by oneself
      const fast = Math.max(v.speed, LURES.least);
      const t = Math.max(0.1, (far - r * LURES.in) / fast);
      if (t > LURES.gives) {
        leapt[i] = false;
        continue;
      }
      const [dx, dy] = [saucer.x + saucer.vx * t - v.x, saucer.y + saucer.vy * t - v.y];
      const off = Math.hypot(dx, dy) || 1;
      v.vx += ((dx / off) * fast - v.vx) * k;
      v.vy += ((dy / off) * fast - v.vy) * k;
      const down = (fall * v.spec.air.falls * t) / 2;
      const over = far < r * LURES.in;
      const to = clamp(
        over ? 0 : v.z + (v.vz - down) * t,
        saucer.z + high * LURES.low,
        saucer.z + high + LURES.top,
      );
      v.vz += (clamp((to - v.z) / t + down, -LURES.most, LURES.most) - v.vz) * k;
    }
  }

  /** Who flies into it, or comes down on it. */
  private meets(): void {
    const { game, saucer } = this;
    if (!this.there) return;
    for (const [i, v] of game.vehicles.entries()) {
      if (!v.alive || v.away || v.taken || v.up < 12) continue;
      if (game.time < (this.rests[i] ?? 0)) continue;
      const { high, long } = v.spec.hull;
      if (saucer.near(v.x, v.y, v.z + high / 2, long * 0.6, high / 2) > 1) continue;
      const hard = v.slams > 0 || this.bout.smash.hot(v);
      this.strikes(v, hard ? STRIKES.hard : 1);
      if (this.does === 'falls') return;
    }
  }

  /** There was a blast near it. */
  blown(x: number, y: number, z: number, r: number, by: Vehicle | null): void {
    if (!this.there || !by || this.saucer.near(x, y, z, r, r) > 1) return;
    const who = this.game.who(by);
    if (this.game.time < (this.rests[who] ?? 0)) return;
    this.rests[who] = this.game.time + STRIKES.every;
    this.struck(by, 1);
  }

  /** Somebody is in it now, or on it. */
  private strikes(v: Vehicle, much: number): void {
    const { game, saucer } = this;
    const who = game.vehicles.indexOf(v);
    this.rests[who] = game.time + STRIKES.every;
    this.leapt[who] = false;
    const { x, y } = saucer;
    const far = Math.hypot(v.x - x, v.y - y) || 1;
    const [c, s] = [(v.x - x) / far, (v.y - y) / far];
    const onTop = v.slams > 0 || v.z > saucer.z + SAUCER.high * TIN * 0.7;
    if (onTop) {
      Object.assign(v, { slams: 0, dives: false, vz: BACK.up, hops: 1 });
      [v.vx, v.vy] = [v.vx * 0.4 + c * 40, v.vy * 0.4 + s * 40];
    } else {
      [v.vx, v.vy] = [saucer.vx * 0.3 + c * BACK.fast, saucer.vy * 0.3 + s * BACK.fast];
      v.vz = Math.min(v.vz, 30);
    }
    this.turns.took(v);
    game.did(v, 'burgle');
    if (v === game.me) {
      game.felt = 1;
      game.behold(much < this.lives ? 0.25 : 0.6);
    }
    this.struck(v, much);
  }

  private struck(by: Vehicle, much: number): void {
    const { game, saucer } = this;
    const { x, y, z } = saucer;
    const who = game.who(by);
    this.last = who;
    const n = Math.round(this.cubes * Math.min(1, much / this.lives));
    this.cubes = Math.max(0, this.cubes - n);
    this.lives = Math.max(0, this.lives - much);
    this.pours(n, who);
    for (const l of this.loots.splice(0)) this.lets(l, by);
    saucer.shakes();
    if (game.fx.seen(x, y)) {
      bang(game.fx, x, y, z + 20, 1.5);
      spills(game.fx, x, y, z);
    }
    game.fx.jolt(x, y, 5);
    game.noise('clang', x, y);
    game.noise('coins', x, y);
    game.noise('meow', x, y, 1, 1.5);
    const a = Math.atan2(y - by.y, x - by.x);
    [saucer.vx, saucer.vy] = [Math.cos(a) * FLIES.hurry, Math.sin(a) * FLIES.hurry];
    if (!this.lives) {
      saucer.vz = FALLS.up;
      this.now('falls');
      return;
    }
    if (this.does === 'flees') return;
    this.scared = STRIKES.flees;
    this.to = this.picks(500) ?? this.to;
  }

  /** So many cubes fly out of it: all of them are theirs who struck it. */
  private pours(n: number, who: number): void {
    const { game, bout, saucer, of } = this;
    const { x, y, z } = saucer;
    const r = SAUCER.r * TIN * 0.8;
    for (let i = 0; i < n; i++) {
      const a = game.roll() * Math.PI * 2;
      const out = SPILLS.out + game.roll() * SPILLS.more;
      bout.scrap.throws(
        [x + Math.cos(a) * r, y + Math.sin(a) * r, z + game.roll() * 40],
        [Math.cos(a) * out, Math.sin(a) * out, SPILLS.up + game.roll() * SPILLS.high],
        of.length && i % 4 ? of[Math.floor(game.roll() * of.length)]! : M.gold,
        undefined,
        bout.scrap.shies(),
        -1,
        who,
      );
    }
  }

  /** What was on its way up falls, in cubes. */
  private lets(l: Loot, by: Vehicle | null): void {
    const s = new Solid(l.of, l.frame);
    s.by = this.game.who(by);
    this.bout.scrap.all(s, 0, 0);
  }

  // ---- its end

  private drops(dt: number): void {
    const { game, saucer } = this;
    saucer.falls(dt, FALLS.by, FALLS.turns, FALLS.leans);
    if (saucer.z > game.world.height(saucer.x, saucer.y) + 4) return;
    const by = game.vehicles[this.last] ?? null;
    const { x, y } = saucer;
    const s = new Solid(game.world.model('saucer'), saucer.frame());
    game.goUp(s, 0.01, by);
    game.later(0.03, x, y, 26, FALLS.blast, by);
    bursts(game.fx, x, y);
    game.fx.jolt(x, y, 8);
    game.noise('meow', x, y, 1, 0.55);
    this.spilt = { x, y, till: game.time + LIES };
    this.now('away');
    const ours = by && !this.bout.foes(by, game.me);
    const tone = ours ? 'good' : 'bad';
    game.news.push({ text: 'BURGLAR DOWN!', big: true, tone, extra: true });
  }

  draw(r: Renderer): void {
    if (this.does !== 'away') this.look.draw(r, this);
  }

  *print(): Generator<number> {
    yield* this.turns.print();
    yield DOES.indexOf(this.does);
    yield this.t + this.cubes + this.lives;
    yield this.rests.reduce((sum, until) => sum + until, 0);
    if (this.does === 'away') return;
    const { x, y, z } = this.saucer;
    yield x + y + z;
    yield this.loots.length + this.lifted.length;
  }
}
