import { splash } from '../fx/cats';
import type { Orders, Task } from '../world/orders';
import type { Solid } from '../world/solid';
import { turn } from '../world/course';
import { GARAGE, type Make } from './garage';
import type { Cat } from './cats';
import type { Game, News } from './game';
import { King } from './king';
import { Mate, Scout } from './mates';
import { mindOf, type Mind } from './minds';
import type { Sight } from './rival';
import type { Prey, Vehicle } from './vehicle';

/** Who comes along: the first two of these that the driver is not in. */
const MATES: readonly Make[] = ['mule', 'skitter', 'wasp'];
export const LIVES = 3;
/** How much of the harm it could do a cat's round or rocket does, how much one of a mate's, what the
 * cats' own blasts do to them, and the driver's own to the driver. */
const HARM = { cats: 0.36, mates: 0.5, own: 0.3, self: 0.35 } as const;
/** The king is the driver's: how much of a mate's harm he feels, and how much more he does from
 * anybody while he sees stars. */
const KING = { mates: 0.35, dazed: 1.9 } as const;
/** From how near a dog a cat is awake, and beyond where it sleeps again. */
const NEAR = { wakes: 690, sleeps: 1080 } as const;
/** How far a cat sees, and how far to the side and up and down it sees the driver: no further than
 * the picture shows. */
const SEES = { far: 440, x: 400, y: 262 } as const;
/** How far a dog's gun looks for something, and by how much rather it stays with what it has. */
const LOOKS = { far: 440, keeps: 0.14, things: 0.3 } as const;
/** From how far off one goes to something by the road. */
const BY_ROAD = 520;
/** How far from anybody awake a dog is put back, and how far behind the driver one of the others. */
const BACK = { room: 250, step: 60, behind: 330 } as const;
/** How far a mate may fall behind before it is brought up again, out of the picture. */
const LOST = 760;
/** What comes out of the hangar, one every so many seconds while fewer than so many of them are
 * about and somebody is near. */
const SHED = { every: 8, most: 2, near: 760 } as const;
/** Seconds until nothing of one that is gone for good lies about as part of it any more. */
const SWEPT = 3;
/** Seconds from one thing being done to the next being asked for; longer before the king, and what
 * goes on meanwhile: the ground shakes, an alarm, and there he is. */
const PAUSE = 2.4;
const RUMBLES = { for: 4.8, first: 3.6, again: 2.6, alarm: 2.2, there: 1.5 } as const;
/** Seconds the king takes to come apart. */
const FALLS = 2.7;

/** A building that is to go, as whoever aims at it sees it. */
class Site implements Prey {
  readonly vx = 0;
  readonly vy = 0;
  readonly spec: Prey['spec'];

  constructor(
    readonly s: Solid,
    readonly z: number,
  ) {
    this.spec = { mid: Math.min(44, Math.max(12, (s.z - z) * 0.8)) };
  }

  get x(): number {
    return this.s.x;
  }

  get y(): number {
    return this.s.y;
  }

  get tag(): string {
    return this.s.tag;
  }

  get high(): number {
    const { vol, scale } = this.s.model;
    return vol.sz * scale;
  }

  get alive(): boolean {
    return !this.s.gone;
  }
}

/** Something that is to go: what it is to the mission, and how high it stands. */
export type Target = Prey & { readonly tag: string; readonly high: number };

/**
 * What goes on in a world nobody races in: the cats at their posts, who wakes when somebody comes
 * near, one task after another, and how it ends. The dogs have three lives, all of them the
 * driver's: the others are always back.
 */
export class Mission {
  lives = LIVES;
  over: 'won' | 'lost' | null = null;
  /** Seconds since they set out, and since it was over. */
  clock = 0;
  after = 0;
  /** How many the driver has blown up. */
  downed = 0;
  /** Which task it is at; between two of them, how many seconds until the next is asked for. */
  private at = 0;
  private pause = 0;
  private readonly sites: readonly Site[];
  /** The cats that are to go, those that come later among them. */
  private wanted: Vehicle[] = [];
  private readonly totals = new Map<string, number>();
  private king: Vehicle | null = null;
  private mittens: King | null = null;
  private falling = 0;
  private felledBy: Vehicle | null = null;
  private shed = 3;
  private hatched: Vehicle[] = [];
  private readonly told = new Set<string>();

  constructor(
    private readonly game: Game,
    readonly orders: Orders,
  ) {
    const { world } = game;
    this.sites = world.marked.map((s) => new Site(s, world.height(s.x, s.y)));
  }

  // ---- who is there

  mates(make: Make): Make[] {
    return MATES.filter((m) => m !== make).slice(0, 2);
  }

  mate(i: number): Mind {
    return new Mate(this.game, i);
  }

  /** Every cat at its post, asleep until somebody comes. */
  post(): void {
    const { game } = this;
    this.wanted = [];
    for (const [i, p] of game.world.cats.entries()) {
      const v = game.build(p.cat, p.x, p.y, p.a);
      v.asleep = true;
      v.tag = p.tag ?? '';
      if (p.later) {
        v.away = true;
        v.dead = 0;
      }
      let mind: Mind;
      if (p.cat === 'cat-king') {
        this.king = v;
        mind = this.mittens = new King(game, v);
      } else mind = mindOf(p.cat, game, v, i);
      game.enlist(v, mind);
      if (v.tag) this.wanted.push(v);
    }
    this.totals.clear();
    for (const t of this.targets()) this.totals.set(t.tag, (this.totals.get(t.tag) ?? 0) + 1);
  }

  /** One more of them, out of nowhere with a puff: where one that is gone for good was, if any. */
  adds(cat: Exclude<Cat, 'cat-king'>, x: number, y: number, a: number): Vehicle {
    const { game } = this;
    const { vehicles, fx } = game;
    const v = game.build(cat, x, y, a);
    const seat = vehicles.findIndex((o) => o.cat && !o.away && !o.tag && o.dead > SWEPT);
    game.enlist(v, mindOf(cat, game, v, vehicles.length + this.clock), seat < 0 ? undefined : seat);
    v.safe = 0.3;
    const m = game.world.land.top(x, y);
    if (fx.seen(x, y)) for (let i = 0; i < 12; i++) fx.dust(x, y, v.z + 4, m, 13, 0.55);
    return v;
  }

  /** All that is to go and still stands, cats and buildings. */
  *targets(tag?: string): Generator<Target> {
    for (const s of this.sites) if (s.alive && (!tag || s.tag === tag)) yield s;
    for (const v of this.wanted) if ((v.alive || v.away) && (!tag || v.tag === tag)) yield v;
  }

  // ---- what is to be done

  /** What is asked for now: nothing for a moment after something was done. */
  get task(): Task | null {
    return this.pause > 0 ? null : (this.orders.tasks[this.at] ?? null);
  }

  /** How many of those a task is about are gone, and of how many. */
  done({ tag }: Task): readonly [gone: number, all: number] {
    const all = this.totals.get(tag) ?? 0;
    return [all - [...this.targets(tag)].length, all];
  }

  /** How much is left of the king, 0 to 1, once he is there. */
  get boss(): number | null {
    const { king } = this;
    if (!king || king.away || this.over) return null;
    return this.falling || !king.alive ? 0 : Math.max(0, 1 - king.strain);
  }

  /** The task to be shown: what was just done is looked at for a moment. */
  get shown(): Task {
    const { tasks } = this.orders;
    return tasks[this.at - (this.pause > 0 || this.over === 'won' ? 1 : 0)]!;
  }

  /** Whether the king sees stars. */
  get dazed(): boolean {
    return this.mittens?.dazed ?? false;
  }

  /** What there is a bone for, and whether the driver has it: it is done, soon, and without the
   * loss of a vehicle. */
  get bones(): readonly [boolean, boolean, boolean] {
    const won = this.over === 'won';
    return [won, won && this.clock <= this.orders.quick, won && this.lives === LIVES];
  }

  /** Where to go for what is to be done next: along the road for as long as that is far off. */
  lead(v: Vehicle): { readonly x: number; readonly y: number } | null {
    const to = this.next(v);
    if (!to || !v.near || Math.hypot(to.x - v.x, to.y - v.y) < BY_ROAD) return to;
    const { course } = this.game.world;
    const there = course.near(to.x, to.y);
    if (!there) return to;
    const on = Math.sign(course.gap(v.spot.s, there.s));
    return course.stand(v.spot.s + on * BY_ROAD * 0.6);
  }

  /** The nearest of what is to be blown up next, along the road if it is far off. */
  next(v: Vehicle): Target | null {
    const { task, game } = this;
    if (!task) return null;
    const { course } = game.world;
    let best: Target | null = null;
    let least = Infinity;
    for (const t of this.targets(task.tag)) {
      const far = Math.hypot(t.x - v.x, t.y - v.y);
      const there = far > BY_ROAD && v.near ? course.near(t.x, t.y) : null;
      const gap = there ? course.gap(v.spot.s, there.s) : 0;
      // what one went by is further than what is to come
      const way = there ? (gap > 0 ? gap : 2500 - gap) : far;
      if (way < least) [best, least] = [t, way];
    }
    return best;
  }

  /** Off they go. */
  begin(): void {
    this.ask();
  }

  private ask(): void {
    const { task, game } = this;
    if (!task) return;
    game.news.push({ text: task.says, big: true });
    game.noise('go', game.me.x, game.me.y);
  }

  /** Say something the driver is to be told only once. */
  warns(what: string, news: News): void {
    if (this.told.has(what)) return;
    this.told.add(what);
    this.game.news.push(news);
  }

  // ---- so many seconds on

  step(dt: number, tick: number): void {
    const { game } = this;
    if (game.waiting || !game.race.running) return;
    if (this.over) {
      this.after += dt;
      return;
    }
    this.clock += dt;
    if (tick % 16 === 0) this.wake();
    if (tick % 48 === 7) this.gather();
    if (this.falling > 0) this.crumbles(dt, tick);
    this.hatch(dt);
    if (this.pause > 0) {
      this.rumbles(dt);
      if (this.pause <= 0) this.ask();
    } else if (tick % 12 === 0) this.look();
  }

  /** Whether what is asked for is done. */
  private look(): void {
    const { task, orders, game } = this;
    if (!task) return;
    const [gone, all] = this.done(task);
    if (gone < all) return;
    game.bark(game.me);
    this.at++;
    const next = orders.tasks[this.at];
    if (!next) {
      this.won(task);
      return;
    }
    game.news.push({ text: task.done, big: true, tone: 'good' });
    game.noise('finish', game.me.x, game.me.y);
    this.pause = next.tag === this.king?.tag ? RUMBLES.for : PAUSE;
    // blind, they do not see what comes
    if (task.tag === 'radar') game.give(game.me, 'strike');
  }

  private won(task: Task): void {
    const { game } = this;
    this.over = 'won';
    // they come to rest where they are
    game.autopilot = new Scout(game, 0);
    game.news.push({ text: task.done, big: true, tone: 'good' });
    game.noise('finish', game.me.x, game.me.y);
    for (const v of game.vehicles) {
      if (v.cat || !v.alive) continue;
      game.fx.confetti(v.x, v.y, v.z + 40, 70);
      game.bark(v);
    }
  }

  /** The ground shakes, and what they kept in the hangar comes out of it. */
  private rumbles(dt: number): void {
    const { game, king, orders } = this;
    const was = this.pause;
    this.pause -= dt;
    if (!king?.away || orders.tasks[this.at]?.tag !== king.tag) return;
    const at = (t: number): boolean => was > t && this.pause <= t;
    if (this.pause < RUMBLES.first && Math.floor(was * 9) !== Math.floor(this.pause * 9))
      game.fx.jolt(game.me.x, game.me.y, 1.6);
    if (at(RUMBLES.first) || at(RUMBLES.again)) game.noise('rumble', king.x, king.y);
    if (at(RUMBLES.alarm)) game.noise('alarm', king.x, king.y);
    if (!at(RUMBLES.there)) return;
    for (const s of this.sites) if (s.tag === 'shed' && s.alive) game.ruins.batter(s.s, 1e6, null);
    king.away = king.asleep = false;
    king.dead = -1;
    king.safe = 1.6;
    game.news.push({ text: `${GARAGE[king.name].name} IS AWAKE!`, big: true, tone: 'bad' });
  }

  /** Those near a dog are awake, those far from all of them sleep. */
  private wake(): void {
    const { vehicles } = this.game;
    for (const v of vehicles) {
      if (!v.cat || !v.alive) continue;
      let near = Infinity;
      for (const o of vehicles) {
        if (o.cat) break;
        if (o.alive) near = Math.min(near, Math.hypot(o.x - v.x, o.y - v.y));
      }
      if (near < NEAR.wakes) v.asleep = false;
      else if (near > NEAR.sleeps && !v.asleep) {
        v.asleep = true;
        v.vx = v.vy = v.spin = 0;
      }
    }
  }

  /** The others are never far: one that was left behind is brought up where nobody looks. */
  private gather(): void {
    const { game } = this;
    const { me, vehicles } = game;
    if (!me.alive) return;
    for (const v of vehicles) {
      if (v.cat) break;
      if (v !== me && v.alive && Math.hypot(v.x - me.x, v.y - me.y) > LOST) game.tow(v);
    }
  }

  /** While the hangar stands more of them come out of it. */
  private hatch(dt: number): void {
    const { me } = this.game;
    const shed = this.sites.find((s) => s.tag === 'shed');
    if (!shed?.alive || this.orders.tasks[this.at]?.tag !== 'base') return;
    if (Math.hypot(shed.x - me.x, shed.y - me.y) > SHED.near) return;
    this.shed -= dt;
    if (this.shed > 0) return;
    this.shed = SHED.every;
    this.hatched = this.hatched.filter((v) => v.alive);
    if (this.hatched.length >= SHED.most) return;
    const a = -Math.PI / 2;
    this.hatched.push(this.adds('cat-buggy', shed.x, shed.y - 96, a));
  }

  // ---- who sees whom, and what that does to them

  /** The dog nearest to a cat, no further off than so far: the driver, if there is not much in it. */
  nearest(v: Vehicle, most: number): Vehicle | null {
    let best: Vehicle | null = null;
    let least = most;
    for (const o of this.game.vehicles) {
      if (o.cat) break;
      if (!o.alive || o.safe > 0.6) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y) * (o === this.game.me ? 0.75 : 1);
      if (far < least) [best, least] = [o, far];
    }
    return best;
  }

  /** Whom a cat could shoot at now, if anybody: near enough, in the picture if it is the driver, and
   * not already shot at by too many others. */
  sees(v: Vehicle, on: Sight): Vehicle | null {
    const o = this.nearest(v, SEES.far);
    if (!o) return null;
    const mine = o === this.game.me;
    if (mine && (Math.abs(o.x - v.x) > SEES.x || Math.abs(o.y - v.y) > SEES.y)) return null;
    return on.fair(o) ? o : null;
  }

  /** The cat nearest to a dog, of those that fight. */
  foe(v: Vehicle, most: number): Vehicle | null {
    let best: Vehicle | null = null;
    let least = most;
    for (const o of this.game.vehicles) {
      if (!o.cat || !o.alive || o.asleep || o.name === 'cat-mouse') continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      if (far < least) [best, least] = [o, far];
    }
    return best;
  }

  /** What a gun turns to. */
  prey(v: Vehicle): Prey | null {
    if (v.cat) return this.nearest(v, v === this.king ? 1200 : SEES.far);
    let best: Prey | null = null;
    let least = Infinity;
    const weigh = (o: Prey, more: number): void => {
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      if (far > LOOKS.far) return;
      const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
      const score = off * 0.22 + far / 420 + more - (o === v.prey ? LOOKS.keeps : 0);
      if (score < least) [best, least] = [o, score];
    };
    for (const o of this.game.vehicles)
      if (o.cat && o.alive && !o.asleep && o.safe <= 0)
        weigh(o, o.name === 'cat-mouse' ? -0.15 : 0);
    for (const s of this.sites) if (s.alive) weigh(s, LOOKS.things);
    return best;
  }

  /** How much of the harm it could do a blow by one of them does to another. */
  bears(v: Vehicle, by: Vehicle | null): number {
    if (!by) return 1;
    if (!v.cat) {
      if (by.cat) return HARM.cats;
      return v === this.game.me && this.game.now(by) === v ? HARM.self : 0;
    }
    if (by.cat) return v === by ? 1 : HARM.own;
    return this.open(v, by) * (this.game.now(by) === this.game.me ? 1 : HARM.mates);
  }

  /** How much more than another in its place one feels what it is hit by: that is about the king. */
  open(v: Vehicle, by: Vehicle): number {
    if (v !== this.king) return 1;
    const theirs = by.cat || this.game.now(by) === this.game.me ? 1 : KING.mates;
    return theirs * (this.mittens?.dazed ? KING.dazed : 1);
  }

  power(v: Vehicle): number {
    return v.cat ? HARM.cats : HARM.mates;
  }

  // ---- what goes down

  /** Whether one that has had enough does not go up yet: the king takes his time. */
  holds(v: Vehicle, by: Vehicle | null): boolean {
    if (v !== this.king || this.falling < 0) return false;
    if (!this.falling) {
      this.falling = FALLS;
      this.felledBy = by;
      const { game } = this;
      this.mittens?.falls();
      game.noise('roar', v.x, v.y);
      game.behold(0.7);
    }
    return true;
  }

  /** Blast after blast, and then all of him. */
  private crumbles(dt: number, tick: number): void {
    const { game, king } = this;
    if (!king) return;
    this.falling -= dt;
    if (tick % 26 === 0) {
      const [a, far] = [game.roll() * Math.PI * 2, 14 + game.roll() * 44];
      const [x, y] = [king.x + Math.cos(a) * far, king.y + Math.sin(a) * far];
      game.blast(x, y, king.z + 14 + game.roll() * 60, 11 + game.roll() * 5, king);
    }
    if (this.falling > 0) return;
    this.falling = -1;
    game.wreck(king, this.felledBy);
    game.behold(1.1);
    for (const [i, r] of [34, 26, 26].entries())
      game.later(0.1 + i * 0.22, king.x + (i - 1) * 40, king.y + i * 14, king.z + 20, r, king);
    this.spill(king, 40, 2.2);
  }

  /** What somebody carried goes everywhere. */
  private spill({ x, y, z }: Vehicle, up: number, much: number): void {
    splash(this.game.fx, x, y, z + up, much);
    this.game.noise('splash', x, y);
  }

  /** One of them is gone. */
  felled(v: Vehicle, by: Vehicle | null): void {
    const { game } = this;
    if (!v.cat) {
      if (v !== game.me || this.over) return;
      this.lives--;
      if (this.lives > 0) return;
      this.over = 'lost';
      game.news.push({ text: 'THE CATS WIN THIS ONE', big: true, tone: 'bad' });
      return;
    }
    const mine = by !== null && !by.cat && game.now(by) === game.me;
    if (v.name === 'cat-truck') this.spill(v, 20, 0.9);
    if (mine) this.pays();
    this.counts(v.tag, GARAGE[v.name].name, mine);
  }

  /** What one gets for one of them: a rocket, and something in the tank. */
  private pays(): void {
    const { me } = this.game;
    this.downed++;
    me.rockets = Math.min(9, me.rockets + 1);
    me.boost = Math.min(1, me.boost + 0.35);
  }

  /** A building that was to go is gone. */
  razed(s: Solid, by: Vehicle | null): void {
    const mine = by !== null && !by.cat && this.game.now(by) === this.game.me;
    this.counts(s.tag, NAMES[s.model.name] ?? '', mine);
  }

  /** Say what went down, and how many are left if it was one of those that are to. */
  private counts(tag: string, name: string, mine: boolean): void {
    const { game } = this;
    const asked = this.orders.tasks.find((t) => t.tag === tag);
    if (!asked) {
      if (mine && name) game.news.push({ text: `${name} DOWN`, tone: 'good' });
      return;
    }
    const [gone, all] = this.done(asked);
    game.bark(game.me);
    game.behold(0.4);
    if (gone >= all) return;
    game.news.push({ text: `${name} DOWN: ${gone} OF ${all}`, tone: 'good' });
  }

  // ---- back on the road

  /** Where along the road a dog is put back: about where it was, with nobody near who would shoot at
   * it at once; the driver's mates where the driver does not look. */
  back(i: number): number {
    const { game, orders } = this;
    const { vehicles, race } = game;
    const { course } = game.world;
    const mine = vehicles[i] === game.me;
    const { s } = race.entries[mine ? i : vehicles.indexOf(game.me)]!;
    // nobody goes round a second time: how far they have come from where they set out
    const come = course.wrap(s - orders.start);
    const from = (come > course.length - 300 ? 0 : come) - (mine ? 0 : BACK.behind + i * 50);
    const near = (at: number): boolean => {
      const p = course.stand(course.wrap(orders.start + at));
      return vehicles.some(
        (o) => o.cat && o.alive && !o.asleep && Math.hypot(o.x - p.x, o.y - p.y) < BACK.room,
      );
    };
    let at = Math.max(0, from);
    for (let k = 0; mine && k < 14 && at > BACK.step && near(at); k++) at -= BACK.step;
    return course.wrap(orders.start + at);
  }
}

/** What their buildings are called. */
const NAMES: Readonly<Record<string, string>> = {
  'camp-gate': 'GATE',
  'camp-silo': 'MILK TANK',
  'camp-fish': 'ROCKET',
  'camp-hq': 'HEADQUARTERS',
  'camp-shed': 'HANGAR',
};
