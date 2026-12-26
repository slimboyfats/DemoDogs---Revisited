import { within, type Area } from '../engine/area';
import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { chain, rotation, translation } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import {
  ARENA_ARMS,
  CALM_ARMS,
  CARGO,
  PLENTY,
  ROAD_ARMS,
  TRICK_ARMS,
  type Arm,
  type Cargo,
} from '../models/pickups';
import { thing } from '../work/shelf';
import type { Spot } from '../world/pitch';
import type { Course } from '../world/course';
import type { Vehicle } from './vehicle';

/** How far apart the rows of crates are along the lap, about, and where across the road they hang. */
const ROWS = { first: 950, apart: 1350, lanes: [-45, -15, 15, 45] } as const;
/** Seconds until there is a new one where one was taken, more until there is another weapon, and
 * until there is another repair there while the driver is in need of one. */
const BACK = 5;
const RARE = 9;
const AGAIN = 1.2;
/** The same in an arena, where they hang far apart. */
const LATER = 6;
/** Where somebody looks while they come up for the first time: the first after so many seconds, and the
 * others so much apart. */
const GROWS = { after: 0.1, apart: 0.07 } as const;
/** For a driver who limps a repair is hung up so far ahead, where it cannot be seen yet, if there is
 * none within reach; one that is so far behind again was missed, and is taken down. Where the road
 * ends it hangs that far back. */
const SENT = { ahead: 540, reach: 640, missed: 220, back: 330 } as const;
/** Half as wide as a crate is; and how many times that in an arena, where they are to be seen from far
 * off and driven into by a thumb that is late. */
const HALF = 10;
const BIG = 1.7;

/** What hangs in arenas. */
const ARENAS: ReadonlySet<readonly Cargo[]> = new Set([ARENA_ARMS, TRICK_ARMS, CALM_ARMS]);

/** Whether there is water at a place. */
type Wet = (x: number, y: number) => number;

/** Where the rows of crates of a race hang along the lap: well before a ford, not in it. */
function round(course: Course, wet: Wet): readonly number[] {
  const { length } = course;
  const n = Math.round((length - ROWS.first - 500) / ROWS.apart);
  const over = (s: number): boolean =>
    [-90, 0, 90].some((by) => {
      const { x, y } = course.stand(s + by);
      return wet(x, y) > 0;
    });
  return Array.from({ length: n + 1 }, (_, i) => {
    let s = ROWS.first + (i * (length - ROWS.first - 700)) / n;
    while (over(s)) s -= 30;
    return s;
  });
}

export interface Crate {
  what: Cargo;
  /** What there will be one after another where it hangs; which of those is in it, and was first. */
  readonly among: readonly Cargo[];
  nth: number;
  readonly first: number;
  readonly s: number;
  readonly d: number;
  readonly x: number;
  readonly y: number;
  z: number;
  /** When it is there again; below the time of day it is there now. */
  back: number;
  /** Whether it hangs there only for those who drive. */
  readonly own?: boolean;
}

/** Crates that hang over the road: whoever drives through one has what is in it. */
export class Crates {
  /** The rows, one after another, and after them what was sent to a driver who limps. */
  readonly all: Crate[] = [];
  private rows = 0;
  private half: number = HALF;
  /** Whether those of an arena have a light about them: by day that washes out what is on them. */
  glows = false;
  /** Where along the road there is nothing more to come, if that is so anywhere. */
  private end: number | null = null;
  private readonly looks: Readonly<Record<Cargo, Handle>>;
  private time = 0;
  /** Where one hangs each, in an arena. */
  private spots: readonly Spot[] | undefined;

  constructor(
    r: Renderer,
    private course: Course,
    wet: Wet,
    rows?: readonly number[],
    spots?: readonly Spot[],
  ) {
    this.looks = Object.fromEntries(
      CARGO.map((c) => [c, r.upload(thing(`cargo-${c}`).mesh, PASS.picture | PASS.sun)]),
    ) as Record<Cargo, Handle>;
    this.follow(course, wet, rows, spots);
  }

  /** Hung up anew along another road: all round it, or in rows where it says, which end there; or in
   * an arena, one at each of these places. */
  follow(course: Course, wet: Wet, rows?: readonly number[], spots?: readonly Spot[]): void {
    this.course = course;
    this.all.length = 0;
    this.end = rows?.at(-1) ?? null;
    this.half = spots ? HALF * BIG : HALF;
    this.spots = spots;
    if (spots) {
      this.hang(spots);
      return;
    }
    (rows ?? round(course, wet)).forEach((s, row) => {
      ROWS.lanes.forEach((d, i) => {
        const p = course.stand(s, d);
        // one in each row is a weapon, in another lane each time, and another weapon
        const rare = i === (row * 3 + 1) % 4;
        const among = rare ? ROAD_ARMS : PLENTY;
        const nth = (rare ? row : i + row) % among.length;
        const { x, y } = p;
        this.all.push({ what: among[nth]!, among, nth, first: nth, s, d, x, y, z: 14, back: 0 });
      });
    });
    this.rows = this.all.length;
  }

  private hang(spots: readonly Spot[], among: readonly Arm[] = TRICK_ARMS): void {
    this.all.length = 0;
    for (const [i, { x, y }] of spots.entries()) {
      const nth = i % among.length;
      const at = { x, y, z: 14, s: 0, d: 0, back: 0 };
      this.all.push({ what: among[nth]!, among, nth, first: nth, ...at });
    }
    this.rows = this.all.length;
  }

  /** There are none in this round. */
  none(): void {
    this.all.length = this.rows = 0;
  }

  /** All of them back in their places; in an arena with one after another of these in them. */
  reset(arms?: readonly Arm[]): void {
    if (this.spots) this.hang(this.spots, arms);
    this.all.length = this.rows;
    this.time = 0;
    this.needed = false;
    for (const c of this.all) [c.back, c.nth, c.what] = [0, c.first, c.among[c.first]!];
  }

  there(c: Crate): boolean {
    return c.back <= this.time;
  }

  /** They come up one after another from the time `at` on: somebody looks who has not seen any of them
   * yet. */
  grows(at: number): void {
    for (const [i, c] of this.all.entries()) c.back = at + GROWS.after + GROWS.apart * i;
  }

  step(time: number, height: (x: number, y: number) => number): void {
    this.time = time;
    for (const c of this.all)
      c.z = Math.max(0, height(c.x, c.y)) + 6 + this.half + Math.sin(time * 2.4 + c.d) * 1.6;
  }

  /** Whether somebody who drives is hurt: a repair that is taken is soon there again. */
  private needed = false;

  /** See to what those need who drive, each `s` along the lap; `line` is where cars go best there. */
  mind(
    people: readonly { readonly v: Vehicle; readonly s: number }[],
    line: (s: number) => number,
  ): void {
    this.needed = people.some(({ v }) => v.hurt);
    const missed = (c: Crate): boolean =>
      people.every(({ s }) => this.course.gap(c.s, s) > SENT.missed);
    for (let i = this.all.length - 1; i >= this.rows; i--)
      if (this.end === null && missed(this.all[i]!)) this.all.splice(i, 1);
    for (const { v, s } of people) {
      if (v.hurt) this.help(s);
      if (v.lame) this.send(s, line);
    }
  }

  /** On three wheels it is a long way to the next row: a repair on the road just out of sight. */
  private send(s: number, line: (s: number) => number): void {
    const { all, course, time } = this;
    for (const c of all) {
      const gap = course.gap(s, c.s);
      if (c.what !== 'repair' || !this.there(c)) continue;
      if ((gap > 30 && gap < SENT.reach) || (this.end !== null && c.own)) return;
    }
    let at = course.wrap(s + SENT.ahead);
    if (this.end !== null && at > this.end) at = s < this.end - 150 ? this.end : s - SENT.back;
    const d = Math.max(-45, Math.min(45, line(at)));
    const { x, y } = course.stand(at, d);
    all.push({
      what: 'repair',
      among: ['repair'],
      nth: 0,
      first: 0,
      s: at,
      d,
      x,
      y,
      z: 14,
      back: time,
      own: true,
    });
  }

  /** There is a repair in each of the next rows that cannot be seen yet. */
  private help(s: number): void {
    const { all, rows, time } = this;
    const { length } = ROWS.lanes;
    for (let i = 0; i < rows; i += length) {
      const gap = this.course.gap(s, all[i]!.s);
      if (gap < 460 || gap > 460 + ROWS.apart * 2) continue;
      const row = all.slice(i, i + length);
      if (row.some((c) => c.what === 'repair' && this.there(c))) continue;
      const c = row.find((o) => o.among === PLENTY && Math.abs(o.d) < 30)!;
      c.what = 'repair';
      c.back = Math.min(c.back, time);
    }
  }

  /** Take one away for a while. What comes back in its place is something else. */
  take(c: Crate): Cargo {
    const { what } = c;
    if (c.own) {
      this.all.splice(this.all.indexOf(c), 1);
      return what;
    }
    if (what === 'repair' && this.needed) {
      c.back = this.time + AGAIN;
      return what;
    }
    const { among } = c;
    c.back = this.time + (ARENAS.has(among) ? LATER : among === ROAD_ARMS ? RARE : BACK);
    // some of them come more than once
    const at = among[c.nth] === what ? c.nth : among.indexOf(what);
    c.nth = (at + 1) % among.length;
    c.what = among[c.nth]!;
    return what;
  }

  /** The one a vehicle is driving through, if there is one. */
  met(v: Vehicle, driver: boolean): Crate | null {
    const { long, wide } = v.spec.hull;
    const { half } = this;
    const c = Math.cos(v.a);
    const s = Math.sin(v.a);
    for (const o of this.all) {
      const dx = o.x - v.x;
      const dy = o.y - v.y;
      if (Math.abs(dx) > 80 || Math.abs(dy) > 80 || !this.there(o) || v.z > o.z + half - 4)
        continue;
      if (o.own && !driver) continue;
      if (Math.abs(dx * c + dy * s) < long + half && Math.abs(dy * c - dx * s) < wide + half)
        return o;
    }
    return null;
  }

  /** How far along the way from one place to another a crate is hit, 0 to 1. */
  way(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ): { t: number; crate: Crate } | null {
    const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
    const l = dx * dx + dy * dy + dz * dz || 1;
    for (const c of this.all) {
      if (Math.abs(c.x - ax) > 60 || Math.abs(c.y - ay) > 60 || !this.there(c)) continue;
      const t = ((c.x - ax) * dx + (c.y - ay) * dy + (c.z - az) * dz) / l;
      if (t < 0 || t > 1) continue;
      const far = sq(ax + dx * t - c.x) + sq(ay + dy * t - c.y) + sq(az + dz * t - c.z);
      if (far < sq(this.half + 1)) return { t, crate: c };
    }
    return null;
  }

  draw(r: Renderer, area: Area): void {
    for (const c of this.all) {
      if (!within(area, c.x, c.y)) continue;
      // it grows into its place when it comes back
      const since = this.time - c.back;
      if (since < 0) continue;
      const k = (Math.min(1, since * 3 + (c.back ? 0.05 : 1)) * this.half) / HALF;
      const m = chain(
        translation(c.x, c.y, c.z),
        // a weapon goes round and round, the others only sway
        rotation(
          2,
          c.among === ROAD_ARMS || ARENAS.has(c.among)
            ? this.time * 1.5
            : Math.sin(this.time * 0.9 + c.d) * 0.55,
        ),
        translation(-HALF * k, -HALF * k, -HALF * k),
      );
      if (k !== 1) for (let i = 0; i < 12; i++) m[i]! *= k;
      r.draw(this.looks[c.what], m);
      if (this.glows && this.half > HALF)
        r.halos.add(c.x, c.y, c.z, 62 * k, 0, 0, M.petalYellow, 0.17);
    }
  }
}
