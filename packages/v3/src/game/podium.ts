import { chain, rotation, translation, type Mat4 } from '../engine/math';
import { M } from '../engine/materials';
import type { Camera, Handle, Renderer } from '../engine/renderer';
import { CARPET, STEPS, TROPHY } from '../models/podium';
import { EARTH } from '../world/air';
import { Solid } from '../world/solid';
import type { Make } from './garage';
import type { Game } from './game';
import type { Floor, Vehicle } from './vehicle';

/** When what happens, in seconds: the last of the best is let down on their block, the others after
 * them one by one, and whoever has won keeps everybody waiting for so much longer; so long after
 * that comes the cup. */
const WHEN = { first: 0.6, each: 1.15, best: 1.05, cup: 1.75 } as const;
/** For so many seconds before that there are drums. */
const DRUMS = 1.25;
/** From how high over their block they are let down. */
const DROPS = 125;
/** The cup: from how high up it comes, how fast it falls and what is left of that as it bounces off
 * the air over whoever has won; how far over their roof it stays, and how it moves there. */
const CUP = { from: 260, falls: 560, keeps: 0.36, over: 7, bobs: 2.4, turns: 0.62 } as const;
/** How it is looked at: how far down and how much of it all, in radians; how much of the picture is
 * filled from the names at its foot, so far `under` the ground, up to the cup, and how much of it is
 * over the names (what is over the cup is for the words); how much there is to be beside it, and how
 * far to the left of the middle it is where that is wide, for the buttons to its right. How far it
 * swings to either side and in how many seconds; how much nearer it all is at first, and for how
 * long. */
const LOOKS = {
  tilt: 0.15,
  lens: 0.8,
  fills: 0.67,
  over: 0.87,
  under: 16,
  beside: 34,
  left: 0.075,
  swings: 0.15,
  every: 24,
  near: 0.86,
  opens: 6.5,
} as const;
/** Where those stand who are not on it: so far before it, and so far off its end, one after another;
 * and on a phone held upright, where there is nothing to be seen beside it, before it. */
const BESIDE = { ahead: -50, off: 68, each: 64, back: 38, turned: 0.75 } as const;
const BEFORE = { ahead: 205, off: 56, each: 74, more: 62 } as const;
/** To which side of it each of them goes, and as which of those there. */
const SPOTS = [
  [-1, 0],
  [1, 0],
  [-1, 1],
  [1, 1],
  [1, 2],
] as const;
/** Fireworks: how long after one another, how far behind it all and how far to either side. */
const SHELLS = { every: 1.25, behind: 170, aside: 300, up: 40 } as const;
/** Seconds between two hops of somebody, and between two salvos of confetti; how many of those. */
const HOPS = 0.3;
const SALVOS = { every: 1.9, n: 6, of: 70 } as const;
/** Everything that would hide some of it is taken away: this far behind it, to its sides and beyond
 * what is seen of it. */
const CLEARS = { behind: 80, before: 150, aside: 330, by: 24 } as const;
const [LONG, WIDE] = [STEPS.long / 2, STEPS.wide / 2];

/** What the builders sculpt for one that so many stand on; `side`: which side has won, -1 where
 * everyone is for themselves. */
export const podiumOf = (n: number, side: number): string[] => [
  ...Array.from({ length: n }, (_, k) => `podium${side + 1}-${k}`),
  'podium-carpet',
  'trophy',
];

/** One of the blocks, and who is on it. */
export interface Step {
  readonly v: Vehicle;
  readonly x: number;
  readonly y: number;
  /** How high its top is. */
  readonly top: number;
  /** When they are let down on it, and whether they are there. */
  readonly at: number;
  there: boolean;
}

/** How high the highest of its blocks are that are about its middle, over what it stands on. */
function over(v: Vehicle): number {
  v.settle();
  let most = v.spec.hull.high * 0.8;
  for (const p of v.rig.parts) {
    if (p.off) continue;
    const { cells } = p.vol;
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i]) continue;
      const [x, y, z] = p.place(i);
      if (z - v.z > most && Math.abs(x - v.x) < 12 && Math.abs(y - v.y) < 12) most = z - v.z;
    }
  }
  return most;
}

/**
 * The end of a cup: the best of it are let down on their blocks one after another, whoever has won
 * last, and then the golden cup comes down to them out of the sky, with fireworks. It stands where
 * one's own vehicle does on the first screen, with the best there is of the arena behind it. It is
 * only there to be looked at, by each phone on its own.
 */
export class Podium {
  /** So many seconds of it have gone by. */
  t = 0;
  readonly steps: readonly Step[];
  private readonly others: readonly Vehicle[];
  /** Which way it looks, and where the middle of it is on the ground. */
  private readonly a: number;
  private readonly x: number;
  private readonly y: number;
  private readonly z: number;
  private readonly cup: Handle;
  /** How far the cup is over where it stays, and how fast it goes there. */
  private up: number = CUP.from;
  private vz = 0;
  /** How high the roof of whoever has won is over the ground they stand on. */
  private readonly roof: number;
  /** When it was here, in seconds; until then 0. */
  private came = 0;
  private hops = 0;
  private shells = 0;
  private salvos = 0;
  private shot = 0;
  /** Where the middle of the carpet is. */
  private readonly carpet: readonly [number, number];

  /** `best`: who stands on it, whoever has won first; `paint`: what the blocks are painted in (0: as
   * they are where everyone is for themselves, else 1 and the number of a side). */
  constructor(
    private readonly game: Game,
    best: readonly Make[],
    paint: number,
  ) {
    const { world, vehicles, race } = game;
    const { x, y, a, round } = game.bout!.arena.poses;
    this.a = a + round;
    [this.x, this.y] = [x, y];
    const of = (make: Make): Vehicle | undefined =>
      vehicles[race.entries.findIndex((e) => e.make === make)];
    const them = best.map(of).filter((v): v is Vehicle => v !== undefined);
    this.roof = them[0] ? over(them[0]) : 0;
    // the best in the middle, the second to the left of the picture, the others to the right
    const mid = Math.max(0, them.length - 3) / 2;
    const slots = them.map((_, k) => (k === 1 ? -1 : k > 1 ? k - 1 : 0) - mid);
    const wide = (slot: number): number => slot * STEPS.wide;
    this.z = Math.max(
      ...slots.flatMap((s) =>
        [-LONG, 0, LONG].flatMap((u) =>
          [-WIDE, 0, WIDE].map((w) => world.height(...this.spot(u, wide(s) + w))),
        ),
      ),
    );
    this.clears(them.length);
    this.steps = them.map((v, k) => {
      const [sx, sy] = this.spot(0, wide(slots[k]!));
      this.stands(`podium${paint}-${k}`, sx, sy, this.z - STEPS.foot);
      const at = WHEN.first + (them.length - 1 - k) * WHEN.each + (k ? 0 : WHEN.best);
      return { v, x: sx, y: sy, top: this.z + STEPS.high[k]!, at, there: false };
    });
    // over whatever is highest under it
    const at = wide(slots[0] ?? 0);
    const under = [0, 0.25, 0.5, 0.75, 1].flatMap((k) =>
      [-1, 0, 1].map((w) =>
        world.height(...this.spot(LONG + k * CARPET.long, at + (w * CARPET.wide) / 2)),
      ),
    );
    this.carpet = this.spot(LONG + CARPET.long / 2, at);
    this.stands('podium-carpet', ...this.carpet, Math.max(...under) - CARPET.foot);
    this.cup = world.model('trophy').h;
    for (const { v } of this.steps) v.asleep = v.away = true;
    this.others = vehicles.filter((v) => !them.includes(v));
    const own = this.others.indexOf(game.me);
    // whoever looks at it is the nearest of them
    const l = own > 0 ? [game.me, ...this.others.filter((v) => v !== game.me)] : this.others;
    const end = (them.length * STEPS.wide) / 2;
    for (const [i, v] of l.entries()) this.puts(v, i, end);
  }

  /** Where a place is that is so far before its middle, and so far to the right of the picture. */
  private spot(u: number, w: number): [number, number] {
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    return [this.x + c * u - s * w, this.y + s * u + c * w];
  }

  private stands(name: string, x: number, y: number, z: number): void {
    const { world } = this.game;
    const model = world.model(name);
    const [mx, my] = model.h.middle;
    const m = chain(translation(x, y, z), rotation(2, this.a), translation(-mx, -my, 0));
    world.adds(new Solid(model, m));
  }

  /** Nothing may stand before it, nor where the others are. */
  private clears(n: number): void {
    const { world } = this.game;
    const { behind, before, aside, by } = CLEARS;
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const far = this.away(n);
    const half = (n * STEPS.wide) / 2 + LOOKS.beside;
    const gone: Solid[] = [];
    world.near(...this.spot(far / 2, 0), far, (o) => {
      const [dx, dy] = [o.x - this.x, o.y - this.y];
      const [u, w] = [dx * c + dy * s, Math.abs(dy * c - dx * s) - o.reach];
      const near = u > -behind - o.reach * 0.5 && u < before && w < aside;
      if (near || (u >= before && u < far + by && w < half * (1 - u / (far + by)) + by))
        gone.push(o);
    });
    for (const o of gone) world.remove(o);
  }

  private get upright(): boolean {
    return this.game.view.shape < 1;
  }

  /** One who is not on it stands beside it and looks on. */
  private puts(v: Vehicle, i: number, end: number): void {
    const [side, k] = SPOTS[i % SPOTS.length]!;
    const [u, w] = this.upright
      ? [LONG + BEFORE.ahead + k * BEFORE.more, side * (BEFORE.off + k * BEFORE.each)]
      : [LONG + BESIDE.ahead + k * BESIDE.back, side * (end + BESIDE.off + k * BESIDE.each)];
    const [x, y] = this.spot(u, w);
    // to the middle and to whoever looks at the picture, as much to one as to the other
    const a = this.a - side * (this.upright ? -1.9 : BESIDE.turned);
    Object.assign(v, { x, y, a, vx: 0, vy: 0, vz: 0, spin: 0 });
    v.z = this.game.world.height(x, y);
  }

  /** What the wheels of one stand on. */
  under(v: Vehicle, floor: Floor): Floor {
    const on = this.steps.find((s) => s.v === v);
    if (!on) return floor;
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    return (x, y) => {
      const [dx, dy] = [x - on.x, y - on.y];
      const [u, w] = [Math.abs(dx * c + dy * s), Math.abs(dy * c - dx * s)];
      return u < LONG && w < WIDE ? on.top : floor(x, y);
    };
  }

  /** Where the name of whoever stands on one of the blocks is: at the foot of that. */
  foot({ x, y }: Step): [x: number, y: number, z: number] {
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    return [x + c * LONG, y + s * LONG, this.z];
  }

  /** How long one has been able to see who has won. */
  get won(): number {
    return this.came ? this.t - this.came : 0;
  }

  step(dt: number): void {
    const { game, steps } = this;
    this.t += dt;
    for (const [k, s] of steps.entries()) {
      if (s.v.away && this.t >= s.at) this.lets(s, k);
      if (!s.there && !s.v.away && s.v.z < s.top + 2) this.lands(s, k);
    }
    const [first] = steps;
    if (first && this.t >= first.at - DRUMS && this.t - dt < first.at - DRUMS)
      game.noise('suspense', first.x, first.y);
    if (first?.there && this.t > first.at + WHEN.cup) this.falls(dt, first);
    if (!this.came) return;
    const { fx } = game;
    if (this.t >= this.shells) {
      this.shells = this.t + SHELLS.every * (0.7 + fx.cubes.roll() * 0.6);
      const side = this.shot++ % 2 ? 1 : -1;
      const w = side * SHELLS.aside * (0.25 + fx.cubes.roll() * 0.75);
      const [x, y] = this.spot(-SHELLS.behind * (0.7 + fx.cubes.roll() * 0.6), w);
      game.shows.lets(x, y, this.z + SHELLS.up);
    }
    if (this.salvos < SALVOS.n && this.won >= this.salvos * SALVOS.every) {
      this.salvos++;
      this.showers(SALVOS.of);
    }
    if (this.t >= this.hops) {
      this.hops = this.t + HOPS * (0.6 + fx.cubes.roll() * 0.8);
      const all = [...this.others, ...steps.map((s) => s.v)];
      const v = all[Math.floor(fx.cubes.roll() * all.length)];
      // where next to nothing pulls them down again they had better not jump as hard
      const hard = 1.3 * Math.sqrt(game.world.air.fall / EARTH.fall);
      if (v && !v.flying && v.vz < 12)
        v.toss((72 + fx.cubes.roll() * 46) * Math.min(1, hard), 0, (fx.cubes.roll() - 0.5) * 1.4);
    }
    if (fx.cubes.roll() < dt * 26) this.glints();
  }

  /** Confetti out of two cannons, one at each end of it. */
  private showers(n: number): void {
    const end = (this.steps.length * STEPS.wide) / 2 + 10;
    for (const side of [-1, 1]) {
      const [x, y] = this.spot(LONG * 0.6, side * end);
      this.game.fx.confetti(x, y, this.z + 70, n);
    }
  }

  private lets(s: Step, k: number): void {
    const { v } = s;
    v.asleep = v.away = false;
    // turned a little to the middle of the picture, and whoever has won right into it
    const a = this.a + (k === 1 ? 0.42 : k ? -0.42 : -0.3);
    Object.assign(v, { x: s.x, y: s.y, a, vx: 0, vy: 0, vz: 0, spin: 0, pitch: 0, roll: 0 });
    v.z = s.top + DROPS;
    if (k === 0) this.game.noise('whistle', s.x, s.y, 0.8);
  }

  private lands(s: Step, k: number): void {
    const { game } = this;
    s.there = true;
    game.crows(s.v);
    game.noise('land', s.x, s.y, k ? 0.7 : 1);
    game.fx.confetti(s.x, s.y, s.top + 20, k ? 40 : 110);
  }

  private falls(dt: number, { v }: Step): void {
    this.vz -= CUP.falls * dt;
    this.up += this.vz * dt;
    if (this.up > 0) return;
    this.up = 0;
    const speed = -this.vz;
    this.vz = speed > 60 ? speed * CUP.keeps : 0;
    if (speed > 60) v.toss(-speed * 0.18, 0, 0);
    if (this.came) return;
    this.came = this.t;
    const { game } = this;
    game.noise('triumph', v.x, v.y);
    this.shells = this.t;
    this.hops = this.t + 0.6;
    for (let i = 0; i < 26; i++) this.glints(3);
  }

  /** Where the cup is. */
  private get held(): Mat4 {
    const { v } = this.steps[0]!;
    const bobs = this.came ? Math.sin((this.t - this.came) * 2.1) * CUP.bobs : 0;
    // as it comes it spins, and then it only turns to one side and the other
    const t = this.came ? this.t - this.came : 0;
    const spins = this.came ? 5.2 * Math.exp(-t * 1.7) : 5.2 + this.up * 0.03;
    const a = this.a + Math.sin(t * 0.85) * CUP.turns * (1 - Math.exp(-t)) + spins;
    const [mx, my] = this.cup.middle;
    return chain(
      translation(v.x, v.y, v.z + this.roof + CUP.over + this.up + bobs),
      rotation(2, a),
      translation(-mx, -my, 0),
    );
  }

  /** Something in it glints; `fast`: it flies off. */
  private glints(fast = 1): void {
    const { v } = this.steps[0]!;
    const { cubes } = this.game.fx;
    const a = cubes.roll() * Math.PI * 2;
    const r = 14 + cubes.roll() * 14;
    cubes.add({
      x: v.x + Math.cos(a) * r,
      y: v.y + Math.sin(a) * r,
      z: v.z + this.roof + CUP.over + 8 + cubes.roll() * 40,
      vx: Math.cos(a) * 24 * fast,
      vy: Math.sin(a) * 24 * fast,
      vz: 10 + cubes.roll() * 22 * fast,
      size: 2 + cubes.roll() * 2.6,
      life: 0.4 + cubes.roll() * 0.5,
      m: cubes.roll() > 0.45 ? M.fireGold : M.white,
      glow: 0.5,
    });
  }

  draw(r: Renderer): void {
    r.blades.covers(...this.carpet, this.a, CARPET.long, CARPET.wide);
    const [first] = this.steps;
    if (first?.there && this.t > first.at + WHEN.cup) r.draw(this.cup, this.held);
  }

  /** From the names at its foot to the top of the cup. */
  private get high(): number {
    return LOOKS.under + STEPS.high[0] + this.roof + CUP.over + TROPHY.high;
  }

  /** How far off the eye is, so that all of it is in the picture. */
  private away(n = this.steps.length): number {
    const { fills, lens, beside } = LOOKS;
    const k = 2 * Math.tan(lens / 2);
    const wide = n * STEPS.wide + beside * 2;
    return Math.max(this.high / fills / k, wide / (k * this.game.view.shape));
  }

  camera(shake: number): Camera {
    const { tilt, lens, fills, over, under, left, swings, every, near, opens } = LOOKS;
    const on = Math.min(1, this.t / opens);
    const k = near + (1 - near) * on * on * (3 - 2 * on);
    // the names at its foot stay where they are on the picture
    const mid = ((this.high * k) / fills) * (over - 0.5) - under;
    const t = this.game.time;
    const a = this.a + Math.sin((this.t / every) * Math.PI * 2) * swings;
    const away = this.away() * k;
    const aside = this.upright ? 0 : away * 2 * Math.tan(lens / 2) * this.game.view.shape * left;
    return {
      at: [
        this.x - Math.sin(a) * aside + Math.sin(t * 71) * shake * 0.4,
        this.y + Math.cos(a) * aside + Math.sin(t * 83 + 1) * shake * 0.4,
        this.z + mid + Math.sin(t * 97 + 2) * shake * 0.4,
      ],
      away,
      tilt,
      heading: -Math.PI / 2 - a,
      lens,
      near: 10,
      far: 16000,
    };
  }
}
