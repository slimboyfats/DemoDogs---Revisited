import { M } from '../engine/materials';
import type { Make } from '../game/garage';
import type { Trail } from '../game/prizes';
import type { Vehicle } from '../game/vehicle';
import type { Effects } from './effects';

/**
 * What flies out behind a vehicle that boosts, for whoever has won one of these: it hangs in the air
 * where it was left for a while, so that one sees the way they went. All of it is clean cubes.
 */

/** What smoke is made of: what of it is light, and what is dark. */
export type Smoke = readonly [light: number, dark: number];

/** Where it comes out, and of whom. */
export interface Source {
  /** The middle of the vehicle's tail. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Which way it is turned, half of how broad it is, and how fast it goes. */
  readonly a: number;
  readonly wide: number;
  readonly vx: number;
  readonly vy: number;
  /** What its smoke is of: light, and dark. */
  readonly smoke: Smoke;
  /** Which step of the game this is. */
  readonly n: number;
}

/** Where it comes out of a vehicle, `n` steps after it began. */
export function tailOf({ x, y, z, a, vx, vy, spec }: Vehicle, n: number, smoke: Smoke): Source {
  const { long, wide } = spec.hull;
  const back = long * 0.92;
  const [tx, ty] = [x - Math.cos(a) * back, y - Math.sin(a) * back];
  return { x: tx, y: ty, z: z + 4, a, wide, vx, vy, smoke, n };
}

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();
const pick = (fx: Effects, l: readonly number[]): number =>
  l[Math.floor(some(fx) * l.length) % l.length]!;

const BOW = [M.red, M.orange, M.yellow, M.green, M.cupSky, M.purple] as const;
const PAPER = [M.kerbRed, M.petalYellow, M.cupSky, M.green, M.white, M.catPink, M.orange] as const;
const GOLD = [M.gold, M.gold, M.goldLight, M.foil] as const;
const FLAKES = [M.snow, M.white, M.iceWhite, M.iceLight] as const;
const SPARKS = [M.catShot, M.codSpot, M.fireGold, M.fireHot, M.catEye, M.signalRed] as const;
const STARS = [M.fireGold, M.codSpot, M.fireGold, M.catEye] as const;
/** Smoke is in the colour of whoever leaves it. */
export const SMOKES: Readonly<Record<Make, Smoke>> = {
  bruiser: [M.kerbRed, M.redDark],
  wasp: [M.petalYellow, M.yellowDark],
  skitter: [M.teal, M.tealDark],
  mule: [M.orange, M.orangeDark],
  streak: [M.purple, M.catDark],
  hauler: [M.cupSky, M.navy],
  tank: [M.leafPale, M.olive],
  mech: [M.white, M.hullDark],
  bigpaw: [M.lime, M.limeDark],
  puffer: [M.pink, M.pinkDark],
};

/** Six bands side by side, a little broader than the vehicle, that stay in the air where they were
 * laid. One more row of them each step: flat out that leaves no gap. */
function rainbow(fx: Effects, { x, y, z, a, wide }: Source): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const each = (wide * 2.3) / BOW.length;
  BOW.forEach((m, i) => {
    const side = (i - (BOW.length - 1) / 2) * each;
    fx.cubes.add({
      x: x + s * side,
      y: y - c * side,
      z: z + 6,
      vx: 0,
      vy: 0,
      vz: 5,
      size: each * 1.12,
      life: 0.8,
      m,
      glow: 0.25,
      turn: a,
    });
  });
}

/** One star: a cube in the middle and four more about it, upright and broadside on to whoever comes
 * after them. */
function star(fx: Effects, x: number, y: number, z: number, a: number, m: number): void {
  const big = 3.6 + some(fx) * 3;
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const life = 0.7 + some(fx) * 0.8;
  const up = 4 + some(fx) * 8;
  for (const [side, high] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const)
    fx.cubes.add({
      x: x + s * side * big,
      y: y - c * side * big,
      z: z + high * big,
      vx: 0,
      vy: 0,
      vz: up,
      size: big * (side || high ? 0.86 : 1.2),
      life,
      m: side || high ? m : M.fireHot,
      glow: 0.6,
      turn: a,
    });
}

const LAYS: Readonly<Record<Trail, (fx: Effects, from: Source) => void>> = {
  rainbow,
  stars: (fx, { x, y, z, a, wide, n }) => {
    if (n % 3 === 2) return;
    const side = half(fx) * wide * 3;
    const at = z + 4 + some(fx) * 28;
    star(fx, x + Math.sin(a) * side, y - Math.cos(a) * side, at, a, pick(fx, STARS));
  },
  // thrown up by the handful, and down it flutters
  confetti: (fx, { x, y, z, a, wide, vx, vy }) => {
    for (const side of [half(fx) * wide * 2, half(fx) * wide * 2])
      fx.cubes.add({
        x: x + Math.sin(a) * side,
        y: y - Math.cos(a) * side,
        z: z + 6,
        vx: vx * 0.2 + half(fx) * 90,
        vy: vy * 0.2 + half(fx) * 90,
        vz: 60 + some(fx) * 110,
        size: 3.4 + some(fx) * 3,
        life: 1 + some(fx) * 1.1,
        m: pick(fx, PAPER),
        fall: 130,
        drag: 1.6,
        glow: 0.2,
      });
  },
  // it rings as it falls, one would think
  dust: (fx, { x, y, z, a, wide, vx, vy, n }) => {
    const side = half(fx) * wide * 1.8;
    fx.cubes.add({
      x: x + Math.sin(a) * side,
      y: y - Math.cos(a) * side,
      z: z + 5,
      vx: vx * 0.35 + half(fx) * 70,
      vy: vy * 0.35 + half(fx) * 70,
      vz: 40 + some(fx) * 90,
      size: 2.6 + some(fx) * 3,
      life: 0.8 + some(fx) * 0.8,
      m: pick(fx, GOLD),
      fall: 330,
      glow: 0.35,
    });
    if (n % 9 === 0) star(fx, x, y, z + 6 + some(fx) * 14, a, M.goldLight);
  },
  // it snows where they went
  snow: (fx, { x, y, z, a, wide, vx, vy, n }) => {
    const side = half(fx) * wide * 2.6;
    fx.cubes.add({
      x: x + Math.sin(a) * side,
      y: y - Math.cos(a) * side,
      z: z + 8 + some(fx) * 24,
      vx: vx * 0.12 + half(fx) * 46,
      vy: vy * 0.12 + half(fx) * 46,
      vz: 16 + some(fx) * 26,
      size: 2.4 + some(fx) * 3.4,
      life: 1 + some(fx) * 0.9,
      m: pick(fx, FLAKES),
      fall: 46,
      drag: 1.4,
      glow: 0.2,
    });
    if (n % 5) return;
    fx.cubes.add({
      x: x + half(fx) * wide,
      y: y + half(fx) * wide,
      z: z + 4,
      vx: vx * 0.3 + half(fx) * 40,
      vy: vy * 0.3 + half(fx) * 40,
      vz: 14 + some(fx) * 20,
      size: 10 + some(fx) * 7,
      life: 0.7 + some(fx) * 0.4,
      m: M.snow,
      drag: 2.4,
      from: 0.3,
    });
  },
  // one small rocket after another goes off behind them
  fireworks: (fx, { x, y, z, vx, vy, n }) => {
    fx.cubes.add({
      x,
      y,
      z: z + 6,
      vx: vx * 0.4 + half(fx) * 130,
      vy: vy * 0.4 + half(fx) * 130,
      vz: 20 + some(fx) * 90,
      size: 2 + some(fx) * 2.4,
      life: 0.25 + some(fx) * 0.3,
      m: pick(fx, SPARKS),
      fall: 240,
      glow: 0.6,
    });
    if (n % 11) return;
    const [u, w, up] = [x + half(fx) * 70, y + half(fx) * 70, z + 18 + some(fx) * 34];
    const [m, other] = [pick(fx, SPARKS), pick(fx, SPARKS)];
    for (let i = 0; i < 20; i++) {
      // evenly all about it
      const high = 1 - (2 * i + 1) / 20;
      const [flat, turn] = [Math.sqrt(1 - high * high), i * 2.4];
      fx.cubes.add({
        x: u,
        y: w,
        z: up,
        vx: Math.cos(turn) * flat * 105 + vx * 0.15,
        vy: Math.sin(turn) * flat * 105 + vy * 0.15,
        vz: high * 105 + 14,
        size: 4.4 + some(fx) * 2,
        life: 0.5 + some(fx) * 0.3,
        m: i % 3 ? m : other,
        fall: 70,
        drag: 2.2,
        glow: 0.7,
      });
    }
  },
  // big clouds of it, that stand there and thin out
  smoke: (fx, { x, y, z, a, wide, vx, vy, smoke, n }) => {
    if (n % 2) return;
    const side = half(fx) * wide * 1.6;
    fx.cubes.add({
      x: x + Math.sin(a) * side,
      y: y - Math.cos(a) * side,
      z: z + 5 + some(fx) * 8,
      vx: vx * 0.12 + half(fx) * 34,
      vy: vy * 0.12 + half(fx) * 34,
      vz: 10 + some(fx) * 20,
      size: 13 + some(fx) * 10,
      life: 0.9 + some(fx) * 0.8,
      m: smoke[some(fx) < 0.72 ? 0 : 1],
      fall: -9,
      drag: 1.8,
      from: 0.3,
      glow: 0.1,
    });
  },
};

/** What they leave behind them now. */
export function leaves(fx: Effects, trail: Trail, from: Source): void {
  LAYS[trail](fx, from);
}

/** What each of them is made of, for the ring they shoot off out of. */
const STUFF: Readonly<Record<Exclude<Trail, 'smoke'>, readonly number[]>> = {
  rainbow: BOW,
  stars: STARS,
  confetti: PAPER,
  dust: GOLD,
  snow: FLAKES,
  fireworks: SPARKS,
};

/** They shoot off: a ring of it flies out from behind them. */
export function ring(fx: Effects, trail: Trail, { x, y, z, a, vx, vy, smoke }: Source): void {
  const all = trail === 'smoke' ? smoke : STUFF[trail];
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const n = 30;
  for (let i = 0; i < n; i++) {
    const turn = (i / n) * Math.PI * 2;
    const out = 120 + some(fx) * 25;
    const side = Math.cos(turn) * out;
    fx.cubes.add({
      x,
      y,
      z: z + 8,
      vx: vx * 0.5 - c * 40 + s * side,
      vy: vy * 0.5 - s * 40 - c * side,
      vz: Math.sin(turn) * out * 0.8 + 24,
      size: 4 + some(fx) * 2.4,
      life: 0.3 + some(fx) * 0.2,
      m: all[i % all.length]!,
      drag: 2.2,
      glow: 0.3,
    });
  }
}
