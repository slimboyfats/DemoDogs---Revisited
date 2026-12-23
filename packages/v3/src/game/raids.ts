import { grown, within, type Area } from '../engine/area';
import { chain, rotation, translation, type Mat4 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { PLANE_AT, PROPS } from '../models/arms';
import { thing } from '../work/shelf';
import { turn } from '../world/course';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** The plane: how high over the ground, how fast, how far behind whoever called it it comes in, how
 * many seconds after the flare, how far ahead of it it looks, and how long it is there. */
const PLANE = { high: 150, fast: 600, behind: 380, after: 0.4, reach: 95, stays: 5 } as const;
/** What it drops: how many, how many seconds apart, for how long one falls, how big a blast it is,
 * and from how far behind its caller on: they come down well ahead of that one. */
const DROPS = { n: 9, every: 0.17, falls: 0.9, r: 16, from: -130 } as const;
/** How far along the road a bomb may be sent to somebody, and how far it misses them by: the
 * driver by more. */
const AIM = { far: 140, off: 20, driver: 36 } as const;

interface Raid {
  readonly by: Vehicle;
  readonly since: number;
  /** Where along the lap the plane is, once it is there. */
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
  readonly to: readonly [number, number, number];
  readonly vx: number;
  readonly vy: number;
  t: number;
}

/**
 * Somebody called for the plane: it follows the road over them and drops a row of bombs on whoever
 * is ahead. Where one will come down is on the road before it does.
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
    const { course } = game.world;
    // the one that called it may have been blown up since: its place in the race goes on
    const caller = game.entry(game.now(p.by)).s;
    if (!p.here) {
      p.here = true;
      p.s = course.wrap(caller - PLANE.behind);
      const at = course.stand(p.s);
      [p.x, p.y, p.a] = [at.x, at.y, at.a];
      // it is heard where it goes over, not where it comes from
      const { x, y } = game.now(p.by);
      game.noise('plane', x, y);
    }
    p.s = course.wrap(p.s + PLANE.fast * dt);
    // it cuts the corners: it goes for a place well ahead of it
    const to = course.stand(p.s + PLANE.reach);
    const off = turn(p.a, Math.atan2(to.y - p.y, to.x - p.x));
    p.a += off * Math.min(1, dt * 6);
    p.bank += (Math.max(-0.75, Math.min(0.75, -off * 2.4)) - p.bank) * Math.min(1, dt * 5);
    const far = Math.hypot(to.x - p.x, to.y - p.y);
    const v = PLANE.fast * (far / PLANE.reach) ** 0.5;
    p.x += Math.cos(p.a) * v * dt;
    p.y += Math.sin(p.a) * v * dt;
    p.z = PLANE.high + Math.sin(game.time * 2.1) * 3;
    if (!p.left || game.time < p.next || course.gap(caller, p.s) < DROPS.from) return;
    p.next = game.time + DROPS.every;
    p.left--;
    this.drop(p);
  }

  private drop(p: Raid): void {
    const { game } = this;
    const { course } = game.world;
    const s = course.wrap(p.s + PLANE.fast * DROPS.falls);
    const late = DROPS.falls;
    // whoever will be nearest to where it would come down has it sent to them, twice at the most
    let best: Vehicle | null = null;
    let least: number = AIM.far;
    let along = s;
    for (const v of game.vehicles) {
      if (v === game.now(p.by) || !v.alive || !v.near || v.safe > 0) continue;
      if (p.sent.filter((o) => o === v).length > 1 || game.entry(v).time !== null) continue;
      const there = course.wrap(v.spot.s + v.speed * late);
      const gap = course.gap(s, there);
      if (Math.abs(gap) > Math.abs(least)) continue;
      [best, least, along] = [v, gap, there];
    }
    const wild = (much: number): number => (game.roll() - 0.5) * 2 * much;
    const off = best === game.me ? AIM.driver : AIM.off;
    const to = best
      ? course.stand(along + wild(off), best.spot.d + wild(off * 0.6))
      : course.stand(s, wild(44));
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
    });
    game.noise('whistle', to.x, to.y, 0.8);
  }

  private fall(i: number, dt: number): void {
    const { game } = this;
    const b = this.bombs[i]!;
    b.t += dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const k = b.t / DROPS.falls;
    b.z = b.from + (b.to[2] - b.from) * k * k;
    if (k < 1) return;
    this.bombs.splice(i, 1);
    game.blast(b.to[0], b.to[1], b.to[2] + 4, DROPS.r, game.now(b.by));
  }

  draw(r: Renderer, area: Area): void {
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
            translation(-14, -5.5, -5.5),
          ),
        );
      }
      if (!within(near, b.to[0], b.to[1])) continue;
      // the ring draws in as it comes nearer
      const wide = 1 + (1 - Math.min(1, k * 1.4)) * 0.9;
      r.draw(looks.target, this.flat(b.to, wide, time * 1.6));
    }
  }

  private readonly lies: Mat4 = new Float32Array(16);

  private flat([x, y, z]: Bomb['to'], wide: number, a: number): Mat4 {
    const m = this.lies;
    const [c, s] = [Math.cos(a) * wide, Math.sin(a) * wide];
    m.set([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0]);
    const half = 18.5;
    m.set([x - (c - s) * half, y - (s + c) * half, z + 0.4, 1], 12);
    return m;
  }
}
