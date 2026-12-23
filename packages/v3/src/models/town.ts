import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { dice, tube, within } from './kit';
import { write } from './letters';

/**
 * What stands in the town: houses with rooms in them, so that a hole in a wall shows what was
 * behind it, shops with their goods in the window, a hall of glass, and all that stands about in
 * the streets.
 */
export const BUILT = {
  house: 2,
  hall: 2,
  clock: 2,
  crane: 2,
  fountain: 2,
  hedge: 2,
  stall: 2,
} as const;

/** How high a storey is, how much room there is before the front for awnings and steps, and behind
 * and beside it for what sticks out. */
const STOREY = 13;
const FRONT = 7;
const EDGE = 2;

/** What a house is to look like. */
interface Look {
  readonly wide: number;
  readonly deep: number;
  readonly floors: number;
  /** Its walls, what windows are framed in, its door and shutters. */
  readonly wall: number;
  readonly trim: number;
  readonly paint: number;
  /** A shop has its name over the window, its awning's two colours, and what it sells. */
  readonly shop?: {
    readonly name: string;
    readonly awning: readonly [number, number];
    readonly sells: readonly number[];
  };
  /** Its roof goes up from the street, from both its sides behind a front in steps, or is flat. */
  readonly roof: 'eaves' | 'steps' | 'flat';
  readonly tiles?: readonly [number, number];
  /** What is on a flat one. */
  readonly top?: (r: Roof) => void;
  readonly shutters?: boolean;
}

/** The place on a flat roof inside its rim. */
interface Roof {
  readonly v: Volume;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly z: number;
}

/** How high the storey at the street is, a shop's name being over its window, and all of its walls. */
const ground = ({ shop }: Look): number => (shop ? 26 : STOREY);
const walls = (l: Look): number => ground(l) + (l.floors - 1) * STOREY;

/** One side of a house: `u` along it from its left end as one looks at it, `out` of its face. */
type Side = (u: number, out: number, z: number, m: number) => void;

class House {
  readonly v: Volume;
  /** The four sides, the front first, and how long each is. */
  private readonly sides: readonly (readonly [Side, number])[];
  private readonly x0 = EDGE;
  private readonly y0 = FRONT;
  private readonly x1: number;
  private readonly y1: number;
  /** Where its roof begins. */
  private readonly high: number;
  /** The floors its storeys stand on. */
  private readonly levels: readonly number[];

  constructor(private readonly l: Look) {
    const { wide, deep, floors, roof } = l;
    const first = ground(l);
    this.levels = Array.from({ length: floors }, (_, i) => (i ? first + (i - 1) * STOREY : 0));
    this.high = walls(l);
    this.x1 = this.x0 + wide;
    this.y1 = this.y0 + deep;
    const rise = roof === 'flat' ? 14 : roof === 'eaves' ? deep * 0.36 + 9 : wide * 0.42 + 6;
    const v = new Volume(wide + EDGE * 2, FRONT + deep + EDGE, this.high + Math.ceil(rise));
    this.v = v;
    const { x0, y0, x1, y1 } = this;
    this.sides = [
      [(u, out, z, m) => v.set(x0 + u, y0 - out, z, m), wide],
      [(u, out, z, m) => v.set(x1 - 1 + out, y0 + u, z, m), deep],
      [(u, out, z, m) => v.set(x1 - 1 - u, y1 - 1 + out, z, m), wide],
      [(u, out, z, m) => v.set(x0 - out, y1 - 1 - u, z, m), deep],
    ];
    this.shell();
    this.rooms();
    if (roof === 'eaves') this.eaves();
    else if (roof === 'steps') this.stepped();
    else this.flat();
    this.openings();
  }

  /** Four walls two blocks thick on a foot of stone, their corners set off, a band at every floor. */
  private shell(): void {
    const { v, x0, y0, x1, y1, high, levels, l } = this;
    const band = (z: number): boolean => z === high - 1 || (z > 2 && levels.includes(z + 1));
    v.shape(
      (x, y, z) => {
        const [a, b] = [Math.min(x - x0, x1 - x), Math.min(y - y0, y1 - y)];
        if (Math.min(a, b) > 2) return z < 1 ? M.pavingDark : 0;
        if (z < 2) return M.stoneDark;
        const corner = a < 3 && b < 3 && Math.floor(z / 3) % 2 === 0;
        if (corner || band(Math.floor(z))) return l.trim;
        if (l.wall !== M.brick) return l.wall;
        return dice(x / 3 + (Math.floor(z) % 2) * 0.5, y / 3, z) > 0.72 ? M.brickDark : M.brick;
      },
      [x0, y0, 0, x1, y1, high],
    );
  }

  /** Floors, and something in every room. */
  private rooms(): void {
    const { v, x0, y0, x1, y1, levels, high } = this;
    for (const [i, z] of [...levels, high].entries()) {
      if (i) v.box(x0 + 2, y0 + 2, z - 1, x1 - 2, y1 - 2, z, M.wood);
      if (z === high) break;
      const mid = Math.round((x0 + x1) / 2);
      // a wall across the middle, with a way through
      const top = (levels[i + 1] ?? high) - 1;
      v.box(mid, y0 + 2, z, mid + 1, y1 - 2, top, M.white);
      v.box(mid, y0 + 12, z, mid + 1, y0 + 18, z + 9, 0);
      this.room(x0 + 3, y1 - 12, z, i * 2);
      this.room(mid + 3, y1 - 12, z, i * 2 + 1);
    }
  }

  /** A bed, a sofa, a table or a cupboard, along the wall at the back. */
  private room(x: number, y: number, z: number, n: number): void {
    const { v } = this;
    const [a, b] = [
      [M.red, M.white],
      [M.blue, M.white],
      [M.teal, M.furLight],
      [M.pink, M.white],
    ][Math.floor(dice(n, this.l.wide, 3) * 4)]!;
    switch ((n + this.l.wide) % 4) {
      case 0:
        v.box(x, y, z, x + 7, y + 10, z + 2, M.woodDark).box(x, y, z + 2, x + 7, y + 10, z + 4, a!);
        v.box(x + 1, y + 7, z + 4, x + 6, y + 10, z + 5, b!);
        break;
      case 1:
        v.box(x, y + 5, z, x + 14, y + 10, z + 3, a!).box(
          x,
          y + 8,
          z + 3,
          x + 14,
          y + 10,
          z + 6,
          a!,
        );
        v.box(x + 3, y - 1, z, x + 11, y + 3, z + 2, M.woodLight);
        break;
      case 2:
        v.box(x + 2, y, z + 4, x + 14, y + 6, z + 5, M.woodLight);
        for (const [i, k] of [
          [2, 0],
          [13, 0],
          [2, 5],
          [13, 5],
        ] as const)
          v.box(x + i, y + k, z, x + i + 1, y + k + 1, z + 4, M.woodDark);
        v.box(x + 7, y + 2, z + 5, x + 9, y + 4, z + 7, M.petalRed);
        break;
      default:
        v.box(x, y + 6, z, x + 12, y + 10, z + 9, M.woodDark);
        for (let i = 0; i < 10; i++)
          v.box(
            x + 1 + i,
            y + 6,
            z + 2,
            x + 2 + i,
            y + 7,
            z + 4 + (i % 2),
            [M.red, M.navy, M.yellow][i % 3]!,
          );
    }
  }

  // ---- windows and doors

  private openings(): void {
    const { l, levels } = this;
    for (const [s, [side, long]] of this.sides.entries())
      for (const [f, z] of levels.entries()) {
        if (l.shop && s === 0 && f === 0) {
          this.shop(side, long);
          continue;
        }
        const n = Math.max(1, Math.floor((long - 5) / 13));
        const gap = long / n;
        // the way in is in the middle of the front, and behind there is one for the cat
        const door = f === 0 && (s === 0 || s === 2) ? Math.floor(n / 2) : -1;
        for (let i = 0; i < n; i++) {
          const u = Math.round(gap * (i + 0.5));
          if (i === door) this.door(side, u - 4);
          else
            this.window(
              side,
              u - 3,
              z + (l.shop && f === 0 ? 10 : 4),
              f > 0 && (i + f + s) % 3 === 0,
            );
        }
      }
  }

  /** Six wide and seven high: a frame, a cross, the glass a block back in the wall. */
  private window(side: Side, u: number, z: number, flowers: boolean): void {
    const { trim, paint, shutters } = this.l;
    for (let a = 0; a < 6; a++)
      for (let b = 0; b < 7; b++) {
        const rim = a === 0 || a === 5 || b === 0 || b === 6;
        side(u + a, 0, z + b, rim ? trim : 0);
        const cross = b === 4 || a === (u % 2 ? 2 : 3);
        side(u + a, -1, z + b, rim || cross ? trim : a + b < 5 ? M.glassHi : M.glass);
      }
    for (let a = -1; a < 7; a++) side(u + a, 1, z - 1, trim);
    if (shutters)
      for (let b = 0; b < 7; b++)
        for (const a of [-2, -1, 6, 7]) side(u + a, 1, z + b, b % 3 === 1 ? M.greenDark : paint);
    if (!flowers) return;
    for (let a = 0; a < 6; a++) {
      side(u + a, 1, z - 1, M.woodDark);
      side(u + a, 2, z - 1, M.woodDark);
      side(u + a, 2, z, a % 2 ? M.leafLight : [M.petalRed, M.petalYellow, M.pink][u % 3]!);
      side(u + a, 1, z, a % 2 ? [M.petalRed, M.petalYellow, M.pink][u % 3]! : M.leaf);
    }
  }

  private door(side: Side, u: number, z = 0): void {
    const { trim, paint } = this.l;
    for (let a = 0; a < 8; a++)
      for (let b = 0; b < 11; b++) {
        const rim = a === 0 || a === 7 || b === 10;
        side(u + a, 0, z + b, rim ? trim : 0);
        const pane = within(a, 2, 6) && within(b, 6, 9);
        side(
          u + a,
          -1,
          z + b,
          rim ? trim : pane ? M.glassHi : a === 5 && b === 4 ? M.brass : paint,
        );
      }
    for (let a = -1; a < 9; a++) {
      side(u + a, 1, z, M.stone);
      side(u + a, 2, z, M.stone);
      side(u + a, 1, z + 11, trim);
    }
  }

  /** A window from wall to wall with what there is to buy behind it, a door in it, an awning over
   * it, and over that the name. */
  private shop(side: Side, long: number): void {
    const { l } = this;
    const { name, awning, sells } = l.shop!;
    const at = long - 13;
    for (let u = 2; u < long - 2; u++) {
      const door = within(u, at, at + 9);
      for (let z = door ? 0 : 2; z < 14; z++) {
        const post = u === 2 || u === long - 3 || u === at - 1 || u === at + 9 || z === 13;
        const bar = !door && (u - 2) % 11 === 0;
        side(u, 0, z, post || bar ? l.trim : door ? 0 : M.pane);
        side(
          u,
          -1,
          z,
          post
            ? l.trim
            : door
              ? within(u, at + 1, at + 8) && z > 1 && z < 10
                ? M.pane
                : l.paint
              : 0,
        );
      }
      // the goods on two boards, a wall behind them
      if (door || u > at - 3) continue;
      for (const [z, back] of [
        [2, 3],
        [6, 5],
      ] as const) {
        side(u, -back, z, M.woodLight);
        side(u, -back - 1, z, M.woodLight);
        const kind = Math.floor((u - 3) / 4);
        if ((u - 3) % 4 === 3) continue;
        const m = sells[Math.floor(dice(kind, z, long) * sells.length)]!;
        const tall = 1 + Math.floor(dice(kind, z, 2) * 2.4);
        for (let k = 1; k <= tall; k++) side(u, -back, z + k, m);
      }
      for (let z = 1; z < 14; z++) side(u, -7, z, M.furLight);
    }
    // the awning, sloping out over the pavement in stripes, its edge hanging down
    for (let u = 1; u < long - 1; u++) {
      const m = awning[Math.floor((u - 1) / 4) % 2]!;
      for (let out = 1; out < 5; out++) side(u, out, 16 - Math.floor(out * 0.5), m);
      side(u, 4, 13, m);
      if (u % 4 > 1) side(u, 4, 12, m);
    }
    // the board with the name
    const wide = name.length * 6 - 1;
    const from = Math.round((long - wide) / 2);
    for (let u = from - 3; u < from + wide + 3; u++)
      for (let z = 16; z < 26; z++) {
        const rim = u === from - 3 || u === from + wide + 2 || z === 16 || z === 25;
        side(u, 1, z, rim ? M.white : l.paint);
      }
    write(name, 1, (u, z) => side(from + u, 1, 17 + z, M.white));
  }

  // ---- roofs

  /** Tiles in rows, each a little darker or lighter than the next. */
  private tiled(a: number, row: number): number {
    const [light, dark] = this.l.tiles ?? [M.tile, M.tileDark];
    return dice(Math.floor((a + (row % 2) * 1.5) / 3), row, this.l.wide) > 0.64 ? dark : light;
  }

  /** A roof that goes up from the street and down again behind, with two windows in it. */
  private eaves(): void {
    const { v, x0, y0, x1, y1, high, l } = this;
    const mid = (y0 + y1) / 2;
    const rise = (y: number): number => (mid - y0 + 1 - Math.abs(y - mid)) * 0.72;
    v.shape(
      (x, y, z, was) => {
        const up = rise(y);
        const h = z - high;
        if (h > up + 1.5 || h < up - 1.2) {
          // the walls at both ends go up to it
          const end = Math.min(x - x0, x1 - x);
          return h >= 0 && h < up && end > 0 && end < 2 && y > y0 && y < y1 ? l.wall : was;
        }
        if (Math.abs(y - mid) < 1) return M.stoneDark;
        return this.tiled(x, Math.floor((y - y0) / 2));
      },
      [x0 - 1, y0 - 1, high - 1, x1 + 1, y1 + 1, v.sz],
    );
    const two = l.wide > 46;
    for (const c of two ? [0.27, 0.73] : [0.5]) {
      const x = Math.round(x0 + l.wide * c) - 5;
      const z = high + 2;
      const y = y0 + 3;
      v.box(x, y, z, x + 10, y + 9, z + 8, l.wall);
      v.box(x + 2, y, z + 1, x + 8, y + 1, z + 7, l.trim);
      v.box(x + 3, y, z + 2, x + 7, y + 1, z + 6, M.glass).box(
        x + 3,
        y,
        z + 4,
        x + 5,
        y + 1,
        z + 6,
        M.glassHi,
      );
      for (let k = 0; k < 6; k++)
        for (let b = -1; b < 11 + k; b++)
          v.box(
            x - 1 + k,
            y + b,
            z + 8 + Math.floor(k * 0.7),
            x + 11 - k,
            y + b + 1,
            z + 9 + Math.floor(k * 0.7),
            this.tiled(b, k),
          );
    }
    this.chimney(x0 + 6, y1 - 11, high + 3);
  }

  /** A front that goes up in steps, and a roof that goes down to both sides behind it. */
  private stepped(): void {
    const { v, x0, y0, x1, y1, high, l } = this;
    const mid = (x0 + x1) / 2;
    const half = l.wide / 2;
    v.shape(
      (x, y, z, was) => {
        const a = Math.abs(x - mid);
        const h = z - high;
        const front = y < y0 + 2 || y > y1 - 2;
        if (front) {
          const step = Math.floor((half - a) / 5);
          const top = step * 4 + 3;
          if (h > top || h < 0) return was;
          return h > top - 1
            ? l.trim
            : l.wall === M.brick && dice(x / 3, y, z) > 0.72
              ? M.brickDark
              : l.wall;
        }
        const up = (half - a) * 0.76;
        if (h > up + 1.4 || h < up - 1.2) return was;
        return a < 1 ? M.stoneDark : this.tiled(y, Math.floor((x - x0) / 2));
      },
      [x0, y0, high - 1, x1, y1, v.sz],
    );
    // a window high up under the steps
    const u = Math.round(l.wide / 2) - 3;
    for (const k of [0, 2]) this.window(this.sides[k]![0], u, high + 4, false);
    this.chimney(x1 - 10, y1 - 12, high + 1);
  }

  private flat(): void {
    const { v, x0, y0, x1, y1, high, l } = this;
    v.shape(
      (x, y, z) => {
        const rim = Math.min(x - x0, x1 - x, y - y0, y1 - y) < 2;
        if (z < high + 1) return rim ? l.wall : dice(x, y) > 0.8 ? M.stone : M.stoneLight;
        return rim ? (z > high + 3 ? l.trim : l.wall) : 0;
      },
      [x0, y0, high, x1, y1, high + 4],
    );
    // the edge under the rim stands out a little
    for (const [side, long] of this.sides)
      for (let u = -1; u <= long; u++) side(u, 1, high + 3, l.trim);
    l.top?.({ v, x0: x0 + 2, y0: y0 + 2, x1: x1 - 2, y1: y1 - 2, z: high + 1 });
  }

  private chimney(x: number, y: number, z: number): void {
    const { v } = this;
    v.shape(
      (a, b, c) => (dice(a / 2, b / 2, c) > 0.7 ? M.brickDark : M.brick),
      [x, y, z, x + 6, y + 5, v.sz - 2],
    );
    v.box(x - 1, y - 1, v.sz - 3, x + 7, y + 6, v.sz - 2, M.stoneLight);
    v.box(x + 1, y + 1, v.sz - 2, x + 5, y + 4, v.sz, M.black);
  }
}

// ---- what is on flat roofs

/** A pool with its steps, two chairs to lie on and a parasol. */
function bath({ v, x0, y0, x1, y1, z }: Roof): void {
  v.box(x0, y0, z, x1, y1, z + 2, M.white);
  const [a, b, c, d] = [x0 + 4, y0 + 4, x1 - 16, y1 - 5];
  v.box(a, b, z - 1, c, d, z, M.teal)
    .box(a, b, z, c, d, z + 1, M.pool)
    .box(a, b, z + 1, c, d, z + 2, 0);
  v.box(c - 1, b + 4, z + 1, c, b + 6, z + 6, M.chrome);
  for (const [i, m] of [M.orange, M.pink].entries()) {
    const y = y0 + 3 + i * 9;
    v.box(x1 - 12, y, z + 2, x1 - 3, y + 5, z + 3, m).box(
      x1 - 4,
      y,
      z + 3,
      x1 - 3,
      y + 5,
      z + 5,
      m,
    );
  }
  shade(v, x1 - 8, y1 - 7, z + 2, M.yellow);
}

/** A parasol: a square with its corners off, white on top. */
function shade(v: Volume, x: number, y: number, z: number, m: number): void {
  v.box(x, y, z, x + 1, y + 1, z + 9, M.white);
  v.box(x - 4, y - 3, z + 7, x + 5, y + 4, z + 8, m).box(
    x - 3,
    y - 4,
    z + 7,
    x + 4,
    y + 5,
    z + 8,
    m,
  );
  v.box(x - 2, y - 2, z + 8, x + 3, y + 3, z + 9, M.white);
}

/** Tables under parasols, and flowers along the rim. */
function terrace({ v, x0, y0, x1, y1, z }: Roof): void {
  v.box(x0, y0, z, x1, y1, z + 1, M.woodLight);
  for (let x = x0; x < x1; x += 4) v.box(x, y0, z, x + 1, y1, z + 1, M.wood);
  const n = Math.floor((x1 - x0) / 15);
  for (let i = 0; i < n * 2; i++) {
    const x = x0 + 7 + (i % n) * 15;
    const y = y0 + 8 + Math.floor(i / n) * 15;
    v.box(x - 2, y - 2, z + 3, x + 3, y + 3, z + 4, M.white);
    shade(v, x, y, z + 1, [M.kerbRed, M.teal, M.orange][i % 3]!);
  }
  for (let x = x0; x < x1; x++)
    v.box(x, y1 - 2, z + 1, x + 1, y1, z + (x % 3 ? 3 : 4), x % 3 ? M.leaf : M.petalRed);
}

/** Three parasols in a row over somebody's lunch. */
function shades({ v, x0, y0, x1, y1, z }: Roof): void {
  v.box(x0, y0, z, x1, y1, z + 1, M.paving);
  for (const [i, m] of [M.blue, M.petalYellow, M.blue].entries()) {
    const x = x0 + 8 + i * 13;
    v.box(x - 3, y0 + 9, z + 2, x + 4, y0 + 16, z + 4, M.white);
    shade(v, x, y0 + 12, z + 1, m);
  }
}

/** Boxes that hum, a pipe between them, a light in the roof. */
function works({ v, x0, y0, x1, y1, z }: Roof): void {
  for (const [x, y] of [
    [x0 + 4, y1 - 12],
    [x0 + 17, y1 - 12],
  ] as const) {
    v.box(x, y, z, x + 9, y + 9, z + 6, M.plate);
    v.rod(2, z + 6, z + 7, x + 4.5, y + 4.5, 3.6, M.steelDark);
    v.box(x, y + 1, z + 2, x + 9, y + 2, z + 3, M.steelDark);
  }
  v.box(x0 + 13, y1 - 8, z + 1, x0 + 17, y1 - 6, z + 3, M.steel);
  v.box(x1 - 16, y0 + 5, z, x1 - 4, y0 + 15, z + 2, M.white).box(
    x1 - 15,
    y0 + 6,
    z + 1,
    x1 - 5,
    y0 + 14,
    z + 2,
    M.glassHi,
  );
  v.box(x1 - 10, y0 + 6, z + 1, x1 - 9, y0 + 14, z + 2, M.white);
  v.box(x0 + 5, y0 + 5, z, x0 + 7, y0 + 7, z + 9, M.steel).box(
    x0 + 3,
    y0 + 5,
    z + 7,
    x0 + 10,
    y0 + 6,
    z + 8,
    M.steel,
  );
}

/** Beds of vegetables between boards. */
function garden({ v, x0, y0, x1, y1, z }: Roof): void {
  v.box(x0, y0, z, x1, y1, z + 1, M.paving);
  const rows = [M.leafLight, M.petalYellow, M.leaf, M.petalRed, M.leafPale, M.pink];
  const n = Math.floor((y1 - y0 - 2) / 8);
  for (let i = 0; i < n; i++) {
    const y = y0 + 2 + i * 8;
    v.box(x0 + 3, y, z + 1, x1 - 3, y + 5, z + 3, M.woodDark).box(
      x0 + 4,
      y + 1,
      z + 2,
      x1 - 4,
      y + 4,
      z + 3,
      M.dirtDark,
    );
    for (let x = x0 + 4; x < x1 - 4; x++)
      for (let b = 1; b < 4; b++)
        if (dice(x, b, i) > 0.3)
          v.box(
            x,
            y + b,
            z + 3,
            x + 1,
            y + b + 1,
            z + 4 + Math.floor(dice(x, b, i + 9) * 2.5),
            rows[(i + (dice(x, b) > 0.75 ? 1 : 0)) % 6]!,
          );
  }
}

/** A bone as long as the roof: whoever sells these need not say more. */
function bone({ v, x0, y0, x1, y1, z }: Roof): void {
  const [y, m] = [(y0 + y1) / 2, z + 6.5];
  const [a, b] = [x0 + 9, x1 - 9];
  for (const x of [a + 5, b - 6]) v.box(x, y - 2, z, x + 2, y + 2, z + 5, M.steelDark);
  v.rod(0, a, b, y, m, 3, M.white);
  v.shape(
    (px, py, pz, was) => {
      const c = px < (a + b) / 2 ? a : b;
      const r = Math.hypot(px - c, Math.abs(py - y) - 4, pz - m);
      return r < 5 ? M.white : was;
    },
    [x0, y0, z, x1, y1, Math.min(v.sz, z + 13)],
  );
}

/** Where someone lands who is in a hurry. */
function landing({ v, x0, y0, x1, y1, z }: Roof): void {
  v.box(x0, y0, z, x1, y1, z + 1, M.tar);
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  v.shape(
    (x, y) => {
      const [a, b] = [Math.abs(x - cx), Math.abs(y - cy)];
      const r = Math.hypot(a, b);
      if (r > 11.5 && r < 13.5) return M.yellow;
      return (a > 3 && a < 5.5 && b < 6) || (a < 4 && b < 1.3) ? M.white : M.tar;
    },
    [x0, y0, z, x1, y1, z + 1],
  );
}

const LOOKS: readonly Look[] = [
  {
    wide: 56,
    deep: 38,
    floors: 2,
    wall: M.coral,
    trim: M.white,
    paint: M.tealDark,
    roof: 'flat',
    top: terrace,
    shop: {
      name: 'CAFE',
      awning: [M.kerbRed, M.white],
      sells: [M.wood, M.woodLight, M.furLight, M.bark, M.petalRed],
    },
  },
  {
    wide: 38,
    deep: 36,
    floors: 3,
    wall: M.brick,
    trim: M.white,
    paint: M.green,
    roof: 'steps',
    tiles: [M.slate, M.slateDark],
  },
  {
    wide: 54,
    deep: 36,
    floors: 2,
    wall: M.butter,
    trim: M.white,
    paint: M.navy,
    roof: 'flat',
    top: works,
    shop: {
      name: 'TOYS',
      awning: [M.blue, M.white],
      sells: [M.red, M.blue, M.yellow, M.green, M.pink, M.orange],
    },
  },
  {
    wide: 50,
    deep: 38,
    floors: 1,
    wall: M.cream,
    trim: M.white,
    paint: M.green,
    roof: 'eaves',
    shutters: true,
  },
  {
    wide: 60,
    deep: 40,
    floors: 3,
    wall: M.sky,
    trim: M.white,
    paint: M.kerbRed,
    roof: 'flat',
    top: bath,
    shop: { name: 'HOTEL', awning: [M.navy, M.yellow], sells: [M.leaf, M.petalRed, M.leafLight] },
  },
  {
    wide: 54,
    deep: 36,
    floors: 2,
    wall: M.mint,
    trim: M.white,
    paint: M.redDark,
    roof: 'flat',
    top: bone,
    shop: {
      name: 'BONES',
      awning: [M.green, M.white],
      sells: [M.white, M.bone, M.furLight, M.redDark],
    },
  },
  { wide: 40, deep: 36, floors: 2, wall: M.sky, trim: M.white, paint: M.orange, roof: 'steps' },
  {
    wide: 52,
    deep: 38,
    floors: 2,
    wall: M.cream,
    trim: M.woodDark,
    paint: M.teal,
    roof: 'eaves',
    tiles: [M.slate, M.slateDark],
    shutters: true,
  },
  {
    wide: 48,
    deep: 38,
    floors: 3,
    wall: M.butter,
    trim: M.white,
    paint: M.purple,
    roof: 'flat',
    top: garden,
  },
  {
    wide: 50,
    deep: 40,
    floors: 3,
    wall: M.brick,
    trim: M.cream,
    paint: M.navy,
    roof: 'flat',
    top: landing,
  },
  {
    wide: 44,
    deep: 38,
    floors: 2,
    wall: M.brick,
    trim: M.cream,
    paint: M.greenDark,
    roof: 'steps',
    tiles: [M.slate, M.slateDark],
    shop: {
      name: 'PIZZA',
      awning: [M.green, M.white],
      sells: [M.orange, M.petalRed, M.woodLight, M.petalYellow],
    },
  },
  {
    wide: 50,
    deep: 38,
    floors: 2,
    wall: M.sky,
    trim: M.white,
    paint: M.navy,
    roof: 'eaves',
    shop: {
      name: 'BOOKS',
      awning: [M.navy, M.white],
      sells: [M.red, M.navy, M.green, M.yellow, M.purple, M.teal],
    },
  },
  {
    wide: 46,
    deep: 36,
    floors: 1,
    wall: M.cream,
    trim: M.white,
    paint: M.blue,
    roof: 'flat',
    top: shades,
    shop: { name: 'FISH', awning: [M.blue, M.white], sells: [M.sky, M.steel, M.orange, M.pink] },
  },
  {
    wide: 48,
    deep: 38,
    floors: 2,
    wall: M.coral,
    trim: M.cream,
    paint: M.purple,
    roof: 'eaves',
    tiles: [M.slate, M.slateDark],
    shop: {
      name: 'CAKES',
      awning: [M.pink, M.white],
      sells: [M.pink, M.white, M.bark, M.petalRed, M.furLight],
    },
  },
];
export const HOUSES = LOOKS.length;

/** A house as the plan of the town has it, in the usual blocks. */
export interface Plot {
  /** How long its front is, and how deep it is with its awnings and steps. */
  readonly wide: number;
  readonly deep: number;
  /** How far its front wall is from the middle of all that. */
  readonly front: number;
  /** How far to the right of its middle one goes in, looking at it. */
  readonly door: number;
  readonly high: number;
  readonly shop: boolean;
}

export function plot(i: number): Plot {
  const l = LOOKS[i]!;
  const { wide, deep, roof, shop } = l;
  const n = Math.max(1, Math.floor((wide - 5) / 13));
  const door = shop ? wide - 9 : (wide / n) * (Math.floor(n / 2) + 0.5);
  const rise = roof === 'flat' ? 4 : roof === 'eaves' ? deep * 0.36 : wide * 0.38;
  const k = BUILT.house;
  return {
    wide: (wide + EDGE * 2) * k,
    deep: (FRONT + deep + EDGE) * k,
    front: ((deep + EDGE - FRONT) * k) / 2,
    door: (door - wide / 2) * k,
    high: (walls(l) + rise) * k,
    shop: !!shop,
  };
}
export const house = (i: number): Volume => new House(LOOKS[i]!).v;

// ---- what else stands in the town

/** How long and how wide the hall is, in its own blocks, and how much of its middle is left free. */
export const HALL = { long: 114, wide: 66, aisle: 15 } as const;
/** Where one length of the hall ends and the next begins: each stands, and comes down, by itself. */
export const LENGTHS = [0, 28, 56, 84, 114] as const;

let whole: Volume | null = null;
/** One length of the hall of glass, the first and the last of them with a front to drive in at. */
export function hall(i: number): Volume {
  const all = (whole ??= glasshouse());
  const [from, to] = [LENGTHS[i]!, LENGTHS[i + 1]!];
  const v = new Volume(to - from, all.sy, all.sz);
  for (let z = 0; z < v.sz; z++)
    for (let y = 0; y < v.sy; y++)
      for (let x = 0; x < v.sx; x++) v.set(x, y, z, all.get(from + x, y, z));
  return v;
}

/** A hall of glass with palms and flowers in it, long enough to drive through. It runs along x. */
function glasshouse(): Volume {
  const { long, wide, aisle } = HALL;
  const v = new Volume(long, wide, 46);
  const c = wide / 2;
  /** How high the roof is above a place so far from the middle. */
  const roof = (a: number): number => 13 + 23 * Math.sqrt(Math.max(0, 1 - sq(a / c)));
  const beds = [M.petalRed, M.petalYellow, M.pink, M.petalWhite, M.purple, M.orange];
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    const e = Math.min(x, long - x);
    const top = roof(a);
    const rib = Math.floor(x + 1) % 14 < 1 || e < 1;
    if (z < 1 && a > aisle && e >= 1 && a < c - 1) return M.stoneLight;
    // the lantern along its ridge
    if (a < 6 && z > 35) {
      if (e < 9 || z > 43) return 0;
      const side = a > 5 || e < 10;
      if (z > 42) return side || rib ? M.white : M.pane;
      return z < 36.5 && !side ? 0 : side ? (rib || z < 37 || z > 41 ? M.white : M.pane) : 0;
    }
    if (z > top) return 0;
    if (e < 1) {
      // its two fronts: a grid of white, and glass from the ground up where one drives in
      const post =
        Math.abs(a - aisle - 0.5) < 1 ||
        (a > aisle && Math.floor(a - aisle) % 8 === 7) ||
        z > top - 1.6;
      if (z < 4 && a > aisle + 1) return z > 3 ? M.stoneLight : M.brick;
      return post || Math.floor(z) % 9 === 8 ? M.white : M.pane;
    }
    // the skin: a wall low down, over it glass between ribs
    const skin = a > c - 1 || z > roof(a + 1) - 0.5 || z > top - 1;
    if (skin) {
      if (z < 4 && a > c - 1) return z > 3 ? M.stoneLight : M.brick;
      const along = z < 13 ? Math.floor(z) === 12 : [27, 21, 13].includes(Math.floor(a));
      return rib || along ? M.white : M.pane;
    }
    // the beds on both sides of the way through
    const bed = within(a, aisle + 3, c - 4) && Math.floor(x + 1) % 28 > 3;
    if (!bed) return 0;
    const n = Math.floor((x + 1) / 28) * 2 + (y > c ? 1 : 0);
    if (z < 3) return Math.min(a - aisle - 3, c - 4 - a) < 1 || z < 2 ? M.woodDark : M.dirtDark;
    const tall = 3 + dice(x, y, 4) * 3;
    if (z > tall) return 0;
    return z > tall - 1.2 && dice(x, y, 6) > 0.35
      ? beds[(n + (dice(x / 3, y / 3) > 0.7 ? 3 : 0)) % 6]!
      : M.leaf;
  });
  for (let i = 0; i < 4; i++)
    for (const side of [-1, 1]) {
      const [x, y] = [17 + i * 28 + (side > 0 ? 6 : -4), c + side * (aisle + 9)];
      palm(v, x, y, 15 + Math.round(dice(i, side + 3) * 5), i * 2 + side);
    }
  // its name over both ways in
  for (const back of [false, true]) {
    const name = 'FLOWERS';
    const from = Math.round(c - (name.length * 6 - 1) / 2);
    const x = back ? long - 1 : 0;
    const at = (u: number): number => (back ? u : wide - 1 - u);
    for (let u = from - 2; u < from + name.length * 6 + 1; u++)
      for (let z = 18; z < 29; z++)
        v.set(x, at(u), z, z === 18 || z === 28 ? M.white : M.greenDark);
    write(name, 1, (u, z) => v.set(x, at(from + u), 20 + z, M.white));
  }
  return v;
}

/** A palm: a trunk that leans a little, and leaves that hang from its top. */
function palm(v: Volume, x: number, y: number, high: number, seed: number): void {
  for (let z = 2; z < high; z++) v.box(x, y, z, x + 2, y + 2, z + 1, z % 3 ? M.bark : M.barkDark);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + seed;
    for (let k = 0; k < 9; k++) {
      const [px, py] = [x + 1 + Math.cos(a) * k, y + 1 + Math.sin(a) * k];
      const z = high + 1 + Math.round(Math.sin((k / 9) * 2.6) * 3 - (k > 6 ? 2 : 0));
      v.box(
        Math.floor(px),
        Math.floor(py),
        z,
        Math.floor(px) + 2,
        Math.floor(py) + 1,
        z + 1,
        k % 3 ? M.leafLight : M.leaf,
      );
    }
  }
}

/** The tower on the square, a clock on every side of it. */
export function clock(): Volume {
  const [n, high] = [24, 52];
  const v = new Volume(n + 4, n + 4, 72);
  const c = n / 2 + 2;
  v.shape((x, y, z) => {
    const [a, b] = [Math.abs(x - c), Math.abs(y - c)];
    const far = Math.max(a, b);
    const row = Math.floor(z);
    if (z > high) {
      // the roof, pointed, a ball of brass on it
      const h = z - high;
      if (h < 2) return far < 13 ? M.stoneLight : 0;
      const wide = 13 - (h - 2) * 0.86;
      if (wide < 0.8) return far < (h > 18 ? 1.4 : 0.8) ? M.brass : 0;
      if (far > wide) return 0;
      return far < wide - 2 ? 0 : row % 3 ? M.teal : M.tealDark;
    }
    const out = z < 5 ? 12 : z > high - 3 || within(z, 33, 35) ? 11.6 : 10.6;
    if (far > out) return 0;
    if (far < out - 2) return row % 12 === 0 ? M.wood : 0;
    if (z < 5 || out > 11) return z < 5 ? M.stone : M.stoneLight;
    if (Math.min(a, b) > 8) return row % 6 < 3 ? M.stoneLight : M.stone;
    // slits of windows down the shaft
    if (z < 32 && Math.min(a, b) < 1.6 && within(z % 13, 5, 11)) return far > out - 1 ? 0 : M.glass;
    return dice((a < b ? x : y) / 3, row, a < b ? 1 : 2) > 0.7 ? M.brickDark : M.brick;
  });
  // ten to two: that is how every clock is drawn
  for (const [side, back] of [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ] as const)
    for (let u = -8; u < 8; u++)
      for (let w = -8; w < 8; w++) {
        const r = Math.hypot(u + 0.5, w + 0.5);
        if (r > 7.9) continue;
        const hand = (a: number, l: number): boolean => {
          const t = (u + 0.5) * Math.sin(a) + (w + 0.5) * Math.cos(a);
          return (
            t > -0.5 && t < l && Math.abs((u + 0.5) * Math.cos(a) - (w + 0.5) * Math.sin(a)) < 0.8
          );
        };
        const tick = r > 5.6 && Math.min(Math.abs(u + 0.5), Math.abs(w + 0.5)) < 0.7;
        const m = r > 6.9 ? M.brass : hand(-1.05, 4) || hand(1.05, 5.6) || tick ? M.black : M.white;
        const at = back ? c + 10.6 : c - 11.6;
        const along = c + (side === 0 ? (back ? -u - 1 : u) : back ? u : -u - 1);
        for (const k of [0, back ? -1 : 1]) {
          if (side === 0) v.set(Math.floor(along), Math.floor(at) + k, 43 + w, m);
          else v.set(Math.floor(at) + k, Math.floor(along), 43 + w, m);
        }
      }
  return v;
}

/** A crane: its arm runs along x over whatever is there, its mast stands near the other end. */
export const CRANE = { long: 100, mast: 24 } as const;
export function crane(): Volume {
  const { long, mast } = CRANE;
  const v = new Volume(long, 16, 66);
  const y = 8;
  /** A rod of lattice: four edges, a cross in every bay of its sides. */
  const lattice = (x: number, z: number, out: boolean, a: number, b: number): number => {
    const k = Math.floor(out ? x : z) % 7;
    return Math.abs(a) > 1.9 || Math.abs(b) > 1.9
      ? k < 1 || Math.abs(Math.abs(a) - Math.abs(b)) < 0.01
        ? 1
        : Math.abs((k - 3.5) / 3.5 - a / 2.5) < 0.3 || Math.abs((k - 3.5) / 3.5 - b / 2.5) < 0.3
          ? 2
          : 0
      : 0;
  };
  v.shape((px, py, pz) => {
    const [a, b] = [px - mast, py - y];
    if (pz < 4) return Math.abs(a) < 7 && Math.abs(b) < 7 ? (pz > 3 ? M.stoneLight : M.stone) : 0;
    if (Math.abs(a) < 3 && Math.abs(b) < 3 && pz < 56) {
      const k = lattice(0, pz, false, a, b);
      return k === 1 ? M.yellow : k ? M.yellowDark : 0;
    }
    if (within(pz, 50, 56) && Math.abs(b) < 3) {
      const k = lattice(px, 0, true, b, pz - 53);
      return k === 1 ? M.yellow : k ? M.yellowDark : 0;
    }
    return 0;
  });
  // the cabin, the weights behind it, the rods that hold the arm, the hook
  v.box(mast + 3, y - 4, 44, mast + 10, y + 4, 51, M.white).box(
    mast + 9,
    y - 3,
    46,
    mast + 10,
    y + 3,
    50,
    M.glass,
  );
  v.box(mast + 4, y - 4, 46, mast + 9, y - 3, 50, M.glass);
  // as heavy as the long arm is, or it would tip over
  v.box(0, y - 6, 50, 7, y + 6, 65, M.stoneDark).box(8, y - 6, 50, 16, y + 6, 65, M.stone);
  for (const side of [-1, 1]) tube(v, [mast + side * 2, y, 56], [mast, y, 64], 1.1, M.yellow);
  tube(v, [mast, y, 64], [long - 18, y, 55.5], 0.8, M.steelDark, true);
  tube(v, [mast, y, 64], [5, y, 55.5], 0.8, M.steelDark, true);
  v.box(long - 26, y - 1, 34, long - 25, y, 50, M.steelDark).box(
    long - 28,
    y - 2,
    31,
    long - 23,
    y + 1,
    34,
    M.kerbRed,
  );
  return v;
}

/** The fountain on the square: a basin, a bowl over it, and a good dog on top. */
export function fountain(): Volume {
  const n = 40;
  const v = new Volume(n, n, 31);
  const c = n / 2;
  v.shape((x, y, z) => {
    const r = Math.hypot(x - c, y - c);
    if (z < 4) {
      if (r > 19.5) return 0;
      if (r > 17) return z > 3 ? M.stoneLight : M.stone;
      if (r > 3.4) return z < 1 ? M.teal : z < 3 ? M.pool : 0;
      return M.stone;
    }
    if (z < 10) return r < 2.6 ? M.stoneLight : 0;
    if (z < 13) {
      const wide = 5 + (z - 10) * 1.8;
      return r > wide ? 0 : z > 12 && r < wide - 1.5 && r > 2.6 ? M.pool : M.stoneLight;
    }
    if (z < 15) return r < 5 ? M.stone : 0;
    // a good dog, in gold: it sits, its nose to the south
    const [a, b, h] = [Math.abs(x - c), y - c, z - 15];
    const ball = (y0: number, z0: number, rx: number, ry: number, rz: number, x0 = 0): boolean =>
      sq((a - x0) / rx) + sq((b - y0) / ry) + sq((h - z0) / rz) < 1;
    if (h > 9 && b < -3 && b > -4.2 && within(a, 1, 2.2) && within(h, 12, 13.2)) return M.black;
    if (within(b, -8.6, -7) && a < 1.6 && within(h, 10.6, 12)) return M.black;
    if (within(a, 3.2, 4.6) && within(b, -2.5, 1) && within(h, 8.6, 14)) return M.yellowDark;
    if (a < 3.4 && within(b, -3.8, 2) && within(h, 9.2, 15 - Math.max(0, a - 2.2))) return M.yellow;
    if (a < 1.8 && within(b, -8, -3) && within(h, 9.2, 12)) return M.yellow;
    if (within(b, -4.6, -3) && a < 2.6 && within(h, 8.2, 9.2)) return M.kerbRed;
    if (within(a, 0.6, 2.8) && within(b, -4.6, -2.2) && h < 7) return M.yellow;
    if (ball(-0.4, 5.4, 3.6, 3.8, 5) || ball(2.4, 2.4, 2.4, 3.6, 3, 2.6)) return M.yellow;
    return 0;
  });
  return v;
}

/** A hedge that somebody cuts on Saturdays. */
export function hedge(seed: number): Volume {
  const v = new Volume(24, 6, 6);
  const bloom = [0, M.petalWhite, M.petalRed][seed % 3]!;
  return v.shape((x, y, z) => {
    if (z > 5 && dice(x / 2, y / 2, seed) > 0.86) return 0;
    const n = dice(x, y, z + seed);
    if (bloom && n > 0.93 && z > 2) return bloom;
    return n > 0.6 ? M.leafLight : n < 0.25 ? M.leafDark : M.leaf;
  });
}

/** A stall on the market: a roof in stripes on four posts, boxes of what is ripe under it. */
export function stall(i: number): Volume {
  const v = new Volume(28, 18, 22);
  const stripe = [M.kerbRed, M.green, M.blue, M.orange][i % 4]!;
  for (const [x, y] of [
    [2, 3],
    [25, 3],
    [2, 15],
    [25, 15],
  ] as const)
    v.box(x, y, 0, x + 1, y + 1, 17, M.wood);
  v.box(2, 3, 0, 26, 12, 5, M.wood).box(3, 4, 0, 25, 12, 4, M.woodDark);
  const ripe = [
    [M.petalRed, M.orange, M.leafLight, M.petalYellow],
    [M.orange, M.purple, M.petalYellow, M.leaf],
    [M.leafLight, M.petalRed, M.woodLight, M.pink],
    [M.petalYellow, M.leafPale, M.redDark, M.orange],
  ][i % 4]!;
  for (let k = 0; k < 4; k++) {
    v.box(3 + k * 6, 3, 5, 8 + k * 6, 11, 6, M.woodLight);
    v.shape(
      (x, y, z) => (z < 7 || dice(x, y, k) > 0.45 ? ripe[k]! : 0),
      [3 + k * 6, 4, 6, 8 + k * 6, 10, 8],
    );
  }
  for (let x = 0; x < 28; x++) {
    const m = Math.floor(x / 4) % 2 ? M.white : stripe;
    for (let y = 0; y < 18; y++) v.set(x, y, 17 + Math.floor((8.5 - Math.abs(y - 8.5)) * 0.5), m);
    v.set(x, 0, 16, m);
    if (x % 4 > 1) v.set(x, 0, 15, m);
  }
  return v;
}

/** A post with a lamp that hangs out over the road (it looks along y). */
export function lampPost(): Volume {
  const v = new Volume(7, 26, 62);
  v.box(0, 19, 0, 7, 26, 3, M.stoneDark).box(1, 20, 3, 6, 25, 7, M.navy);
  v.box(2, 21, 7, 5, 24, 60, M.navy).box(1, 20, 52, 6, 25, 53, M.brass);
  v.box(3, 4, 59, 4, 24, 61, M.navy).box(3, 12, 54, 4, 20, 55, M.navy);
  for (let k = 0; k < 6; k++) v.box(3, 20 - k, 53 + k, 4, 21 - k, 55 + k, M.navy);
  return v.box(1, 1, 57, 6, 9, 60, M.navy).box(2, 2, 56, 5, 8, 57, M.lamp);
}

/** Pennants on a line over the road, from one post to another. It hangs along y. */
export const BUNTING = { long: 194, high: 66 } as const;
export function bunting(): Volume {
  const { long, high } = BUNTING;
  const v = new Volume(5, long, high);
  for (const y of [0, long - 4]) {
    v.box(0, y, 0, 5, y + 4, 3, M.stoneDark).box(1, y + 1, 3, 4, y + 3, high - 1, M.white);
    v.box(1, y, high - 2, 4, y + 4, high, M.brass);
  }
  const looks = [M.kerbRed, M.petalYellow, M.blue, M.white, M.green, M.orange];
  for (let y = 3; y < long - 3; y++) {
    const t = (y / long) * 2 - 1;
    const z = Math.round(high - 5 - (1 - t * t) * 13);
    v.set(2, y, z, M.white);
    const k = (y - 3) % 12;
    if (k > 8) continue;
    const down = 9 - Math.abs(k - 4) * 2;
    for (let i = 1; i <= down; i++) v.set(2, y, z - i, looks[Math.floor((y - 3) / 12) % 6]!);
  }
  return v;
}

/** What people drive who do not race: it stands about. Facing +x. */
export function parked(i: number): Volume {
  const van = i === 3;
  const taxi = i === 1;
  const paint = [M.kerbRed, M.yellow, M.blue, M.white, M.mint, M.orange][i % 6]!;
  const [long, wide, high] = [van ? 64 : 56, 28, van ? 31 : 23];
  const v = new Volume(long, wide, high + 3);
  const c = wide / 2;
  const wheels = [van ? 13 : 12, long - 13];
  v.shape((x, y, z) => {
    const a = Math.abs(y - c);
    const e = Math.min(x, long - x);
    for (const w of wheels) {
      const r = Math.hypot(x - w, z - 5.5);
      if (r < 5.5 && a > 10) return a > 13 && r < 2.6 ? M.steel : r > 5.5 ? 0 : M.tyre;
      if (r < 7 && a > 10) return 0;
    }
    if (z < 3) return 0;
    if (z < 14) {
      // the body, its corners round, a dark sill, bumpers
      const round = 14 - (e < 3 ? (3 - e) * 1.2 : 0) - (z > 13 ? 1 : 0);
      if (a > round) return 0;
      if (z < 5) return a > 12 || e < 2 ? M.steelDark : M.black;
      if (e < 1 && z < 7) return M.steel;
      if (x > long - 1.5 && within(a, 7, 12) && within(z, 8, 11)) return M.lamp;
      if (x < 1.5 && within(a, 8, 12) && within(z, 8, 11)) return M.tail;
      if (x > long - 1.5 && a < 6 && within(z, 7, 10)) return M.black;
      if (a > 13 && (Math.abs(x - long * 0.42) < 0.6 || Math.abs(x - long * 0.66) < 0.6))
        return M.seam;
      if (taxi && a > 13 && within(z, 9, 11))
        return (Math.floor(x / 2) + Math.floor(z)) % 2 ? M.black : M.white;
      return paint;
    }
    const lean = (z - 14) * 0.55;
    const [from, to] = van ? [1, long - 14] : [8, long - 17];
    if (z > high || x < from + (van ? 0 : lean) || x > to + 4 - lean || a > 12.5 - (z - 14) * 0.18)
      return 0;
    if (z > high - 1.5) return paint;
    const front = x > to + 2.2 - lean;
    const back = !van && x < from + lean + 1.8;
    const pillar = Math.min(...(van ? [Math.abs(x - 38)] : [Math.abs(x - long * 0.42)])) < 1;
    if (van && x < 37) return paint;
    if (front || back) return a < 10.5 ? M.glass : paint;
    if (a > 11 - (z - 14) * 0.18 && !pillar && z < high - 2) return z > 18 ? M.glassHi : M.glass;
    return a > 10 || pillar ? paint : M.leather;
  });
  if (taxi) v.box(24, 10, high, 30, 18, high + 3, M.white);
  if (van)
    for (const back of [false, true])
      write('MEAT', 1, (u, w) =>
        v.set(back ? 32 - u : 8 + u, back ? wide - 2 : 1, 17 + w, M.redDark),
      );
  return v;
}

export function hydrant(): Volume {
  return new Volume(11, 11, 17).shape((x, y, z) => {
    const r = Math.hypot(x - 5.5, y - 5.5);
    if (z < 2) return r < 4.6 ? M.redDark : 0;
    if (within(z, 7, 11) && (Math.hypot(x - 5.5, z - 9) < 1.8 || Math.hypot(y - 5.5, z - 9) < 1.8))
      return Math.max(Math.abs(x - 5.5), Math.abs(y - 5.5)) > 4 ? M.brass : M.kerbRed;
    if (z < 13) return r < 3.2 ? M.kerbRed : 0;
    return r < 4 - (z - 13) ? (z > 15 ? M.brass : M.kerbRed) : 0;
  });
}

export function bench(): Volume {
  const v = new Volume(34, 13, 14);
  for (const x of [4, 28]) v.box(x, 2, 0, x + 2, 11, 6, M.gun).box(x, 9, 6, x + 2, 11, 14, M.gun);
  for (const y of [1, 4, 7]) v.box(0, y, 6, 34, y + 2, 7, M.wood);
  return v.box(0, 10, 8, 34, 12, 10, M.wood).box(0, 10, 11, 34, 12, 13, M.wood);
}
