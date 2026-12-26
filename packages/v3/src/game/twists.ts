import { M } from '../engine/materials';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import type { Arm } from '../models/pickups';
import { MOON } from '../world/air';
import type { Rules } from '../world/pitch';
import { airOf } from '../world/worlds';
import { CALLED } from './arms';
import type { Bout } from './bout';
import type { Game } from './game';
import { ring } from './lobs';
import { lookOf } from './looks';

/** What may happen: one of them at a time, and each has one simple rule that changes what is best done
 * for as long as it lasts. */
export const TWISTS = ['rain', 'boost', 'arms', 'moon', 'raid'] as const;
export type Twist = (typeof TWISTS)[number];

/** When the two of a round are told, in seconds left of one that is as long as they are, each up to
 * `EARLY` seconds sooner. Both keep clear of the golden bone (drops.ts), that comes between them, and
 * of the last 36 seconds, which are about something else. */
export const AT: Readonly<Record<Rules, readonly number[]>> = {
  teams: [93, 55],
  solo: [82, 54.5],
};
const EARLY = 3;
/** Where rounds are easy to follow (`Game.calms`) there is one, in the middle; it waits until nothing else
 * great is on (stage.ts), and is let be if there are no more than so many seconds left by then: in teams
 * it is to be over before all counts double. */
export const ONCE: Readonly<Record<Rules, readonly number[]>> = { teams: [66], solo: [58] };
const TOO_LATE: Readonly<Record<Rules, number>> = { teams: 42, solo: 33 };
/** For how many seconds one is told before it begins, and goes on then; in a short round it is over
 * sooner, but never so much sooner than that. */
const TELLS = 2.4;
const LASTS = 16;
const SHORT = 0.72;
/** What to do is said for the first so many seconds of it. */
const SAYS = 5.5;

/** What each is called, and what there is to do about it. */
const WORDS: Readonly<Record<Exclude<Twist, 'arms'>, readonly [name: string, does: string]>> = {
  rain: ['BLOCK RAIN', 'It rains blocks at the yellow arrow: get in there'],
  boost: ['ENDLESS BOOST', 'Hold BOOST and hit them flat out'],
  moon: ['MOON JUMPS', 'JUMP high, press again to SLAM down on them'],
  raid: ['DOMES DOWN', 'Nobody is safe at home: smash their planet'],
};
/** What all have over and over, one of these: not the missiles they have anyway, nor planes, that would
 * hide all there is behind them. */
const ARMED: readonly Arm[] = ['salvo', 'ball', 'wave', 'laser'];
const CALM: readonly Arm[] = ['ball', 'wave', 'laser'];
/** Seconds until one has the next of them. */
const AGAIN = 1.1;

/** The rain: how many cubes, how far about its middle and from how high; how far off the middle of
 * the arena that may be; how much room it wants; and what it is worth to those nobody drives. */
const RAIN = {
  cubes: 1500,
  r: 135,
  from: 430,
  off: { teams: { x: 170, y: 1000 }, solo: { x: 1100, y: 1000 } } satisfies Record<Rules, object>,
  room: 110,
  worth: 900,
  ring: 5,
} as const;
/** What one sees of that from the other end of the arena: so many big ones a second. */
const SHOWS = { rate: 42, size: 15, from: 560, fall: 420 } as const;
const COLOURS = [M.yellow, M.gold, M.sky, M.orange, M.red, M.white] as const;
/**
 * What makes a round unlike the one before it. Twice in each something happens that is told in two
 * words and goes on for some seconds: it rains blocks in one place, everybody has the same weapon over
 * and over, the domes are down. Which two is up to the dice; alone they are others than in the round
 * before, as long as there are enough of them.
 */
export class Twists {
  /** What is on, or about to begin. */
  on: Twist | null = null;
  /** What everybody has over and over. */
  private arm: Arm = 'salvo';
  private since = 0;
  /** Those of this round, dealt as it begins, and when they come. */
  private dealt: { readonly is: Twist; readonly at: number }[] | null = null;
  /** One whose time has come, and that waits until nothing else great is on. */
  waits: Twist | null = null;
  private place = { x: 0, y: 0 };
  private due = 0;
  private readonly target: Handle;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {
    this.target = lookOf(game.r, 'arms-target', PASS.picture);
  }

  private get lasts(): number {
    return LASTS * Math.max(SHORT, Math.min(1, this.bout.brief));
  }

  /** Seconds since it began: less than none while it is only told. */
  private get goes(): number {
    return this.game.time - this.since - TELLS;
  }

  /** Whether there is one yet to come in this round. */
  get later(): boolean {
    return this.near(Infinity);
  }

  /** Whether one is to come in so many seconds, or as soon as there is room for it. */
  near(secs: number): boolean {
    const { dealt, waits, bout } = this;
    return (
      waits !== null || (dealt?.some(({ at }) => bout.left > at && bout.left < at + secs) ?? false)
    );
  }

  /** Whether that is what goes on now. */
  is(what: Twist): boolean {
    return this.on === what && this.goes >= 0;
  }

  /** What everybody has now, over and over. */
  get armed(): Arm | null {
    return this.is('arms') ? this.arm : null;
  }

  /** Where it rains, or is about to. */
  get rain(): { readonly x: number; readonly y: number; readonly cubes: number } | null {
    return this.on === 'rain' ? { ...this.place, cubes: RAIN.worth } : null;
  }

  // ---- to be read

  /** What it is called. */
  get name(): string {
    const { on, arm } = this;
    if (!on) return '';
    return on === 'arms' ? CALLED[arm] : WORDS[on][0];
  }

  /** What there is to do, as long as it is new. */
  get urges(): string {
    const { on } = this;
    if (!on || this.goes > SAYS - TELLS) return '';
    return on === 'arms' ? 'You all have the same: fire as often as you can' : WORDS[on][1];
  }

  /** How much of it is left, 1 to 0. */
  get part(): number {
    return Math.max(0, Math.min(1, 1 - this.goes / this.lasts));
  }

  // ---- so many seconds on

  /** Which ones it will be. Friends have what the dice of their party say and nothing else, as their
   * phones may have played other rounds before. */
  private deals(): { readonly is: Twist; readonly at: number }[] {
    const { game, bout } = this;
    const { party, twisted, luck } = game;
    const roll = (): number => (game.roll() + (party ? 0 : luck)) % 1;
    if (game.twist.includes('none') || game.lacks('change')) return [];
    const asked = TWISTS.filter((t) => game.twist.includes(t));
    const deck = TWISTS.filter(
      (t) => !(t === 'raid' && !bout.teams) && !(t === 'moon' && game.world.air.slams),
    );
    // what came up last time goes in again only if there is not enough else
    const old = party ? [] : deck.filter((t) => twisted.includes(t));
    const times = (game.calms ? ONCE : AT)[bout.rules];
    for (const t of old) if (deck.length > times.length) deck.splice(deck.indexOf(t), 1);
    const all = times.map((at, k) => {
      const [is] = deck.splice(Math.min(deck.length - 1, Math.floor(roll() * deck.length)), 1);
      return {
        is: asked[k % (asked.length || 1)] ?? is!,
        at: (at + game.roll() * EARLY) * bout.brief,
      };
    });
    const arms = game.calms ? CALM : ARMED;
    const nth = Math.min(arms.length - 1, Math.floor(roll() * arms.length));
    this.arm = ARMED.find((a) => game.twist.includes(a)) ?? arms[nth]!;
    game.twisted = party ? [] : all.map(({ is }) => is);
    return all;
  }

  /** `was`: how many seconds were left a step ago. */
  step(dt: number, was: number): void {
    const { bout } = this;
    this.dealt ??= this.deals();
    for (const { is, at } of this.dealt) if (was > at && bout.left <= at) this.waits = is;
    if (this.waits && bout.stage.free) this.tells(this.waits);
    else if (bout.left < TOO_LATE[bout.rules] * bout.brief) this.waits = null;
    const { on, goes } = this;
    if (!on || goes < 0) return;
    if (goes >= this.lasts) {
      this.ends();
      return;
    }
    if (goes < dt) this.begins(on);
    if (on === 'rain') this.pours(dt);
    else if (on === 'boost') for (const v of this.game.vehicles) v.boost = 1;
  }

  private tells(is: Twist): void {
    const { game } = this;
    this.ends();
    this.waits = null;
    this.on = is;
    this.since = game.time;
    this.due = 0;
    if (is === 'rain') this.place = this.finds();
    game.news.push({
      text: is === 'arms' ? `${this.name} FOR ALL!` : `${this.name}!`,
      big: true,
      tone: 'good',
    });
    game.noise('alarm', game.me.x, game.me.y, 0.6);
  }

  private begins(is: Twist): void {
    const { game, bout } = this;
    game.noise('prize', game.me.x, game.me.y);
    if (is === 'moon') bout.airs(MOON);
    if (is !== 'arms') return;
    for (const v of game.vehicles) if (v.alive && !v.special?.on) game.arms.give(v, this.arm);
  }

  private ends(): void {
    if (this.is('moon')) this.bout.airs(airOf(this.game.world.name));
    this.on = null;
  }

  /** For how long one waits for the next thing to let go, if everybody has the same. */
  get again(): number {
    return AGAIN;
  }

  /** A place with some room about it, as near to the one side as to the other. */
  private finds(): { x: number; y: number } {
    const { game, bout } = this;
    const off = RAIN.off[bout.rules];
    let at = { x: 0, y: 0 };
    for (let k = 0; k < 24; k++) {
      at = { x: (game.roll() * 2 - 1) * off.x, y: (game.roll() * 2 - 1) * off.y };
      let room = bout.arena.inside(at.x, at.y) > RAIN.r;
      game.world.near(at.x, at.y, RAIN.room, (s) => {
        if (s.model.kind.hold === 'fixed') room = false;
      });
      if (room) break;
    }
    return at;
  }

  private pours(dt: number): void {
    const { game, bout, place } = this;
    if (game.chance() < SHOWS.rate * dt) this.shows();
    const roll = (): number => game.roll();
    this.due += (RAIN.cubes / this.lasts) * dt;
    for (; this.due >= 1; this.due--) {
      const a = roll() * Math.PI * 2;
      const r = Math.sqrt(roll()) * RAIN.r;
      const m = COLOURS[Math.min(COLOURS.length - 1, Math.floor(roll() * COLOURS.length))]!;
      const [x, y] = [place.x + Math.cos(a) * r, place.y + Math.sin(a) * r];
      const up = RAIN.from * (0.8 + roll() * 0.4);
      bout.scrap.add(x, y, up, (roll() - 0.5) * 30, (roll() - 0.5) * 30, -150, m, undefined, 0.9);
    }
  }

  /** One of the big ones: only to be looked at. */
  private shows(): void {
    const { game, place } = this;
    const { cubes } = game.fx;
    const [a, r] = [cubes.roll() * Math.PI * 2, Math.sqrt(cubes.roll()) * RAIN.r];
    cubes.add({
      x: place.x + Math.cos(a) * r,
      y: place.y + Math.sin(a) * r,
      z: SHOWS.from,
      vx: 0,
      vy: 0,
      vz: -SHOWS.fall,
      size: SHOWS.size * (0.7 + cubes.roll() * 0.6),
      life: SHOWS.from / SHOWS.fall,
      m: COLOURS[Math.min(COLOURS.length - 1, Math.floor(cubes.roll() * COLOURS.length))]!,
    });
  }

  draw(r: Renderer): void {
    if (this.on !== 'rain') return;
    const { game, place } = this;
    const { x, y } = place;
    ring(
      r,
      this.target,
      [x, y, game.world.height(x, y)],
      this.goes / TELLS + 1,
      game.time,
      RAIN.ring,
    );
  }

  *print(): Generator<number> {
    yield this.on ? TWISTS.indexOf(this.on) : -1;
    yield this.since + this.due;
    yield this.place.x;
  }
}
