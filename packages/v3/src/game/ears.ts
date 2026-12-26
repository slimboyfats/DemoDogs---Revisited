import { chain, identity, rotation, scaling, translation } from '../engine/math';
import { turn } from '../world/course';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Spot } from './spots';
import type { Vehicle } from './vehicle';
import type { Coming } from './wonder';

/** From how many seconds before it is there something is heard: what was let go at one, something great
 * that comes rolling, and somebody who drives right at one. */
const HEARS = { shot: 1.9, great: 2.6, foe: 1.3 } as const;
/** Somebody drives right at one: nearer by so much a second, themselves that fast, and past the middle of
 * one's vehicle by no more than this; and no higher up or lower down. */
const COMES = { nearer: 240, fast: 200, by: 50, high: 40 } as const;
/** The picture leans back for whatever is heard, and for somebody who is `NEAR`, comes nearer and would get
 * so near, all of it only if one does not see them: for so many seconds after the last of it, and not again
 * within so many of when it began, or it would be to and fro. */
const LEANS = { nearer: 60, by: 200, holds: 1.6, apart: 5 } as const;
/** So near. Where all the others are against one there is nearly always somebody, and what leans back for a
 * quarter of the time is no warning any more. */
const NEAR = { teams: 600, solo: 450 } as const;
/** The one bark comes so many seconds before it is there, where one falls as fast as on earth: a jump
 * pressed from then on until `late` gets one over nearly all there is. What is heard later than `least`
 * before is too late for anybody who has to hear it first. One jump is good for all that would have been
 * barked at within `rests`. */
const BARKS = { at: 0.8, least: 0.4, late: 0.13, rests: 0.75, long: 0.34 } as const;
/** With nobody to bark the button is red so long: so soon it is there, and no sooner than that. */
const JUMPS = { from: 0.9, to: 0.17 } as const;
/** So often one is told in words to jump, ever. */
const WORDS = 2;
/** So many seconds after something was to be there one knows whether one got over it. */
const PAST = 0.2;
/** It is heard so many times a second, of the 120 steps there are in one: each so many of them. */
const EVERY = 4;
/** How far into the picture something has to be to be seen in it, and how far if one did not see it so far:
 * a sign for it is not to come and go. */
const EDGE = { out: 0.03, in: 0.08 } as const;
/** How the dog at the wheel shows it: how soon its head is round, a second; and how much bigger that is by the
 * time it is there, and in a bark. It never leaves its seat, or it is a dog in the air over a car. */
const HEAD = { round: 16, big: 0.55, barks: 0.8 } as const;

/** What the dog at the wheel looks at: where that is; how near it is to being there, up to 1, and 0 for
 * somebody who is only behind one yet; and how much of a bark there is just now. It is the same one each
 * time, with what is so now in it. */
export interface Heed {
  readonly x: number;
  readonly y: number;
  readonly near: number;
  readonly barks: number;
}

/** What was heard last. */
interface Heard {
  x: number;
  y: number;
  /** In how many seconds it is there. */
  in: number;
  /** Seconds before it is there from which on it is heard. */
  from: number;
  /** Whether a jump gets one over it. */
  over: boolean;
  /** Who it is, if it is somebody who drives at one. */
  who: Vehicle | null;
  /** Whether it is not in the picture. */
  hid: boolean;
}

/**
 * A dog hears what comes before anybody sees it. The one at the wheel turns round to it, growls the louder
 * the nearer it is, and barks once when it is time to jump: that is always what one bark means. The picture
 * leans back meanwhile, so that one sees it too. There is one thing at a time, the one that is there first.
 * It is for whoever plays here, on this phone, and is only to be seen and heard: no rule may ask it.
 */
export class Ears {
  /** `?ears=none`: one is told as before. */
  on = true;
  /** How often one was told in words what to do about a missile (the page keeps that): twice, and from then
   * on one knows what a bark means. */
  warned = 0;
  private readonly it: Heard = { x: 0, y: 0, in: 0, from: 1, over: false, who: null, hid: false };
  private there = false;
  /** When there was a bark last, and whether it was for what comes now. */
  private barked = -9;
  private told = false;
  /** Until when the picture leans back, and when it began to; and for whom, if it is for somebody who is
   * not to be feared yet: the dog has a look at them. */
  private till = -9;
  private began = -9;
  private tail: Vehicle | null = null;
  /** What one had on as it barked, and when that is to be past; 0: there is nothing to get over. */
  private had = 0;
  private past = 0;
  /** How many of them one has jumped over in this round. */
  ducked = 0;
  /** How far round its head is, and which way that looks. */
  private round = 0;
  private a = 0;
  private drawn = 0;
  /** How much bigger it is for that in this picture, and where the dog is when it is as big as ever. */
  private big = 1;
  private readonly turned = identity();
  private readonly now = { x: 0, y: 0, near: 0, barks: 0 };

  constructor(private readonly game: Game) {}

  clear(): void {
    this.there = this.told = false;
    this.barked = this.till = this.began = -9;
    this.past = this.ducked = this.round = 0;
    this.tail = this.it.who = null;
  }

  /** Whether the picture is to lean back now. On a road of one's own it is far up and lies still. */
  get leans(): boolean {
    return this.game.time < this.till && !this.game.me.road;
  }

  /** Whether a line is to say what to do as well. */
  get says(): boolean {
    return !this.on || this.warned < WORDS;
  }

  /** It has barked, and a jump still gets one over what comes: the button is red. */
  get jump(): boolean {
    const { game, there, told, it } = this;
    const { me, bout, arms } = game;
    if (!bout || bout.over || !me.alive || me.aloof) return false;
    const { slow } = game.world.air;
    if (this.on) return there && told && it.in > BARKS.late * slow;
    const soon = ((arms.comes(me) ?? bout.bone?.comes(me))?.in ?? Infinity) / slow;
    return soon < JUMPS.from && soon > JUMPS.to;
  }

  /** It has barked, and what that was for has not gone by yet. */
  get barks(): boolean {
    return this.past > 0;
  }

  /** What the dog at the wheel looks at, if there is something to be heard, or somebody behind one: they are
   * not `near` at all yet. */
  get heed(): Heed | null {
    const { game, there, it, tail, now } = this;
    now.barks = Math.max(0, 1 - (game.time - this.barked) / BARKS.long);
    if (there || now.barks) {
      [now.x, now.y] = [it.x, it.y];
      now.near = there ? Math.max(0.01, 1 - it.in / it.from) : 1;
      return now;
    }
    if (!tail?.alive || !this.leans) return null;
    [now.x, now.y, now.near] = [tail.x, tail.y, 0];
    return now;
  }

  /** What comes and is not in the picture: once it is, that says it by itself. */
  get behind(): Heed | null {
    return this.there && this.it.hid ? this.heed : null;
  }

  /** So many seconds on, once a step. */
  step(dt: number, tick: number): void {
    const { game, it } = this;
    const { bout, me, race } = game;
    if (!this.on || !bout || bout.over || game.waiting || !race.running) {
      this.there = false;
      return;
    }
    it.in -= dt;
    if (tick % EVERY === 0) this.listens(bout);
    if (this.past && game.time > this.past) this.gets();
    const { slow } = game.world.air;
    const at = BARKS.at * slow + game.ahead.late;
    const late = it.in < BARKS.least * slow || it.in > at;
    if (!this.there || this.told || !it.over || late || me.aloof || me.taken) return;
    this.told = true;
    // the next one is there right behind it: the same jump is good for both
    if (game.time < this.barked + BARKS.rests * slow) return;
    this.barked = game.time;
    this.past = game.time + it.in + PAST;
    this.had = me.load?.n ?? 0;
    game.bark(me, 1, 'heed');
  }

  /** What was barked at has come and gone. */
  private gets(): void {
    const { game, had } = this;
    const { me } = game;
    this.past = 0;
    if (!me.alive || !me.aloof || me.reels > 0 || (me.load?.n ?? 0) < had - 5) return;
    this.ducked++;
    game.bark(me, 1, 'yip');
  }

  /** What there is to be heard: the first of all that comes. */
  private listens(bout: Bout): void {
    const { game, it } = this;
    const { me, arms } = game;
    const was = this.there;
    const { x, y, who } = it;
    this.there = false;
    if (!me.alive || bout.housed(me, me.x, me.y)) return;
    const spot = game.view.chase.plainly();
    // up on a road of its own nothing that keeps to the ground gets there, and no jump gets one away from
    // what goes up after it
    const up = me.road !== null;
    const shot = up ? arms.missiles.comes(me, true) : arms.comes(me);
    const great = bout.great?.comes(me);
    let leans = this.hears(spot, shot, HEARS.shot, !up && !shot?.stays);
    leans = this.hears(spot, arms.catches(me), HEARS.shot, false) || leans;
    leans = this.hears(spot, up && !great?.tall ? null : great, HEARS.great, false) || leans;
    leans = this.hears(spot, bout.bone?.comes(me), HEARS.foe, true) || leans;
    let nearest: number = NEAR[bout.rules];
    let tail: Vehicle | null = null;
    for (const o of game.vehicles) {
      if (!bout.foes(me, o) || !o.alive || o.away || o.taken) continue;
      const [dx, dy] = [me.x - o.x, me.y - o.y];
      const far = Math.hypot(dx, dy) || 1;
      const [vx, vy] = [o.vx - me.vx, o.vy - me.vy];
      const nearer = (vx * dx + vy * dy) / far;
      if (nearer < LEANS.nearer) continue;
      const by = Math.abs(vx * dy - vy * dx) / Math.hypot(vx, vy);
      const hid = !seen(spot, o.x, o.y);
      if (hid && far < nearest && by < LEANS.by) [nearest, tail] = [far, o];
      // whom one sees one need not be told of, unless one was already
      if (!hid && o !== who) continue;
      if (nearer < COMES.nearer || o.speed < COMES.fast || by > COMES.by) continue;
      if (Math.abs(o.z - me.z) > COMES.high) continue;
      const left = Math.max(0, far - o.spec.hull.long - me.spec.hull.long) / nearer;
      this.hears(spot, { x: o.x, y: o.y, in: left }, HEARS.foe, true, o);
    }
    if (tail) this.tail = tail;
    if (this.there) {
      // another one, and not the same a bit further on
      const other = !was || it.who !== who || Math.hypot(it.x - x, it.y - y) > 200;
      if (other) [this.told, it.hid] = [false, false];
      it.hid = !seen(spot, it.x, it.y, it.hid ? EDGE.in : EDGE.out);
    } else it.who = null;
    const { time } = game;
    if (!(leans || tail) || (time > this.till && time < this.began + LEANS.apart)) return;
    if (time > this.till) this.began = time;
    this.till = time + LEANS.holds;
  }

  /** Something comes, from so many seconds before it is there on: is it the first of all? And whether that
   * is somewhere one does not see it. */
  private hears(
    spot: Spot,
    c: Coming | null | undefined,
    from: number,
    over: boolean,
    who: Vehicle | null = null,
  ): boolean {
    const { it } = this;
    if (!c || c.in > from) return false;
    if (!this.there || c.in < it.in) {
      this.there = true;
      [it.x, it.y, it.in, it.from] = [c.x, c.y, c.in, from];
      [it.over, it.who] = [over, who];
    }
    return !seen(spot, c.x, c.y);
  }

  /** The dog at the wheel turns its head for one picture: `is`, the vehicle as that shows it, has its parts
   * put back after. */
  turns(is: Vehicle): void {
    const { heed } = this;
    const { time } = this.game;
    const dt = Math.max(0, Math.min(0.1, time - this.drawn));
    this.drawn = time;
    this.big = 1;
    this.round += (Number(heed !== null) - this.round) * Math.min(1, dt * HEAD.round);
    if (this.round < 0.02) return;
    if (heed) this.a = Math.atan2(heed.y - is.y, heed.x - is.x);
    const s = is.rig.part('dog');
    if (!s || s.gone) return;
    const { near = 0, barks = 0 } = heed ?? {};
    const { m, part } = s;
    const [px, py, pz] = part.pivot;
    const to = translation(px, py, pz);
    const from = translation(-px, -py, -pz);
    const by = turn(Math.atan2(m[1]!, m[0]!), this.a) * this.round;
    this.big = 1 + (HEAD.big * near + HEAD.barks * barks) * this.round;
    this.turned.set(chain(m, to, rotation(2, by), from));
    m.set(chain(this.turned, to, scaling(this.big), from));
  }

  /** Which picture one sees of each of its parts, by how far they have run: ears that stand up lie back under
   * a hat while its head is big, or they would come through that. */
  lays(running: Vehicle['running']): Vehicle['running'] {
    const { finery, me } = this.game;
    return this.big > 1 && finery.head(me) ? { ...running, dog: 1 } : running;
  }

  /** And once it is drawn it is as big as ever again: what it wears is no bigger for that. */
  wears(is: Vehicle): void {
    if (this.big !== 1) is.rig.part('dog').m.set(this.turned);
  }

  /** By how much of its own height its head is higher up for that: what it wears sits on top of it. */
  get grows(): number {
    return this.big - 1;
  }
}

/** Whether a place on the ground is in the picture, so far from its edge. */
function seen(spot: Spot, x: number, y: number, edge: number = EDGE.out): boolean {
  const [u, v] = spot(x, y, 12);
  return u > edge && u < 1 - edge && v > 0 && v < 1 - edge;
}
