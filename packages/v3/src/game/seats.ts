import { cube, sq } from '../engine/exact';
import { apply, hung, identity, moved, type Mat4, type Vec3 } from '../engine/math';
import { spent } from '../engine/spent';
import { dice, type Part, type Vehicle } from '../models/kit';
import type { Spec } from './specs';

/**
 * Where the cubes sit on each make of vehicle that carries them (load.ts). It takes a while to work that
 * out, so a builder does it along with sculpting the vehicle: nothing in here is to need more than a
 * builder has.
 */

/** A side of a loose cube, in blocks. */
export const EDGE = 5;
/** So many cubes have a seat on a vehicle: a hill on wheels. */
export const FULL = 1500;
/** The cells about a vehicle there is room in, to both sides of its middle and up from the ground. */
const ROOM = { x: 26, y: 20, z: 32 } as const;
const [NX, NY, NZ] = [ROOM.x * 2, ROOM.y * 2, ROOM.z];
/** How far away a cell is to the pile that way: it grows up, to its sides and to the back rather than
 * over the nose, where one looks; and how uneven it gets. */
const FAR = { up: 1.25, side: 1.3, back: 1.2, front: 2.3, down: 1.9, rough: 0.55 } as const;
/** It begins as a heap on the roof, so far behind the vehicle's middle, and comes down over the
 * rest by and by: what a block further away from there costs, and one nearer to the nose. */
const HEAPS = { back: 7, away: 0.085, nose: 0.11 } as const;
/** It stands on the vehicle like hay on a wagon and never hangs down over it, as whoever drives goes by
 * what they see of that: flanks and wheels are as free as they are with nothing on it, it is no more
 * than so much wider to each side (`side`) and longer at the back (`tail`), and so much of its length
 * stays free at the front (`nose`), the more the higher up (`rake`, blocks back for each block up), so
 * all of it points where that goes. One on legs has it on its back: from so high up on, no wider than
 * so, and nothing before its face. */
const SHOWS = {
  side: 14,
  tail: 2,
  nose: 13,
  rake: 0.18,
  pack: { from: 38, side: 23, face: 8 },
} as const;
/** And so much at the back: whoever drives sees it from there all round, so nothing sits in the way
 * between that and the eye, which looks down at it so steeply (blocks up for each block back). */
const TAIL = { long: 10, steep: 0.86 } as const;
/** So much of a cell is the vehicle's own, and there is no room for a cube in it. */
const TAKEN = 0.34 * cube(EDGE);
/** What a car has on its roof to shoot with. */
export const GUNS: ReadonlySet<string> = new Set(['gun', 'pod']);

/** What stands on top of it all: the dog and the gun, lifted by what is under them. */
export interface Rider {
  readonly part: string;
  /** How high up its foot is by itself, and how far it is up for each number of cubes. */
  readonly base: number;
  readonly up: Float32Array;
}

/** Where the cubes go on a make of vehicle, one after another. */
export interface Seats {
  readonly at: Float32Array;
  /** From how many cubes on nothing is to be seen of each. */
  readonly hides: Float32Array;
  readonly riders: readonly Rider[];
  /** How far the pile reaches from the vehicle's middle, forward and back, to its sides, and up,
   * for each number of them. */
  readonly front: Float32Array;
  readonly back: Float32Array;
  readonly side: Float32Array;
  readonly high: Float32Array;
  /** How far up that lifts what is bolted on over its nose. */
  readonly over: Float32Array;
}

/** All lists there are in it. */
export const listsOf = ({
  riders,
  at,
  hides,
  front,
  back,
  side,
  high,
  over,
}: Seats): Float32Array[] => [
  ...[at, hides, front, back, side, high, over],
  ...riders.map((r) => r.up),
];

/** A part of a vehicle in its place, as it stands there with nothing on it and nobody shoots with it. */
interface Put {
  readonly part: Part;
  readonly on: Put | null;
  /** What a car has to shoot with stays at home. */
  readonly off: boolean;
  /** So is whatever hangs on that. */
  readonly gone: boolean;
  readonly joint: Mat4;
  readonly m: Mat4;
}

function placed({ parts }: Vehicle): Put[] {
  const all: Put[] = [];
  for (const part of parts) {
    const { name, at, pivot, flip } = part;
    const on = part.on ? all.find((o) => o.part.name === part.on)! : null;
    const off = GUNS.has(name);
    const gone = off || (on?.gone ?? false);
    const [joint, m] = [identity(), identity()];
    if (!gone) {
      hung(on ? on.joint : m, at[0], at[1], at[2], 0, 0, flip ? Math.PI : 0, joint);
      moved(joint, -pivot[0], -pivot[1], -pivot[2], m);
    }
    all.push({ part, on, off, gone, joint, m });
  }
  return all;
}

/** Where the middle of a cell of it is. */
function middle({ part, m }: Put, i: number): Vec3 {
  const { sx, sy } = part.vol;
  const a = (i % sx) + 0.5;
  const b = (Math.floor(i / sx) % sy) + 0.5;
  const c = Math.floor(i / sx / sy) + 0.5;
  return [
    m[0]! * a + m[4]! * b + m[8]! * c + m[12]!,
    m[1]! * a + m[5]! * b + m[9]! * c + m[13]!,
    m[2]! * a + m[6]! * b + m[10]! * c + m[14]!,
  ];
}

/** The cells all about one, and how far off each is. */
const ABOUT = [-1, 0, 1].flatMap((dx) =>
  [-1, 0, 1].flatMap((dy) =>
    [-1, 0, 1].flatMap((dz) => {
      const far = Math.sqrt(
        sq(dx * (dx > 0 ? FAR.front : FAR.back)) +
          sq(dy * FAR.side) +
          sq(dz * (dz > 0 ? FAR.up : FAR.down)),
      );
      return far ? [{ dx, dy, dz, far }] : [];
    }),
  ),
);

/** The six next to one, in cells to go on by. */
const SIDES = [1, -1, NX, -NX, NX * NY, -NX * NY] as const;

/** Cells in the order of what they cost, the cheapest first; one may get cheaper while it waits. */
class Nearest {
  /** Which cells wait, and what each cost as it was put there. */
  private readonly cells: number[] = [];
  private readonly costs: number[] = [];

  constructor(private readonly cost: Float32Array) {}

  push(c: number): void {
    const { cells, costs } = this;
    const at = this.cost[c]!;
    let i = cells.push(c) - 1;
    costs.push(at);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (costs[up]! <= at) break;
      cells[i] = cells[up]!;
      costs[i] = costs[up]!;
      i = up;
    }
    cells[i] = c;
    costs[i] = at;
  }

  /** The next one, or -1. */
  pop(): number {
    const { cells, costs, cost } = this;
    while (cells.length) {
      const c = cells[0]!;
      const at = costs[0]!;
      this.sinks(cells.pop()!, costs.pop()!);
      // it was there before, at a higher cost, or is taken by now
      if (at === cost[c]) return c;
    }
    return -1;
  }

  /** Put the last one where there is room now that the first is gone. */
  private sinks(c: number, at: number): void {
    const { cells, costs } = this;
    const many = cells.length;
    if (!many) return;
    let i = 0;
    for (;;) {
      let k = i * 2 + 1;
      if (k >= many) break;
      if (k + 1 < many && costs[k + 1]! < costs[k]!) k++;
      if (costs[k]! >= at) break;
      cells[i] = cells[k]!;
      costs[i] = costs[k]!;
      i = k;
    }
    cells[i] = c;
    costs[i] = at;
  }
}

/** The parts that ride on what is stacked up. */
function riding(all: readonly Put[], spec: Spec): Put[] {
  if (spec.kind === 'mech') return [];
  const names = ['dog', 'gun', 'turret'];
  return all.filter(
    (p) => !p.off && names.includes(p.part.name) && !(p.on && names.includes(p.on.part.name)),
  );
}

/**
 * Cell by cell, the one that is nearest to the vehicle first: so whatever number of cubes there are,
 * they hang together, and the vehicle under them stays as big as it is.
 */
export function seatsOf(vehicle: Vehicle, spec: Spec): Seats {
  const parts = placed(vehicle);
  const on = riding(parts, spec);
  const rides = (p: Put | null): boolean => p !== null && (on.includes(p) || rides(p.on));

  const index = (i: number, j: number, k: number): number => (k * NY + j) * NX + i;
  const filled = new Uint8Array(NX * NY * NZ);
  for (const p of parts) if (!p.off && !rides(p)) fills(filled, p);

  // whoever drives looks at its tail: however much there is on it, that is to be seen. So high up
  // from there on, by how far back, there is nothing
  const free = new Float32Array(NX);
  if (spec.kind !== 'mech')
    for (let i = 0; (i + 0.5 - ROOM.x) * EDGE <= TAIL.long - spec.hull.long; i++) {
      const k = topOf(filled, i);
      if (k < 0) continue;
      for (let on = 0; on <= i; on++)
        free[i - on] = Math.max(free[i - on]!, k + 2 + on * TAIL.steep);
    }

  // wheels and tracks go on turning, and nothing drags along the ground
  const shut = (i: number, j: number, k: number): boolean => {
    if (k < 2 || k < free[i]!) return true;
    const [x, y, z] = [(i + 0.5 - ROOM.x) * EDGE, (j + 0.5 - ROOM.y) * EDGE, k * EDGE];
    const { nose, rake, side, tail, pack } = SHOWS;
    if (spec.kind === 'mech') return z < pack.from || x > pack.face || Math.abs(y) > pack.side;
    const { long, wide, high } = spec.hull;
    // however much there is on it, its nose looks out: one sees who it is, and which way it goes
    if (x > long - nose - Math.max(0, z - high) * rake || x < -long - tail) return true;
    if (Math.abs(y) > (z < high ? wide - 3 : wide + side)) return true;
    if (spec.kind === 'tank') return z < 13;
    if (spec.kind === 'hover') return z < 7;
    return spec.feet.some(
      (f) =>
        Math.abs(x - f.x) < spec.wheel + 4 && Math.abs(y) > Math.abs(f.y) - 5 && z < spec.wheel * 2,
    );
  };

  // from cell to cell, all about each: so it gets round, and not a diamond
  const cost = new Float32Array(filled.length).fill(Infinity);
  const next = new Nearest(cost);
  // how uneven it is at a cell, once that was asked for: at one that is taken or shut it costs too much
  const rough = new Float64Array(filled.length).fill(-1);
  const uneven = (c: number, i: number, j: number, k: number): number =>
    (rough[c] = filled[c]! >= TAKEN || shut(i, j, k) ? Infinity : dice(i, j, k) * FAR.rough);
  const beside = (i: number, j: number, k: number, much: number): void => {
    for (let n = 0; n < ABOUT.length; n++) {
      const o = ABOUT[n]!;
      const a = i + o.dx;
      const b = j + o.dy;
      const d = k + o.dz;
      if (a < 1 || b < 1 || d < 1 || a >= NX - 1 || b >= NY - 1 || d >= NZ - 1) continue;
      const c = index(a, b, d);
      const was = rough[c]!;
      const to = much + o.far + (was < 0 ? uneven(c, a, b, d) : was);
      if (to >= cost[c]!) continue;
      cost[c] = to;
      next.push(c);
    }
  };
  for (let k = 0; k < NZ; k++)
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        if (filled[index(i, j, k)]! < TAKEN) continue;
        const [x, y] = [(i + 0.5 - ROOM.x) * EDGE + HEAPS.back, (j + 0.5 - ROOM.y) * EDGE];
        beside(i, j, k, Math.hypot(x, y) * HEAPS.away + Math.max(0, x) * HEAPS.nose);
      }

  const at = new Float32Array(FULL * 3);
  const seat = new Int32Array(filled.length).fill(-1);
  const cells: number[] = [];
  for (let n = 0; n < FULL; n++) {
    const c = next.pop();
    if (c < 0) break;
    const i = c % NX;
    const j = Math.floor(c / NX) % NY;
    const k = Math.floor(c / NX / NY);
    at[n * 3] = (i + 0.5 - ROOM.x) * EDGE;
    at[n * 3 + 1] = (j + 0.5 - ROOM.y) * EDGE;
    at[n * 3 + 2] = (k + 0.5) * EDGE;
    cells.push(c);
    seat[c] = n;
    beside(i, j, k, cost[c]!);
    cost[c] = -1;
  }
  // from how many of them on there is something on every side of one
  const hides = new Float32Array(FULL);
  for (let n = 0; n < cells.length; n++)
    for (const d of SIDES) {
      const c = cells[n]! + d;
      if (filled[c]! >= TAKEN) continue;
      const by = seat[c]!;
      hides[n] = Math.max(hides[n]!, by < 0 ? Infinity : by + 1);
    }
  spent(filled, free, cost, rough, seat);

  const reaches = (f: (x: number, y: number, z: number) => number, least: number): Float32Array => {
    const l = new Float32Array(FULL + 1);
    l[0] = least;
    for (let n = 0; n < FULL; n++)
      l[n + 1] = Math.max(l[n]!, f(at[n * 3]!, at[n * 3 + 1]!, at[n * 3 + 2]!) + EDGE / 2);
    return l;
  };
  const { hull } = spec;
  return {
    at,
    hides,
    riders: on.map((p) => lifted(p, at)),
    front: reaches((x) => x, hull.long),
    back: reaches((x) => -x, hull.long),
    side: reaches((_x, y) => Math.abs(y), hull.wide),
    high: reaches((_x, _y, z) => z, hull.high),
    over: nosed(parts, spec, at),
  };
}

/** How high up there is anything of it so far along, or -1. */
function topOf(filled: Uint8Array, i: number): number {
  for (let c = filled.length - NX + i; c >= 0; c -= NX)
    if (filled[c]) return Math.floor(c / NX / NY);
  return -1;
}

/** Count how many blocks of a part there are in each cell. */
function fills(filled: Uint8Array, { part: { vol }, m }: Put): void {
  const { sx, sy, sz } = vol;
  for (let k = 0; k < sz; k++)
    for (let j = 0; j < sy; j++)
      fillRow(filled, vol.cells, (k * sy + j) * sx, sx, m, j + 0.5, k + 0.5);
}

/** A row of them at a time: a browser is quick at a short thing done over and over. */
function fillRow(
  filled: Uint8Array,
  cells: Uint8Array,
  from: number,
  long: number,
  m: Mat4,
  b: number,
  c: number,
): void {
  for (let n = 0; n < long; n++) {
    if (!cells[from + n]) continue;
    const a = n + 0.5;
    const i = Math.floor((m[0]! * a + m[4]! * b + m[8]! * c + m[12]!) / EDGE) + ROOM.x;
    const j = Math.floor((m[1]! * a + m[5]! * b + m[9]! * c + m[13]!) / EDGE) + ROOM.y;
    const k = Math.floor((m[2]! * a + m[6]! * b + m[10]! * c + m[14]!) / EDGE);
    if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) continue;
    const at = (k * NY + j) * NX + i;
    if (filled[at]! < 255) filled[at]!++;
  }
}

/** The same for a weapon over the nose, whose foot is as wide as a hand is long. */
function nosed(parts: readonly Put[], { core, nose }: Spec, at: Float32Array): Float32Array {
  const [x, y, z] = apply(parts.find((p) => p.part.name === core.part)!.m, [...nose]);
  const up = new Float32Array(FULL + 1);
  for (let n = 0; n < FULL; n++) {
    const on = Math.abs(at[n * 3]! - x) < 9 && Math.abs(at[n * 3 + 1]! - y) < 9;
    up[n + 1] = Math.max(up[n]!, on ? at[n * 3 + 2]! + EDGE / 2 - z : 0);
  }
  return up;
}

/** How far up one that rides on it is, by how many cubes there are under its foot. */
function lifted(p: Put, at: Float32Array): Rider {
  const { cells } = p.part.vol;
  let base = Infinity;
  for (let i = 0; i < cells.length; i++) if (cells[i]) base = Math.min(base, middle(p, i)[2]);
  base -= 0.5;
  const foot = new Set<number>();
  const key = (x: number, y: number): number =>
    (Math.floor(y / EDGE) + 64) * 128 + Math.floor(x / EDGE) + 64;
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const [x, y, z] = middle(p, i);
    if (z < base + EDGE) foot.add(key(x, y));
  }
  const up = new Float32Array(FULL + 1);
  for (let n = 0; n < FULL; n++) {
    const [x, y, z] = [at[n * 3]!, at[n * 3 + 1]!, at[n * 3 + 2]!];
    up[n + 1] = Math.max(up[n]!, foot.has(key(x, y)) ? z + EDGE / 2 - base : 0);
  }
  return { part: p.part.name, base, up };
}
