import type { Camera, Renderer } from './engine/renderer';
import { Effects } from './fx/effects';
import { Chase, type Seen } from './game/chase';
import { DROP, DT, STEP } from './game/game';
import { GARAGE, type Make } from './game/garage';
import type { Stock } from './game/rig';
import { shades } from './game/shade';
import { idle, Vehicle } from './game/vehicle';
import type { Arena } from './world/pitch';
import type { Scene } from './world/scene';
import { worldOf } from './world/worlds';

/** No more pictures than one in so many milliseconds: the page has enough to do meanwhile. */
const EACH = 12;
/** No more steps than this with one of them: what one waited for longer than that is not made up for. */
const MOST = 8;
const IDLE = idle();

/**
 * An arena in which nobody plays yet: what one drives stands on its lawn, and all the rest is still being
 * built and comes up round it (world/rising.ts). That is the first thing one sees, long before there is a
 * game (game/game.ts), as that asks for all that a round ever has need of; and one may look at another
 * vehicle meanwhile. As soon as all of that is made the game takes over, and nobody sees that it does.
 */
export class Opening implements Seen {
  readonly crew = 1;
  readonly bout: { readonly arena: Arena; readonly lure: boolean };
  me: Vehicle;
  /** Seconds since one sees it. */
  time = 0;
  private readonly fx: Effects;
  private readonly chase = new Chase(this);
  private on = false;
  private each: (dt: number) => void = () => undefined;
  private last = 0;
  private due = 0;

  constructor(
    private readonly r: Renderer,
    readonly world: Scene,
    /** What a make looks like that whoever is here drives. */
    private readonly stock: (make: Make) => Stock,
    make: Make,
    /** Whether whoever is here never saw it (ui/poster.ts). */
    lure: boolean,
  ) {
    const { arena, dust } = worldOf(world.name);
    this.bout = { arena: arena!, lure };
    this.fx = new Effects((x, y) => world.height(x, y));
    if (dust) this.fx.dusts = dust;
    this.fx.cubes.gilt = true;
    world.restore();
    this.me = this.stands(make);
  }

  shown(): Vehicle {
    return this.me;
  }

  /** Another vehicle stands there. */
  looks(make: Make): void {
    if (make !== this.me.name) this.me = this.stands(make);
  }

  private stands(make: Make): Vehicle {
    const { x, y, a } = this.bout.arena.poses;
    const v = new Vehicle(make, GARAGE[make].spec, this.stock(make), x, y, a);
    v.rig.bare();
    v.z = this.world.height(x, y) + DROP;
    return v;
  }

  private get camera(): Camera {
    const { width, height } = this.r.canvas;
    return this.chase.shows(width / height);
  }

  /** How much there is of what one sees first, 0 to 1: the ground as far as the eye goes. */
  get ready(): number {
    const { r, world } = this;
    const cam = this.camera;
    const [x, y] = cam.at;
    const area = r.shows(cam);
    world.land.want(area, x, y, cam);
    const near = world.land.ready(area, x, y);
    return near === 1 && r.built && world.opens ? 1 : near * 0.99;
  }

  /** It is there to be seen from now on, picture after picture, until it `ends`; `each` is told of every
   * one of them, so many seconds after the one before. */
  begins(each: (dt: number) => void): void {
    this.on = true;
    this.each = each;
    this.draw();
    requestAnimationFrame((t) => {
      this.last = t;
      requestAnimationFrame(this.goes);
    });
  }

  ends(): void {
    this.on = false;
  }

  private readonly goes = (t: number): void => {
    if (!this.on) return;
    requestAnimationFrame(this.goes);
    if (t - this.last < EACH) return;
    const dt = (t - this.last) / 1000;
    this.last = t;
    this.due = Math.min(MOST * STEP, this.due + dt);
    for (; this.due >= STEP; this.due -= STEP) this.step();
    this.draw();
    this.each(dt);
  };

  private step(): void {
    const { me, fx, world } = this;
    this.time += STEP;
    const thump = me.step(DT, IDLE, (x, y) => world.height(x, y));
    // it comes down, and with that all the rest comes up
    if (thump > 0) {
      fx.thump(me.x, me.y, me.z, thump, world.land.top(me.x, me.y));
      world.grow();
    }
    this.chase.poses(STEP);
    fx.step(DT);
  }

  private draw(): void {
    const { r, world, me } = this;
    const cam = this.camera;
    if (!r.mirror.there) world.mirrors();
    const area = r.shows(cam);
    world.land.want(area, cam.at[0], cam.at[1], cam);
    r.prepare(cam);
    Object.assign(r.hole, { x: me.x, y: me.y, z: me.z, r: 0, clear: 0 });
    world.draw(this.time, area, 0);
    me.settle().draw(r, me.running);
    shades(r, me, world.height(me.x, me.y), true);
    this.fx.draw(r);
    r.rush = 0;
    r.frame(cam);
  }
}
