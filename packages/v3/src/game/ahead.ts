import { turn } from '../world/course';
import { HALF } from '../world/track';
import { DT, type Game } from './game';
import { Vehicle, type Controls } from './vehicle';

/** Within how many seconds the picture takes in what could not be known: that it was knocked, or
 * that hands counted a little sooner or later than they were thought to. */
const EASES = { turn: 0.09, place: 0.07, late: 0.5 } as const;
/** The furthest the vehicle is shown from where it is, in blocks, and the most steps one looks
 * ahead. */
const MOST = { far: 34, steps: 66 } as const;
/** Whoever points no further off the road's way than this goes along it, all the more so by `sure`;
 * and how far beside the middle of the road one may be for that. */
const ALONG = { most: 1.3, sure: 0.9, beside: HALF + 40 } as const;

/** What a pair of hands does, and for how many steps. */
export type Does = readonly [hands: Controls, steps: number];

const most = (v: number, much: number): number => Math.max(-much, Math.min(much, v));

/**
 * With others on other phones it takes a moment until what hands do here counts: everyone has to
 * hear of it first. The picture does not wait for that. It shows the driver's own vehicle as it will
 * be by then: turned, leaning and sliding as it is driven, and as far beside the place where it is
 * as that takes it off its way. For show only: who is hit, and where, goes by where it is.
 */
export class Ahead {
  /** The vehicle as it is shown, and which one that is: none if it is shown as it is. */
  private twin: Vehicle | null = null;
  private own: Vehicle | null = null;
  /** How far off its place it is shown, which way its nose points, and how much more it leans. */
  private readonly off = { x: 0, y: 0, a: 0, lean: 0 };
  /** After how many seconds hands count, as a rule. */
  private late = 0;

  constructor(private readonly game: Game) {}

  /** The driver's own vehicle as the picture has it. */
  get shown(): Vehicle {
    const { me } = this.game;
    return this.twin && this.own === me ? this.twin : me;
  }

  clear(): void {
    this.own = null;
  }

  /** What hands do here that does not count yet, one after another, `dt` seconds after this was
   * last asked. Nothing at all: it is shown where it is. */
  looks(coming: readonly Does[], dt: number): void {
    const { game, off } = this;
    const { me, world, race } = game;
    if (!coming.length || !me.alive || !me.driven || game.autopilot || game.waiting) {
      this.clear();
      return;
    }
    if (this.own !== me) {
      if (this.twin?.name !== me.name) this.twin = new Vehicle(me.name, me.spec, me.stock, 0, 0, 0);
      this.own = me;
      Object.assign(off, { x: 0, y: 0, a: me.a, lean: 0 });
    }
    const t = this.twin!;
    t.copies(me);
    const floor = game.rolling.under(me, (x, y) => world.height(x, y));
    let steps = 0;
    if (race.running)
      for (const [hands, n] of coming)
        for (let i = 0; i < n && steps < MOST.steps; i++, steps++) t.step(DT, hands, floor);
    const within = (seconds: number): number => 1 - Math.exp(-dt / seconds);
    const ahead = steps * DT;
    this.late += (ahead - this.late) * within(EASES.late);
    // how far that takes it off its way, and round
    const dx = most(t.x - me.x - me.vx * ahead, MOST.far);
    const dy = most(t.y - me.y - me.vy * ahead, MOST.far);
    const k = within(EASES.place);
    off.x += (dx - off.x) * k;
    off.y += (dy - off.y) * k;
    off.lean += (t.leans - me.leans - off.lean) * k;
    // put back on the road it is there at once
    const by = turn(off.a, t.a);
    off.a += Math.abs(by) > 1.6 ? by : by * within(EASES.turn);
    this.poses(me, t);
  }

  /** The vehicle has gone one step on: it is shown as much further, and goes on turning. */
  step(): void {
    const { me } = this.game;
    const { twin, off } = this;
    if (!twin || this.own !== me) return;
    off.a += twin.spin * DT;
    this.poses(me, twin);
  }

  private poses(me: Vehicle, t: Vehicle): void {
    const { x, y, a, lean } = this.off;
    t.poses(me, me.x + x, me.y + y, a, lean);
  }

  /** Where a place on the vehicle is as it is shown. */
  at(x: number, y: number): [number, number] {
    const { me } = this.game;
    const { shown: t } = this;
    if (t === me) return [x, y];
    const by = turn(me.a, t.a);
    const [c, s] = [Math.cos(by), Math.sin(by)];
    const [dx, dy] = [x - me.x, y - me.y];
    return [t.x + dx * c - dy * s, t.y + dx * s + dy * c];
  }

  /**
   * What hands mean that will only count when the vehicle is further on: whoever points along the
   * road here means to go along it there, where it may have bent. Without this one runs wide of
   * every bend.
   */
  means(hands: Controls): Controls {
    const { me, world } = this.game;
    const { want } = hands;
    if (want === null || this.own !== me || !me.near) return hands;
    const { s, d } = me.spot;
    if (Math.abs(d) > ALONG.beside) return hands;
    const here = world.course.stand(s).a;
    // the other way along it is along it as well
    const off = Math.abs(turn(here, want));
    const apart = Math.min(off, Math.PI - off);
    const sure = Math.min(1, (ALONG.most - apart) / (ALONG.most - ALONG.sure));
    if (sure <= 0) return hands;
    const far = (me.vx * Math.cos(here) + me.vy * Math.sin(here)) * this.late;
    return { ...hands, want: want + turn(here, world.course.stand(s + far).a) * sure };
  }
}
