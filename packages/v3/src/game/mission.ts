import { splash } from '../fx/cats';
import type { Orders, Task } from '../world/orders';
import type { Solid } from '../world/solid';
import { turn } from '../world/course';
import { General } from './boots';
import { FEELS, type Big } from './boss';
import { GARAGE, type Make } from './garage';
import type { Giant, Small } from './cats';
import type { Game, News } from './game';
import { King } from './king';
import { Mate, Scout } from './mates';
import { Lurker, mindOf, type Mind } from './minds';
import type { Sight } from './rival';
import { Train } from './train';
import type { Prey, Vehicle } from './vehicle';

/** How many dogs set out, and who comes along if they are not all driven by somebody: the first of
 * these that nobody drives. */
export const TROOP = 3;
const MATES: readonly Make[] = ['mule', 'skitter', 'wasp', 'bruiser', 'tank'];
/** How many vehicles there are to lose, by how many of them people drive. */
const HEARTS = [3, 5, 6] as const;
/** How much of the harm it could do a cat's round or rocket does, how much one of a mate's, what the
 * cats' own blasts do to them, and that of somebody who drives to themselves. */
const HARM = { cats: 0.36, mates: 0.5, own: 0.3, self: 0.35 } as const;
/** And how much of it the houses and buildings do that come down on somebody's head: there are many. */
export const FALLS = 0.4;
/** From how near a dog a cat is awake, one that lurks in a house, and beyond where they sleep again. */
const NEAR = { wakes: 690, lurks: 330, sleeps: 1080 } as const;
/** How far a cat sees, and how far to the side and up and down it sees somebody who drives: no
 * further than the picture shows. */
const SEES = { far: 440, big: 1200, x: 400, y: 262 } as const;
/** How far a dog's gun looks for something, and by how much rather it stays with what it has. */
const LOOKS = { far: 440, keeps: 0.14, things: 0.3 } as const;
/** From how far off one goes to something by the road. */
const BY_ROAD = 520;
/** How far from anybody awake a dog is put back, and how far behind whoever drives one of the
 * others. */
const BACK = { room: 250, step: 60, behind: 330 } as const;
/** How far a mate may fall behind before it is brought up again, out of the picture. */
const LOST = 760;
/** What comes out of a hangar, one every so many seconds while fewer than so many of them are about
 * and somebody is near, and how far in front of it. */
const SHED = { every: 8, most: 2, near: 760, out: 96 } as const;
/** Seconds until nothing of one that is gone for good lies about as part of it any more. */
const SWEPT = 3;
/** Seconds from one thing being done to the next being asked for; longer before the big one, and
 * what goes on meanwhile: the ground shakes, an alarm, and there it is. */
const PAUSE = 2.4;
const RUMBLES = { for: 4.8, first: 3.6, again: 2.6, alarm: 2.2, there: 1.5 } as const;
/** What one went by is this much further off than it is: one looks ahead first. */
const BEHIND = 2500;
/** Once it is won the cats that are still about go up one after another, so many of them, one every
 * so many seconds. */
const LAST = { most: 9, first: 0.7, every: 0.27, far: 900 } as const;

/** Who sits in the big ones; what the others do is in minds.ts. */
const BIGS: Readonly<Record<Giant, new (game: Game, v: Vehicle) => Big>> = {
  'cat-king': King,
  'cat-rig': Train,
  'cat-boots': General,
};
const giant = (cat: string): cat is Giant => cat in BIGS;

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

/** Seconds the picture stays with the big one once it has gone up. */
const STAYS = 2.4;

/** Something that is to go: what it is to the mission, and how high it stands. */
export type Target = Prey & { readonly tag: string; readonly high: number };

/**
 * What goes on in a world nobody races in: the cats at their posts, who wakes when somebody comes
 * near, one task after another, and how it ends. The vehicles the dogs may lose are those that
 * people drive, for all of them together: the others are always back.
 */
export class Mission {
  /** How many vehicles they had to lose when they set out, and how many they still have. */
  readonly hearts: number;
  lives: number;
  /** How much of what one of them does to the big one counts: less when there are more people, so
   * that it lasts about as long. */
  readonly share: number;
  over: 'won' | 'lost' | null = null;
  /** Seconds since they set out, and since it was over. */
  clock = 0;
  after = 0;
  /** Which task it is at; between two of them, how many seconds until the next is asked for. */
  private at = 0;
  private pause = 0;
  private readonly sites: readonly Site[];
  /** The cats that are to go, those that come later among them. */
  private wanted: Vehicle[] = [];
  private readonly totals = new Map<string, number>();
  /** The one it ends with. */
  big: Big | null = null;
  private shed = 3;
  private hatched: Vehicle[] = [];
  /** Those nobody knows of yet, in houses. */
  private readonly lurking = new Set<Vehicle>();
  private readonly told = new Set<string>();

  constructor(
    private readonly game: Game,
    readonly orders: Orders,
    /** How many of the dogs people drive. */
    people = 1,
  ) {
    const { world } = game;
    this.lives = this.hearts = HEARTS[Math.min(people, HEARTS.length) - 1]!;
    const all = (n: number): number => n + Math.max(0, TROOP - n) * FEELS.mates;
    this.share = all(1) / all(people);
    this.sites = world.marked.map((s) => new Site(s, world.height(s.x, s.y)));
  }

  // ---- who is there

  mates(crew: readonly Make[]): Make[] {
    return MATES.filter((m) => !crew.includes(m)).slice(0, Math.max(0, TROOP - crew.length));
  }

  mate(i: number): Mind {
    return new Mate(this.game, i);
  }

  /** Every cat at its post, asleep until somebody comes. */
  post(): void {
    const { game } = this;
    for (const [i, { cat, x, y, a, tag = '', later, lurks }] of game.world.cats.entries()) {
      const v = game.build(cat, x, y, a);
      v.asleep = true;
      v.tag = tag;
      if (later) this.hides(v);
      if (lurks) this.lurking.add(v);
      if (!giant(cat)) {
        game.enlist(v, lurks ? new Lurker(game, cat, i) : mindOf(cat, game, v, i));
        continue;
      }
      this.big = new BIGS[cat](game, v);
      game.enlist(v, this.big);
      this.big.brings();
    }
    this.wanted = game.vehicles.filter((v) => v.cat && v.tag);
    this.totals.clear();
    for (const t of this.targets()) this.totals.set(t.tag, (this.totals.get(t.tag) ?? 0) + 1);
  }

  /** Its time has not come yet: nobody sees it, and nothing hurts it. */
  hides(v: Vehicle): void {
    v.away = true;
    v.dead = 0;
  }

  /** One more of them, out of nowhere with a puff: where one that is gone for good was, if any. */
  adds(cat: Small, x: number, y: number, a: number): Vehicle {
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

  /** How much is left of the big one, 0 to 1, once it is there. */
  get boss(): number | null {
    return this.over ? null : (this.big?.left ?? null);
  }

  /** The big one, where the picture is to be of both it and the driver. */
  get stands(): Vehicle | null {
    return this.big?.stands ?? null;
  }

  /** The big one as it comes apart, and for a moment after: nobody is to miss the end of it. */
  get falls(): Vehicle | null {
    const { big, after } = this;
    return big && !big.v.away && big.gone && after < STAYS ? big.v : null;
  }

  /** The task to be shown: what was just done is looked at for a moment. */
  get shown(): Task {
    const { tasks } = this.orders;
    return tasks[this.at - (this.pause > 0 || this.over === 'won' ? 1 : 0)]!;
  }

  /** Whether the big one sees stars. */
  get dazed(): boolean {
    return this.big?.dazed ?? false;
  }

  /** What there is a bone for, and whether the driver has it: it is done, soon, and without the
   * loss of a vehicle. */
  get bones(): readonly [boolean, boolean, boolean] {
    const won = this.over === 'won';
    return [won, won && this.clock <= this.orders.quick, won && this.lives === this.hearts];
  }

  /** How far it is along the road from one place to another, less than 0 for back: the shorter way
   * round, but where the road ends nobody goes past its end. */
  private along(from: number, to: number): number {
    const { course } = this.game.world;
    if (this.orders.round) return course.gap(from, to);
    return this.come(to) - this.come(from);
  }

  /** How far a place along the road is from where they set out. */
  private come(s: number): number {
    const { course } = this.game.world;
    const come = course.wrap(s - this.orders.start);
    // a little way behind it, and not nearly round
    return come > course.length - 300 ? come - course.length : come;
  }

  /** Where to go for what is to be done next: along the road for as long as that is far off. */
  lead(v: Vehicle): { readonly x: number; readonly y: number } | null {
    const to = this.next(v);
    if (!to || !v.near || Math.hypot(to.x - v.x, to.y - v.y) < BY_ROAD) return to;
    const { course } = this.game.world;
    const there = course.near(to.x, to.y);
    if (!there) return to;
    const on = Math.sign(this.along(v.spot.s, there.s));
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
      const gap = there ? this.along(v.spot.s, there.s) : 0;
      // what one went by is further than what is to come
      const way = there ? (gap > 0 ? gap : BEHIND - gap) : far;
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
      const was = this.after;
      this.after += dt;
      if (this.over === 'won') this.last(was);
      return;
    }
    this.clock += dt;
    if (tick % 16 === 0) this.wake();
    if (tick % 48 === 7) this.gather();
    this.big?.step(dt, tick);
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
    this.pause = next.comes ? RUMBLES.for : PAUSE;
    if (task.gives) for (const v of game.people) game.give(v, task.gives);
    // nobody meets the big one with a wheel off
    if (next.comes) for (const v of game.vehicles) if (!v.cat && v.alive) game.give(v, 'repair');
  }

  private won(task: Task): void {
    const { game } = this;
    this.over = 'won';
    // they come to rest where they are
    game.rest(() => new Scout(game, 0));
    game.news.push({ text: task.done, big: true, tone: 'good' });
    game.noise('finish', game.me.x, game.me.y);
    for (const v of game.vehicles) {
      if (v.cat || !v.alive) continue;
      game.fx.confetti(v.x, v.y, v.z + 40, 70);
      game.bark(v);
    }
  }

  /** The rest of them go up, one after another: those that are near enough to be seen. */
  private last(was: number): void {
    const { game, after } = this;
    const { people, vehicles } = game;
    const n = Math.floor((after - LAST.first) / LAST.every);
    if (after < LAST.first || n >= LAST.most || n === Math.floor((was - LAST.first) / LAST.every))
      return;
    let near: Vehicle | null = null;
    let least: number = LAST.far;
    for (const v of vehicles) {
      if (!v.cat || !v.alive) continue;
      const far = Math.min(...people.map((o) => Math.hypot(v.x - o.x, v.y - o.y)));
      if (far < least) [near, least] = [v, far];
    }
    if (near) game.wreck(near, null);
  }

  /** The ground shakes, and there it is, the big one. */
  private rumbles(dt: number): void {
    const { game, big, orders } = this;
    const was = this.pause;
    this.pause -= dt;
    const comes = orders.tasks[this.at]?.comes;
    if (!big || !comes) return;
    const at = (t: number): boolean => was > t && this.pause <= t;
    const { x, y } = game.me;
    if (this.pause < RUMBLES.first && Math.floor(was * 9) !== Math.floor(this.pause * 9))
      game.fx.jolt(x, y, 1.6);
    if (at(RUMBLES.first) || at(RUMBLES.again)) game.noise('rumble', x, y);
    if (at(RUMBLES.alarm)) game.noise('alarm', x, y);
    if (!at(RUMBLES.there)) return;
    big.comes();
    game.news.push({ text: comes, big: true, tone: 'bad' });
  }

  /** Whatever of their buildings is called that comes down at once. */
  razes(tag: string): void {
    for (const s of this.sites)
      if (s.tag === tag && s.alive) this.game.ruins.batter(s.s, 1e6, null);
  }

  /** Those near a dog are awake, those far from all of them sleep. */
  private wake(): void {
    const { vehicles } = this.game;
    for (const v of vehicles) {
      // the big one is never tired
      if (!v.cat || !v.alive || this.big?.owns(v)) continue;
      let near = Infinity;
      for (const o of vehicles) {
        if (o.cat) break;
        if (o.alive) near = Math.min(near, Math.hypot(o.x - v.x, o.y - v.y));
      }
      // one in a house waits until somebody is in front of it, or shoots at it through the wall
      const lurks = this.lurking.has(v) && !v.strain;
      if (near < (lurks ? NEAR.lurks : NEAR.wakes)) {
        v.asleep = false;
        this.lurking.delete(v);
      } else if (near > NEAR.sleeps && !v.asleep) {
        v.asleep = true;
        v.vx = v.vy = v.spin = 0;
      }
    }
  }

  /** The others are never far: one that was left behind is brought up where nobody looks. */
  private gather(): void {
    const { game } = this;
    for (const v of game.vehicles) {
      if (v.cat) break;
      if (v.driven || !v.alive) continue;
      const o = game.nearest(v.x, v.y);
      if (o.alive && Math.hypot(v.x - o.x, v.y - o.y) > LOST) game.tow(v);
    }
  }

  /** While the hangar stands more of them come out of it. */
  private hatch(dt: number): void {
    const tag = this.task?.hatch;
    const shed = tag && this.sites.find((s) => s.tag === tag && s.alive);
    if (!shed) return;
    const near = ({ x, y }: Vehicle): boolean => Math.hypot(shed.x - x, shed.y - y) <= SHED.near;
    if (!this.game.people.some(near)) return;
    this.shed -= dt;
    if (this.shed > 0) return;
    this.shed = SHED.every;
    this.hatched = this.hatched.filter((v) => v.alive);
    if (this.hatched.length >= SHED.most) return;
    const { m } = shed.s;
    const a = Math.atan2(m[1]!, m[0]!);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    this.hatched.push(this.adds('cat-buggy', shed.x + c * SHED.out, shed.y + s * SHED.out, a));
  }

  // ---- who sees whom, and what that does to them

  /** The dog nearest to a cat, no further off than so far: somebody who drives, if there is not much
   * in it. */
  nearest(v: Vehicle, most: number): Vehicle | null {
    let best: Vehicle | null = null;
    let least = most;
    for (const o of this.game.vehicles) {
      if (o.cat) break;
      if (!o.alive || o.safe > 0.6) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y) * (o.driven ? 0.75 : 1);
      if (far < least) [best, least] = [o, far];
    }
    return best;
  }

  /** Whom a cat could shoot at now, if anybody: near enough, in the picture if it is somebody who
   * drives, and not already shot at by too many others. */
  sees(v: Vehicle, on: Sight): Vehicle | null {
    const o = this.nearest(v, SEES.far);
    if (!o) return null;
    if (o.driven && (Math.abs(o.x - v.x) > SEES.x || Math.abs(o.y - v.y) > SEES.y)) return null;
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
    if (v.cat) return this.nearest(v, this.big?.owns(v) ? SEES.big : SEES.far);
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
      return v.driven && this.game.now(by) === v ? HARM.self : 0;
    }
    if (by.cat) return v === by ? 1 : HARM.own;
    return this.open(v, by) * (by.driven ? 1 : HARM.mates);
  }

  /** How much more than another in its place one feels what it is hit by. */
  open(v: Vehicle, by: Vehicle): number {
    const { big } = this;
    return big?.owns(v) ? big.feels(v, by) : 1;
  }

  power(v: Vehicle): number {
    return v.cat ? HARM.cats : HARM.mates;
  }

  // ---- what goes down

  /** Whether one that has had enough does not go up yet: the big one takes its time. */
  holds(v: Vehicle, by: Vehicle | null): boolean {
    return this.big?.holds(v, by) ?? false;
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
      if (!v.driven || this.over) return;
      this.lives--;
      if (this.lives > 0) return;
      this.over = 'lost';
      game.news.push({ text: 'THE CATS WIN THIS ONE', big: true, tone: 'bad' });
      return;
    }
    this.big?.loses?.(v, by);
    if (v.name === 'cat-truck') this.spill(v, 20, 0.9);
    if (v.name !== 'cat-mouse') game.bark(v, 0.9);
    if (by?.driven) this.pays(game.now(by));
    this.counts(v.tag, `${GARAGE[v.name].name} DOWN`, this.mine(by));
  }

  /** Whether it was the one who drives here. */
  private mine(by: Vehicle | null): boolean {
    return by !== null && !by.cat && this.game.now(by) === this.game.me;
  }

  /** What one gets for one of them: a rocket, and something in the tank. */
  private pays(v: Vehicle): void {
    v.rockets = Math.min(9, v.rockets + 1);
    v.boost = Math.min(1, v.boost + 0.35);
  }

  /** A building that was to go is gone. */
  razed(s: Solid, by: Vehicle | null): void {
    this.counts(s.tag, GONE[s.model.name] ?? '', this.mine(by));
  }

  /** Say what went down, and how many of them if it was one of those that are to. */
  private counts(tag: string, says: string, mine: boolean): void {
    const { game } = this;
    const asked = this.orders.tasks.find((t) => t.tag === tag);
    if (!asked) {
      if (mine && says) game.news.push({ text: says, tone: 'good' });
      return;
    }
    const [gone, all] = this.done(asked);
    game.bark(game.me);
    game.behold(0.4);
    if (gone >= all) return;
    game.news.push({ text: `${says}: ${gone} OF ${all}`, tone: 'good' });
  }

  // ---- back on the road

  /** Where along the road a dog is put back: about where it was, with nobody near who would shoot at
   * it at once; those nobody drives where the ones do not look who do. */
  back(i: number): number {
    const { game, orders } = this;
    const { vehicles } = game;
    const { course } = game.world;
    const v = vehicles[i]!;
    const mine = v.driven;
    const { s } = game.entry(mine ? v : game.nearest(v.x, v.y));
    const near = (at: number): boolean => {
      const p = course.stand(course.wrap(orders.start + at));
      return vehicles.some(
        (o) => o.cat && o.alive && !o.asleep && Math.hypot(o.x - p.x, o.y - p.y) < BACK.room,
      );
    };
    // how far they have come from where they set out: where the road ends nobody is put back
    // before its beginning
    const least = orders.round ? -Infinity : 0;
    let at = Math.max(least, this.come(s) - (mine ? 0 : BACK.behind + i * 50));
    for (let k = 0; mine && k < 14 && at > least + BACK.step && near(at); k++) at -= BACK.step;
    return course.wrap(orders.start + at);
  }
}

/** What is said when one of their buildings is gone. */
const GONE: Readonly<Record<string, string>> = {
  'camp-gate': 'GATE DOWN',
  'camp-silo': 'MILK TANK DOWN',
  'camp-fish': 'ROCKET DOWN',
  'camp-hq': 'HEADQUARTERS DOWN',
  'camp-shed': 'HANGAR DOWN',
  'camp-dairy': 'DAIRY DOWN',
  'camp-cage': 'CAGE OPEN',
};
