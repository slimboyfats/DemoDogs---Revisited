import { grown, within, type Area } from '../engine/area';
import { M } from '../engine/materials';
import { identity, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { turn } from '../world/course';
import type { Row } from '../world/rows';
import type { Bout } from './bout';
import type { Game } from './game';
import { lookOf } from './looks';
import type { Vehicle } from './vehicle';

/**
 * What the cans in rows are worth. Each fills so much of the tank, on the ground and up there, where one uses
 * three quarters of that on the way to the next, and is there again after `back` seconds. One has it who comes
 * so near along the ground (a car is a magnet: that is a bit more than a late thumb is off by) and up or down,
 * or is so tall that it stands over it (`under` its feet: STOMPER strode over all of them that lie on the
 * ground). For the next one of a row there are `next` seconds: whoever drives gets blocks out of them as well,
 * `more` of them out of each one after another, up to `most`, so that a whole row brings about as much as
 * smashing things does in that time. One that nobody drives leaves them hanging as long as there is more than
 * `needs` in its tank, or there were gaps in all of them.
 */
const CANS = {
  gives: { low: 0.12, high: 0.1 },
  back: 8,
  near: 58,
  up: 46,
  under: 20,
  next: 1.6,
  more: 4,
  most: 20,
  needs: 0.35,
} as const;
/** From how far off, and how far to the side, one that goes up into the air is right ahead. */
const FOOT = { far: 480, side: 0.5 } as const;
/** So many together are as high as it sounds. */
const HIGHEST = 13;
/** How big they are, on the ground and up there, where they are seen from all over the arena, beside the can
 * they are made of, and how high and broad that is. */
const BIG = { low: 1.5, high: 2 } as const;
const IS = { wide: 15, high: 21 } as const;
/** So high, for each block it is off the eye, is one of them at the most: about as it is beside one's own
 * vehicle. Right before the eye they were as big as that, and hid whatever one drives for. */
export const LOOMS = 0.15;
/** Where the one is that is just drawn. */
const AT = identity();

interface Strung extends Row {
  /** When each of them is there again: below the time it is now it is there. */
  readonly back: Float64Array;
  /** How high up in the world each of them hangs. */
  readonly z: Float64Array;
  /** Where one may have any of them. */
  readonly about: Area;
}

/** The last ones somebody has had: of which row, how many without a stop, and until when that goes on. */
interface Has {
  row: Row | null;
  n: number;
  till: number;
}

/** The rows of cans in an arena (world/rows.ts), and who has them. */
export class Cans {
  readonly rows: readonly Strung[];
  private readonly has: Has[] = [];
  private readonly look: Handle;

  constructor(
    r: Renderer,
    private readonly game: Game,
    private readonly bout: Bout,
    rows: readonly Row[],
  ) {
    this.rows = rows.map((row) => ({
      ...row,
      back: new Float64Array(row.cans.length),
      z: Float64Array.from(row.cans, (c) => game.world.height(c.x, c.y) + c.up),
      about: grown(row.over, CANS.near),
    }));
    this.look = lookOf(r, 'cell-small', PASS.picture | PASS.sun);
  }

  /** Whether a row goes up into the air right before the nose of a vehicle. */
  ahead(v: Vehicle): boolean {
    for (const { cans, high } of this.rows)
      for (const { x, y } of high ? [cans[0]!, cans.at(-1)!] : []) {
        const [dx, dy] = [x - v.x, y - v.y];
        if (Math.hypot(dx, dy) > FOOT.far) continue;
        if (Math.abs(turn(v.a, Math.atan2(dy, dx))) < FOOT.side) return true;
      }
    return false;
  }

  /** Whether a vehicle comes by some of them: it has them then. */
  meets(v: Vehicle, who: number): void {
    const { rows, game } = this;
    if (!v.driven && v.boost > CANS.needs) return;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      if (!within(row.about, v.x, v.y)) continue;
      const { cans, back } = row;
      for (let k = 0; k < cans.length; k++) {
        const c = cans[k]!;
        if (Math.abs(c.x - v.x) > CANS.near || Math.abs(c.y - v.y) > CANS.near) continue;
        const up = c.up - v.up;
        if (up > v.spec.mid + CANS.up || up < Math.min(-CANS.under, v.spec.mid - CANS.up)) continue;
        if (back[k]! > game.time) continue;
        back[k] = game.time + CANS.back;
        this.takes(v, who, row, k);
      }
    }
  }

  private takes(v: Vehicle, who: number, row: Strung, k: number): void {
    const { game, bout } = this;
    const [c, z] = [row.cans[k]!, row.z[k]!];
    v.boost = Math.min(1, v.boost + (row.high ? CANS.gives.high : CANS.gives.low));
    const has = (this.has[who] ??= { row: null, n: 0, till: 0 });
    has.n = has.row === row && has.till > game.time ? has.n + 1 : 1;
    Object.assign(has, { row, till: game.time + CANS.next });
    if (v.driven && game.rewards) {
      // what is in it flies on with whoever has it, and on to their pile
      const { scrap } = bout;
      for (let n = Math.min(CANS.most, has.n * CANS.more); n > 0; n--) {
        const [a, out] = [game.roll() * Math.PI * 2, 30 + game.roll() * 90];
        const way = [v.vx * 0.8 + Math.cos(a) * out, v.vy * 0.8 + Math.sin(a) * out] as const;
        const at = [c.x, c.y, z + game.roll() * 12] as const;
        scrap.throws([...at], [...way, 60 + game.roll() * 90], M.charge, undefined, 0.15, -1, who);
      }
    }
    // (of those that nobody drives one only sees that it is gone)
    if (!v.driven) return;
    game.noise('can', c.x, c.y, v === game.me ? 1 : 0.4, Math.min(1, (has.n - 1) / HIGHEST));
    if (game.fx.seen(c.x, c.y)) game.fx.pops(c.x, c.y, z, v.vx, v.vy);
  }

  /** `eye`: where all of it is seen from. */
  draw(r: Renderer, area: Area, eye: Vec3): void {
    const { time } = this.game;
    for (const { cans, back, z, high } of this.rows) {
      const big = high ? BIG.high : BIG.low;
      for (let k = 0; k < cans.length; k++) {
        const { x, y } = cans[k]!;
        const since = time - back[k]!;
        // those on the ground are seen from near only
        if (since < 0 || (!high && !within(area, x, y)) || !r.sees(x, y, z[k]!, 40)) continue;
        const far = Math.hypot(x - eye[0], y - eye[1], z[k]! - eye[2]);
        const most = Math.min(big, (far * LOOMS) / IS.high);
        // it grows into its place when it comes back, and a wave runs along all of them
        const is = most * Math.min(1, back[k] ? 0.05 + since * 3 : 1);
        const a = time * 1.9 - k * 0.35;
        const c = Math.cos(a) * is;
        const s = Math.sin(a) * is;
        AT[0] = AT[5] = c;
        AT[1] = s;
        AT[4] = -s;
        AT[10] = is;
        AT[12] = x - (c - s) * (IS.wide / 2);
        AT[13] = y - (s + c) * (IS.wide / 2);
        AT[14] = z[k]! + Math.sin(time * 3 - k * 0.55) * (high ? 5 : 2.6);
        if (high) AT[14] -= (IS.high / 2) * is;
        r.draw(this.look, AT);
      }
    }
  }

  *print(): Generator<number> {
    for (const { back } of this.rows) yield* back;
    for (const h of this.has) if (h) yield h.n;
  }
}
