import { sq } from '../engine/exact';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { comesDown, gives } from '../fx/rocks';
import { turn } from '../world/course';
import { Solid } from '../world/solid';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Planet } from './planet';
import { smashes } from './smashes';
import { FALLS, Tower, type Next, type Row, type Way } from './tower';
import { Look } from './towers-look';
import type { Vehicle } from './vehicle';
import type { Coming, Mark, Offer, Wonder } from './wonder';

/** Whoever comes at one faster than `from` knocks it over, and goes on with so much of their speed. It
 * goes the way they went for so much of it, the rest being away from them. Those whom nobody drives
 * only do if they mean to: for them it is a rock like any other. */
const KNOCKS = { from: 70, keeps: 0.85, goes: 0.7 } as const;
/** It is led against the next one, or onto a dome, that is no further beside the way it is pushed than
 * that, by whoever rams it, and by the one before it; of two the nearer one, by so much for each block.
 * Before all that, one that somebody who drives has rammed comes down on whoever is that little beside
 * the way it is pushed; any other does if nothing else is in its way. And if there is another one that
 * near to that way, that is struck all the same. */
const LEADS = { rams: 1.6, row: 1.05, each: 0.0008, foe: 0.5, same: 0.16 } as const;
/** Who is under it: how far out to the side of it that goes, in its own size, and how high up one is
 * out of its way. Those of its own side are only thrown up. */
const UNDER = { wide: 0.85, high: 62, up: 80 } as const;
/** How big a bite one takes out of a house it comes down on, how high up, and how many rounds it is
 * worth to what is built to last. */
const CUTS = { r: 46, high: 40, hard: 6 } as const;
/** How many cubes are in one, and in the giant one; how many of them are whoever's that began it, the
 * rest being for anybody; and how many times that is brought home if it comes down there. */
const GIVES = { n: 56, giant: 220, owed: 0.5, home: 2 } as const;
/** What part of a planet the first of a row knocks out of it, and how much more with each one there
 * was before, up to `all`; the same for how many cubes that are at the most; and how many seconds it
 * is until one can do so once more. */
const BREAKS = {
  part: { first: 0.07, each: 0.032, all: 0.36 },
  most: { first: 120, each: 70, all: 820 },
  every: 6,
} as const;
/** How many seconds after that one comes up again, for how many it does, and how hard it pushes aside
 * whoever is there. */
const COMES = { after: 24, takes: 1.5, shoves: 130 } as const;
/** What those nobody drives see in them: so many cubes in each of a row, what part of what it would
 * knock out of a planet, and in somebody who is right under the first of them; how far off they go
 * for one. If it comes down on nothing it is worth the while only where there are no planets. */
const SEEMS = { each: 24, smash: 0.7, under: 110, far: 950 } as const;
/** For how many seconds they leave them all to whoever drives, and their side does after it was at
 * it: the longer if there is somebody on it who does drive. */
const RESTS = { first: 12, theirs: 32, ours: 42 } as const;
/** A row that is on its way to their planet they stop: if there is as much in that, by knocking a
 * tower out of it that is no further off, before it gets there. */
const SAVES = { least: 160, far: 800, fast: 400, spare: 0.5, cubes: 480 } as const;
/** From how many seconds before it is down one gets out from under it, and how much room one leaves. */
const SHUNS = { from: 1, room: 16 } as const;
/** From how many in a row on that is worth a word; and with how many the last note is reached. */
const LONG = 4;
const NOTES = 21;

const TIPS = {
  teams: [
    'Ram a rock tower: the whole row falls',
    'A long row comes down on THEIR planet',
    'A row comes? Knock a tower out of it',
  ],
  solo: ['Ram a rock tower: the whole row falls', 'Arrows on the ground? Get out of there'],
} as const;

const DOES = ['stands', 'falls', 'gone', 'rises'] as const;

/** So much for the first of a row, more with each of them, up to all of it. */
const grows = ({ first, each, all }: { first: number; each: number; all: number }, n: number) =>
  Math.min(all, first + each * (n - 1));

/**
 * The towers of rock in the canyon. They stand in rows, each so near to the next one that it strikes
 * that as it falls: whoever rams one has all of them come down, as dominoes do. Whoever is under one is
 * squashed, if it is not their own side's; the last one comes down on a planet, the harder the longer
 * the row was. Who sees that come at their own knocks one out of the row, before it gets there. Some
 * time later they come up out of the ground again.
 */
export class Towers implements Wonder {
  readonly all: readonly Tower[];
  /** Those that do not just stand there. */
  readonly busy: Tower[] = [];
  readonly rows: Row[] = [];
  /** Until when a planet is not broken once more, and until when none of a side goes for a tower whom
   * nobody drives. */
  private readonly broken: number[] = [];
  private readonly rests: number[] = [];
  /** Which one each of those would go for, in the order of the game's vehicles. */
  private readonly means: (Tower | null)[] = [];
  private readonly look: Look;
  private clock = 0;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {
    const all: Tower[] = [];
    game.world.near(0, 0, bout.arena.whole.x1 * 2, (s) => {
      if (s.model.kind.launches === 'row') all.push(new Tower(s));
    });
    all.sort((a, b) => a.x - b.x || a.y - b.y);
    for (const w of all) w.knows(all, bout.teams ? bout.arena.homes : []);
    this.all = all;
    this.look = new Look(game, this.up);
  }

  // ---- how it is with them

  get tips(): readonly string[] {
    return this.bout.teams ? TIPS.teams : TIPS.solo;
  }

  /** What they were made of lies all along the row: there is no one place to go to. */
  readonly rain = null;

  get bound(): number | null {
    return this.rows[0]?.to ?? null;
  }

  still(x: number, y: number): boolean {
    return this.all.some((w) => w.s !== null && w.x === x && w.y === y);
  }

  *marks(): Generator<Mark> {
    for (const { s, x, y, high } of this.all)
      if (s) yield { x, y, r: high > FALLS.high ? 1.9 : 1.1, whose: -1, does: 'stands' };
    for (const { goes, whose, last } of this.rows) {
      for (const { w } of goes) yield { x: w.x, y: w.y, r: 1.7, whose, does: 'next' };
      yield { x: last.x, y: last.y, r: 4.4, whose, does: 'loose' };
    }
  }

  /** Whether somebody has to look out for a row. */
  private threatens({ whose }: Row, v: Vehicle): boolean {
    const by = this.game.vehicles[whose];
    return !by || this.bout.foes(by, v);
  }

  // ---- which way they go

  /** Which way one goes that is pushed that way: against another one that stands, or onto a dome, if
   * that is no more than so far beside it. `gone`: those that do not stand any more by then. */
  private leads(w: Tower, a: number, most: number, gone?: ReadonlySet<Tower>): Way {
    let is: Way = { a, next: null, to: -1 };
    let least = most;
    for (const next of w.near) {
      if (!next.w.s || gone?.has(next.w)) continue;
      const off = Math.abs(turn(a, next.a)) + next.far * LEADS.each;
      if (off < least) [is, least] = [{ a: next.a, next, to: -1 }, off];
    }
    for (const dome of w.domes) {
      const off = Math.abs(turn(a, dome.a)) + dome.far * LEADS.each;
      if (off < least) [is, least] = [dome, off];
    }
    return is;
  }

  /** All that go after one that goes that way at the time `at`, and on whose dome that ends. */
  private follow(w: Tower, way: Way, at = 0): { readonly goes: Next[]; readonly to: number } {
    const goes: Next[] = [];
    const gone = new Set<Tower>([w]);
    let [is, t] = [way, at];
    while (is.next?.w.s) {
      const { w: o, takes } = is.next;
      t += takes;
      gone.add(o);
      is = this.leads(o, is.a, LEADS.row, gone);
      goes.push({ w: o, a: is.a, at: t, down: t + (is.next ? o.over : o.down) });
    }
    return { goes, to: is.next ? -1 : is.to };
  }

  /** How each row goes on as things are now. */
  private foresees(): void {
    for (const row of this.rows)
      Object.assign(row, this.follow(row.last, row.last, this.game.time - row.last.t));
  }

  // ---- what those make of them whom nobody drives

  /** Where everybody is alone they all take turns. */
  private side(v: Vehicle): number {
    return this.bout.teams ? v.team : 0;
  }

  offers(v: Vehicle): Offer | null {
    if (this.clock < RESTS.first) return null;
    const saves = this.saves(v);
    const best = saves ? { w: saves, cubes: SAVES.cubes } : this.best(v);
    this.means[this.game.vehicles.indexOf(v)] = best?.w ?? null;
    return best && { x: best.w.x, y: best.w.y, cubes: best.cubes, lit: false };
  }

  /** The one that is the most worth to somebody whom nobody drives, and how many cubes that are. */
  private best(v: Vehicle): { readonly w: Tower; readonly cubes: number } | null {
    const { bout, game } = this;
    if (game.time < (this.rests[this.side(v)] ?? 0)) return null;
    let best: { readonly w: Tower; readonly cubes: number } | null = null;
    let most = 0;
    for (const w of this.all) {
      const far = Math.hypot(w.x - v.x, w.y - v.y);
      if (!w.s || far > SEEMS.far) continue;
      const way = this.leads(w, Math.atan2(w.y - v.y, w.x - v.x), LEADS.rams);
      const { goes, to } = this.follow(w, way);
      const n = goes.length + 1;
      const p = bout.planets[to];
      const hits =
        p && to !== v.team ? Math.min(p.n * grows(BREAKS.part, n), grows(BREAKS.most, n)) : 0;
      const under = far < SAVES.fast && this.under(w, way.a, v) ? SEEMS.under : 0;
      if (bout.teams && hits < 100 && !under) continue;
      const cubes = n * SEEMS.each + hits * SEEMS.smash + under;
      const much = cubes / (1 + far / SAVES.fast);
      if (much > most) [best, most] = [{ w, cubes }, much];
    }
    return best;
  }

  /** Whether somebody whom one would like to see squashed is where it would come down. */
  private under(w: Tower, a: number, v: Vehicle): boolean {
    return this.game.vehicles.some((o) => {
      if (!o.alive || o.away || o.safe > 0 || !this.bout.foes(v, o)) return false;
      const [on, off] = w.sees(a, o.x + o.vx * w.down, o.y + o.vy * w.down);
      return on > 0 && on < w.half + w.high && Math.abs(off) < w.half * 1.3;
    });
  }

  /** The nearest of those one can still knock out of a row that is bound for one's own planet. */
  private saves(v: Vehicle): Tower | null {
    const { bout, game } = this;
    if (!bout.teams || bout.planets[v.team]!.n < SAVES.least) return null;
    let least: number = SAVES.far;
    let is: Tower | null = null;
    for (const row of this.rows) {
      if (row.to !== v.team || !this.threatens(row, v)) continue;
      for (const { w, at } of row.goes) {
        const far = Math.hypot(w.x - v.x, w.y - v.y);
        if (far < least && game.time + far / SAVES.fast + SAVES.spare < at) [is, least] = [w, far];
      }
    }
    return is;
  }

  /** The next one of the others that comes down where somebody is now, or so far beside them. */
  private over(v: Vehicle, room: number): (Next & { readonly off: number }) | null {
    let is: (Next & { readonly off: number }) | null = null;
    const { long, wide } = v.spec.hull;
    const all: Next[] = [];
    for (const row of this.rows) if (this.threatens(row, v)) all.push(...row.goes);
    for (const w of this.busy)
      if (w.row && this.threatens(w.row, v)) all.push({ w, a: w.a, at: 0, down: w.ends });
    for (const o of all) {
      if (is && o.down >= is.down) continue;
      const [on, off] = o.w.sees(o.a, v.x, v.y);
      const { half, high } = o.w;
      if (on < -long || on > half + high + long) continue;
      if (Math.abs(off) < half * UNDER.wide + wide + room) is = { ...o, off };
    }
    return is;
  }

  comes(v: Vehicle): Coming | null {
    const o = this.over(v, 0);
    return o && { x: o.w.x, y: o.w.y, in: o.down - this.game.time };
  }

  dodges(v: Vehicle): { readonly a: number; readonly flat: boolean } | null {
    const o = this.over(v, SHUNS.room);
    if (!o || o.down - this.game.time > SHUNS.from) return null;
    return { a: o.a + ((o.off < 0 ? -1 : 1) * Math.PI) / 2, flat: false };
  }

  bars([x, y, z]: Vec3, [tx, ty, tz]: Vec3): boolean {
    for (const w of this.busy) {
      if (w.does === 'gone' || Math.hypot(w.x - x, w.y - y) > w.high + 330) continue;
      // from its foot to its top
      const lean = w.does === 'falls' ? w.lean : 0;
      const long = w.high * (lean ? 1 : this.up(w));
      const out = Math.sin(lean) * long;
      const [ax, ay, az] = [Math.cos(w.a) * out, Math.sin(w.a) * out, Math.cos(lean) * long];
      const n = 10;
      for (let i = 1; i <= n; i++) {
        const [px, py] = [x + ((tx - x) * i) / n - w.x, y + ((ty - y) * i) / n - w.y];
        const pz = z + ((tz - z) * i) / n;
        const k = Math.max(0, Math.min(1, (px * ax + py * ay + pz * az) / (sq(long) || 1)));
        if (Math.hypot(px - ax * k, py - ay * k, pz - az * k) < w.half * 0.85) return true;
      }
    }
    return false;
  }

  // ---- who sets one off

  rammed(v: Vehicle, speed: number, s: Solid): boolean {
    const { game } = this;
    const { fx, me } = game;
    const w = this.all.find((o) => o.s === s);
    if (!w || (speed < KNOCKS.from && !v.slams)) return false;
    if (!v.driven && this.means[game.vehicles.indexOf(v)] !== w) return false;
    const [far, fast] = [Math.hypot(w.x - v.x, w.y - v.y) || 1, v.speed || 1];
    const [dx, dy] = [(w.x - v.x) / far, (w.y - v.y) / far];
    const { goes, keeps } = KNOCKS;
    const a = Math.atan2(
      (v.vy / fast) * goes + dy * (1 - goes),
      (v.vx / fast) * goes + dx * (1 - goes),
    );
    this.begins(w, a, game.who(v));
    v.vx *= keeps;
    v.vy *= keeps;
    if (fx.seen(v.x, v.y)) fx.sparks(v.x + dx * 30, v.y + dy * 30, 20, 12, v.vx, v.vy);
    game.noise('punch', v.x, v.y, v === me ? 1 : 0.6);
    if (v === me) game.felt = 1;
    return true;
  }

  hit(by: Vehicle | null, s: Solid): void {
    const w = this.all.find((o) => o.s === s);
    if (!w) return;
    const blown = s.blowX || s.blowY || !by;
    const a = blown ? Math.atan2(s.blowY, s.blowX) : Math.atan2(w.y - by.y, w.x - by.x);
    this.begins(w, a, this.game.who(by));
  }

  /** One goes over, that way, and with it a new row begins. */
  private begins(w: Tower, a: number, who: number): void {
    const { game, bout, rows } = this;
    const { me, vehicles, news } = game;
    const by = vehicles[who];
    // those that are bound for somebody's planet: they may not be any more
    const bound = rows.map((o) => o.to);
    const row: Row = { whose: who, n: 0, last: w, goes: [], to: -1 };
    rows.push(row);
    this.goes(w, a, row);
    if (!by) return;
    if (!by.driven) {
      const ours = vehicles.some((o) => o.driven && !bout.foes(o, by));
      this.rests[this.side(by)] = game.time + (ours ? RESTS.ours : RESTS.theirs);
    }
    const ours = !bout.foes(by, me);
    const saved = bound.some(
      (to, i) => to === by.team && rows[i]!.to !== to && this.threatens(rows[i]!, by),
    );
    if (bout.teams && saved && bout.planets[by.team]!.n > SAVES.least)
      news.push({
        text: ours ? 'SAVED!' : 'THEY STOPPED IT!',
        big: true,
        tone: ours ? 'good' : 'bad',
      });
    else if (bout.teams && row.to === me.team && !ours && row.goes.length > 1) {
      news.push({ text: 'TOWERS COMING!', big: true, tone: 'bad' });
      game.noise('alarm', me.x, me.y, 0.8);
    } else if (by === me && !rows.some((o) => o !== row && o.whose === who))
      // said once, however many of them one drives into along the row
      news.push({ text: row.goes.length ? 'DOMINO!' : 'TIMBER!', big: true, tone: 'good' });
  }

  /** Which way one goes over that is pushed that way: against another, onto a dome or on somebody. */
  private falling(w: Tower, a: number, row: Row): Way {
    if (row.n) return this.leads(w, a, LEADS.row);
    const foe = this.somebody(w, a, row);
    const way = this.leads(w, a, LEADS.rams);
    const free = !way.next && way.to < 0;
    if (foe === null || !(free || this.game.vehicles[row.whose]?.driven)) return way;
    // on them, and against another one if that is just as well on the way
    const same = this.leads(w, foe, LEADS.same);
    return { ...same, a: foe };
  }

  /** One goes over that is the next of a row. */
  private goes(w: Tower, a: number, row: Row): void {
    const { game } = this;
    const { x, y, half, high } = w;
    const way = this.falling(w, a, row);
    if (w.s) game.world.remove(w.s);
    [w.s, w.does, w.row, w.next, w.to] = [null, 'falls', row, way.next, way.to];
    [w.t, w.lean, w.turn] = [0, 0, w.fast];
    [row.last, row.n, w.a] = [w, row.n + 1, way.a];
    w.ends = game.time + (way.next ? w.over : w.down);
    this.busy.push(w);
    this.foresees();
    const much = high / FALLS.high;
    gives(game.fx, x, y, half, w.a, much);
    game.fx.jolt(x, y, 2.5 * much);
    // a note higher with each of them
    game.noise('domino', x, y, Math.min(1, 0.7 * much), Math.min(1, row.n / NOTES));
  }

  /** Which way somebody will be who is about where one would come down that is pushed that way. */
  private somebody(w: Tower, a: number, row: Row): number | null {
    let least: number = LEADS.foe;
    let is: number | null = null;
    for (const v of this.game.vehicles) {
      if (!v.alive || v.away || v.safe > 0 || !this.threatens(row, v)) continue;
      const [x, y] = [v.x + v.vx * w.down * 0.8, v.y + v.vy * w.down * 0.8];
      if (Math.hypot(x - w.x, y - w.y) > w.half + w.high) continue;
      const to = Math.atan2(y - w.y, x - w.x);
      const off = Math.abs(turn(a, to));
      if (off < least) [is, least] = [to, off];
    }
    return is;
  }

  // ---- so many seconds on

  step(dt: number): void {
    this.clock += dt;
    const { busy } = this;
    for (let i = busy.length - 1; i >= 0; i--) {
      const w = busy[i]!;
      w.t += dt;
      if (w.does === 'falls') this.falls(w, dt);
      else if (w.does === 'gone' && w.t > COMES.after) this.rises(w);
      else if (w.does === 'rises') {
        this.pushes(w);
        if (w.t < COMES.takes) continue;
        busy.splice(i, 1);
        this.stands(w);
      }
    }
  }

  private falls(w: Tower, dt: number): void {
    w.turn += w.pull * Math.sin(w.lean) * dt;
    w.lean = Math.min(FALLS.down, w.lean + w.turn * dt);
    const { next, row } = w;
    if (next && w.lean >= next.lean) {
      w.next = null;
      if (next.w.s) this.goes(next.w, w.a, row!);
      else {
        // somebody knocked it out of the row: there is nothing there to stop this one
        w.ends += w.down - w.over;
        this.foresees();
      }
    }
    if (this.game.time >= w.ends) this.lands(w);
  }

  /** It is down: on whoever and whatever is there, and it goes to pieces. */
  private lands(w: Tower): void {
    const { game } = this;
    const row = w.row!;
    const [c, s] = [Math.cos(w.a), Math.sin(w.a)];
    const long = w.half + w.high * Math.sin(w.lean);
    this.squashes(w, long, row);
    this.crushes(w, long, row);
    const planet = this.planet(w, long);
    const home = planet !== undefined && planet.k === game.vehicles[row.whose]?.team;
    const broke = planet && !home ? this.breaks(planet, row, c, s) : 0;
    this.strews(w, row, home ? planet : null);
    comesDown(game.fx, w.x, w.y, w.a, long, w.half);
    const [x, y] = [w.x + c * long * 0.6, w.y + s * long * 0.6];
    const much = w.high / FALLS.high;
    game.fx.jolt(x, y, 5 * much);
    game.world.gust(x, y, 20 * much, game.time);
    game.world.scare(x, y, 170);
    game.noise('fall', x, y, Math.min(1, 0.55 * much));
    game.noise('land', x, y, Math.min(1, 0.6 * much));
    [w.does, w.t, w.row] = ['gone', 0, null];
    if (row.last === w) this.ends(row, home || broke > 0);
  }

  /** Nobody is knocked over by it any more. */
  private ends(row: Row, told: boolean): void {
    const { rows, game } = this;
    rows.splice(rows.indexOf(row), 1);
    if (told || row.n < LONG || this.threatens(row, game.me)) return;
    const big = game.vehicles[row.whose] === game.me;
    game.news.push({ text: `${row.n} IN A ROW!`, big, tone: 'good' });
  }

  private squashes(w: Tower, long: number, row: Row): void {
    const { game } = this;
    const { fx, me, vehicles } = game;
    const by = vehicles[row.whose] ?? null;
    for (const v of vehicles) {
      if (!v.alive || v.away || v.safe > 0 || v.up > UNDER.high) continue;
      const [on, off] = w.sees(w.a, v.x, v.y);
      const { hull } = v.spec;
      if (on < 0 || on > long + hull.long * 0.5) continue;
      if (Math.abs(off) > w.half * UNDER.wide + hull.wide * 0.8) continue;
      if (!this.threatens(row, v)) {
        // whoever began it rides along under them
        if (v !== by) v.toss(UNDER.up, 0, off < 0 ? -1 : 1);
        continue;
      }
      game.noise('punch', v.x, v.y);
      [v.vx, v.vy] = [v.vx * 0.3, v.vy * 0.3];
      game.wreck(v, by, 'SQUASHED');
      if (by === me) game.felt = 1;
      fx.jolt(v.x, v.y, 3);
    }
  }

  /** What stands or lies there goes to pieces, and is whoever's that began the row. */
  private crushes(w: Tower, long: number, { whose }: Row): void {
    const { game, bout } = this;
    const { ruins, fx } = game;
    const [c, s] = [Math.cos(w.a), Math.sin(w.a)];
    const by = game.vehicles[whose] ?? null;
    const met: Solid[] = [];
    const under = (x: number, y: number, half: number): boolean => {
      const [on, off] = w.sees(w.a, x, y);
      return on > 0 && on < long + half && Math.abs(off) < w.half * UNDER.wide + half;
    };
    game.world.near(w.x + (c * long) / 2, w.y + (s * long) / 2, long / 2, (o) => {
      const { hold, launches } = o.model.kind;
      if (hold === 'none' || launches || bout.rim(o)) return;
      if (under(o.x, o.y, o.reach * 0.55)) met.push(o);
    });
    for (const p of game.pieces.all) if (!p.gone && under(p.px, p.py, 8)) met.push(p);
    for (const o of met) {
      if (o.gone) continue;
      o.by = whose;
      [o.blowX, o.blowY] = [c * 90, s * 90];
      const { hold, bursts, tough, snaps } = o.model.kind;
      if (tough) ruins.batter(o, CUTS.hard, by);
      else if (bursts) game.goUp(o, 0.03 + game.roll() * 0.12, by);
      else if (hold !== 'fixed' || snaps) ruins.crumble(o);
      else {
        // out of a house it takes a great bite, and the rest of that comes down by itself
        const on = Math.min(long, w.sees(w.a, o.x, o.y)[0]);
        const [px, py] = [w.x + c * on, w.y + s * on];
        const fly = fx.seen(px, py) ? ruins.crumbs(o, 60, c * 120, s * 120) : undefined;
        const told = bout.scrap.along(o, c * 200, s * 200, fly, 2);
        if (o.bite(px, py, CUTS.high, CUTS.r, told)) game.mender.mend(o, 'floor');
      }
    }
  }

  /** What a side has at home, if it comes down on that. */
  private planet(w: Tower, long: number): Planet | undefined {
    return this.bout.planets.find((p) => {
      const [on, off] = w.sees(w.a, p.x, p.y);
      return on > 0 && on < long + p.r * 0.7 && Math.abs(off) < w.half + p.r * 0.8;
    });
  }

  /** On what the others have brought home: how many cubes it knocks out of that. */
  private breaks(p: Planet, { whose, n }: Row, c: number, s: number): number {
    const { game, broken } = this;
    if (game.time < (broken[p.k] ?? 0)) return 0;
    broken[p.k] = game.time + BREAKS.every;
    const { part, most } = BREAKS;
    return smashes(game, p, whose, c * 420, s * 420, {
      part: grows(part, n),
      most: grows(most, n),
    });
  }

  /** What it was made of flies about; or all of that is home, if it came down there. */
  private strews(w: Tower, { whose }: Row, home: Planet | null): void {
    const { game, bout } = this;
    const { scrap } = bout;
    const { cells, sx, sy } = game.world.model(w.name).vol;
    const m = w.leaning();
    const [c, s] = [Math.cos(w.a), Math.sin(w.a)];
    const { n, giant, owed, home: more } = GIVES;
    const all = (w.high > FALLS.high ? giant : n) * (home ? more : 1);
    for (let i = 0; i < all; i++) {
      let k = 0;
      for (let q = 0; q < 60; q++) {
        k = Math.floor(game.roll() * cells.length);
        if (cells[k]) break;
      }
      const [a, b, h] = [k % sx, Math.floor(k / sx) % sy, Math.floor(k / sx / sy)];
      const at = [0, 1, 2].map((o) => m[o]! * a + m[4 + o]! * b + m[8 + o]! * h + m[12 + o]!);
      const [x, y, z] = [at[0]!, at[1]!, Math.max(3, at[2]!)];
      const stuff = cells[k] || 1;
      if (home) {
        home.takes(x, y, z, stuff, Math.floor(game.roll() * 256));
        continue;
      }
      const on = 30 + game.roll() * 170;
      const side = (game.roll() - 0.5) * 420;
      const to = whose >= 0 && game.roll() < owed ? whose : -1;
      const shy = to < 0 ? undefined : scrap.shies();
      const v: Vec3 = [c * on - s * side, s * on + c * side, 90 + game.roll() * 230];
      scrap.throws([x, y, z], v, stuff, undefined, shy, -1, to);
    }
    if (!home) return;
    bout.rolled(whose, all);
    game.noise('jackpot', home.x, home.y);
    if (home.k === game.me.team)
      game.news.push({ text: `TOWER HOME! +${all}`, big: true, tone: 'good' });
  }

  // ---- and up again

  /** How far one is up out of the ground, 0 to 1. */
  private readonly up = (w: Tower): number => {
    const k = Math.min(1, w.t / COMES.takes);
    return k * k * (3 - 2 * k);
  };

  /** The next one comes up: nothing is left where it will stand. */
  private rises(w: Tower): void {
    const { game, bout } = this;
    const { x, y, half } = w;
    [w.does, w.t, w.lean] = ['rises', 0, 0];
    const under: Solid[] = [];
    game.world.near(x, y, half, (o) => {
      if (o.model.kind.hold === 'loose') under.push(o);
    });
    for (const p of game.pieces.all)
      if (!p.gone && Math.hypot(p.px - x, p.py - y) < half * 1.3) under.push(p);
    for (const o of under) game.ruins.crumble(o);
    game.world.land.fill(x, y, half * 1.3);
    bout.scrap.blast(x, y, 0, 18, null);
    game.noise('rumble', x, y, 0.35);
  }

  /** Whoever is where it comes up is pushed aside. */
  private pushes({ x, y, half }: Tower): void {
    for (const v of this.game.vehicles) {
      const [dx, dy] = [v.x - x || 0.01, v.y - y];
      const far = Math.hypot(dx, dy);
      const room = half + v.spec.hull.wide + 4;
      if (!v.alive || v.away || far > room) continue;
      const [c, s] = [dx / far, dy / far];
      v.x += c * (room - far) * 0.3;
      v.y += s * (room - far) * 0.3;
      const more = COMES.shoves - (v.vx * c + v.vy * s);
      if (more <= 0) continue;
      v.vx += c * more;
      v.vy += s * more;
    }
  }

  private stands(w: Tower): void {
    const { game } = this;
    [w.does, w.t] = ['stands', 0];
    w.s = new Solid(game.world.model(w.name), w.m.slice());
    game.world.adds(w.s);
    game.fx.jolt(w.x, w.y, 1.5);
    game.noise('land', w.x, w.y, 0.35);
    this.foresees();
  }

  draw(r: Renderer): void {
    this.look.draw(r, this.busy, this.rows);
  }

  *print(): Generator<number> {
    for (const w of this.busy) yield w.x + w.t + w.lean + w.a + DOES.indexOf(w.does);
    for (const { n, to, whose, last } of this.rows) yield n + to + whose + last.y;
  }
}
