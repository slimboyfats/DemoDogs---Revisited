import { chain, rotation, scaling, translation, type Mat4, type Vec3 } from '../engine/math';
import { GOLDEN, TURNS } from '../models/heist';
import { sizeOf } from '../models/things';

export const SIZE = sizeOf('gold-wagon');
/** Half as wide as all of them are, and how far apart they run. */
export const WIDE = (GOLDEN.broad / 2) * SIZE;
export const GAP = 4;
/** In the tunnel it goes down so much for each block, from so far in on. */
const DOWN = { by: 0.34, from: 14 } as const;

/** One of those that run on the rails: the engine, what it burns, a wagon with gold. */
export class Car {
  /** How far along the line its middle is. */
  s = 0;
  /** Where that is, on the ground; which way it points, how far its nose is down and it leans over. */
  x = 0;
  y = 0;
  z = 0;
  a = 0;
  pitch = 0;
  lean = 0;
  vx = 0;
  vy = 0;
  /** How far its wheels have turned. */
  spin = 0;
  /** There is a gap before it, that it closes. */
  late = false;
  readonly half: number;
  readonly high: number;
  /** Where the corner its blocks are counted from is, seen from the middle of its floor. */
  readonly nook: Vec3;
  /** How big the wheels of an engine are, in the world's blocks. */
  static readonly wheel = TURNS.big.r * SIZE;

  constructor(readonly kind: 'engine' | 'tender' | 'wagon') {
    this.half = (GOLDEN.long[kind] * SIZE) / 2;
    this.high = GOLDEN.high[kind] * SIZE;
    const broad = kind === 'engine' ? GOLDEN.horns : GOLDEN.broad;
    this.nook = [-GOLDEN.long[kind] / 2, -broad / 2, 0];
  }

  /** How far along it from its middle a place is, and how far off to the side. */
  sees(x: number, y: number): readonly [on: number, off: number] {
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    const [dx, dy] = [x - this.x, y - this.y];
    return [dx * c + dy * s, dy * c - dx * s];
  }

  /** Where its blocks are. It stands on the ground under its middle, turned and tipped the way it is. */
  get frame(): Mat4 {
    const { x, y, z, a, pitch, lean, nook } = this;
    const on = chain(translation(x, y, z), rotation(2, a), rotation(1, pitch), rotation(0, lean));
    return chain(on, scaling(SIZE), translation(...nook));
  }
}

/** A train and the line it runs on, right up or down the map from one tunnel to the other. */
export class Train {
  /** What it is doing, and for how many seconds. */
  does: 'waits' | 'runs' | 'leaps' | 'away' | 'comes' = 'waits';
  t = 0;
  v = 0;
  /** Whose it is, in the order of the game's vehicles, or -1. */
  whose = -1;
  cars: Car[] = [];
  /** Where along the line it came off the rails, and to which side. */
  off = 0;
  side = 1;
  readonly dx = 0;

  constructor(
    /** Where the line begins, which way it goes, and how long it is. */
    private readonly x: number,
    private readonly y: number,
    readonly dy: 1 | -1,
    readonly long: number,
  ) {}

  /** A place so far along it. */
  at(s: number): [number, number] {
    return [this.x, this.y + this.dy * s];
  }

  /** How far along it a place is, and how far off to the side. */
  sees(x: number, y: number): readonly [on: number, off: number] {
    return [(y - this.y) * this.dy, -(x - this.x) * this.dy];
  }

  /** How high the rails lie there. */
  private lies(s: number): number {
    const { by, from } = DOWN;
    return -Math.max(0, Math.max(-s, s - this.long) - from) * by;
  }

  /** One of them is where it is along the line. */
  places(c: Car): void {
    [c.x, c.y] = this.at(c.s);
    c.a = (this.dy * Math.PI) / 2;
    const [front, back] = [this.lies(c.s + c.half), this.lies(c.s - c.half)];
    c.z = (front + back) / 2;
    c.pitch = Math.atan2(back - front, c.half * 2);
  }
}
