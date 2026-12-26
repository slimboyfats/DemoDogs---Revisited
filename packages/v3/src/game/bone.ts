import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { glints } from '../fx/arena';
import { quake } from '../fx/cats';
import { BoneLook } from './bone-look';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Throw } from './throws';
import type { Vehicle } from './vehicle';
import type { Coming } from './wonder';

/** When they come: the first one so many seconds after the start, the next so many after one is home or
 * gone, and none with fewer seconds left than that. Less of `rests`: there is always one, and nobody has
 * a moment to gather anything. How long one falls, and from how high. */
export const COMES = { first: 8, rests: 8, last: 12, takes: 5.2, from: 1100 } as const;
/** What one is worth: home with it, so many cubes at one go. Where nobody has a home there are so many in
 * it, and whoever has it gets so many of them a second. That is about a seventh of all one has in the end, either
 * way. (Nobody wins by it there, at 25, 60 or 90 a second: most likely as whoever has more loses more.) */
export const WORTH = { teams: 2000, solo: 900, each: 60 } as const;
/** Where it comes down: no further off the middle than that, with so much room about it. Of so many such places it
 * is the one that whoever drives gets to in just about so many seconds, at such a speed; and the others in no more,
 * which counts for `others` as much: it is where all of them meet. */
const PLACE = {
  teams: { x: 130, y: 1450 },
  solo: { x: 1500, y: 1250 },
  ...{ room: 120, tries: 24, fast: 380, takes: 4.4, others: 0.3 },
} as const;
/** For so many seconds one is out at the most: after that it goes to pieces where it is, and what it was
 * made of is for whoever is there. */
const LASTS = 40;
/** One has it from so near on, beside one's own hull, and if one is no higher up than so. It leaps at people, as
 * blocks do: a thumb goes by what it means by about that much, and on the moon most of them leapt past it. */
const GRIP = { near: 26, people: 90, high: 120 } as const;
/** Whoever has it is so much slower, if nobody drives them: that is what gives the others a chance. People do not
 * need that: they lost four out of five with it. */
const HEAVY = 0.85;
/** It comes off whoever was struck for such a part of what they carry, all in all, as a laser burns on and
 * one rocket comes after another; and so much of that is forgotten with each second. Whoever did it has it
 * right away if they are that near; else it lies there for anybody. */
const OFF = { part: 0.1, heals: 0.12, near: 190 } as const;
/** How it changes hands: in so many seconds, and how high it goes. Or it lies so far off, after some more. And what a
 * mate has fetched goes to whoever it did that for `fast`, and up by so much for each block of the way: one sees it
 * come. */
const FLIES = {
  ...{ takes: 0.42, up: 70, least: 130, most: 230, lies: 0.8, high: 130 },
  ...{ fast: 900, arcs: 0.3 },
} as const;
/** For so many seconds nobody can take it off whoever has just got it, and for so many those cannot have it
 * who have just lost it: or it goes to and fro between two of them. Nothing at all is done to one of the people
 * for so long: all that were on the way there come flying at them at that very moment. */
const HOLDS = { keeps: 1.2, barred: 1.5, safe: 2 } as const;
/** What those that nobody drives see in it, in cubes: as it lies there; and on somebody else, on top of what
 * that one carries: less of it on people, as those are worth more to them anyway. How much sooner than it is down they are there at the most, in seconds. */
const SEEMS = { lies: 800, held: 900, people: 450, early: 0.7, fast: 400 } as const;
/** Where people are on one side only it is theirs to play for. Their mates leave it to them if one of them is on the
 * way there, that fast or right beside it, and not so many blocks further off than they are, and see to the
 * others instead; but not if one of those is nearer by so much, as then it would be gone. And those come so much
 * later than they could, in seconds. */
const LEAVES = { within: 600, fast: 120, near: 260, lost: 150, late: 0.6 } as const;

/** From so near on whoever is on the way there is about to get it. */
const SEEKS = 900;
/** All of the others are after whoever has it, so that one is told who comes at them, if it is that fast, and so
 * many seconds before they are there. */
const CHASED = { from: 140, soon: 1.5 } as const;
/** Whoever has it is on the way home, so the others do not run after them but cut them off: that is how fast both of
 * them are, and no nearer to the dome than so. From so near on one goes for them as for anybody. Nobody gets to them
 * in time from further off than that, or with so much more than their way to go to where they are at home. */
const CUTS = { fast: 470, least: 380, before: 60, from: 420, most: 1700, sooner: 1.12 } as const;

const STATES = ['none', 'comes', 'lies', 'held', 'flies'] as const;

/**
 * The golden bone: one at a time, for all to see from anywhere, and worth more than anything else there is.
 * It comes down near the middle, whoever drives into it has it on the roof, and it is off again only by a
 * hard smash or a shot, as everything is that one carries. Home with it! Where nobody has a home it pays for
 * as long as one holds it.
 */
export class Bone {
  state: (typeof STATES)[number] = 'none';
  /** Whoever has it, also while it is out there with all they threw. */
  holder: Vehicle | null = null;
  /** Where it is: on somebody's roof, on its way or on the ground; how far round it has turned. */
  x = 0;
  y = 0;
  z = 0;
  a = 0;
  /** For how many seconds it has been like that, and out at all. */
  t = 0;
  age = 0;
  /** With how many seconds left in the round the next one is due. */
  next: number;
  /** How many of them each side has at home. */
  readonly home = [0, 0];
  /** How many cubes there are left in it, where it pays. */
  private pays = 0;
  private drips = 0;
  /** How much whoever has it was struck. */
  private sore = 0;
  /** Where it flies from and to; or to whom; or with what. */
  private from = [0, 0, 0] as [number, number, number];
  private to: { readonly x: number; readonly y: number } | null = null;
  private pile: Throw | null = null;
  /** How far it is thrown to somebody. */
  private far = 0;
  /** Until when somebody cannot have it who has just lost it. */
  private readonly barred = new WeakMap<Vehicle, number>();
  /** What became of them in this round, for whoever wants to know; and how often whoever drives here had it. */
  readonly told = { comes: 0, taken: 0, lost: 0, home: 0, burst: 0 };
  mine = 0;
  private readonly look: BoneLook;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {
    this.next = bout.left - COMES.first;
    this.look = new BoneLook(game, bout, this);
  }

  /** Whether there is one: from the moment it sets out until it is home or gone. */
  get out(): boolean {
    return this.state !== 'none';
  }

  /** Whether nobody has it, and it can be had. */
  get free(): boolean {
    return (
      this.state === 'comes' ||
      this.state === 'lies' ||
      (this.state === 'flies' && this.to !== null && !('load' in this.to))
    );
  }

  /** Whether whoever drives here is to go for it: nobody has it, or one of the others whom they can stop yet. */
  get calls(): boolean {
    const { holder, bout, game } = this;
    if (!holder) return this.out;
    return bout.foes(game.me, holder) && this.stops(game.me, holder);
  }

  /** Whether somebody gets to whoever has it before those are home. */
  private stops(v: Vehicle, o: Vehicle): boolean {
    const home = this.bout.home(o);
    const far = Math.hypot(o.x - v.x, o.y - v.y);
    if (!home || far < CUTS.from) return true;
    const way = Math.hypot(home.x - o.x, home.y - o.y) - home.r;
    return far < CUTS.most && Math.hypot(home.x - v.x, home.y - v.y) - home.r < way * CUTS.sooner;
  }

  /** How much somebody shines (`Renderer.flash`): whoever has just got it, for as long as nothing can be done to
   * them. */
  shines(v: Vehicle): number {
    return v === this.holder && v.safe > 0 ? this.look.glows(v.safe) : 0;
  }

  /** How high over the ground what one sees of it goes. */
  get top(): number {
    return this.look.top;
  }

  /** What part of its speed somebody has. */
  pace(v: Vehicle): number {
    return v === this.holder && !this.pile && !v.driven ? HEAVY : 1;
  }

  /** What it is worth at home to whoever has it. */
  worth(v: Vehicle): number {
    return v === this.holder && this.bout.teams ? WORTH.teams : 0;
  }

  // ---- so many seconds on

  step(dt: number): void {
    const { bout, state } = this;
    this.t += dt;
    this.a = (this.a + dt * 2.4) % (Math.PI * 2);
    if (bout.over) return;
    if (state === 'none') {
      if (bout.left <= this.next && this.may()) this.begins();
      return;
    }
    this.age += dt;
    this.sore = Math.max(0, this.sore - OFF.heals * dt);
    if (state === 'comes') this.falls();
    else if (state === 'lies') this.lies();
    else if (state === 'flies') this.flies();
    if (this.state === 'held') this.rides(dt);
    if (this.age > LASTS && (this.state === 'lies' || this.state === 'held')) this.bursts();
  }

  /** Whether one may set out now: there is time for it, nothing else that is great goes on, and that has
   * had its turn since the last one. */
  private may(): boolean {
    const { bout } = this;
    return bout.left > COMES.last && !bout.twists.on && bout.stage.again;
  }

  /** The next one is on its way: as near to the one side as to the other, or nearer to whichever is behind. */
  private begins(): void {
    const { game, bout } = this;
    const off = PLACE[bout.rules];
    let [x, y, least] = [0, 0, Infinity];
    for (let k = 0; k < PLACE.tries; k++) {
      const u = bout.evens.bone + (game.roll() * 2 - 1) * off.x;
      const w = (game.roll() * 2 - 1) * off.y;
      const far = this.late(u, w);
      if (far < least && this.room(u, w, PLACE.room)) [x, y, least] = [u, w, far];
    }
    [this.x, this.y, this.z] = [x, y, COMES.from];
    [this.holder, this.pile, this.to, this.age, this.sore] = [null, null, null, 0, 0];
    this.pays = WORTH.solo;
    this.now('comes');
    game.noise('whistle', x, y, 1);
    game.noise('prize', game.me.x, game.me.y, 0.8);
    // the first one is told in words: from then on its light, that sound and the arrow say so
    if (!this.told.comes++) game.news.push({ text: 'GOLDEN BONE!', big: true, tone: 'good' });
  }

  /** Somebody who never saw one has it out of a present (present.ts): it leaps on to them from there. */
  springs(from: Vec3, v: Vehicle): void {
    if (this.out) return;
    [this.x, this.y, this.z] = this.from = [...from];
    [this.holder, this.pile, this.to, this.age, this.sore] = [null, null, v, 0, 0];
    this.pays = WORTH.solo;
    this.told.comes++;
    this.now('flies');
  }

  /** By how many seconds those who drive are too late there, or too early: of each side the one that is the
   * nearest; and the others too late. */
  private late(x: number, y: number): number {
    const { game, bout } = this;
    const by = new Map<number, number>();
    let n = 0;
    for (const v of game.vehicles) {
      const k = bout.teams ? v.team : game.who(v);
      const t = v.alive ? Math.hypot(v.x - x, v.y - y) / PLACE.fast : 9;
      if (v.driven) by.set(k, Math.min(by.get(k) ?? 9, t));
      else n += PLACE.others * Math.max(0, t - PLACE.takes);
    }
    for (const t of by.values()) n += Math.abs(t - PLACE.takes);
    return n;
  }

  /** Whether nothing stands about a place that one cannot drive over. */
  private room(x: number, y: number, r: number): boolean {
    const { game, bout } = this;
    let free = bout.arena.inside(x, y) > r && !bout.great?.keeps?.(x, y);
    if (free)
      game.world.near(x, y, r, (s) => {
        if (s.model.kind.hold === 'fixed') free = false;
      });
    return free;
  }

  private now(state: Bone['state']): void {
    [this.state, this.t] = [state, 0];
  }

  private falls(): void {
    const { game, x, y } = this;
    const k = Math.min(1, this.t / COMES.takes);
    this.z = COMES.from * (1 - k * k);
    if (k < 1) return;
    this.z = 0;
    this.now('lies');
    const { world, fx } = game;
    this.bout.scrap.wake(x, y, 60);
    this.bout.scrap.blast(x, y, 0, 22, null);
    quake(fx, x, y, 0, 22, world.land.top(x, y));
    fx.jolt(x, y, 6);
    world.gust(x, y, 20, game.time);
    game.noise('land', x, y, 1);
    this.lies();
  }

  /** Whoever is the nearest to it has it. */
  private lies(): void {
    const { game, x, y } = this;
    if (game.chance() < 0.4) glints(game.fx, x, y, 30, 120);
    let is: Vehicle | null = null;
    let least = Infinity;
    for (const v of game.vehicles) {
      if (!v.alive || v.away || v.taken || v.z > GRIP.high) continue;
      if (game.time < (this.barred.get(v) ?? 0)) continue;
      const [dx, dy] = [x - v.x, y - v.y];
      const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
      const { long, wide } = v.spec.hull;
      const [u, w] = [
        Math.max(0, Math.abs(dx * c + dy * s) - long),
        Math.max(0, Math.abs(dy * c - dx * s) - wide),
      ];
      const far = Math.hypot(u, w);
      if (far < (v.driven ? GRIP.people : GRIP.near) && far < least) [is, least] = [v, far];
    }
    if (is) this.takes(is);
  }

  /** Somebody has it now. Whoever was left alone for a moment before is so no longer. */
  private takes(v: Vehicle): void {
    const { game } = this;
    this.holder = v;
    v.safe = v.driven ? HOLDS.safe : 0;
    this.sore = this.drips = 0;
    [this.pile, this.to] = [null, null];
    this.told.taken++;
    this.now('held');
    const { me } = game;
    game.noise('snatch', v.x, v.y, 1);
    this.look.taken(v);
    if (v !== me) return;
    game.noise('prize', v.x, v.y);
    [game.fx.shake, game.felt] = [game.fx.shake + 3, Math.max(game.felt, 0.8)];
    // once is enough: from then on the arrow says so
    if (this.mine++) return;
    game.news.push({
      text: this.bout.teams ? 'BRING IT HOME!' : 'HOLD ON TO IT!',
      big: true,
      tone: 'good',
    });
  }

  /** On somebody's roof: home with it, or it pays as long as they have it. */
  private rides(dt: number): void {
    const { bout, holder: v } = this;
    if (!v) return;
    if (!v.alive || v.away) {
      this.off(v, null);
      return;
    }
    const { out } = v.load!;
    if (out) {
      // it goes with all that one threw (`thrown`)
      this.pile = out as Throw;
      this.now('flies');
      return;
    }
    this.on(v);
    if (bout.teams) {
      if (bout.domed(v, v.x, v.y)) this.brings(v);
      return;
    }
    this.drips += dt * WORTH.each;
    for (; this.drips >= 1 && this.pays > 0; this.drips--) this.drip(v);
    if (this.pays <= 0) this.gone();
  }

  /** It is where that one is, over all that it carries. */
  private on(v: Vehicle): void {
    [this.x, this.y, this.z] = [v.x, v.y, v.z + this.over(v)];
  }

  /** How high over somebody's feet it stands. */
  over(v: Vehicle): number {
    return Math.max(v.high, v.load?.box[3] ?? 0);
  }

  /** One cube of it is for whoever has it. */
  private drip(v: Vehicle): void {
    const { game, bout, x, y, z } = this;
    this.pays--;
    const wild = (): number => (game.roll() - 0.5) * 160;
    bout.scrap.throws(
      [x, y, z + 20],
      [v.vx * 0.8 + wild(), v.vy * 0.8 + wild(), 90 + game.roll() * 90],
      game.roll() > 0.3 ? M.gold : M.goldLight,
      undefined,
      0.06 + game.roll() * 0.12,
      -1,
      game.who(v),
    );
  }

  /** On its way: with all that somebody threw, to whoever struck it off, or to where it will lie. */
  private flies(): void {
    const { game, pile, to, holder, t } = this;
    if (pile) {
      const v = holder!;
      [this.x, this.y, this.z] = [pile.x, pile.y, pile.z];
      if (v.alive && v.load?.out === pile) return;
      // it is back on that one's roof, or that one is gone
      this.pile = null;
      if (v.alive) this.now('held');
      else this.off(v, null);
      return;
    }
    if (!to) return;
    const on = 'load' in to ? (to as Vehicle) : null;
    if (on && (!on.alive || on.away)) {
      this.lands(on.x, on.y);
      return;
    }
    const takes = Math.max(FLIES.takes, this.far / FLIES.fast);
    const k = Math.min(1, t / (on ? takes : FLIES.lies));
    const end = on ? on.z + this.over(on) : 0;
    const [fx, fy, fz] = this.from;
    const up = Math.sin(k * Math.PI) * (on ? FLIES.up + this.far * FLIES.arcs : FLIES.high);
    [this.x, this.y, this.z] = [
      fx + (to.x - fx) * k,
      fy + (to.y - fy) * k,
      fz + (end - fz) * k + up,
    ];
    if (k < 1) return;
    if (on) this.takes(on);
    else {
      this.now('lies');
      game.noise('land', this.x, this.y, 0.5);
      game.fx.jolt(this.x, this.y, 2);
    }
  }

  /** Nobody has it: it comes down there. */
  private lands(x: number, y: number): void {
    this.from = [this.x, this.y, this.z];
    this.to = { x, y };
    this.now('flies');
  }

  // ---- how one loses it

  /** Somebody who has it was struck by another one, for such a part of what they carry; `pulls`: it goes to
   * that one from wherever they are, as it hangs on their chain. */
  struck(v: Vehicle, by: Vehicle, part: number, pulls = false): void {
    if (v !== this.holder || this.bout.over) return;
    if (this.t < HOLDS.keeps && !this.pile) return;
    this.sore += part;
    if (this.sore < OFF.part) return;
    this.off(v, by, pulls);
  }

  /** It is off somebody: whoever did that has it if they are near, else it lies there. */
  off(v: Vehicle, by: Vehicle | null, pulls = false): void {
    if (v !== this.holder) return;
    const { game, bout } = this;
    const { me } = game;
    this.barred.set(v, game.time + HOLDS.barred);
    if (!this.pile) this.on(v);
    const off = (o: Vehicle): number => Math.hypot(o.x - this.x, o.y - this.y);
    // what a mate gets who keeps by somebody it fetches for them
    const whom = by && bout.wings.of(game.who(by));
    const near = whom?.alive ? whom : by?.alive && (pulls || off(by) < OFF.near) ? by : null;
    this.far = whom && near === whom ? off(whom) : 0;
    [this.holder, this.pile, this.sore] = [null, null, 0];
    this.told.lost++;
    this.from = [this.x, this.y, this.z];
    this.to = near ?? this.beside(v, by);
    this.now('flies');
    this.look.off(this.from);
    game.noise('snatch', v.x, v.y, 1);
    // (it tells them that it has it)
    if (this.far) game.bark(by!, 1, 'yip');
    if (v === me)
      game.news.push({
        text: near ? `${game.called(near)} TOOK THE BONE` : 'YOU LOST THE BONE',
        big: true,
        tone: 'bad',
      });
    else if (near && !bout.foes(near, me) && near !== me)
      // (whoever has it says so by its light)
      game.noise('prize', me.x, me.y, 0.4);
  }

  /** Where it comes to lie: on beyond whoever lost it, seen from whoever struck them, where there is room. */
  private beside(v: Vehicle, by: Vehicle | null): { x: number; y: number } {
    const { game, bout } = this;
    const way = by ? Math.atan2(v.y - by.y, v.x - by.x) : game.roll() * Math.PI * 2;
    for (let k = 0; k < 9; k++) {
      const a = way + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.6 + (game.roll() - 0.5) * 0.7;
      const far = FLIES.least + game.roll() * (FLIES.most - FLIES.least);
      const [x, y] = [this.x + Math.cos(a) * far, this.y + Math.sin(a) * far];
      const home = bout.arena.homes.some((h) => Math.hypot(h.x - x, h.y - y) < h.r + 30);
      if (!home && this.room(x, y, 46)) return { x, y };
    }
    return { x: v.x, y: v.y };
  }

  // ---- how it ends

  /** What somebody threw is home, and that was with it. */
  thrown(t: Throw): void {
    if (this.pile === t || (this.holder === t.by && this.state === 'held')) this.brings(t.by);
  }

  /** It is home: all of it goes up to what is there already. */
  private brings(v: Vehicle): void {
    const { game, bout } = this;
    const p = bout.planets[v.team]!;
    // it is worth as much at any time: the end would hang on nothing else
    const n = WORTH.teams / bout.times;
    for (let i = 0; i < n; i++)
      p.takes(this.x, this.y, this.z + 20, i % 4 ? M.gold : M.goldLight, (i * 37) & 255);
    this.home[v.team]!++;
    this.told.home++;
    bout.crowns(v, n);
    this.look.home(p);
    if (v === game.me) [game.fx.shake, game.felt] = [game.fx.shake + 4, 1];
    this.gone();
  }

  /** Nobody got it home in all that time: it goes to pieces, for whoever is there. */
  private bursts(): void {
    const { game, bout, x, y } = this;
    this.told.burst++;
    const n = bout.teams ? WORTH.teams / 2 : this.pays;
    for (let k = 0; k < n; k++) {
      const a = game.roll() * Math.PI * 2;
      const out = 80 + game.roll() * 420;
      bout.scrap.throws(
        [x, y, this.z + 30],
        [Math.cos(a) * out, Math.sin(a) * out, 140 + game.roll() * 260],
        k % 4 ? M.gold : M.goldLight,
      );
    }
    game.noise('burst', x, y, 0.8);
    game.fx.jolt(x, y, 7);
    this.gone();
  }

  private gone(): void {
    [this.holder, this.pile, this.to] = [null, null, null];
    this.next = this.bout.left - COMES.rests;
    this.now('none');
  }

  // ---- what those make of it whom nobody drives

  /** While nobody has it: where it is, or will be, and how many cubes that is worth to one. */
  offers(v: Vehicle): { readonly x: number; readonly y: number; readonly cubes: number } | null {
    if (!this.free || this.game.time < (this.barred.get(v) ?? 0)) return null;
    const { game, bout } = this;
    const { x, y } = this.state === 'flies' ? this.to! : this;
    const far = Math.hypot(x - v.x, y - v.y);
    const [is] = game.people;
    const theirs = is && game.people.every((p) => !bout.foes(is, p)) ? is : null;
    const foe = theirs !== null && bout.foes(v, theirs);
    // nobody stands about and waits for it to come down
    const till = this.state === 'comes' ? COMES.takes - this.t : -this.t;
    if (far / SEEMS.fast < till + (foe ? LEAVES.late : -SEEMS.early)) return null;
    if (theirs && !foe && this.left(x, y, far + LEAVES.within)) return null;
    return { x, y, cubes: SEEMS.lies };
  }

  /** Whether it is left to one of the people: they are on the way there, and as near as any of the others. */
  private left(x: number, y: number, most: number): boolean {
    const { game, bout } = this;
    const off = (v: Vehicle): number => Math.hypot(x - v.x, y - v.y);
    return game.people.some(
      (p) =>
        this.heads(p, x, y, most) &&
        !game.vehicles.some((o) => bout.foes(p, o) && o.alive && off(o) < off(p) - LEAVES.lost),
    );
  }

  /** Whether one that somebody drives is on the way to a place, from no further off than that. */
  private heads(p: Vehicle, x: number, y: number, most: number): boolean {
    const [dx, dy] = [x - p.x, y - p.y];
    const off = Math.hypot(dx, dy);
    if (!p.alive || off > most) return false;
    return off < LEAVES.near || p.vx * dx + p.vy * dy > LEAVES.fast * off;
  }

  /** Whether somebody is about to get it while nobody has it: that is whom the others are to stop. */
  seeks(v: Vehicle): boolean {
    if (!this.free || this.game.time < (this.barred.get(v) ?? 0)) return false;
    const { x, y } = this.state === 'flies' ? this.to! : this;
    if (Math.hypot(x - v.x, y - v.y) > SEEKS) return false;
    return v.driven ? this.heads(v, x, y, SEEKS) : this.bout.thieves.heads(this.game.who(v), x, y);
  }

  /** Who comes at somebody that has it, and is there first once they are not left alone any more. */
  comes(v: Vehicle): Coming | null {
    if (v !== this.holder || this.state !== 'held') return null;
    let is: Coming | null = null;
    for (const o of this.game.vehicles) {
      if (!this.bout.foes(v, o) || !o.alive || o.away || o.taken) continue;
      const [dx, dy] = [v.x - o.x, v.y - o.y];
      const far = Math.hypot(dx, dy) || 1;
      const nearer = ((o.vx - v.vx) * dx + (o.vy - v.vy) * dy) / far;
      const left = Math.max(0, far - o.spec.hull.long - v.spec.hull.long) / nearer;
      if (nearer < CHASED.from || left < v.safe || left > (is?.in ?? CHASED.soon)) continue;
      is = { x: o.x, y: o.y, in: left };
    }
    return is;
  }

  /** Where one gets to whoever has it, on their way home; null: one is with them, or they have no home. */
  cuts(v: Vehicle): { x: number; y: number } | null {
    const { bout, holder: o } = this;
    const home = o && bout.home(o);
    if (!home || Math.hypot(o.x - v.x, o.y - v.y) < CUTS.from) return null;
    const [dx, dy] = [home.x - o.x, home.y - o.y];
    const way = Math.max(1, Math.hypot(dx, dy));
    const most = Math.max(0, way - home.r - CUTS.before);
    const at = { x: o.x, y: o.y };
    for (let i = 0; i < 5; i++) {
      const t = Math.hypot(at.x - v.x, at.y - v.y) / CUTS.fast;
      const s = Math.min(most, Math.max(CUTS.least, o.speed) * t) / way;
      [at.x, at.y] = [o.x + dx * s, o.y + dy * s];
    }
    return at;
  }

  /** And what they see in whoever has it, on top of what that one carries. */
  draws(v: Vehicle): number {
    if (v !== this.holder) return 0;
    return v.driven ? SEEMS.people : SEEMS.held;
  }

  // ---- the picture

  draw(r: Renderer): void {
    this.look.draw(r);
  }

  *print(): Generator<number> {
    yield STATES.indexOf(this.state);
    yield this.game.who(this.holder);
    for (const n of [this.x, this.y, this.z, this.t, this.next, this.sore, this.pays]) yield n;
    yield* this.home;
  }
}
