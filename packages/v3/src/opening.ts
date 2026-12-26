import { about } from './engine/area';
import type { Camera, Renderer } from './engine/renderer';
import { Effects } from './fx/effects';
import { Chase, dawn, eyeOf, type Seen } from './game/chase';
import { domeOver } from './game/domes';
import { lookOf, lookOn, type Fines, type Look } from './game/fines';
import { DT, SITS, STEP } from './game/game';
import { GARAGE, type Make } from './game/garage';
import { Hats } from './game/hats';
import { Pups } from './game/pups';
import type { Hat } from './game/prizes';
import type { Stock } from './game/rig';
import { shades } from './game/shade';
import { Swaps } from './game/swaps';
import { idle, Vehicle } from './game/vehicle';
import { gearIn, type Juts, jutsOf } from './tricks/gear';
import { TRICKS } from './tricks/table';
import type { Arena } from './world/pitch';
import { down } from './world/rising';
import type { Scene } from './world/scene';
import { worldOf } from './world/worlds';

/** No more pictures than one in so many milliseconds: the page has enough to do meanwhile. */
const EACH = 12;
/** No more steps than this with one of them: what one waited for longer than that is not made up for. */
const MOST = 8;
/** How far about what one drives the ground is there from the first picture on, in blocks. */
const NEAR = 230;
/** The domes swell up with all the rest: how long that takes, how much later the second one begins, and
 * how much too big they get. */
const SWELLS = { takes: 0.75, apart: 0.16, swing: 1.6 } as const;
/** For so many seconds at the most one waits for a moment in which nothing moves. */
const WAITS = 0.35;
const IDLE = idle();

/** What is different for whoever is new here: they look at it from where there is room for what flies on to
 * what they drive (ui/poster.ts), and that has no trick yet (game/unpacks.ts). */
interface Fresh {
  readonly lure: boolean;
  readonly plain: boolean;
}

/**
 * What the first picture of an arena takes, one bit after another, for as long as nobody sees anything yet and
 * the page has to wait for the builders anyway: up to a whole picture of it, but for what one drives, drawn
 * behind the curtain. Whatever is done for the first time takes many times as long, and so the picture one
 * sees first is there at once.
 */
export function* dawns(r: Renderer, world: Scene, make: Make): Generator<void> {
  if (!world.up) world.restore();
  yield;
  yield* r.readies();
  const { width, height } = r.canvas;
  const cam = dawn(worldOf(world.name).arena!, GARAGE[make].spec, width / height);
  const area = r.shows(cam);
  const paints = (): void => {
    world.land.want(area, cam.at[0], cam.at[1], cam);
    r.prepare(cam);
  };
  paints();
  yield;
  world.draw(0, area, 0);
  r.frame(cam);
  for (; !world.opens; yield) paints();
  world.mirrors();
}

/**
 * An arena in which nobody plays yet: what one drives stands on its lawn, whole and in full sight from the
 * first picture on, and all the rest is still being built and comes up round it (world/rising.ts). That is the
 * first thing one sees, long before there is a game (game/game.ts), as that asks for all that a round ever has
 * need of; and one may look at another
 * vehicle meanwhile. As soon as all of that is made the game takes over, and nobody sees that it does.
 */
export class Opening implements Seen {
  readonly crew = 1;
  readonly bout: { readonly arena: Arena };
  /** Nothing comes at anybody yet. */
  readonly ears = { leans: false };
  me: Vehicle;
  /** Seconds since one sees it, and since when the rest comes up. */
  time = 0;
  private up = Infinity;
  readonly fx: Effects;
  readonly pups: Pups;
  private readonly hats: Hats;
  private readonly chase = new Chase(this);
  private readonly swaps = new Swaps(
    this,
    () => this.hats,
    () => this.camera,
    (v) => {
      this.fines.sits();
      this.lands(v);
    },
  );
  private on = false;
  private each: (dt: number) => void = () => undefined;
  private calms: (() => void) | null = null;
  private till = Infinity;
  private last = 0;
  private due = 0;

  constructor(
    readonly r: Renderer,
    readonly world: Scene,
    /** What a make looks like that whoever is here drives, and the hat they have on. */
    private readonly stock: (make: Make) => Stock,
    private readonly hat: Hat | null,
    make: Make,
    private readonly fines: Fines,
    private readonly fresh: Fresh = { lure: false, plain: false },
  ) {
    const { arena, dust } = worldOf(world.name);
    this.bout = { arena: arena! };
    this.chase.fresh = fresh.lure;
    this.fx = new Effects((x, y) => world.height(x, y));
    if (dust) this.fx.dusts = dust;
    this.fx.cubes.gilt = true;
    this.hats = new Hats(r);
    this.pups = new Pups(r, () => this.time);
    if (!world.up) world.restore();
    this.me = this.stands(make);
  }

  shown(): Vehicle {
    return this.me;
  }

  get juts(): Juts {
    const { me, hats, hat, fresh } = this;
    const top = hats.tall(me, hat, this.pups.tall(me));
    return jutsOf(fresh.plain ? null : (me.name as Make), me.high, top);
  }

  /** What there is to be seen of one that stands there. */
  wears(make: Make): Look {
    return lookOf(make, this.hat, this.stock(make).of);
  }

  /** Another vehicle comes down there. */
  looks(make: Make): void {
    if (make === this.me.name) return;
    this.swaps.leaves(this.me, this.hat, !this.fresh.plain);
    this.chase.glides(() => (this.me = this.stands(make)));
    this.swaps.comes(this.me);
  }

  private stands(make: Make): Vehicle {
    const { x, y, a } = this.bout.arena.poses;
    const v = new Vehicle(make, GARAGE[make].spec, this.stock(make), x, y, a);
    v.rig.bare();
    v.z = this.world.height(x, y);
    return v;
  }

  private lands({ x, y, z }: Vehicle, thump: number = SITS): void {
    this.fx.thump(x, y, z, thump, this.world.land.top(x, y));
  }

  private get camera(): Camera {
    const { width, height } = this.r.canvas;
    return this.chase.shows(width / height);
  }

  /** How much there is of what one sees first, 0 to 1: the ground near by. What is further off is there
   * from afar, and gets finer as one looks. What is there by now is painted. */
  makes(): number {
    const { r, world } = this;
    const cam = this.camera;
    const [x, y] = cam.at;
    world.land.want(r.shows(cam), x, y, cam);
    const { built } = r;
    if (built) r.prepare(cam);
    const near = world.land.ready(about(x, y, NEAR), x, y);
    return near === 1 && built && world.opens ? 1 : near * 0.99;
  }

  /** It is there to be seen from now on, picture after picture, until it `ends`; `each` is told of every
   * one of them, so many seconds after the one before. */
  begins(each: (dt: number) => void): void {
    this.on = true;
    this.each = each;
    this.draw();
    this.world.grow();
    this.up = 0;
    requestAnimationFrame((t) => {
      this.last = t;
      requestAnimationFrame(this.goes);
    });
  }

  ends(): void {
    this.on = false;
    this.hats.frees();
  }

  /** Until all one sees that has come up so far stands there, and nothing moves: whatever is made from now on
   * waits for the game. It takes a moment until that is there, and nobody is to see that it does. */
  rests(): Promise<void> {
    this.world.pauses();
    this.till = this.time + WAITS;
    return new Promise((calms) => (this.calms = calms));
  }

  private readonly goes = (t: number): void => {
    if (!this.on || this.r.gl.isContextLost()) return;
    requestAnimationFrame(this.goes);
    if (t - this.last < EACH) return;
    const dt = (t - this.last) / 1000;
    this.last = t;
    this.due = Math.min(MOST * STEP, this.due + dt);
    for (; this.due >= STEP; this.due -= STEP) this.step();
    this.draw(dt);
    this.each(dt);
    const stands = this.time > this.up + SWELLS.takes;
    const still = this.world.calm && !this.swaps.on;
    if (stands && (this.time > this.till || still)) this.calms?.();
  };

  private step(): void {
    const { me, fx, world } = this;
    this.time += STEP;
    this.swaps.step(DT);
    const thump = me.step(DT, IDLE, (x, y) => world.height(x, y));
    if (thump > 0) this.lands(me, thump);
    this.chase.poses(STEP);
    fx.step(DT);
  }

  /** `dt`: so many seconds after the one before. */
  private draw(dt = 0): void {
    const { r, world, me } = this;
    const cam = this.camera;
    if (!r.mirror.there) world.mirrors();
    const area = r.shows(cam);
    world.land.want(area, cam.at[0], cam.at[1], cam);
    r.prepare(cam);
    Object.assign(r.hole, { x: me.x, y: me.y, z: me.z, r: 0, clear: 0 });
    r.finer = this.fines.stands(r, [lookOn(me, this.hat), ...this.swaps.looks]);
    world.draw(this.time, area, 0);
    me.settle().draw(r, me.running, this.pups.on);
    this.hats.draw(me, me, this.hat, dt, 0, this.pups.draw(me, me, this.hat !== null));
    if (!this.fresh.plain) gearIn(r).wears(r, TRICKS[me.name as Make].kind, me, this.time, true);
    shades(r, me, world.height(me.x, me.y), true);
    this.swaps.draw(r);
    this.domes(cam);
    this.fx.draw(r);
    r.rush = 0;
    r.frame(cam);
  }

  /** Over each home there is one, if there are any. */
  private domes(cam: Camera): void {
    const { r, me, world, time } = this;
    if (worldOf(world.name).rules !== 'teams') return;
    for (const [k, h] of this.bout.arena.homes.entries()) {
      const on = (time - this.up) / SWELLS.takes - k * SWELLS.apart;
      if (on <= 0) continue;
      const big = 1 - down(on, SWELLS.swing);
      r.domes.add(domeOver(k, { ...h, r: h.r * big }, me, eyeOf(cam)));
    }
  }
}
