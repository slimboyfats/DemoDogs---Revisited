import type { Area, Camera } from '../engine/renderer';
import { worldOf } from '../world/worlds';
import { Chase } from './chase';
import type { Game } from './game';

/** How far down the eye looks. */
export const TILT = (48 * Math.PI) / 180;
const LENS = (26 * Math.PI) / 180;
/** How far off the eye is while racing, and while a vehicle is being picked. */
const FAR = 760;
const NEAR = 285;
/** How much of that it is off when the driver stands and when they go this fast, so that the picture
 * opens up as they get going. */
const OPENS = { stands: 0.94, flies: 1.04, fast: 300 } as const;
/** What a boost does to it: how much further back it falls, how much more the lens takes in on top
 * of that (nearer to it all, so the vehicle stays as big and what is about streams by), how soon it
 * is there and how soon back, and how hard the start of it pushes the picture. */
const BOOSTS = { off: 1.07, lens: 1.2, in: 4.6, out: 2, push: 7 } as const;
/** How much of the most there is of that the edges of the picture stream by in a boost. */
const STREAMS = 0.28;
/** How much further it is off when there are others beside it that friends drive. */
const FRIENDS = 1.35;
/** How far ahead of the driver the picture is, in seconds of the way they go. */
const AHEAD = 0.42;
/** Where there is a big one about the picture is of both of them: how much of the way from the driver
 * to it, how far to the side and up at the most, and how much further off the eye is then. */
const BOTH = { by: 0.36, x: 100, y: 84, off: 1.07, within: 700, ahead: AHEAD } as const;
/** The same while one comes apart: that is looked at. */
const LAST = { by: 0.68, x: 230, y: 130, off: 1.07, within: 700, ahead: 0.15 } as const;
/** How much of the way to its edges the driver may be from the middle of the picture. */
const EDGE = 0.7;
const most = (v: number, much: number): number => Math.max(-much, Math.min(much, v));

/** Where on the picture a place of the world is: how far across it and how far down, 0 to 1. */
export type Spot = (x: number, y: number, z: number) => [u: number, v: number];

/** The place the picture is about, and how far off it is looked at from. It never turns. */
export class View {
  private at: { x: number; y: number } | null = null;
  /** How far off the eye is, on its way to where it is to be. */
  private away = FAR;
  /** How much of a boost there is in the picture, 0 to 1. */
  private rush = 0;
  private boosted = false;
  /** Drawn near for a look at one's own vehicle before the race. */
  near = false;
  /** How far a blow has thrown the picture out of its place, and how fast that goes. */
  private readonly off = { x: 0, y: 0, vx: 0, vy: 0 };
  /** The shape of the screen, and how far out the driver wants it, as last asked for. */
  private aspect = 2.2;
  private zoom = 1;

  /** The same from behind the driver's vehicle, for an arena. */
  readonly chase: Chase;

  constructor(private readonly game: Game) {
    this.chase = new Chase(game);
  }

  private get arena(): boolean {
    return worldOf(this.game.world.name).arena !== undefined;
  }

  /** Whether the picture is from behind the driver's vehicle now, and turns with it. */
  get behind(): boolean {
    return !this.near && this.arena;
  }

  /** How far off it is while a vehicle is being picked. */
  private get close(): number {
    return this.game.crew > 1 ? NEAR * FRIENDS : NEAR;
  }

  /** Be there at once, not on the way. */
  jump(): void {
    this.at = null;
    this.chase.jump();
    this.away = this.near ? this.close : FAR * OPENS.stands;
    this.rush = 0;
    Object.assign(this.off, { x: 0, y: 0, vx: 0, vy: 0 });
  }

  /** The picture is knocked over a little, as many blocks as this at the most, and swings back. */
  knock(x: number, y: number): void {
    const { off } = this;
    // by how stiffly it is held, that is how far it gets
    off.vx += x * 34;
    off.vy += y * 34;
    const v = Math.hypot(off.vx, off.vy);
    if (v <= 380) return;
    off.vx *= 380 / v;
    off.vy *= 380 / v;
  }

  /**
   * Ahead of the driver, by how fast it goes. The picture is wide and low, so up and down it the
   * driver needs more of it for the road ahead.
   */
  step(dt: number): void {
    const { fx, mission } = this.game;
    const me = this.game.shown();
    if (this.behind) {
      this.chase.step(dt);
      fx.eye = me;
      this.swings(dt);
      return;
    }
    this.chase.poses(dt);
    const falls = mission?.falls;
    const big = falls ?? mission?.stands;
    const { by, x, y, off: out, within, ahead } = falls ? LAST : BOTH;
    const both = big && Math.hypot(big.x - me.x, big.y - me.y) < within;
    const lead = this.near ? 0 : both ? ahead : AHEAD;
    const to = { x: me.x + me.vx * lead, y: me.y + me.vy * lead };
    const back = both ? out : 1;
    if (both) {
      to.x += most((big.x - me.x) * by, x);
      // what is high stands further up on the picture
      to.y += most((big.y + big.spec.hull.high * 0.6 - me.y) * by, y);
      // a phone held upright shows little to the sides
      const [wide, deep] = this.reach();
      to.x = me.x + most(to.x - me.x, wide * EDGE);
      to.y = me.y + most(to.y - me.y, deep * EDGE);
    }
    this.at ??= to;
    const k = Math.min(1, dt * 3.4);
    this.at.x += (to.x - this.at.x) * k;
    this.at.y += (to.y - this.at.y) * k;
    const { stands, flies, fast } = OPENS;
    const open = stands + (flies - stands) * Math.min(1, me.speed / fast);
    const far = this.near ? this.close : FAR * Math.max(back, open);
    this.away += (far - this.away) * Math.min(1, dt * (this.near ? 2.6 : 1.5));
    // it falls back from one that shoots off, all at once, and comes in again by and by
    const boosts = !this.near && me.boosting && me.ahead > 150;
    if (boosts && !this.boosted) {
      const by = BOOSTS.push / (me.speed || 1);
      this.knock(-me.vx * by, -me.vy * by);
    }
    this.boosted = boosts;
    this.rush += (Number(boosts) - this.rush) * Math.min(1, dt * (boosts ? BOOSTS.in : BOOSTS.out));
    fx.eye = this.at;
    this.swings(dt);
  }

  /** What a blow threw out of its place swings back. */
  private swings(dt: number): void {
    const { off } = this;
    off.vx += (-260 * off.x - 19 * off.vx) * dt;
    off.vy += (-260 * off.y - 19 * off.vy) * dt;
    off.x += off.vx * dt;
    off.y += off.vy * dt;
  }

  /** How hard what the driver flies past streams by at the edges of the picture, 0 to 1. */
  get streams(): number {
    return this.behind && !this.game.podium ? this.chase.rush * STREAMS : 0;
  }

  /** How many times as wide as it is high the picture is. */
  get shape(): number {
    return this.aspect;
  }

  camera(aspect = this.aspect, zoom = this.zoom): Camera {
    this.aspect = aspect;
    this.zoom = zoom;
    const { me, fx, podium, stacks, time: t } = this.game;
    if (podium) return podium.camera(fx.shake);
    if (stacks) return stacks.camera(fx.shake, aspect);
    const f = this.at ?? me;
    const { off } = this;
    const s = fx.shake;
    if (this.behind) return this.chase.camera(aspect, zoom, off, s);
    if (this.near && this.arena) return this.chase.shows(aspect);
    // beside the card that says what it is, or over it on a phone held upright
    const upright = aspect < 1;
    const k = this.near ? this.close / NEAR : 0;
    const [asideX, asideY] = upright ? [0, -84 * k] : [aspect * 30 * k, 0];
    return {
      at: [
        f.x + asideX + off.x + Math.sin(t * 71) * s * 0.55,
        f.y + asideY + off.y + Math.sin(t * 83 + 1) * s * 0.55,
        Math.sin(t * 97 + 2) * s * 0.3 + (this.near ? me.spec.mid : 0),
      ],
      away: this.far(aspect, zoom),
      tilt: TILT,
      lens: this.lens,
    };
  }

  /** How much the lens takes in: more of it in a boost. */
  private get lens(): number {
    return LENS * (1 + (BOOSTS.lens - 1) * this.rush);
  }

  /** How far off the eye is for a screen of that shape: a phone held upright stands further back, to
   * see as much of the road to both sides. */
  private far(aspect: number, zoom: number): number {
    const wide = Math.tan(LENS / 2) / Math.tan(this.lens / 2);
    const back = (1 + (BOOSTS.off - 1) * this.rush) * wide * (this.near ? 1 : zoom);
    return this.away * back * Math.max(1, (this.near ? 0.95 : 1.1) / aspect);
  }

  /** How far the picture reaches over the ground from its middle, to the sides and up and down. */
  private reach(): readonly [wide: number, deep: number] {
    const high = this.far(this.aspect, this.zoom) * Math.tan(this.lens / 2);
    return [high * this.aspect, high / Math.sin(TILT)];
  }

  /** Where on the picture a place is: how far across it and how far down, 0 to 1. */
  spot(x: number, y: number, z: number): [number, number] {
    return this.spots()(x, y, z);
  }

  /** The same for many of them, as long as it is the same picture. */
  spots(): Spot {
    const { at, away, lens, tilt, heading = 0 } = this.camera();
    const [ax, ay, az] = at;
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
    const [u, v] = [Math.cos(heading), Math.sin(heading)];
    const wide = Math.tan(lens / 2);
    const { aspect } = this;
    return (x, y, z) => {
      const [ex, ey, dz] = [x - ax, y - ay, z - az];
      const [dx, dy] = [ex * u - ey * v, ex * v + ey * u];
      const deep = away + dy * c - dz * s;
      // what is behind the eye is off to that side
      const k = 0.5 / (Math.max(deep, 20) * wide);
      const side = deep < 20 ? Math.sign(dx || 1) * 3 : 0;
      return [0.5 + side + (dx * k) / aspect, 0.5 - (dy * s + dz * c) * k];
    };
  }

  /** The stretch of ground the picture will need soon. */
  soon(a: Area): Area {
    const { me } = this.game;
    const [vx, vy] = me.alive ? [me.vx, me.vy] : [0, 0];
    const lead = 1.5;
    return {
      x0: a.x0 - 70 + Math.min(0, vx * lead),
      x1: a.x1 + 70 + Math.max(0, vx * lead),
      y0: a.y0 - 70 + Math.min(0, vy * lead),
      y1: a.y1 + 70 + Math.max(0, vy * lead),
    };
  }
}
