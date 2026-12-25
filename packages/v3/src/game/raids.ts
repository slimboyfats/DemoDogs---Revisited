import { grown, within, type Area } from '../engine/area';
import { pow } from '../engine/exact';
import { chain, rotation, scaling, translation, type Mat4, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { PLANE_AT, PROPS } from '../models/arms';
import { thing } from '../work/shelf';
import { turn, type Stand } from '../world/course';
import type { Game } from './game';
import { ring } from './lobs';
import type { Vehicle } from './vehicle';

/** The plane: how high over the ground, how fast, how far behind whoever called it it comes in, how
 * many seconds after the flare, how far ahead of it it looks, and how long it is there. */
const PLANE = { high: 150, fast: 600, behind: 380, after: 0.4, reach: 95, stays: 5 } as const;
/** It comes in from behind the eye and as high up as that, and lets its bombs go right there: seen from
 * behind one's own vehicle neither ever looks bigger than this, from its middle to its edge as a part of
 * how far off it is. For half a second one saw nothing but its back. */
const LOOMS = { plane: 0.36, bomb: 0.06 } as const;
/** What it drops: how many, how many seconds apart, for how long one falls, how big a blast it is,
 * and from how far behind its caller on: they come down well ahead of that one. */
const DROPS = { n: 9, every: 0.17, falls: 0.9, r: 16, from: -130 } as const;
/** How far along the road a bomb may be sent to somebody, and how far it misses them by: somebody
 * who drives by more. */
const AIM = { far: 140, off: 20, driver: 36 } as const;
/** Over an arena it flies straight on: how far to the side of where its caller looks it may, in so
 * many tries; how long and how wide to both sides the strip is that it reaches, how far along that
 * a bomb may be sent to somebody, and how big a blast one is: there is a lot more room there. */
const OVER = { turns: 0.7, tries: 7, long: 1150, wide: 430, far: 300, r: 24 } as const;
/** There the ring of one goes along with whoever it is for at first, that fast at the most, and then
 * lies still for the last part of its fall: that is when to get out of it. */
const CREEPS = { fast: 460, still: 0.5 } as const;

interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** So much smaller is something right before the eye that is `reach` from its middle to its edge. */
const looms = (reach: number, most: number, at: Place, eye: Vec3 | null): Mat4 => {
  if (!eye) return scaling(1);
  const far = Math.hypot(at.x - eye[0], at.y - eye[1], at.z - eye[2]);
  return scaling(Math.min(1, (far * most) / reach));
};

/** The way it flies: up the road, or straight on. */
interface Line {
  stand(s: number, d?: number): Stand;
  wrap(s: number): number;
  gap(from: number, to: number): number;
  /** Where whoever called it is along it now. */
  caller(): number;
  /** Where somebody will be, so many seconds on: how far along it, and how far beside it; null for
   * one that is nowhere near it. */
  spot(v: Vehicle, late: number): { readonly s: number; readonly d: number } | null;
}

function road(game: Game, by: Vehicle): Line {
  const { course } = game.world;
  return {
    stand: (s, d) => course.stand(s, d),
    wrap: (s) => course.wrap(s),
    gap: (from, to) => course.gap(from, to),
    // the one that called it may have been blown up since: its place in the race goes on
    caller: () => game.entry(game.now(by)).s,
    spot: (v, late) => (v.near ? { s: course.wrap(v.spot.s + v.speed * late), d: v.spot.d } : null),
  };
}

function straight(x: number, y: number, a: number): Line {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return {
    stand: (u, d = 0) => ({ x: x + c * u - s * d, y: y + s * u + c * d, a }),
    wrap: (u) => u,
    gap: (from, to) => to - from,
    caller: () => 0,
    spot: (v, late) => {
      const [dx, dy] = [v.x + v.vx * late - x, v.y + v.vy * late - y];
      const d = dy * c - dx * s;
      return Math.abs(d) < OVER.wide ? { s: dx * c + dy * s, d } : null;
    },
  };
}

interface Raid {
  readonly by: Vehicle;
  readonly since: number;
  readonly line: Line;
  /** Where along its way the plane is, once it is there. */
  s: number;
  here: boolean;
  left: number;
  next: number;
  x: number;
  y: number;
  z: number;
  a: number;
  bank: number;
  /** Where the flare went up. */
  readonly from: readonly [number, number, number];
  readonly sent: Vehicle[];
}

interface Bomb {
  readonly by: Vehicle;
  x: number;
  y: number;
  z: number;
  readonly from: number;
  /** Where it comes down, how far that is from the place it was let go, and since when it falls. */
  readonly to: [x: number, y: number, z: number];
  vx: number;
  vy: number;
  /** Whom it is for, in an arena. */
  readonly on: Vehicle | null;
  t: number;
}

/**
 * Somebody called for the plane: it follows the road over them, or goes straight on over an arena,
 * and drops a row of bombs on whoever is ahead. Where one will come down is there to be seen before
 * it does.
 */
export class Raids {
  private readonly all: Raid[] = [];
  private readonly bombs: Bomb[] = [];
  private readonly looks: Readonly<Record<'plane' | 'propeller' | 'bomb' | 'target', Handle>>;

  constructor(
    r: Renderer,
    private readonly game: Game,
  ) {
    const look = (name: string, passes: number): Handle =>
      r.upload(thing(`arms-${name}`).mesh, passes);
    this.looks = {
      plane: look('plane', PASS.picture | PASS.sun),
      propeller: look('propeller', PASS.picture | PASS.sun),
      bomb: look('bomb', PASS.picture | PASS.sun),
      target: look('target', PASS.picture),
    };
  }

  clear(): void {
    this.all.length = this.bombs.length = 0;
  }

  call(by: Vehicle, from: readonly [number, number, number]): void {
    const { time } = this.game;
    this.all.push({
      by,
      since: time,
      line: this.way(by),
      s: 0,
      here: false,
      left: DROPS.n,
      next: 0,
      x: 0,
      y: 0,
      z: PLANE.high,
      a: 0,
      bank: 0,
      from,
      sent: [],
    });
  }

  /** Up the road; in an arena straight on, over whoever ahead carries the most. */
  private way(by: Vehicle): Line {
    const { game } = this;
    if (!game.bout) return road(game, by);
    let best = straight(by.x, by.y, by.a);
    let most = 0;
    for (let k = 0; k < OVER.tries; k++) {
      // the middle one first: with nobody there at all it is that one
      const off = ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * OVER.turns) / ((OVER.tries - 1) / 2);
      const line = straight(by.x, by.y, by.a + off);
      let much = 0;
      for (const v of game.vehicles) {
        if (!game.foes(by, v) || !v.alive) continue;
        const { s } = line.spot(v, 1.6) ?? { s: 0 };
        if (s > 60 && s < OVER.long) much += 100 + (v.load?.n ?? 0);
      }
      if (much > most) [best, most] = [line, much];
    }
    return best;
  }

  step(dt: number): void {
    const { game } = this;
    for (let i = this.all.length - 1; i >= 0; i--) {
      const p = this.all[i]!;
      const age = game.time - p.since;
      if (age < 0.95 && game.fx.seen(p.from[0], p.from[1])) {
        // up it goes, slower and slower
        const up = p.from[2] + 230 * age - 90 * age * age;
        game.fx.flare(p.from[0] + age * 6, p.from[1], up);
      }
      if (age > PLANE.after) this.fly(p, dt);
      // it has long left the picture
      if (age > PLANE.after + PLANE.stays) this.all.splice(i, 1);
    }
    for (let i = this.bombs.length - 1; i >= 0; i--) this.fall(i, dt);
  }

  private fly(p: Raid, dt: number): void {
    const { game } = this;
    const { line } = p;
    const caller = line.caller();
    if (!p.here) {
      p.here = true;
      p.s = line.wrap(caller - PLANE.behind);
      const at = line.stand(p.s);
      [p.x, p.y, p.a] = [at.x, at.y, at.a];
      // it is heard where it goes over, not where it comes from
      const { x, y } = game.now(p.by);
      game.noise('plane', x, y);
    }
    p.s = line.wrap(p.s + PLANE.fast * dt);
    // it cuts the corners: it goes for a place well ahead of it
    const to = line.stand(p.s + PLANE.reach);
    const off = turn(p.a, Math.atan2(to.y - p.y, to.x - p.x));
    p.a += off * Math.min(1, dt * 6);
    p.bank += (Math.max(-0.75, Math.min(0.75, -off * 2.4)) - p.bank) * Math.min(1, dt * 5);
    const far = Math.hypot(to.x - p.x, to.y - p.y);
    const v = PLANE.fast * pow(far / PLANE.reach, 0.5);
    p.x += Math.cos(p.a) * v * dt;
    p.y += Math.sin(p.a) * v * dt;
    p.z = PLANE.high + Math.sin(game.time * 2.1) * 3;
    if (!p.left || game.time < p.next || line.gap(caller, p.s) < DROPS.from) return;
    p.next = game.time + DROPS.every;
    p.left--;
    this.drop(p);
  }

  private drop(p: Raid): void {
    const { game } = this;
    const { line } = p;
    const late = DROPS.falls;
    const s = line.wrap(p.s + PLANE.fast * late);
    // whoever will be nearest to where it would come down has it sent to them, twice at the most
    let best: Vehicle | null = null;
    let least: number = game.bout ? OVER.far : AIM.far;
    let [along, aside] = [s, 0];
    const by = game.now(p.by);
    for (const v of game.vehicles) {
      if (!game.foes(by, v) || !v.alive || v.safe > 0) continue;
      if (p.sent.filter((o) => o === v).length > 1 || game.home(v)) continue;
      if (game.bout?.housed(v, v.x, v.y)) continue;
      const there = line.spot(v, late);
      if (!there) continue;
      const gap = line.gap(s, there.s);
      if (Math.abs(gap) > Math.abs(least)) continue;
      [best, least, along, aside] = [v, gap, there.s, there.d];
    }
    const wild = (much: number): number => (game.roll() - 0.5) * 2 * much;
    const off = best?.driven ? AIM.driver : AIM.off;
    const to = best
      ? line.stand(along + wild(off), aside + wild(off * 0.6))
      : line.stand(s, wild(44));
    if (best) p.sent.push(best);
    const from = p.z - 8;
    this.bombs.push({
      by: p.by,
      x: p.x,
      y: p.y,
      z: from,
      from,
      to: [to.x, to.y, game.world.height(to.x, to.y)],
      vx: (to.x - p.x) / late,
      vy: (to.y - p.y) / late,
      t: 0,
      on: game.bout ? best : null,
    });
    game.noise('whistle', to.x, to.y, 0.8);
  }

  private fall(i: number, dt: number): void {
    const { game } = this;
    const b = this.bombs[i]!;
    b.t += dt;
    if (b.on) this.creeps(b, b.on, dt);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const k = b.t / DROPS.falls;
    b.z = b.from + (b.to[2] - b.from) * k * k;
    if (k < 1) return;
    this.bombs.splice(i, 1);
    const r = game.bout ? OVER.r : DROPS.r;
    game.blast(b.to[0], b.to[1], b.to[2] + 4, r, game.now(b.by));
  }

  /** Where one comes down goes along with whoever it is for, for the first part of its fall. */
  private creeps(b: Bomb, on: Vehicle, dt: number): void {
    const { game } = this;
    const { to } = b;
    const left = DROPS.falls - b.t;
    if (left < DROPS.falls * CREEPS.still || !on.alive) return;
    const [dx, dy] = [on.x + on.vx * left - to[0], on.y + on.vy * left - to[1]];
    const far = Math.hypot(dx, dy);
    // it is a little beside them as it was
    if (far < AIM.off) return;
    const by = Math.min(far - AIM.off, CREEPS.fast * dt) / far;
    to[0] += dx * by;
    to[1] += dy * by;
    to[2] = game.world.height(to[0], to[1]);
    [b.vx, b.vy] = [(to[0] - b.x) / left, (to[1] - b.y) / left];
  }

  /** `eye`: where the picture is taken from, if that is from behind a vehicle. */
  draw(r: Renderer, area: Area, eye: Vec3 | null = null): void {
    const { looks } = this;
    const { time } = this.game;
    const near = grown(area, 190);
    for (const p of this.all) {
      if (!p.here || !within(near, p.x, p.y)) continue;
      const [a, b, c] = PLANE_AT;
      const m = chain(
        translation(p.x, p.y, p.z),
        rotation(2, p.a),
        rotation(0, p.bank),
        looms(b, LOOMS.plane, p, eye),
        translation(-a, -b, -c),
      );
      r.draw(looks.plane, m);
      for (const side of [-1, 1])
        r.draw(
          looks.propeller,
          chain(
            m,
            translation(PROPS.x, b + side * PROPS.y, PROPS.z),
            rotation(0, time * 31 * side),
            translation(0, -14.5, -14.5),
          ),
        );
    }
    for (const b of this.bombs) {
      const k = b.t / DROPS.falls;
      if (within(near, b.x, b.y)) {
        const down = Math.atan2((2 * (b.from - b.to[2]) * k) / DROPS.falls, Math.hypot(b.vx, b.vy));
        r.draw(
          looks.bomb,
          chain(
            translation(b.x, b.y, b.z),
            rotation(2, Math.atan2(b.vy, b.vx)),
            rotation(1, down),
            looms(14, LOOMS.bomb, b, eye),
            translation(-14, -5.5, -5.5),
          ),
        );
      }
      if (!within(near, b.to[0], b.to[1])) continue;
      ring(r, looks.target, b.to, k, time);
    }
  }
}
