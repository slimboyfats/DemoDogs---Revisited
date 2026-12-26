import { cutOut, parts, snaps, type Bit } from './breaking';
import { sq } from './exact';
import { meshVolume, type Mesh } from './mesher';
import { spent } from './spent';
import type { Volume } from './volume';

/** The way somebody goes right through a thing, in its own blocks: a place on it and which way it is; how
 * wide a hole that leaves to each side of it, and from which level up to which. */
export interface Way {
  readonly x: number;
  readonly y: number;
  readonly a: number;
  readonly b: number;
  readonly wide: number;
  readonly low: number;
  readonly high: number;
}

/** What goes to one side of that way: the edge it tips over, so many blocks beside the way, and how far
 * round it comes until something of it is on the ground. */
export interface Half extends Bit {
  readonly foot: number;
  readonly lies: number;
}

/** A thing split in two. */
export interface Cleft {
  /** What stays: all that is under that level, and how that looks now. */
  readonly level: number;
  readonly stump: Mesh | null;
  /** What goes to the left of the way and to the right. */
  readonly halves: readonly [Half | null, Half | null];
}

/** So far over the way the hole is rounded off at the top. */
const ROUND = 1.05;
/** A hole that is so much narrower has to be enough to bring it down: who only clips a corner of a house may
 * be thrown off it, and it would fall open and be whole again. */
const SURE = 0.92;
/** A half has at least so many blocks, or it is not worth it. */
const LEAST = 120;
/** So much of a half may be under the ground once it lies there: what sticks out of it, an awning or a sign,
 * does not hold it up. */
const SINKS = 0.015;

/**
 * Split a thing in two along the way of somebody who goes through it, as an axe does with a log, if it is
 * too weak to stand once they are through (`bears`: how many blocks each of its blocks can carry): from
 * where it gives way up all of it falls open to both sides, and one sees what was in it. Null if it stands.
 * It is only to be looked at: when it comes down, and what of it, is for the rules (`settle`).
 */
export function cleave(v: Volume, way: Way, bears: number): Cleft | null {
  bores(v, { ...way, wide: way.wide * SURE });
  const { held, loose } = parts(v, 'floor');
  let weak = 0;
  if (bears) for (const h of held) weak ||= snaps(v, h, bears);
  spent(...held, ...loose);
  if (!weak) return null;
  bores(v, way);
  const level = weak + 1;
  const { x, y, a, b } = way;
  const { sx, sy, sz, cells } = v;
  const sides: [number[], number[]] = [[], []];
  for (let k = level, i = v.index(0, 0, level); k < sz; k++)
    for (let j = 0; j < sy; j++)
      for (let q = 0; q < sx; q++, i++) {
        if (cells[i] === 0) continue;
        sides[(j + 0.5 - y) * a - (q + 0.5 - x) * b > 0 ? 0 : 1].push(i);
      }
  const halves = sides.map((l, i) =>
    l.length < LEAST ? null : tips(cutOut(v, l), way, i ? -1 : 1),
  ) as [Half | null, Half | null];
  cells.fill(0, v.index(0, 0, level));
  return { level, stump: meshVolume(v), halves };
}

/** Of what a thing is cut up into, what has less than such a part of the biggest is not worth a block. */
const SCRAP = 0.12;

/** Cut a thing up into big blocks, all of them as big as one another and about `n` of them that have
 * enough in them: what one sees of it when it goes to pieces (game/bursts.ts). */
export function chops(v: Volume, n: number): Bit[] {
  const { sx, sy, sz, cells } = v;
  let best: number[][] = [];
  // the bigger the blocks the fewer of them
  for (let edge = Math.max(sx, sy, sz); edge >= 2 && best.length < n; edge *= 0.86) {
    const [a, b, c] = [sx, sy, sz].map((s) => Math.max(1, Math.round(s / edge))) as [
      number,
      number,
      number,
    ];
    const lots: number[][] = Array.from({ length: a * b * c }, () => []);
    for (let k = 0, i = 0; k < sz; k++)
      for (let j = 0; j < sy; j++) {
        const row = Math.floor(((k + 0.5) * c) / sz) * b + Math.floor(((j + 0.5) * b) / sy);
        for (let q = 0; q < sx; q++, i++)
          if (cells[i]) lots[row * a + Math.floor(((q + 0.5) * a) / sx)]!.push(i);
      }
    const most = Math.max(...lots.map((l) => l.length));
    best = lots.filter((l) => l.length > most * SCRAP);
  }
  return best.map((l) => cutOut(v, l));
}

/** Take out of it what is in the way of somebody who goes through it. */
function bores(v: Volume, { x, y, a, b, wide, low, high }: Way): void {
  const { sx, sy, sz, cells } = v;
  const tall = high - low;
  for (let k = Math.max(0, Math.ceil(low)); k < Math.min(sz, high * ROUND); k++) {
    const up = sq(sq((k + 0.5 - low) / tall));
    for (let j = 0; j < sy; j++)
      for (let i = 0, at = v.index(0, j, k); i < sx; i++, at++) {
        if (cells[at] === 0) continue;
        const across = ((j + 0.5 - y) * a - (i + 0.5 - x) * b) / wide;
        if (sq(sq(across)) + up < ROUND) cells[at] = 0;
      }
  }
}

/** Where a half tips over, and how far: `side`, 1 to the left of the way, -1 to the right. */
function tips(bit: Bit, { x, y, a, b }: Way, side: number): Half {
  const { at, size, cells } = bit;
  const [sx, sy, sz] = size;
  const out = (i: number, j: number): number =>
    side * ((at[1] + j + 0.5 - y) * a - (at[0] + i + 0.5 - x) * b);
  let foot = 0;
  for (let k = 0, i = 0; k < Math.min(3, sz); k++)
    for (let j = 0; j < sy; j++)
      for (let q = 0; q < sx; q++, i++) if (cells[i]) foot = Math.max(foot, out(q, j));
  // how much of it gets to the ground at each degree
  const lands = new Int32Array(91);
  for (let k = 0, i = 0; k < sz; k++)
    for (let j = 0; j < sy; j++)
      for (let q = 0; q < sx; q++, i++) {
        if (!cells[i]) continue;
        const over = out(q, j) - foot;
        if (over > 0) lands[Math.floor((Math.atan2(k + 1, over) * 180) / Math.PI)]!++;
      }
  let lies = 0;
  for (let n = 0; lies < 90 && (n += lands[lies]!) < bit.count * SINKS; lies++);
  return { ...bit, foot, lies: (lies * Math.PI) / 180 };
}
