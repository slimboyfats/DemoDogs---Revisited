import { turn } from '../world/course';
import { HALF } from '../world/track';
import { DT, type Game } from './game';
import { Vehicle, type Controls } from './vehicle';

/** Within how many seconds the picture takes in what could not be known: that it was knocked, or
 * that hands counted a little sooner or later than they were thought to. */
const EASES = { turn: 0.09, place: 0.07, late: 0.5 } as const;
/** How stiff the spring is that takes it to another place: it sets off softly. Drawn there by a part of
 * the way each time it hopped as somebody hit it. */
const STIFF = 26;
/** The furthest the vehicle is shown from where it is, in blocks, and the most steps one looks
 * ahead. */
const MOST = { far: 34, steps: 66 } as const;
/** Which lane of the road a thumb points at is seen so far ahead, and so many seconds further; how
 * far beside the road's middle that may be; and how nearly along the road it has to point for it to
 * mean one at all, and to surely do (the cosine of what is between). */
const LANE = { look: 50, fast: 0.3, wide: HALF + 42, least: 0.36, sure: 0.7 } as const;

/** How wide a way one clears that drives through things, and how far on from its middle. */
const PATH = { wide: 26, on: 24 } as const;
/** Whoever points out over a lawn with nothing there means a place so far beyond where they will be
 * by the time their hands count. */
const LAWN = 180;
/** What it goes for is no nearer than so many blocks from where it will be, and its nose is shown at
 * most so far off the way it will point. */
const NOSE = { near: 40, most: 0.9 } as const;

interface Spot {
  readonly x: number;
  readonly y: number;
}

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
  /** How fast that place moves. */
  private readonly goesBy = { x: 0, y: 0 };
  /** After how many seconds hands count, as a rule, and where the vehicle will be when those of now
   * do. */
  late = 0;
  private then: Spot | null = null;
  /** What they go for out in an arena, if it is a thing or somebody. */
  private goal: Spot | null = null;

  constructor(private readonly game: Game) {}

  /** The driver's own vehicle as the picture has it. */
  get shown(): Vehicle {
    const { me } = this.game;
    return this.twin && this.own === me ? this.twin : me;
  }

  clear(): void {
    this.own = this.then = this.goal = null;
    this.late = 0;
  }

  /** What hands do here that does not count yet, one after another, `dt` seconds after this was
   * last asked. Nothing at all: it is shown where it is. */
  looks(coming: readonly Does[], dt: number): void {
    const { game, off } = this;
    const { me, race } = game;
    if (!coming.length || !me.alive || !me.driven || game.autopilot || game.waiting) {
      this.clear();
      return;
    }
    if (this.own !== me) {
      if (this.twin?.name !== me.name) this.twin = new Vehicle(me.name, me.spec, me.stock, 0, 0, 0);
      this.own = me;
      Object.assign(off, { x: 0, y: 0, a: me.a, lean: 0 });
      Object.assign(this.goesBy, { x: 0, y: 0 });
    }
    const t = this.twin!;
    t.copies(me);
    const floor = game.footing(me);
    let steps = 0;
    if (race.running)
      for (const [hands, n] of coming) {
        const { smash, tricks } = game.bout ?? {};
        const c = tricks?.hands(me, smash!.aims(me, hands)) ?? hands;
        for (let i = 0; i < n && steps < MOST.steps; i++, steps++) t.step(DT, c, floor);
      }
    const within = (seconds: number): number => 1 - Math.exp(-dt / seconds);
    const ahead = steps * DT;
    this.then = { x: t.x, y: t.y };
    this.late += (ahead - this.late) * within(EASES.late);
    // how far that takes it off its way, and round
    const dx = most(t.x - me.x - me.vx * ahead, MOST.far);
    const dy = most(t.y - me.y - me.vy * ahead, MOST.far);
    const k = within(EASES.place);
    this.slides('x', dx, dt);
    this.slides('y', dy, dt);
    off.lean += (t.leans - me.leans - off.lean) * k;
    // put back on the road it is there at once; in an arena nobody is, and it comes round softly
    const by = turn(off.a, game.bout ? this.nose(t) : t.a);
    off.a += !game.bout && Math.abs(by) > 1.6 ? by : by * within(EASES.turn);
    this.poses(me, t);
  }

  /** On to where it is to be shown, as on a spring that never swings past it. */
  private slides(k: 'x' | 'y', to: number, dt: number): void {
    const { off, goesBy } = this;
    const from = off[k] - to;
    const much = (goesBy[k] + STIFF * from) * dt;
    const left = Math.exp(-STIFF * dt);
    goesBy[k] = (goesBy[k] - STIFF * much) * left;
    off[k] = to + (from + much) * left;
  }

  /** Which way its nose points in the picture. It is not shown where it will be by then, as things
   * break only when it gets there: so it is shown pointing at what it will get to, seen from where it
   * is shown. As it will point by then it pointed at things beside which it went by, and whoever steers
   * by the picture, with keys above all, went round and round them. */
  private nose(t: Vehicle): number {
    const { goal, off } = this;
    const { me } = this.game;
    const far = goal ? Math.max(NOSE.near, Math.hypot(goal.x - t.x, goal.y - t.y)) : LAWN;
    const x = t.x + Math.cos(t.a) * far - me.x - off.x;
    const y = t.y + Math.sin(t.a) * far - me.y - off.y;
    return t.a + most(turn(t.a, Math.atan2(y, x)), NOSE.most);
  }

  /** The vehicle has gone one step on: it is shown as much further, and goes on turning. */
  step(): void {
    const { me } = this.game;
    const { twin, off } = this;
    if (!twin || this.own !== me) return;
    off.a += twin.spin * DT;
    this.poses(me, twin);
  }

  /** Between two steps it is shown that much of one further on than after the last, and the one it
   * goes by is there already. */
  glides(by: number): void {
    const { me } = this.game;
    const { twin, off } = this;
    if (!twin || this.own !== me) return;
    const { a } = off;
    off.a = a + twin.spin * DT * by;
    this.poses(me, twin);
    off.a = a;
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

  /** Out in an arena there are no lanes, but things, and others: whoever points at one means to get
   * there, and that is another way from where the vehicle will be by then. Out on the open lawn it is
   * a place there: gone for as they point, one drove by it and round it for good. */
  private goes(hands: Controls, then: Spot): Controls {
    const { shown } = this;
    const [x, y] = [then.x - shown.x, then.y - shown.y];
    const far = Math.hypot(x, y) || 1;
    // what lies on the way there is gone by then
    const gone = (tx: number, ty: number): boolean => {
      const [dx, dy] = [tx - shown.x, ty - shown.y];
      const along = (dx * x + dy * y) / far;
      return along > 0 && along < far + PATH.on && Math.abs(dx * y - dy * x) / far < PATH.wide;
    };
    const { want } = hands;
    let to: Spot | null = this.game.bout!.smash.goal(shown, hands, gone);
    this.goal = to;
    // keys that are held say no more than which way round
    if (!to && want === null) return hands;
    const by = far + LAWN;
    to ??= { x: shown.x + Math.cos(want!) * by, y: shown.y + Math.sin(want!) * by };
    return { ...hands, want: Math.atan2(to.y - then.y, to.x - then.x) };
  }

  /**
   * What hands mean that will only count when the vehicle is further on. Whoever points along the
   * road means to be in a lane of it some way ahead: from where the vehicle will be by then that
   * is another way to go. Without this one runs wide of every bend, and swings from side to side.
   */
  means(hands: Controls): Controls {
    const { game, then } = this;
    const { me, world } = game;
    const { want } = hands;
    if (!then || this.own !== me) return hands;
    if (game.bout) return this.goes(hands, then);
    if (want === null) return hands;
    const { course } = world;
    const { x, y } = this.shown;
    const from = course.near(x, y);
    const to = from && course.near(then.x, then.y);
    if (!to) return hands;
    const look = LANE.look + Math.max(0, me.ahead) * LANE.fast;
    const back = Math.cos(turn(course.stand(from.s).a, want)) < 0 ? -1 : 1;
    // where in the road they point to
    const there = course.stand(from.s + look * back);
    const [c, s] = [Math.cos(want), Math.sin(want)];
    const along = (Math.cos(there.a) * c + Math.sin(there.a) * s) * back;
    const sure = Math.min(1, (along - LANE.least) / (LANE.sure - LANE.least));
    if (sure <= 0) return hands;
    const lane = most((((y - there.y) * c - (x - there.x) * s) / along) * back, LANE.wide);
    const way = (at: { x: number; y: number }, now: number): number => {
      const p = course.stand(now + look * back, lane);
      return Math.atan2(p.y - at.y, p.x - at.x);
    };
    return { ...hands, want: want + turn(way({ x, y }, from.s), way(then, to.s)) * sure };
  }
}
