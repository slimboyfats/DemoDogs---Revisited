import { sq } from '../engine/exact';
import { M, MATERIALS, materialOf } from '../engine/materials';
import { identity, type Mat4, type Vec3 } from '../engine/math';
import type { Camera, Renderer } from '../engine/renderer';
import { dice } from '../models/kit';
import type { Pose } from '../models/place';
import { EARTH } from '../world/air';
import { worldOf } from '../world/worlds';
import { DT, STEP, type Game } from './game';
import { GARAGE, type Make } from './garage';
import { LIGHTS } from './planet';
import { putOn, rises, type Rise, type Rises } from './rises';
import { EDGE } from './scrap';
import { tinted } from './sides';
import { Spot } from './spot';
import type { Vehicle } from './vehicle';

/** So many seconds after the time is up the picture goes over to it: as long as one looks at how it
 * all ended. */
export const CUTS = 1.15;
/** How much room there is for each of them from side to side, in teams for each of a side and between
 * the two; how many cubes a stack is wide for one, and deep. */
const ROOM = { one: 44, each: 42.5, between: 24, wide: 8, deep: 13 } as const;
/** What of the picture it fills, from the left and from the top: beside where one reads how it came
 * out, and on a phone held upright between that and the buttons. `foot` is where the ground is that
 * they stand on; the highest is never higher than `most`, or there would be too many cubes. */
const FILLS = {
  wide: { left: 0.012, right: 0.632, top: 0.06, foot: 0.765 },
  upright: { left: 0.02, right: 0.98, top: 0.29, foot: 0.645 },
  most: 200,
} as const;
/** How it is looked at: how far down, and how much of it all, in radians. The eye stands still. It does so
 * from further off where whoever has won is so tall, with a dog and a hat, that there would be no more than
 * so much of a stack under them. */
const LOOKS = { tilt: 0.13, lens: 0.66, least: 48 } as const;
/** How a cube comes to its place: for so many seconds, out of the ground so far off, in a bow so high,
 * the slower the further off it still is; and how much sooner than others some of its row do. */
const COMES = { takes: 0.44, near: 26, far: 150, bow: 46, under: 8, lag: 0.1 } as const;
/** What part of a stack is in the colour of whose it is. The rest is what they truly had. */
const OWN = 0.56;
/** Where there are sides all of it is of that colour, but for one in so many that is of its trim. */
const TRIMMED = 9;
/** Where the sun does not get at their front one could not tell whose is whose: so much light they give
 * off there by themselves, and how much of the sun is enough to need none. */
const SHADE = { most: 0.13, sun: 0.35 } as const;
/** So far behind them nothing may stand that would look as if it were one of them. */
const BEHIND = 280;
/** In teams, how long after one has seen who has won the other stack goes up: with so much of a blast,
 * its cubes flying so fast; and how much of it stays there in heaps. */
const BANG = { after: 0.3, r: 34, fast: 150, up: 190, rows: 2, stays: 0.55 } as const;
/** Whoever stood on that is thrown up, comes down before it and hops so many times as fast again; how
 * many it had been stays to be read over the tallest of them, and is so high itself. */
const FALLS = { up: 105, ahead: 26, aside: 7, hops: 0.42, leans: 0.42, reads: 30 } as const;
/** Whoever has won jumps for joy: how high, and for how many seconds each time. */
const JOY = { high: 15, takes: 0.52, every: 0.86 } as const;
/** Fireworks and confetti for them: seconds between two, how many, and how far off to either side. */
const SHELLS = { every: 1.05, behind: 430, aside: 420, up: 60 } as const;
const SALVOS = { every: 1.7, n: 5, of: 60 } as const;
/** Seconds between two beats of the drum while they go up, at first and in the end. */
const DRUMS = { slow: 0.19, fast: 0.075 } as const;
/** How much a vehicle rocks on its springs as what is under it stops, and how soon that is over. */
const ROCKS = { much: 0.085, fast: 17, ends: 5.5 } as const;
/** A mech is as high as a stack: it sits up there on its heels, its knees bent so far, and is glad
 * without a hop: it gets up a little, both guns in the air. How long its legs are, down to the knee
 * and on to the foot, and how far each joint turns. */
const SITS = { knees: 1.6, ups: 0.6, guns: 1.15 } as const;
const LEGS = { thigh: 21, shin: 25, up: 0.95, down: 0.8 } as const;
/** How far it comes down for that. */
const sits = (k: number): number =>
  LEGS.thigh * (1 - Math.cos(LEGS.up * k)) + LEGS.shin * (1 - Math.cos(LEGS.down * k));

/** One of the stacks as it stands there. */
interface Stack {
  readonly rise: Rise;
  /** Where its middle is, to the right of the picture's, and how many cubes it is wide. */
  readonly w: number;
  readonly wide: number;
  /** When each of its rows is there, from the ground up. */
  readonly due: readonly number[];
  /** All of it one can see: for each cube where it belongs, where it comes from, when it is there and
   * what it is. */
  readonly cubes: Float32Array;
  /** What it is made of. */
  readonly made: readonly number[];
}
/** Numbers to one cube of those: its place, where it comes from, when, its material, its own. */
const EACH = 9;

/** The material that comes nearest to a colour, of those that neither shine by themselves nor are
 * looked through. */
function near(color: string): number {
  const rgb = (c: string): Vec3 =>
    [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as unknown as Vec3;
  const [r, g, b] = rgb(color);
  let best = 1;
  let least = Infinity;
  for (let m = 1; m <= MATERIALS; m++) {
    const { color: c, glow, clear } = materialOf(m);
    if (glow || clear || !c.startsWith('#') || c.length < 7) continue;
    const [x, y, z] = rgb(c);
    const far = sq(x - r) + sq(y - g) + sq(z - b);
    if (far < least) [best, least] = [m, far];
  }
  return best;
}

/** How high something is that was thrown up that fast from so high up, so many seconds ago: it comes
 * down and hops a few times. */
function falls(from: number, up: number, pulls: number, t: number): number {
  const lands = (up + Math.sqrt(sq(up) + 2 * pulls * from)) / pulls;
  if (t < lands) return from + up * t - (pulls * sq(t)) / 2;
  let left = t - lands;
  let v = pulls * lands - up;
  for (let i = 0; i < 4; i++) {
    v *= FALLS.hops;
    const air = (2 * v) / pulls;
    if (left < air) return v * left - (pulls * sq(left)) / 2;
    left -= air;
  }
  return 0;
}

/**
 * The end of a round: what everybody has is stacked up under them, and up they all go at once, until
 * one stack after another stops; whoever goes up highest has won. In teams there are two of them, what
 * each brought home goes on to that of their side, one lot after another, and the lower one blows up.
 * It stands where one's own vehicle does on the first screen. It is only there to be looked at, by each
 * phone on its own: all that the rules know stays as it was when the time was up.
 */
export class Stacks {
  readonly rises: Rises;
  /** All who were in it, each as good as new: these are only here. */
  readonly cast: readonly Vehicle[];
  private readonly at: Spot;
  /** How high the ground is under them, and how much light of their own they give off. */
  private readonly z: number;
  private readonly lit: number;
  private readonly began: number;
  /** So many seconds of it were left out. */
  private skipped = 0;
  /** Up to when what happens has happened. */
  private was = 0;
  private stacks: readonly Stack[] = [];
  /** For which shape of the screen that is, and how high the highest is there. */
  private shape = 0;
  private tall = 0;
  /** So high the picture has to be over the ground at the least; and how high over that one reads what those
   * had who have lost. */
  private readonly needs: number;
  private readonly reads: number;
  private drums = 0;
  private shells = 0;
  private salvos = 0;
  private shot = 0;

  constructor(private readonly game: Game) {
    const { bout, vehicles, world } = game;
    const { teams } = bout!;
    const has = vehicles.map((v, i) => ({ team: v.team, n: bout!.share(i) }));
    this.rises = rises(has, teams ? [bout!.score(0), bout!.score(1)] : null);
    this.began = game.time;
    this.at = new Spot(game);
    this.cast = vehicles.map((v) => {
      const is = game.build(v.name, this.at.x, this.at.y, this.at.a, game.sides.coat(v));
      is.team = v.team;
      return is;
    });
    const half = this.width / 2;
    let high = -Infinity;
    for (let w = -half; w <= half; w += 11)
      for (const u of [-1, 0, 1]) high = Math.max(high, world.height(...this.at.at(u * DEEP, w)));
    this.z = high;
    const [sx, sy] = worldOf(world.name).day.from;
    const sun = Math.cos(this.at.a) * sx + Math.sin(this.at.a) * sy;
    this.lit = SHADE.most * Math.max(0, Math.min(1, 1 - sun / SHADE.sun));
    const { all, won } = this.rises;
    const heads = all.map(({ who }, k) =>
      Math.max(...who.map((i) => this.head(this.cast[i]!, k === won))),
    );
    this.needs = Math.max(...all.map(({ high }, k) => heads[k]! + high * LOOKS.least));
    this.reads = (teams ? heads[1 - Math.max(0, won)]! : 0) + FALLS.reads;
    this.at.clears(half + 20, this.look(game.view.shape).away, BEHIND);
    // nothing of what is on the screen turns with the driver any more
    game.view.near = true;
    this.builds(game.view.shape);
  }

  /** How many seconds of it have gone by, up to the picture that is drawn now. */
  get t(): number {
    return ((this.game.time - this.began) * STEP) / DT + this.skipped;
  }

  /** For how long one has been able to see who has won. */
  get won(): number {
    return Math.max(0, this.t - this.rises.told);
  }

  /** Whoever has seen enough sees how it ends. */
  skip(): void {
    const { t } = this;
    const { told } = this.rises;
    if (t >= told) return;
    this.skipped += told - 0.01 - t;
    this.was = this.t;
  }

  /** From where to where it all reaches from side to side. */
  private get width(): number {
    const n = this.game.vehicles.length;
    return this.game.bout!.teams ? n * ROOM.each + ROOM.between : n * ROOM.one;
  }

  /** Where one of them stands, to the right of the middle: whoever looks at it not far from that. */
  private place(i: number): number {
    const { vehicles, me, bout } = this.game;
    const n = vehicles.length;
    if (!bout!.teams) {
      const [own, mid] = [vehicles.indexOf(me), Math.floor((n - 1) / 2)];
      const seat = i === own ? mid : i === mid ? own : i;
      return (seat - (n - 1) / 2) * ROOM.one;
    }
    const { who } = this.rises.all[vehicles[i]!.team]!;
    const side = vehicles[i]!.team ? 1 : -1;
    const seat = who.indexOf(i);
    const from = side < 0 ? who.length - 1 - seat : seat;
    return side * (ROOM.between / 2 + (from + 0.5) * ROOM.each);
  }

  // ---- what stands there

  /** How high one of them gets up there at the most, `glad` or not: with its dog, and what that has on. */
  private head(v: Vehicle, glad: boolean): number {
    const { finery, pups } = this.game;
    const high = Math.max(v.high, finery.hats.tall(v, finery.head(v), pups.tall(v)));
    if (v.spec.kind === 'mech') return high - sits(SITS.knees - (glad ? SITS.ups : 0));
    return high + (glad ? JOY.high : 0);
  }

  /** What of it one has: those that were truly there, in the colour of whoever has them; and if they are
   * of what they were, enough of one's own colour among them. */
  private made(k: number): readonly number[] {
    const { bout, vehicles, sides } = this.game;
    const v = vehicles[k]!;
    const all = bout!.teams ? bout!.planets[k]!['m'] : v.load!['m'];
    const many = Math.min(all.length, bout!.teams ? all.length : v.load!.n);
    const some: number[] = [];
    for (let i = 0; i < 160 && many; i++) {
      const m = all[Math.floor(dice(i, k, 3) * many)]!;
      if (m) some.push(m);
    }
    const dye = bout!.teams ? sides.home(k) : sides.of(v);
    if (dye)
      return (some.length ? some : [M.stone]).map((m, i) => tinted(dye, m, +(i % TRIMMED === 0)));
    const own = bout!.teams ? LIGHTS[k]! : near(GARAGE[v.name as Make].color);
    const more = Math.ceil(((some.length || 1) * OWN) / (1 - OWN));
    return [...some, ...Array.from({ length: more }, () => own)];
  }

  /** All of them for a screen of that shape: on a phone held upright they get higher. */
  private builds(shape: number): void {
    this.shape = shape;
    const { top, foot } = shape < 1 ? FILLS.upright : FILLS.wide;
    // whoever stands on them has to be in the picture as well, and on their hops for joy
    const all = (foot - top) * this.look(shape).high;
    const { teams } = this.game.bout!;
    const room = this.cast.map((v, i) => {
      const k = teams ? this.game.vehicles[i]!.team : i;
      const { high } = this.rises.all[k]!;
      return (all - this.head(v, k === this.rises.won)) / Math.max(high, 0.1);
    });
    this.tall = Math.max(12, Math.floor(Math.min(FILLS.most, ...room) / EDGE)) * EDGE;
    this.stacks = this.rises.all.map((rise, k) => {
      const at = rise.who.map((i) => this.place(i));
      const wide = teams ? Math.round((at.length * ROOM.each) / EDGE) : ROOM.wide;
      const w = at.reduce((sum, x) => sum + x, 0) / (at.length || 1);
      const rows = Math.round((rise.high * this.tall) / EDGE);
      const due: number[] = [];
      for (let t = 0; due.length < rows && t < rise.at + 0.1; t += STEP)
        while (due.length < rows && rise.up(t) * this.tall >= (due.length + 1) * EDGE - 0.01)
          due.push(t);
      while (due.length < rows) due.push(rise.at);
      const made = this.made(k);
      return { rise, w, wide, due, made, cubes: this.shell(w, wide, due, made, k) };
    });
  }

  /** What of one is seen from before it: its front, and the side that looks to the middle. */
  private shell(
    w: number,
    wide: number,
    due: readonly number[],
    made: readonly number[],
    k: number,
  ): Float32Array {
    const { deep } = ROOM;
    const low = this.under(w, wide);
    const list: number[] = [];
    const [nx, ny, nz] = [this.at.at(1, 0), this.at.at(0, 1), this.at.at(0, 0)];
    const [ux, uy] = [nx[0] - nz[0], nx[1] - nz[1]];
    const [wx, wy] = [ny[0] - nz[0], ny[1] - nz[1]];
    const put = (i: number, j: number, row: number): void => {
      const own = dice(i + k * 40, j, row);
      const more = dice(j, row + 60, i + k * 40);
      const [a, b] = [(j + 0.5 - deep / 2) * EDGE, w + (i + 0.5 - wide / 2) * EDGE];
      // it comes from before it or from beside it
      const far = COMES.near + more * COMES.far;
      const way = (own - 0.5) * 3.3;
      const [c, d] = [a + Math.cos(way) * far, b + Math.sin(way) * far];
      const m = made[Math.floor(((own * 977) % 1) * made.length)]!;
      list.push(this.at.x + ux * a + wx * b, this.at.y + uy * a + wy * b);
      list.push(this.z + (row + 0.5) * EDGE);
      list.push(this.at.x + ux * c + wx * d, this.at.y + uy * c + wy * d);
      list.push(this.z - COMES.under);
      list.push(row < 0 ? -9 : due[row]! - more * COMES.lag, m, Math.floor(own * 256));
    };
    const side = w > 0 ? 0 : wide - 1;
    for (let row = low; row < due.length; row++) {
      for (let i = 0; i < wide; i++) put(i, deep - 1, row);
      for (let j = 0; j < deep - 1; j++) put(side, j, row);
    }
    return Float32Array.from(list);
  }

  /** How many rows there are under one where the ground is lower: none above the first counts. */
  private under(w: number, wide: number): number {
    const { world } = this.game;
    let low = this.z;
    for (const u of [-1, 0, 1])
      for (const b of [-1, 0, 1])
        low = Math.min(low, world.height(...this.at.at(u * DEEP, w + (b * wide * EDGE) / 2)));
    return Math.floor((low - this.z) / EDGE) - 1;
  }

  // ---- what happens

  step(): void {
    const { game, was, rises } = this;
    const { t } = this;
    this.was = t;
    const now = (at: number): boolean => was < at && t >= at;
    if (!rises.all.some((r) => r.n)) return this.quiet(now);
    if (t < rises.told && t >= this.drums) {
      const k = Math.min(1, t / rises.told);
      this.drums = t + DRUMS.slow + (DRUMS.fast - DRUMS.slow) * k;
      game.noise('drum', this.at.x, this.at.y, 0.25 + 0.5 * k);
    }
    const { teams } = game.bout!;
    for (const [i, at] of rises.when.entries())
      if (now(at) && at < rises.told) {
        const n = rises.all[teams ? game.vehicles[i]!.team : i]!;
        game.noise(teams ? 'snatch' : 'stack', this.at.x, this.at.y, 0.9, n.high * 0.9);
      }
    if (now(rises.told)) this.tells();
    if (teams && now(rises.told + BANG.after)) this.bangs();
    if (this.won) this.cheers(t);
  }

  /** Nobody has anything. */
  private quiet(now: (at: number) => boolean): void {
    if (now(this.rises.told)) this.game.noise('finish', this.at.x, this.at.y, 0.6);
  }

  /** The place over those who stand on one of them. */
  private over(s: Stack, more = 0): Vec3 {
    const [x, y] = this.at.at(0, s.w);
    return [x, y, this.z + s.rise.up(this.t) * this.tall + more];
  }

  private tells(): void {
    const { game, rises } = this;
    const { me, vehicles } = game;
    game.noise('finish', this.at.x, this.at.y);
    this.shells = this.t + 0.25;
    const best = rises.all[rises.won];
    if (!best) return;
    const [x, y, z] = this.over(this.stacks[rises.won]!, 26);
    game.fx.confetti(x, y, z, 130);
    const mine = best.who.includes(vehicles.indexOf(me));
    const first = mine ? me : vehicles[best.who[0]!]!;
    game.crows(this.cast[vehicles.indexOf(first)]!);
  }

  /** The stack of whoever has lost goes to pieces. */
  private bangs(): void {
    const { game, rises } = this;
    if (rises.won < 0) return;
    const s = this.stacks[1 - rises.won]!;
    const { fx } = game;
    const [x, y] = this.at.at(DEEP, s.w);
    const high = s.rise.high * this.tall;
    const light = game.world.air.fall / EARTH.fall;
    fx.blast(x, y, this.z + Math.max(10, high * 0.25), BANG.r, 0);
    game.noise('blast', x, y);
    game.noise('spill', x, y);
    const l = s.cubes;
    for (let o = 0; o < l.length; o += EACH) {
      const [cx, cy, cz] = [l[o]!, l[o + 1]!, l[o + 2]!];
      const up = (cz - this.z) / Math.max(high, EDGE);
      if (cz < this.z + BANG.rows * EDGE || fx.cubes.roll() > 0.85) continue;
      const [dx, dy] = [cx - x + (fx.cubes.roll() - 0.5) * 40, cy - y];
      const far = Math.hypot(dx, dy) || 1;
      const v = BANG.fast * (0.25 + fx.cubes.roll());
      const [ax, ay] = this.at.at(1, 0);
      const ahead = 60 * fx.cubes.roll();
      fx.cubes.add({
        x: cx,
        y: cy,
        z: cz,
        vx: (dx / far) * v + (ax - this.at.x) * ahead,
        vy: (dy / far) * v + (ay - this.at.y) * ahead,
        vz: BANG.up * Math.sqrt(light) * (0.35 + 0.65 * up) * (0.5 + fx.cubes.roll()),
        size: EDGE,
        life: 1.6 + fx.cubes.roll() * 2.2,
        m: l[o + 7]!,
        fall: EARTH.fall * light,
      });
    }
  }

  /** For whoever has won. */
  private cheers(t: number): void {
    const { game, rises, won } = this;
    const { fx } = game;
    if (rises.won < 0) return;
    if (t >= this.shells) {
      this.shells = t + SHELLS.every * (0.7 + fx.cubes.roll() * 0.6);
      const side = this.shot++ % 2 ? 1 : -1;
      const w = side * SHELLS.aside * (0.2 + fx.cubes.roll() * 0.8);
      const [x, y] = this.at.at(-SHELLS.behind * (0.7 + fx.cubes.roll() * 0.6), w);
      game.shows.lets(x, y, this.z + SHELLS.up);
    }
    if (this.salvos >= SALVOS.n || won < (this.salvos + 1) * SALVOS.every) return;
    this.salvos++;
    fx.confetti(...this.over(this.stacks[rises.won]!, 30), SALVOS.of);
  }

  // ---- the picture

  draw(r: Renderer): void {
    const { shape } = this.game.view;
    if (Math.abs(shape - this.shape) > 0.02) this.builds(shape);
    const { t, rises } = this;
    const gone = this.game.bout!.teams && rises.won >= 0 && t >= rises.told + BANG.after;
    for (const [k, s] of this.stacks.entries()) this.stands(r, s, t, gone && k !== rises.won);
    for (const [i, v] of this.cast.entries()) {
      const glad = this.puts(v, i, t, gone);
      const rig = v.settle();
      if (v.spec.kind === 'mech') {
        const knees = SITS.knees - SITS.ups * glad;
        rig.place(v.frames(-sits(knees), 0.5, this.frame), crouched(knees, glad), {});
      }
      const { pups, finery } = this.game;
      rig.draw(r, v.running, pups.on);
      finery.draw(v, v, pups.draw(v, v, finery.head(v) !== null));
    }
  }

  private readonly frame: Mat4 = identity();

  private stands(r: Renderer, s: Stack, t: number, gone: boolean): void {
    const { cubes: l, due } = s;
    const { a } = this.at;
    const { takes, bow, lag } = COMES;
    for (let o = 0; o < l.length; o += EACH) {
      const own = l[o + 8]!;
      const at = l[o + 6]!;
      const late = at - t;
      if (late > takes) {
        // rows come one after another: from here on none is on its way yet
        if (late > takes + lag) break;
        continue;
      }
      const m = l[o + 7]!;
      const tone = own & 3;
      if (late <= 0) {
        if (gone && (l[o + 2]! > this.z + BANG.rows * EDGE || own > 256 * BANG.stays)) continue;
        const turn = a + ((own & 7) - 3.5) * 0.02;
        r.cubes.add(l[o]!, l[o + 1]!, l[o + 2]!, EDGE * 1.03, turn, 0, m, this.lit, tone);
        continue;
      }
      const u = 1 - late / takes;
      const e = sq(u);
      const up = bow * (0.3 + own / 256) * 4 * e * (1 - e);
      r.cubes.add(
        l[o + 3]! + (l[o]! - l[o + 3]!) * e,
        l[o + 4]! + (l[o + 1]! - l[o + 4]!) * e,
        l[o + 5]! + (l[o + 2]! - l[o + 5]!) * e + up,
        EDGE * Math.min(1, 0.4 + u),
        a + own + late * 11,
        late * 7,
        m,
        0,
        tone,
      );
    }
    if (!gone)
      this.lid(
        r,
        s,
        due.findLastIndex((d) => d <= t),
      );
  }

  /** What is on top of one just now is seen from over it. */
  private lid(r: Renderer, { w, wide, made }: Stack, row: number): void {
    if (row < 0) return;
    const { deep } = ROOM;
    const z = this.z + (row + 0.5) * EDGE;
    for (let j = 0; j < deep - 1; j++)
      for (let i = 0; i < wide; i++) {
        const own = dice(i, j, row + 7);
        const [x, y] = this.at.at((j + 0.5 - deep / 2) * EDGE, w + (i + 0.5 - wide / 2) * EDGE);
        const m = made[Math.floor(own * made.length)]!;
        r.cubes.add(x, y, z, EDGE * 1.03, this.at.a, 0, m, this.lit, Math.floor(own * 256) & 3);
      }
  }

  /** One of them where it is by then: on its stack, in the air over that, or down on the ground. How
   * far up it is on a hop for joy, 0 to 1. */
  private puts(v: Vehicle, i: number, t: number, gone: boolean): number {
    const { rises, game } = this;
    const k = game.bout!.teams ? game.vehicles[i]!.team : i;
    const { rise } = this.stacks[k]!;
    const own = dice(i, 5, 11);
    let [u, w] = [0, this.place(i)];
    let up = rise.up(t) * this.tall;
    let [pitch, roll] = [0, 0];
    const turned = w > 0 ? -0.16 : 0.16;
    let a = this.at.a + turned;
    // it rocks as what is under it stops, or as another lot is put on
    const since = t - (game.bout!.teams ? rises.when[i]! : rise.at);
    if (since > 0) {
      const much = ROCKS.much * Math.exp(-since * ROCKS.ends) * Math.sin(since * ROCKS.fast);
      pitch -= much;
      roll += much * (own - 0.5);
    }
    const won = t - rises.told;
    let glad = 0;
    if (gone) {
      const on = won - BANG.after;
      if (k !== rises.won) {
        const pulls = game.world.air.fall;
        const light = Math.sqrt(pulls / EARTH.fall);
        const glides = 1 - Math.exp(-on * 2.6);
        up = falls(up, FALLS.up * light * (0.7 + own * 0.6), pulls, on);
        u += FALLS.ahead * (0.5 + own) * glides;
        w += (own - 0.5) * 2 * FALLS.aside * glides;
        a += (own - 0.5) * 1.5 * glides;
        const wild = Math.exp(-on * 1.9) * Math.sin(on * (5 + own * 3));
        pitch += FALLS.leans * wild;
        roll += FALLS.leans * wild * (own > 0.5 ? 1 : -1);
      }
    }
    if (won > 0 && k === rises.won) {
      const h = (won + own * JOY.every) % JOY.every;
      const p = h / JOY.takes;
      glad = p < 1 ? 4 * p * (1 - p) : 0;
      if (v.spec.kind !== 'mech') {
        up += JOY.high * (0.7 + own * 0.3) * glad;
        pitch -= p < 1 ? 0.12 * (1 - 2 * p) : 0;
      }
    }
    const [x, y] = this.at.at(u, w);
    Object.assign(v, { x, y, z: this.z + up, a, pitch, roll, age: t });
    v.unsettle();
    return glad;
  }

  // ---- how it is looked at

  /** How many blocks the picture is high where they stand, and how far off that is. */
  private look(shape: number): { readonly high: number; readonly away: number } {
    const { left, right, top, foot } = shape < 1 ? FILLS.upright : FILLS.wide;
    const high = Math.max(this.width / ((right - left) * shape), this.needs / (foot - top));
    return { high, away: high / (2 * Math.tan(LOOKS.lens / 2)) };
  }

  camera(shake: number, shape: number): Camera {
    const { left, right, foot } = shape < 1 ? FILLS.upright : FILLS.wide;
    const { high, away } = this.look(shape);
    const { tilt, lens } = LOOKS;
    const { time } = this.game;
    const aside = (0.5 - (left + right) / 2) * high * shape;
    const [x, y] = this.at.at(DEEP, aside);
    return {
      at: [
        x + Math.sin(time * 71) * shake * 0.35,
        y + Math.sin(time * 83 + 1) * shake * 0.35,
        this.z + ((foot - 0.5) * high) / Math.cos(tilt) + Math.sin(time * 97 + 2) * shake * 0.35,
      ],
      away,
      tilt,
      heading: -Math.PI / 2 - this.at.a,
      lens,
      near: 10,
      far: 16000,
    };
  }

  // ---- what is told of it

  /** The place at the foot of the stack where one of them is. */
  foot(i: number): Vec3 {
    const [x, y] = this.at.at(DEEP, this.place(i));
    return [x, y, this.z];
  }

  /** The upper edge of a stack's front; once that has gone up what is written there comes down with
   * those who stood on it, and stays over their heads. */
  face(k: number): Vec3 {
    const { rises, t, game } = this;
    const [x, y] = this.at.at(DEEP, this.stacks[k]?.w ?? 0);
    const up = rises.all[k]!.up(t) * this.tall || 0;
    const on = t - rises.told - BANG.after;
    if (!game.bout!.teams || rises.won < 0 || k === rises.won || on < 0) return [x, y, this.z + up];
    const from = Math.max(0, up - this.reads);
    return [x, y, this.z + this.reads + falls(from, FALLS.up * 0.7, game.world.air.fall, on)];
  }

  /** Whether one of them has gone to pieces by now. */
  gone(k: number): boolean {
    const { rises, game } = this;
    return game.bout!.teams && rises.won >= 0 && k !== rises.won && this.won > BANG.after;
  }

  /** How many there are in a stack by now. */
  many(k: number): number {
    const { n, high, up } = this.rises.all[k]!;
    const now = up(this.t);
    return now >= high ? n : Math.min(n, Math.round(this.rises.scale.count(now)));
  }

  /** How much of what one of them brought home is on by now, 0 to 1; each for themselves whether
   * theirs has stopped. */
  on(i: number): number {
    const since = this.t - this.rises.when[i]!;
    return this.game.bout!.teams ? putOn(since) : Number(since >= 0);
  }

  /** Where all of it is to be heard, and which way those ears look. */
  get ear(): { readonly x: number; readonly y: number; readonly a: number } {
    return { x: this.at.x, y: this.at.y, a: this.at.a + Math.PI };
  }
}
/** How far the front of a stack is before its middle. */
const DEEP = (ROOM.deep * EDGE) / 2;

/** A mech on its heels, its knees bent so far, and how high it holds its guns: 0 to 1. */
function crouched(knees: number, glad: number): Pose {
  const { up, down } = LEGS;
  const legs = ['r', 'l'].flatMap((side): [string, Vec3][] => [
    [`thigh-${side}`, [0, -up * knees, 0]],
    [`shin-${side}`, [0, (up + down) * knees, 0]],
    [`foot-${side}`, [0, -down * knees, 0]],
  ]);
  const gun: Vec3 = [0, -0.1 - SITS.guns * glad, 0];
  return { ...Object.fromEntries(legs), torso: [0, 0.06, 0], 'arm-r': gun, 'arm-l': gun };
}
