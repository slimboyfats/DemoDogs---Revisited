import { sq } from '../engine/exact';
import { chain, rotation, translation, type Mat4 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { glints } from '../fx/arena';
import { quake } from '../fx/cats';
import { EARTH } from '../world/air';
import type { Rules } from '../world/pitch';
import { Solid } from '../world/solid';
import type { Bout } from './bout';
import type { Game } from './game';
import { ring } from './lobs';
import { lookOf } from './looks';

/** Seconds a place is left empty at the least, and between two things that come down: when little is
 * missing, and when nearly all of it is. */
const RESTS = 8;
const EVERY = { few: 1.1, many: 0.22 } as const;
/** What part of all there is may be missing before anything comes; and what is left of a thing, when
 * it is as good as gone. */
const MISSED = 0.04;
const SPENT = 0.42;
/** From how high it falls, and for how many seconds; the great prize, that everybody is to see. */
const FALLS = { from: 640, takes: 1.35 } as const;
const COMES = { from: 1100, takes: 3.4 } as const;
/** How far from it everybody has to be as it sets out. */
const CLEAR = 46;
/** What it does to one who is under it all the same: harm, and what part of the pile that costs. */
const UNDER = { hurts: 0.55, sheds: 0.4, throws: 210 } as const;
/** Whoever drives and has got nothing for `after` seconds has something come down before them, sooner
 * than anybody else gets anything: so much rather there than elsewhere, less and less up to so far from
 * where they are about to be `ahead` seconds later. */
const DULL = { after: 2.2, few: 3, ahead: 2.4, far: 620, much: 6, every: 0.7 } as const;
/** Where rounds are easy to follow (`Game.calms`) all else comes back behind their backs, unless it has been
 * gone for so many seconds; and quietly: such a part of the thump there was, seen and heard, as it was 95
 * times a minute. */
const QUIET = { late: 40, thump: 0.35 } as const;
/** How many places are looked at in a step. */
const LOOKS = 6;
/** Half a side of the ring that is drawn where it comes down. */
const RING = 18.5;
/** The golden bone: when it comes, by how many seconds are left of a round as long as they are; how
 * many cubes there are in it; how far off the middle it comes down, and how much room it has about
 * it if there is any. */
export const PRIZE = {
  at: { teams: [72], solo: [62] } satisfies Record<Rules, readonly number[]>,
  worth: 500,
  off: { teams: { x: 130, y: 1450 }, solo: { x: 1500, y: 1250 } } satisfies Record<Rules, object>,
  room: 120,
} as const;

/** A place where something stands, or stood. */
interface Place {
  s: Solid;
  /** Where it stands: a piece of it takes its own along. */
  readonly m: Mat4;
  readonly worth: number;
  /** Since when it is gone, or -1; and whether the next one is on its way. */
  gone: number;
  comes: boolean;
}

/** Something on its way down: it stands where it will, but it is not there yet. */
interface Fall {
  readonly s: Solid;
  readonly place: Place | null;
  t: number;
}

const at: Mat4 = new Float32Array(16);

/**
 * Whatever is blown up in an arena comes down from the sky again, later on, where it stood: with a
 * thump, whole, on to what is left of it. So there is always something to blow up everywhere. And
 * twice in a round a great golden bone does, that is worth more than anything else there.
 */
export class Drops {
  readonly all: Place[] = [];
  readonly falling: Fall[] = [];
  /** The golden bone, on its way or there; and whether one is due, and waits until nothing else calls. */
  prize: Solid | null = null;
  private due = false;
  private readonly target: Handle;
  /** For how many seconds one falls here. */
  private readonly takes: number;
  /** How many cubes there were in all of it, and in what is missing. */
  private whole = 0;
  private lost = 0;
  private look = 0;
  private wait: number = EVERY.few;
  private glint = 0;
  /** How many each of those who drive had got when they last got a few, and when that was. */
  private readonly had = new Map<number, { n: number; at: number }>();
  /** Where it is dull for one of them. */
  private readonly dull: { x: number; y: number }[] = [];

  constructor(
    r: Renderer,
    private readonly game: Game,
    private readonly bout: Bout,
  ) {
    this.target = lookOf(r, 'arms-target', PASS.picture);
    this.takes = FALLS.takes * Math.sqrt(EARTH.fall / game.world.air.fall);
    game.world.near(0, 0, 1e4, (s) => {
      if (s.model.kind.launches || bout.rim(s)) return;
      const worth = bout.scrap.worth(s);
      this.whole += worth;
      this.all.push({ s, m: s.m.slice(), worth, gone: -1, comes: false });
    });
  }

  /** `was`: how many seconds were left a step ago. */
  step(dt: number, was: number): void {
    const { game, all, falling, bout } = this;
    const due = PRIZE.at[bout.rules].map((t) => t * bout.brief);
    // (there are others all round, one after another, that one brings home: game/bone.ts)
    const none = bout.bone !== null || game.lacks('bone');
    if (!none && due.some((t) => was > t && bout.left <= t)) this.due = true;
    if (this.due && bout.stage.free) this.great();
    if (this.prize?.gone) {
      this.prize = null;
      game.news.push({ text: 'GRAB THE GOLD!', tone: 'good' });
    } else if (this.prize && game.time > this.glint) {
      this.glint = game.time + 0.05;
      glints(game.fx, this.prize.x, this.prize.y, 30, this.prize.top);
    }
    for (let k = 0; k < LOOKS && all.length; k++) {
      const p = all[(this.look = (this.look + 1) % all.length)]!;
      if (p.gone >= 0 || !spent(p.s)) continue;
      p.gone = game.time;
      this.lost += p.worth;
    }
    this.looks();
    this.wait -= dt;
    if (this.wait <= 0) {
      const part = this.lost / this.whole;
      this.wait = EVERY.few + (EVERY.many - EVERY.few) * Math.min(1, part * 1.6);
      if (this.dull.length) this.wait = Math.min(this.wait, DULL.every);
      if (part > MISSED) this.sends();
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i]!;
      f.t += dt;
      if (f.t < (f.place ? this.takes : COMES.takes)) continue;
      falling.splice(i, 1);
      this.lands(f);
    }
  }

  /** For whom nothing has happened just now, and where they will be in a moment. */
  private looks(): void {
    const { game, bout, had, dull } = this;
    dull.length = 0;
    for (const v of game.people) {
      const i = game.who(v);
      const n = bout.gets[i]!;
      const was = had.get(i);
      if (!was || n > was.n + DULL.few || !v.alive) had.set(i, { n, at: game.time });
      else if (game.time > was.at + DULL.after)
        dull.push({ x: v.x + v.vx * DULL.ahead, y: v.y + v.vy * DULL.ahead });
    }
  }

  /** How much rather something is to come down at a place than anywhere, that has been gone from there
   * for so long; 0: not now. */
  private wanted({ x, y }: Solid, since: number): number {
    let near = 0;
    for (const d of this.dull) near = Math.max(near, 1 - Math.hypot(d.x - x, d.y - y) / DULL.far);
    const seen = near <= 0 && since < QUIET.late && this.game.calms;
    return seen && !this.bout.stage.hides(x, y) ? 0 : 1 + DULL.much * near;
  }

  /** The next one sets out: one that has been gone for long, and that nobody is near to. */
  private sends(): void {
    const { game } = this;
    let best: Place | null = null;
    let most = 0;
    for (const p of this.all) {
      if (p.gone < 0 || p.comes) continue;
      const since = game.time - p.gone;
      if (since < RESTS) continue;
      const much = since * (0.4 + game.roll()) * this.wanted(p.s, since);
      if (much > most && this.free(p.s)) [best, most] = [p, much];
    }
    if (!best) return;
    best.comes = true;
    this.falling.push({ s: new Solid(best.s.model, best.m), place: best, t: 0 });
    if (!game.calms) game.noise('whistle', best.s.x, best.s.y, 0.5);
  }

  /** Something else comes down that was gone: whether there is room for it now. */
  brings(s: Solid): boolean {
    if (!this.free(s)) return false;
    this.falling.push({ s, place: null, t: 0 });
    this.game.noise('whistle', s.x, s.y, 0.6);
    return true;
  }

  private free({ x, y, reach }: Solid): boolean {
    const { prize } = this;
    if (prize && sq(prize.x - x) + sq(prize.y - y) < sq(reach + prize.reach)) return false;
    return this.game.vehicles.every(
      (v) => !v.alive || sq(v.x - x) + sq(v.y - y) > sq(reach + CLEAR),
    );
  }

  /** The golden bone is on its way: as near to the one side as to the other, or nearer to whichever
   * is behind. */
  private great(): void {
    const { game, bout } = this;
    this.due = false;
    if (this.prize && !this.prize.gone) return;
    const off = PRIZE.off[bout.rules];
    let [x, y] = [0, 0];
    for (let k = 0; k < 24; k++) {
      x = bout.evens.bone + (game.roll() * 2 - 1) * off.x;
      y = (game.roll() * 2 - 1) * off.y;
      let room = !bout.great?.keeps?.(x, y);
      game.world.near(x, y, PRIZE.room, (s) => {
        if (s.model.kind.hold === 'fixed') room = false;
      });
      if (room) break;
    }
    const model = game.world.model('prize-bone');
    const { scale, vol } = model;
    const m = chain(
      translation(x, y, -4),
      rotation(2, game.roll() * Math.PI),
      // it sticks in the ground at a slant, as it came
      rotation(1, 0.16),
      translation((-vol.sx * scale) / 2, (-vol.sy * scale) / 2, 0),
    );
    for (let i = 0; i < 12; i++) m[i]! *= scale;
    const s = new Solid(model, m);
    s.per = s.bulk / PRIZE.worth;
    this.prize = s;
    this.falling.push({ s, place: null, t: 0 });
    game.noise('whistle', x, y, 1);
    game.news.push({ text: 'GOLDEN BONE!', big: true, tone: 'good' });
  }

  /** There it is: what was left there goes to cubes, and what lies about makes room. */
  private lands({ s, place }: Fall): void {
    const { game, bout } = this;
    const { world, fx } = game;
    const { scrap } = bout;
    const { x, y, floor, reach } = s;
    const [w, d] = [(floor.x1 - floor.x0) / 2, (floor.y1 - floor.y0) / 2];
    const wide = Math.max(w, d);
    const under = ({ x: a, y: b }: { x: number; y: number }): boolean =>
      Math.abs(a - x) < w && Math.abs(b - y) < d;
    const crushed: Solid[] = [];
    if (place) {
      if (!place.s.gone) crushed.push(place.s);
      [place.s, place.gone, place.comes] = [s, -1, false];
      this.lost -= place.worth;
    } else
      world.near(x, y, wide, (o) => {
        if (under(o) || o.model.kind.hold === 'fixed') crushed.push(o);
      });
    for (const o of crushed) {
      scrap.all(o, 0, 0);
      world.remove(o);
    }
    for (const o of game.pieces.all) {
      if (o.gone || !under({ x: o.px, y: o.py })) continue;
      scrap.all(o, 0, 0);
      o.gone = true;
    }
    world.land.fill(x, y, wide);
    world.adds(s);
    scrap.wake(x, y, wide * 1.5);
    scrap.blast(x, y, 0, wide * 0.6, null);
    for (const v of game.vehicles) {
      if (!v.alive || v.away || v.z > s.top) continue;
      const [dx, dy] = [v.x - x || 0.01, v.y - y || 0.01];
      const { long } = v.spec.hull;
      const out = Math.min((w + long) / Math.abs(dx), (d + long) / Math.abs(dy));
      if (out <= 1) continue;
      const far = Math.hypot(dx, dy);
      [v.x, v.y] = [x + dx * out, y + dy * out];
      v.knock(x, y, (dx / far) * UNDER.throws, (dy / far) * UNDER.throws);
      bout.sheds(v, Math.ceil(v.load!.n * UNDER.sheds), x, y, 20, 160);
      game.harm(v, UNDER.hurts, null);
    }
    const quiet = place !== null && game.calms ? QUIET.thump : 1;
    const r = (place ? Math.max(5, Math.min(20, reach * 0.24)) : 27) * quiet;
    quake(fx, x, y, 0, r, world.land.top(x, y));
    if (quiet === 1) fx.jolt(x, y, 2 + r * 0.25);
    world.gust(x, y, r, game.time);
    game.noise('land', x, y, Math.min(1, r / 14));
    if (r > 9) game.noise('fall', x, y, Math.min(1, r / 20));
  }

  draw(r: Renderer): void {
    const { world, time } = this.game;
    for (const { s, place, t } of this.falling) {
      const { model, m, x, y, floor } = s;
      const { from } = place ? FALLS : COMES;
      const k = t / (place ? this.takes : COMES.takes);
      at.set(m);
      at[14]! += from * (1 - k * k);
      const big = Math.max(floor.x1 - floor.x0, floor.y1 - floor.y0) / 2 / RING;
      ring(r, this.target, [x, y, 0], k, time, big);
      if (r.knows(floor, at[14]! + s.top)) r.draw(model.h, at);
      else world.afar(model, model.h, at, x, y);
    }
  }

  *print(): Generator<number> {
    yield this.lost;
    yield this.prize?.x ?? 0;
    for (const f of this.falling) yield f.s.x + f.t;
  }
}

/** Whether there is as good as nothing of a thing where it stood. */
const spent = (s: Solid): boolean => s.gone || s.left < s.model.count * SPENT;
