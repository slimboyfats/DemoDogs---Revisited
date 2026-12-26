import { bang } from '../fx/arena';
import { turn } from '../world/course';
import type { Bout } from './bout';
import type { Game } from './game';
import { rim } from './leash';
import type { Controls, Vehicle } from './vehicle';
import type { Way } from './way';

/** Where a mate drives who keeps by somebody that drives: so many blocks further on than they are and so many to the
 * side, near enough for a leash and far enough off to be in nobody's way; and before them, one to each side, as dogs
 * do before a sled, while the golden bone is on them. */
const BESIDE = { on: 60, off: 205 } as const;
const SLED = { on: 170, off: 78 } as const;
/** How soon it goes the way they go: more, and it swings about with each bend of theirs. */
const TURNS = 2;
/** For how many seconds ahead it thinks of where they will be. */
const AHEAD = 0.5;
/** With so many on it, it has to be off home, if there is another one to take its place, and it is there for them again
 * once it has no more than `light`. */
const FULL = { goes: 420, light: 60 } as const;
/** How much faster it is than it could be, for each block it is behind, and at the most: nobody waits for a mate. And
 * how much faster whoever has the golden bone is for each that pulls. */
const PACE = { each: 1 / 200, most: 0.7, pulls: 0.07 } as const;
/** And it is drawn along besides, that much for each block it is behind and for each block a second that it is slower
 * than they are, up to so much: it is there beside them also as they come out of a bend or set off on a boost. That is
 * what a mate is for, and without it one had it behind one's back half of the time, where nobody saw it. */
const DRAWN = { each: 6, slower: 3, most: 1100, from: -40 } as const;
/** How near to the edge of the pitch it still keeps to its side. */
const EDGE = 90;
/** It drives so that the leash is of use: past somebody of the others, or past what stands there, on the far side of
 * them as seen from whoever it keeps by. How often it looks for that, in seconds; how many seconds before they are
 * there, how many it takes to get to their other side (`late`), and how far off their way; how far beyond that it
 * goes by; how far to the side at the least and the most; how far ahead it looks for what stands there; how many
 * times as much there has to be on the other side for it to cross over; and what somebody of the others is worth to
 * it, besides what they carry, in cubes. */
const SWEEPS = {
  every: 0.2,
  soon: 3,
  late: 1.4,
  wide: 270,
  by: 78,
  least: 165,
  most: 310,
  on: 430,
  crosses: 1.6,
  foe: 420,
} as const;
/** On its way to the other side it goes by before them, so far off. */
const CROSSES = { on: 190, near: 90 } as const;
/** Somebody of the others no further off than that from whoever it keeps by, and who does not go by them faster than
 * so, is what the leash is for: it gets out beyond them, on one side, and then swings through behind them, so that the
 * line goes over them. How many seconds it thinks ahead, how far beyond them, how wide it goes round them and then on
 * past, and how far off at the most. Whoever is right before the nose of one who drives, that near to straight ahead,
 * is theirs. And how much rather it goes for whoever is after them, in blocks, and stays with the one it is at. */
const ROUNDS = {
  from: 350,
  soon: 0.25,
  beyond: 84,
  opens: 0.6,
  on: 0.85,
  most: 385,
  past: 22,
  fast: 300,
  nose: 0.2,
  after: 140,
  stays: 80,
} as const;

/** Where one of them has to be. */
interface Place {
  readonly x: number;
  readonly y: number;
  readonly behind: number;
  readonly p: Vehicle;
  readonly on: boolean;
  /** At whom it throws itself there. */
  readonly at?: Vehicle | null;
}
/** Whoever of the others is about to run into the one it keeps by, no more than `miss` blocks beside them and in no
 * more seconds than so, is met by it on the way there, if it gets there before them, as `fast` as it is, and they have
 * so far to go yet. But whoever is no further than `nose` beside where those point themselves is theirs: a mate takes
 * nothing away from them. */
const GUARDS = {
  soon: 1.8,
  least: 0.12,
  miss: 90,
  closes: 110,
  fast: 540,
  room: 34,
  before: 48,
  nose: 0.5,
} as const;

/** Whoever of the others has the golden bone, no further than `from` off the one it keeps by, it goes after all by itself,
 * if it gets to them in so many seconds and before they are home: `fast`, whatever it is, and as soon as it touches
 * them (`grabs`) the bone flies to whoever it keeps by, as all it gets is for them. But who is that `near` and right
 * before their nose is theirs. More of `from`: mates bring one more bones, and there is less of a leash. */
const FETCHES = { from: 850, soon: 3, fast: 700, grabs: 16, near: 240, nose: 0.35 } as const;

/** Where one jumps over half of the arena it goes up as whoever it keeps by does, and comes straight down as they do, so
 * the line goes up with the two and down on whoever is under it. How fast they go up for that; how soon it is level
 * with them up there, and by how much a second its speed is changed for that at the most. */
const ALOFT = { from: 40, soon: 3, most: 900 } as const;

/** One that keeps by somebody. */
interface Wing {
  /** Its place in the list, and that of whoever it keeps by. */
  readonly who: number;
  readonly by: number;
  /** On which side: 1 is the left; how far to that side; and when it looks again what there is for the leash. */
  side: 1 | -1;
  off: number;
  next: number;
  /** Whom of the others it is after with the line, and on which side of them it is. */
  prey: Vehicle | null;
  round: 1 | -1;
  /** Who is about to run into the one it keeps by. */
  comes: Vehicle | null;
  /** From whom it fetches the golden bone. */
  robs: Vehicle | null;
}

const NOBODY = { prey: null, comes: null, robs: null } as const;

/**
 * Which of those whom nobody drives keep by somebody of their side who is driven, and how. One of them does at a time,
 * and both with the golden bone: so there is a mate in the picture, and the two are on one leash (leash.ts). Whoever
 * has its load full brings that home and has the other one take its place.
 */
export class Wings {
  private readonly all: Wing[] = [];
  /** Which way each of those goes who drive, not in every bend at once. */
  private readonly ways = new Map<number, number>();
  /** Who is on its way home first. */
  private readonly full = new Set<number>();

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** By whom one keeps, if it does. */
  of(who: number): Vehicle | null {
    const w = this.all.find((o) => o.who === who);
    return w ? this.game.vehicles[w.by]! : null;
  }

  /** Whether these two are to be on one leash when they are near: any two whom people drive, one of the others with
   * whoever it keeps by, and whoever is by one that has the golden bone. */
  holds(by: Vehicle, mate: Vehicle): boolean {
    if (mate.driven || this.bout.bone?.holder === mate) return true;
    return this.of(this.game.who(mate)) === by;
  }

  step(dt: number): void {
    const { game, bout } = this;
    if (!game.leashed || !bout.teams || bout.over) return;
    this.picks(dt);
    for (const w of this.all) this.drawn(w, dt);
  }

  /** It is drawn along by whoever it keeps by, the way it goes itself. */
  private drawn(w: Wing, dt: number): void {
    const { vehicles } = this.game;
    const [v, p] = [vehicles[w.who]!, vehicles[w.by]!];
    if (v.reels || v.taken) return;
    if (v.flying) return this.level(w, v, p, dt);
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    if (this.fetching(w)) {
      this.fetches(v, w.robs!);
      const to = Math.atan2(w.robs!.y - v.y, w.robs!.x - v.x);
      if (v.speed > FETCHES.fast || Math.abs(turn(v.a, to)) > 0.7) return;
      v.vx += c * DRAWN.most * dt;
      v.vy += s * DRAWN.most * dt;
      return;
    }
    const at = this.place(w.who);
    if (!at?.on || at.behind < DRAWN.from) return;
    const a = this.ways.get(w.by) ?? p.a;
    const along = c * Math.cos(a) + s * Math.sin(a);
    if (along < 0.4) return;
    const slower = p.vx * c + p.vy * s - (v.vx * c + v.vy * s);
    const much = at.behind * DRAWN.each + slower * DRAWN.slower;
    if (much <= 0) return;
    const on = Math.min(DRAWN.most, much) * dt;
    v.vx += c * on;
    v.vy += s * on;
  }

  /** Up there it is drawn along every way there is. */
  private level({ who }: Wing, v: Vehicle, p: Vehicle, dt: number): void {
    if (!this.game.world.air.slams || !p.flying || v.slams) return;
    const at = this.place(who);
    if (!at || at.at) return;
    const most = ALOFT.most * dt;
    const pulls = (off: number, slower: number): number =>
      Math.max(-most, Math.min(most, (off * ALOFT.soon + slower * 2) * ALOFT.soon * dt));
    v.vx += pulls(at.x - v.x, p.vx - v.vx);
    v.vy += pulls(at.y - v.y, p.vy - v.vy);
    v.vz += pulls(p.z - v.z, p.vz - v.vz);
  }

  /** Whether it presses JUMP: up with whoever it keeps by, or straight down with them. */
  private leaps(v: Vehicle, p: Vehicle): boolean {
    if (!this.game.world.air.slams || !p.flying || p.reels) return false;
    return v.flying ? p.slams > 0 : p.hops < 2 && p.vz > ALOFT.from;
  }

  /** Who keeps by whom. */
  private picks(dt: number): void {
    const { game, bout, all, full } = this;
    const { vehicles } = game;
    const bone = bout.bone?.holder ?? null;
    vehicles.forEach((v, i) => {
      if (v.driven) {
        const to = v.speed > 70 ? Math.atan2(v.vy, v.vx) : v.a;
        const is = this.ways.get(i) ?? to;
        this.ways.set(i, is + turn(is, to) * Math.min(1, dt * TURNS));
      } else if (v.load!.n >= FULL.goes) full.add(i);
      else if (v.load!.n <= FULL.light) full.delete(i);
    });
    for (const w of [...all]) {
      const [v, p] = [vehicles[w.who]!, vehicles[w.by]!];
      const stays = v.alive && !v.driven && p.alive && p.driven && bone !== v;
      // with a lot on it, it goes home as soon as there is another one
      const goes = bone !== p && full.has(w.who) && this.next(p, false) >= 0;
      if (stays && !goes && this.wants(p) >= this.rank(w)) continue;
      all.splice(all.indexOf(w), 1);
    }
    for (const [i, p] of vehicles.entries()) {
      if (!p.driven || !p.alive) continue;
      let n = all.filter((w) => w.by === i).length;
      for (; n < this.wants(p); n++) {
        let who = this.next(p, bone === p);
        if (who < 0) who = this.next(p, true);
        if (who < 0) break;
        const other = all.find((w) => w.by === i);
        const side = other ? (-other.side as 1 | -1) : this.sideOf(vehicles[who]!, i);
        all.push({ who, by: i, side, off: BESIDE.off, next: 0, round: 1, ...NOBODY });
      }
    }
  }

  /** How many are to keep by somebody now. */
  private wants(p: Vehicle): number {
    return this.bout.bone?.holder === p ? 2 : 1;
  }

  private rank(w: Wing): number {
    return this.all.filter((o) => o.by === w.by).indexOf(w) + 1;
  }

  /** On which side of somebody one is. */
  private sideOf(v: Vehicle, by: number): 1 | -1 {
    const p = this.game.vehicles[by]!;
    const a = this.ways.get(by) ?? p.a;
    return (v.y - p.y) * Math.cos(a) - (v.x - p.x) * Math.sin(a) >= 0 ? 1 : -1;
  }

  /** Who of the others comes to somebody: whoever is there soonest, and of those with a lot on them none, or `any`. */
  private next(p: Vehicle, any: boolean): number {
    const { game, bout, all, full } = this;
    let [best, least] = [-1, Infinity];
    for (const [i, v] of game.vehicles.entries()) {
      if (v.driven || !v.alive || bout.foes(v, p) || v === p || bout.bone?.holder === v) continue;
      if (all.some((w) => w.who === i) || (!any && full.has(i))) continue;
      const far = Math.hypot(v.x - p.x, v.y - p.y) + v.load!.n;
      if (far < least) [best, least] = [i, far];
    }
    return best;
  }

  /** Where one has to be now, and how far behind that it is along the way they go; `on`: whether that is where it
   * goes on with whoever drives, or a place out there. */
  place(who: number): Place | null {
    const w = this.all.find((o) => o.who === who);
    if (!w) return null;
    const { game, bout } = this;
    const p = game.vehicles[w.by]!;
    const v = game.vehicles[who]!;
    const pulls = bout.bone?.holder === p;
    const a = this.ways.get(w.by) ?? p.a;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const beside = (v.y - p.y) * c - (v.x - p.x) * s;
    if (!pulls && game.time >= w.next) {
      w.next = game.time + SWEEPS.every;
      this.looks(w, p, c, s, beside);
      w.prey = this.preys(w, p, a);
      w.comes = this.threat(p, v);
      w.robs = this.robber(p, v);
    }
    const meets = w.comes?.alive ? this.meets(w.comes, p, v) : null;
    if (meets) return { x: meets[0], y: meets[1], behind: 0, p, on: false, at: w.comes };
    if (this.fetching(w)) {
      const [x, y] = this.gets(w.robs!, v) ?? [w.robs!.x, w.robs!.y];
      return { x, y, behind: 0, p, on: false, at: w.robs };
    }
    if (!pulls && w.prey?.alive) return this.rounds(w, w.prey, p, v, c, s);
    const crosses = !pulls && beside * w.side < CROSSES.near / 2 && Math.abs(beside) < CROSSES.near;
    const on = pulls ? SLED.on : crosses ? CROSSES.on : BESIDE.on;
    const off = pulls ? SLED.off : w.off;
    const at = (side: number, part = 1): [number, number] => [
      p.x + c * on - s * off * side * part,
      p.y + s * on + c * off * side * part,
    ];
    let [x, y] = at(w.side);
    for (let part = 0.8; bout.arena.inside(x, y) < EDGE && part >= 0; part -= 0.2)
      [x, y] = at(w.side, part);
    return { x, y, behind: (x - v.x) * c + (y - v.y) * s, p, on: true };
  }

  /** Who of the others is about to run into somebody from where they do not look, the first of them. */
  private threat(p: Vehicle, v: Vehicle): Vehicle | null {
    const { game, bout } = this;
    let [first, least]: [Vehicle | null, number] = [null, Infinity];
    for (const o of game.vehicles) {
      if (!o.alive || !bout.foes(p, o) || o.safe > 0.3 || bout.housed(o, o.x, o.y)) continue;
      const [dx, dy] = [o.x - p.x, o.y - p.y];
      if (Math.abs(turn(p.a, Math.atan2(dy, dx))) < GUARDS.nose) continue;
      const [vx, vy] = [o.vx - p.vx, o.vy - p.vy];
      const goes = vx * vx + vy * vy;
      const t = -(dx * vx + dy * vy) / Math.max(1, goes);
      if (t < GUARDS.least || t > GUARDS.soon || t > least) continue;
      if (t * goes < GUARDS.closes * Math.hypot(dx, dy)) continue;
      if (Math.hypot(dx + vx * t, dy + vy * t) > GUARDS.miss || !this.meets(o, p, v)) continue;
      [first, least] = [o, t];
    }
    return first;
  }

  /** Where one gets to somebody before those are at the one it keeps by. */
  private meets(o: Vehicle, p: Vehicle, v: Vehicle): readonly [number, number] | null {
    for (let t = 0.05; t <= GUARDS.soon; t += 0.1) {
      const [x, y] = [o.x + o.vx * t, o.y + o.vy * t];
      if (Math.hypot(x - p.x - p.vx * t, y - p.y - p.vy * t) < GUARDS.before) return null;
      if (Math.hypot(x - v.x, y - v.y) < GUARDS.fast * t + GUARDS.room) return [x, y];
    }
    return null;
  }

  /** Whether it is on its way to whoever has the golden bone. */
  private fetching({ robs }: Wing): boolean {
    return robs !== null && robs === this.bout.bone?.holder;
  }

  /** It has got to them: off it comes. */
  private fetches(v: Vehicle, o: Vehicle): void {
    const { game, bout } = this;
    const [dx, dy] = [o.x - v.x, o.y - v.y];
    const way = Math.atan2(dy, dx);
    if (Math.hypot(dx, dy) > rim(v, way) + rim(o, way) + FETCHES.grabs) return;
    if (Math.abs(o.z - v.z) > o.spec.hull.high) return;
    bout.bone!.struck(o, v, 1);
    if (bout.bone!.holder === o) return;
    if (game.fx.seen(o.x, o.y)) bang(game.fx, o.x, o.y, o.z + 14, 0.7);
    game.noise('punch', o.x, o.y, 0.6);
  }

  /** Who has the golden bone, if it can be fetched from them. */
  private robber(p: Vehicle, v: Vehicle): Vehicle | null {
    const o = this.bout.bone?.holder;
    if (!o || !this.bout.foes(p, o) || o.away) return null;
    const [dx, dy] = [o.x - p.x, o.y - p.y];
    const off = Math.hypot(dx, dy);
    if (off > FETCHES.from || !this.gets(o, v)) return null;
    const before = Math.abs(turn(p.a, Math.atan2(dy, dx))) < FETCHES.nose;
    return off < FETCHES.near && before ? null : o;
  }

  /** Where one gets to somebody, if they are not at home before that. */
  private gets(o: Vehicle, v: Vehicle): readonly [number, number] | null {
    const home = this.bout.home(o);
    for (let t = 0.05; t <= FETCHES.soon; t += 0.1) {
      const [x, y] = [o.x + o.vx * t, o.y + o.vy * t];
      if (home && Math.hypot(x - home.x, y - home.y) < home.r) return null;
      if (Math.hypot(x - v.x, y - v.y) < FETCHES.fast * t + GUARDS.room) return [x, y];
    }
    return null;
  }

  /** Whom of the others the line is to get next. */
  private preys(w: Wing, p: Vehicle, a: number): Vehicle | null {
    const { game, bout } = this;
    let [best, least]: [Vehicle | null, number] = [null, Infinity];
    for (const [i, o] of game.vehicles.entries()) {
      if (!o.alive || !bout.foes(p, o) || o.safe > 0.3 || bout.housed(o, o.x, o.y)) continue;
      const [dx, dy] = [o.x - p.x, o.y - p.y];
      const off = Math.hypot(dx, dy);
      if (off > ROUNDS.from || bout.leashes?.spares(o)) continue;
      // whoever goes by has gone by before it is round them
      if (Math.hypot(o.vx - p.vx, o.vy - p.vy) > ROUNDS.fast) continue;
      const beside = Math.abs(turn(a, Math.atan2(dy, dx)));
      if (beside < ROUNDS.nose && p.speed > 150) continue;
      const much =
        off -
        (bout.thieves.of(i) === p ? ROUNDS.after : 0) -
        (w.prey === o ? ROUNDS.stays : 0) -
        Math.min(200, o.load!.n) * 0.4;
      if (much < least) [best, least] = [o, much];
    }
    return best;
  }

  /** The way round behind somebody of the others, seen from whoever it keeps by. */
  private rounds(w: Wing, o: Vehicle, p: Vehicle, v: Vehicle, c: number, s: number): Place {
    const t = ROUNDS.soon;
    const [x, y] = [p.x + p.vx * t, p.y + p.vy * t];
    const [dx, dy] = [o.x + o.vx * t - x, o.y + o.vy * t - y];
    const to = Math.atan2(dy, dx);
    const off = turn(to, Math.atan2(v.y - y, v.x - x));
    if (Math.abs(off) > 0.06) w.round = off > 0 ? 1 : -1;
    const past = Math.hypot(v.x - p.x, v.y - p.y) > Math.hypot(o.x - p.x, o.y - p.y) + ROUNDS.past;
    const a =
      to + w.round * (past ? -ROUNDS.on : Math.max(ROUNDS.opens, Math.min(1.3, Math.abs(off))));
    const far = Math.min(ROUNDS.most, Math.hypot(dx, dy) + ROUNDS.beyond);
    const [px, py] = [x + Math.cos(a) * far, y + Math.sin(a) * far];
    return { x: px, y: py, behind: (px - v.x) * c + (py - v.y) * s, p, on: false };
  }

  /** On which side it had better be, and how far off, for the leash to catch something: `c` and `s` are the way of
   * whoever it keeps by, `beside` where it is itself. */
  private looks(w: Wing, p: Vehicle, c: number, s: number, beside: number): void {
    const { game, bout } = this;
    // as they have turned round it is on their other side, and stays there
    if (Math.abs(beside) > 60) w.side = beside > 0 ? 1 : -1;
    const goes = p.vx * c + p.vy * s;
    /** What there is to the left and to the right, and how far off the last of it. */
    const much = [0, 0];
    const far = [0, 0];
    const adds = (side: number, worth: number, off: number): void => {
      const k = side > 0 ? 0 : 1;
      much[k]! += worth;
      far[k] = Math.max(far[k]!, off + SWEEPS.by);
    };
    for (const o of game.vehicles) {
      if (!o.alive || !bout.foes(p, o) || o.safe > 0.6 || bout.housed(o, o.x, o.y)) continue;
      const [dx, dy] = [o.x - p.x, o.y - p.y];
      const on = dx * c + dy * s;
      const closes = goes - (o.vx * c + o.vy * s);
      const t = closes > 40 ? on / closes : Infinity;
      if (on < -20 || t > SWEEPS.soon) continue;
      const off = dy * c - dx * s + (o.vy * c - o.vx * s) * Math.max(0, t);
      if (Math.abs(off) > SWEEPS.wide) continue;
      const side = Math.abs(off) < 34 ? w.side : Math.sign(off);
      // on their other side only if it can be there by then
      if (side !== w.side && t < SWEEPS.late) continue;
      adds(side, (SWEEPS.foe + o.load!.n) / (0.6 + Math.max(0, t)), Math.abs(off));
    }
    const { on: reach } = SWEEPS;
    game.world.near(p.x + c * reach * 0.55, p.y + s * reach * 0.55, reach * 0.5, (o) => {
      const { hold, launches, tough } = o.model.kind;
      if (hold === 'none' || hold === 'soft' || launches || tough || bout.rim(o)) return;
      const [dx, dy] = [o.x - p.x, o.y - p.y];
      const [on, off] = [dx * c + dy * s, dy * c - dx * s];
      if (on < 20 || on > reach || Math.abs(off) < 40 || Math.abs(off) > SWEEPS.wide) return;
      adds(Math.sign(off), Math.min(200, bout.scrap.worth(o)), Math.abs(off));
    });
    const k = w.side > 0 ? 0 : 1;
    if (much[1 - k]! > Math.max(150, much[k]! * SWEEPS.crosses)) w.side = -w.side as 1 | -1;
    const off = far[w.side > 0 ? 0 : 1]! || BESIDE.off;
    w.off = Math.max(SWEEPS.least, Math.min(SWEEPS.most, off));
  }

  /** What it does with its hands for that. */
  hands(v: Vehicle, who: number, way: Way, dt: number): Controls | null {
    const at = this.place(who);
    if (!at) return null;
    const { x, y, behind, p } = at;
    const top = v.spec.top * (v.tuned?.zip ?? 1) * v.help;
    if (!at.on) {
      const c = way.go(v, x, y, top * 1.42, dt);
      c.jump = way.held || (!at.at && this.leaps(v, p));
      // straight at them, whatever stands there
      if (at.at && Math.hypot(x - v.x, y - v.y) < 260 && !c.brake)
        c.want = Math.atan2(y - v.y, x - v.x);
      c.boost = v.boost > 0.05 && !c.brake && Math.abs(turn(v.a, c.want ?? v.a)) < 0.5;
      return c;
    }
    const fast = Math.max(70, Math.min(top * 1.42, p.speed + behind * 1.6));
    const on = Math.min(AHEAD, Math.hypot(x - v.x, y - v.y) / 200 + 0.2);
    const c = way.go(v, x + p.vx * on, y + p.vy * on, fast, dt);
    c.jump = way.held || this.leaps(v, p);
    c.boost = v.boost > 0.05 && behind > 120 && !c.brake;
    return c;
  }

  /** How many times as fast one is for it. */
  pace(v: Vehicle): number {
    const { game, bout } = this;
    if (!this.all.length) return 1;
    const at = v.driven ? null : this.place(game.who(v));
    if (at && !at.on) return 1 + PACE.most;
    if (at) return 1 + Math.max(0, Math.min(PACE.most, at.behind * PACE.each));
    if (bout.bone?.holder !== v) return 1;
    return 1 + PACE.pulls * bout.leashes!.all.filter((l) => l.by === v || l.mate === v).length;
  }

  *print(): Generator<number> {
    for (const { who, by, side, off, round } of this.all)
      for (const n of [who, by, side, off, round]) yield n;
    for (const a of this.ways.values()) yield a;
  }
}
