import type { Vec3 } from '../engine/math';
import type { Camera } from '../engine/renderer';
import type { Juts } from '../tricks/gear';
import { type Arena, looksAt, type Looks } from '../world/pitch';
import { BESIDE, type Bout } from './bout';
import type { Ears } from './ears';
import type { Game } from './game';
import { FULL } from './load';
import type { Sort } from './prizes';
import type { Spec } from './specs';
import { spotsOf, type Spot } from './spots';
import type { Vehicle } from './vehicle';

/**
 * The picture from behind one's own vehicle, as an arena is seen. It stands far off and high up, so
 * that there is a lot to see: what is ahead, what is to both sides, and all of it laid out on the
 * ground rather than one thing behind another. It never rolls or nods with the vehicle, only turns
 * after the way that goes, and that softly: a picture that swings about makes one sick.
 */
const LOOKS: Looks = { tilt: 29, lens: 56, climbs: 1 };
const RADS = Math.PI / 180;
/** How far off the eye is, and how high over the vehicle's middle and how far before it the place is
 * that it looks at. */
const AWAY = 310;
const OVER = 16;
const BEFORE = 62;
/** How much further back it is when they go as fast as `fast`, and in a boost; how much more the
 * lens takes in then. */
const OPENS = { by: 0.08, fast: 340 } as const;
const BOOSTS = { off: 0.95, lens: 1.12, in: 4.6, out: 2 } as const;
/** How soon the picture has turned after the vehicle, a second, and how fast it turns at the most.
 * For one who points the way to go it takes its time: that way is one on the picture, so it had
 * better stand still while they steer clear of something. One with a wheel wants to see where the
 * nose points. */
const TURNS = { points: { by: 1.5, most: 1.9 }, wheel: { by: 2.7, most: 2.5 } } as const;
/** It takes its time to turn as fast as that, and to stop. And it stands still while a blow has the
 * vehicle, whichever way that throws and spins it, so that whoever drives can tell where they are:
 * how soon it does, and how soon it goes after the vehicle again. */
const EASES = 8;
const HELD = { in: 14, out: 2.4 } as const;
/** However high it is thrown, it is never further over the place that is looked at than this: up
 * there it would leave the picture. */
const ROOM = 118;
/** So many seconds go by from when whoever drives sees something until their thumb has said so. */
const SEES = 0.32;
/** From this speed on it is the way one goes that counts, and not where the nose points. */
const GOES = 60;
/** What a vehicle that is piled up to the top does to it: how much further off it is, how much more
 * it looks down, to see over all that, and how soon it has got there. */
const LOADED = { off: 0.34, tilt: 0.05, in: 1.3 } as const;
/** While something carries the vehicle over the pitch it goes all the way up with it and is so much
 * further off, for a look round; and how soon it has got there. */
const CARRIED = { off: 0.3, in: 2.2 } as const;
/** A round opens with the eye nearer to one's own vehicle, for a look at what one drives, and while the
 * lights count it draws back from there to where it belongs: straight back and softly at both ends, as
 * nothing is to turn there. How many times as far off it is at first, and for how many seconds. */
const OPENING = { off: 0.7, takes: 2.7 } as const;
/** For what comes from where one does not see it (`Ears`) it leans back: it goes so many blocks back, which
 * shows most of what is behind, and is so much further off, and so much of that less with a full load, as it
 * is further off for that already. A phone held upright sees so little to the sides that it goes so much
 * further off there, for each time that it stands as far off as others. Half a second to get there and more
 * than one to come back, softly at both ends; and it neither turns for it nor looks down more: that is what
 * makes one sick. */
const LEANS = { back: 75, off: 0.2, upright: 0.15, loaded: 0.4, in: 7.5, out: 3.4 } as const;
/** With its back to the wall the eye goes up and comes nearer instead of through that: how much of
 * each at the most. It stays so far off the boards; from so high up on, and wholly from so much
 * higher, it may stand over the heads of those behind them, as far out as that. So many seconds
 * ahead it looks for the wall, and that stiffly it goes after what that takes. */
const PRESSED = {
  tilt: 0.95,
  off: 0.42,
  boards: 16,
  over: 92,
  by: 16,
  out: 40,
  sooner: 0.12,
  stiff: 13,
} as const;
/** One's own vehicle while it is picked (`Arena.poses`): seen from before it and a little to its
 * side, from low down. How far off the eye is, how far it looks down and how much it takes in; and
 * how far to its side it looks, for the card that lies over the rest of the picture. */
const SHOWS = { away: 112, tilt: 0.16, lens: 0.94, aside: 23 } as const;
/** All it has on is in that picture too: the eye is so much further off as its hat goes up further than so
 * many blocks over the place it looks at (over that is the name of the game), what it wears for its trick
 * further than so many, or all of it is longer than that; and it looks at the middle of what there is, by so
 * much for what is ahead of its nose, which is near the eye, and for what is behind its tail. For a hat it
 * looks further up first, until that place is so many blocks over the `ground`, and is as near as it was. */
const TAKES = { hat: 35, gear: 53, long: 92, ahead: 0.5, behind: 0.25, ground: 32 } as const;
/** On a phone held upright there is only the strip over the panel to stand in, and nothing of anybody is
 * to be behind that or beyond the sides. From how far off one is seen there; one higher than that takes
 * is so from further off, by so much for each block it is higher than the first few; how much each needs
 * to both sides of its middle; and how far under the ground the eye looks for each block it is off, by
 * itself and with others beside it. While they dress up neither the name of the game is over it nor the row of
 * all ten under it: it is so much nearer and lower down. */
const STRIP = { away: 175, each: 3.73, first: 6, half: 38, under: [0.119, 0.151] } as const;
const DRESS = { off: 0.8, under: 0.078 } as const;

/** Whoever never saw the game has no panel there, but one button far down (ui/poster.ts): it stands in the
 * middle, seen from so many times as far off and from so much higher up. */
const FRESH = { off: 1.12, up: 0.17, under: 0.012 } as const;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** From how far off so many of them who stand there together (`BESIDE`) are all in a picture so wide,
 * for each block it is off, and how far to the right it looks then. */
function crowd(many: number, wide: number): readonly [away: number, aside: number] {
  let best: readonly [number, number] = [Infinity, 0];
  for (let aside = -60; aside <= 60; aside += 4) {
    const away = Math.max(
      ...BESIDE.slice(0, many).map(
        ([right, behind]) => (Math.abs(right - aside) + STRIP.half) / wide - behind,
      ),
    );
    if (away < best[0]) best = [away, aside];
  }
  return best;
}
/** With somebody else beside it on a screen that is wide: how many times as far off; how much higher up
 * then, there and on one that is upright; and how much more of both it is for each more of them. */
const CREW = { off: 1.3, up: [0, 0.2], more: [0.12, 0.024] } as const;
/** While they dress up it is seen from nearer by, each sort of what they put on in its own way: how
 * many times as far off, how much further up one looks, and whether on a phone held upright it is the head
 * one sees or, as there is room for one of the two, all of it; how soon the picture has got there; and from
 * which size on, long and wide, a vehicle needs more room than that. */
interface Fit {
  readonly off: number;
  readonly up: number;
  readonly head: number;
}
const FITS: Readonly<Record<Sort, Fit>> = {
  hat: { off: 0.72, up: 7, head: 1 },
  paint: { off: 0.76, up: 2, head: 0 },
  trail: { off: 1, up: 0, head: 0 },
  horn: { off: 0.86, up: 2, head: 0 },
};
const PLAIN: Fit = { off: 1, up: 0, head: 0 };
const FITS_IN = 5;
const ROOMY = 48;
/** As another one is picked the picture goes over from the one to the other in so many seconds, softly at
 * both ends: before, it was there at once, and what stood there was as big as the picture for a moment. */
const GLIDES = 0.42;
/** How the picture takes in whoever stands there: from how many times as far off as one of the usual height,
 * how high over the ground it looks and how far before its middle, and up to where it has to reach. */
interface Frame {
  readonly tall: number;
  readonly mid: number;
  readonly along: number;
  readonly top: number;
}
/** How far the picture trembles with a blow, in blocks: at the most, and how strong a blow is for half
 * of that; and how fast, along x, y and up: slower than it can be drawn, or it only flickers. */
const TREMBLES = { most: 4.4, half: 9, x: 43, y: 50, z: 58 } as const;
const STILL = { x: 0, y: 0 } as const;
/** What is nearer than this is not in the picture, and how far one sees. */
const NEAR = 10;
const FAR = 16000;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Where the eye of a camera is. */
export function eyeOf({ at, away, tilt, heading = 0 }: Camera): Vec3 {
  const flat = Math.cos(tilt) * away;
  return [
    at[0] - Math.sin(heading) * flat,
    at[1] - Math.cos(heading) * flat,
    at[2] + Math.sin(tilt) * away,
  ];
}

/** How high it is, one of the usual height being 1: from so many times as far off it is seen there. And so
 * far over its middle one looks. */
const highness = (high: number): number => Math.max(1, (high + 12) / 36);
const OVER_MID = 4;

/** About where that picture is taken from where a vehicle is picked, before there is any to be seen. */
export function dawn({ poses }: Arena, { hull, mid }: Spec, aspect: number): Camera {
  const { x, y, a, round } = poses;
  const tall = highness(hull.high);
  const heading = looksAt(a, round);
  const aside = aspect < 1 ? 0 : SHOWS.aside * aspect * tall;
  return {
    at: [x + Math.cos(heading) * aside, y - Math.sin(heading) * aside, mid + OVER_MID],
    away: aspect < 1 ? STRIP.away : SHOWS.away * tall,
    ...{ tilt: SHOWS.tilt, heading, lens: SHOWS.lens, near: NEAR, far: FAR },
  };
}

/** What it goes by of a game; there is something to be seen before there is any (opening.ts). */
export type Seen = Pick<Game, 'me' | 'crew' | 'time' | 'shown'> & {
  readonly bout: Pick<Bout, 'arena'> | null;
  readonly ears: Pick<Ears, 'leans'>;
  readonly juts: Juts;
};

export class Chase {
  private x = 0;
  private y = 0;
  private z = 0;
  /** Which way it looks, as a vehicle's nose does: 0 along x, on round to its left. */
  a = 0;
  /** The same as it was a moment ago: what a thumb says is about that picture, and if it was taken
   * for the one there is now, whoever drives would miss all they point at while it turns. */
  seen = 0;
  /** Which way it has looked since then, the oldest first, by a clock of its own. */
  private readonly past: { readonly when: number; readonly a: number }[] = [];
  private clock = 0;
  /** How fast it turns now, and how much a blow keeps it from that. */
  private turns = 0;
  private held = 0;
  /** How high the vehicle is. */
  private high = 0;
  private there = false;
  /** How far the picture has drawn back for a boost, 0 to 1. */
  rush = 0;
  private open = 0;
  /** How much of a full load it shows now, and how much of what it is to be like while something
   * carries the vehicle. */
  private load = 0;
  private far = 0;
  /** For how much longer a round opens. */
  private opening = 0;
  /** How far it leans back for something, 0 to 1, and how fast that changes. */
  private lean = 0;
  private leaning = 0;
  /** How much the wall behind has it up and nearer, 0 to 1, and how fast that changes; the shape of
   * the screen and how far out the driver wants it, as last asked for. */
  private press = 0;
  private pressing = 0;
  private aspect = 2.2;
  private zoom = 1;
  /** How calmly it turns: the driver's own setting, 1 as it comes. */
  calm = 1;
  /** Whether whoever drives points the way to go, or has a wheel. */
  points = true;
  /** What they are picking to wear, while they do. */
  fitting: Sort | null = null;
  /** Whether it is the very first screen of somebody (`FRESH`). */
  fresh = false;
  private readonly fit = { ...PLAIN, dress: 0 };
  private readonly tops = new Map<string, number>();
  /** How it was as another one was picked, and how much of the way from there it has gone, 0 to 1. */
  private from: Frame = { tall: 1, mid: 0, along: 0, top: 0 };
  private went = 1;

  constructor(private readonly game: Seen) {}

  jump(): void {
    this.there = false;
    this.rush = this.turns = this.held = this.press = this.pressing = this.opening = 0;
    this.lean = this.leaning = 0;
    this.went = 1;
  }

  /** Another one stands there once `does` is done: the picture goes over to that from how it is now. */
  glides(does: () => void): void {
    const { frame } = this;
    does();
    this.from = frame;
    this.went = 0;
  }

  private get frame(): Frame {
    const { from, went } = this;
    const { me, juts } = this.game;
    const { hull } = me.spec;
    let { mid } = me.spec;
    const { ahead, behind, up, hat } = juts;
    let tall = Math.max(
      highness(hull.high),
      (up - mid - OVER_MID) / TAKES.gear,
      (hull.long * 2 + ahead + behind) / TAKES.long,
    );
    const over = hat - OVER_MID;
    if (over > mid + TAKES.hat * tall) {
      const off = Math.min((over - mid) / TAKES.hat, hat / (TAKES.hat + TAKES.ground));
      tall = Math.max(tall, off);
      mid = Math.max(mid, over - TAKES.hat * tall);
    }
    const along = ahead * TAKES.ahead - behind * TAKES.behind;
    const to = { tall, mid, along, top: Math.max(this.top(me), hat, up) };
    if (went >= 1) return to;
    const k = went * went * (3 - 2 * went);
    return {
      tall: lerp(from.tall, to.tall, k),
      mid: lerp(from.mid, to.mid, k),
      along: lerp(from.along, to.along, k),
      top: lerp(from.top, to.top, k),
    };
  }

  /** A round begins. */
  opens(): void {
    this.opening = OPENING.takes;
  }

  private get looks(): Looks {
    return this.game.bout?.arena.looks ?? LOOKS;
  }

  step(dt: number): void {
    const me = this.game.shown();
    const { mid } = me.spec;
    const { taken } = me;
    const z = mid + (me.z - mid) * (taken ? 1 : this.looks.climbs);
    this.far += (Number(taken !== null) - this.far) * Math.min(1, dt * CARRIED.in);
    if (!this.there) {
      [this.x, this.y, this.z, this.a] = [me.x, me.y, z, me.a];
      this.past.length = 0;
      this.there = true;
    }
    // the place it looks from goes along with the vehicle at once, up and down it comes after
    [this.x, this.y] = [me.x, me.y];
    this.z += (z - this.z) * Math.min(1, dt * 5);
    this.high = me.z;
    const reels = me.reels > 0;
    this.held += (Number(reels) - this.held) * Math.min(1, dt * (reels ? HELD.in : HELD.out));
    let by = 0;
    if (me.alive) {
      // backwards one still looks to the front
      const on = Math.max(0, Math.min(1, (me.ahead - GOES * 0.4) / GOES));
      const goes = Math.atan2(me.vy, me.vx);
      const to = me.a + wrap(goes - me.a) * on * 0.55;
      const off = wrap(to - this.a);
      const turns = this.points ? TURNS.points : TURNS.wheel;
      by = Math.max(-turns.most, Math.min(turns.most, off * turns.by)) / this.calm;
    }
    this.turns += (by * (1 - this.held) - this.turns) * Math.min(1, dt * EASES);
    this.a = wrap(this.a + this.turns * dt);
    this.recalls(dt);
    const { load } = this.game.me;
    const now = Math.min(1, (load?.n ?? 0) / FULL);
    this.load += (now - this.load) * Math.min(1, dt * LOADED.in);
    const boosts = me.boosting && me.ahead > 150;
    this.rush += (Number(boosts) - this.rush) * Math.min(1, dt * (boosts ? BOOSTS.in : BOOSTS.out));
    this.open += (Math.min(1, me.speed / OPENS.fast) - this.open) * Math.min(1, dt * 1.6);
    this.opening = Math.max(0, this.opening - dt);
    const { leans } = this.game.ears;
    const stiff = leans ? LEANS.in : LEANS.out;
    this.leaning += (stiff * stiff * (Number(leans) - this.lean) - 2 * stiff * this.leaning) * dt;
    this.lean = Math.max(0, this.lean + this.leaning * dt);
    this.presses(dt, me.vx, me.vy);
  }

  /** Which way it looked `SEES` ago. */
  private recalls(dt: number): void {
    const { past } = this;
    this.clock += dt;
    past.push({ when: this.clock, a: this.a });
    const then = this.clock - SEES;
    while (past.length > 1 && past[1]!.when <= then) past.shift();
    const [last, next] = past;
    const k = next ? Math.max(0, (then - last!.when) / (next.when - last!.when)) : 0;
    this.seen = wrap(last!.a + (next ? wrap(next.a - last!.a) * k : 0));
  }

  /** `off`: how far a blow has thrown it out of its place; `shake`: how much it trembles. */
  camera(aspect: number, zoom: number, off: { x: number; y: number }, shake: number): Camera {
    [this.aspect, this.zoom] = [aspect, zoom];
    return this.pressed(this.sees(aspect, zoom, off, shake));
  }

  /** What is in the picture as it is when it does not lean back for anything. */
  plainly(): Spot {
    return spotsOf(this.pressed(this.sees(this.aspect, this.zoom, STILL, 0, 0)), this.aspect);
  }

  private sees(
    aspect: number,
    zoom: number,
    off: { readonly x: number; readonly y: number },
    shake: number,
    lean = this.lean,
  ): Camera {
    const { time: t } = this.game;
    const { tilt, lens } = this.looks;
    const much = (TREMBLES.most * shake) / (shake + TREMBLES.half);
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    // the first few of them do the most to it
    const full = this.load * (1.6 - 0.6 * this.load);
    const near = this.opening / OPENING.takes;
    // a phone held upright sees little to the sides: it stands further off
    const wide = Math.max(1, 1.15 / aspect);
    const leans = (LEANS.off + LEANS.upright * (wide - 1)) * lean;
    const k =
      zoom *
      lerp(1, OPENING.off, near * near * (3 - 2 * near)) *
      (1 + OPENS.by * this.open) *
      (1 + (BOOSTS.off - 1) * this.rush) *
      (1 + LOADED.off * full + leans * (1 - LEANS.loaded * full)) *
      (1 + CARRIED.off * this.far);
    const before = BEFORE * k - LEANS.back * lean;
    return {
      at: [
        this.x + c * before + off.x * 0.5 + Math.sin(t * TREMBLES.x) * much,
        this.y + s * before + off.y * 0.5 + Math.sin(t * TREMBLES.y + 1) * much,
        Math.max(this.z, this.high - ROOM * k) + OVER * k + Math.sin(t * TREMBLES.z + 2) * much,
      ],
      away: AWAY * k * wide,
      tilt: tilt * RADS + (zoom - 1) * 0.12 + LOADED.tilt * full,
      heading: Math.PI / 2 - this.a,
      lens: lens * RADS * (1 + (BOOSTS.lens - 1) * this.rush),
      near: NEAR,
      far: FAR,
    };
  }

  /** The picture on which a vehicle is picked goes nearer to it, or back. */
  poses(dt: number): void {
    const { fit, fitting } = this;
    const { off, up, head } = fitting ? FITS[fitting] : PLAIN;
    const { long, wide } = this.game.me.spec.hull;
    const far = Math.min(1, off * Math.max(1, (long + wide) / ROOMY));
    const k = Math.min(1, dt * FITS_IN);
    fit.off += (far - fit.off) * k;
    fit.up += (up - fit.up) * k;
    fit.head += (head - fit.head) * k;
    fit.dress += (Number(fitting !== null) - fit.dress) * k;
    this.went = Math.min(1, this.went + dt / GLIDES);
  }

  /** The picture on which a vehicle is picked: one's own, seen from so far round it. */
  shows(aspect: number): Camera {
    const { me, crew, bout } = this.game;
    const round = bout?.arena.poses.round ?? 0;
    const upright = aspect < 1;
    const { tall, mid, along, top } = this.frame;
    const alone = crew === 1;
    const fresh = upright && this.fresh;
    const more = Math.max(0, crew - 2);
    // what they try on is seen from near by, whatever else is in the picture
    const { fit } = this;
    const near = upright ? fit.head : Math.min(1, (1 - fit.off) * 4);
    const off = fit.off * (upright || alone ? 1 : CREW.off + CREW.more[0] * more);
    let away = SHOWS.away * tall * off;
    let aside = SHOWS.aside * aspect * tall * off;
    let z = mid + OVER_MID + fit.up * tall;
    if (upright) {
      const nearer = lerp(1, DRESS.off, fit.dress);
      const high = Math.max(STRIP.away, (top - STRIP.first) * STRIP.each) * nearer;
      const [wide, middle] = crowd(crew, Math.tan(SHOWS.lens / 2) * aspect);
      const whole = Math.max(high, wide) * (fresh ? FRESH.off : 1);
      away = lerp(whole, away * 1.2, near);
      aside = lerp(middle, 0, near);
      const under = fresh ? FRESH.under : lerp(STRIP.under[alone ? 0 : 1], DRESS.under, fit.dress);
      z = lerp(-whole * under, z - OVER_MID - 26 * off, near);
    }
    const up = fresh ? FRESH.up : alone ? 0 : CREW.up[upright ? 1 : 0];
    const heading = looksAt(me.a, round);
    const on = alone ? along * (1 - near) : 0;
    return {
      at: [
        me.x + Math.cos(heading) * aside + Math.cos(me.a) * on,
        me.y - Math.sin(heading) * aside + Math.sin(me.a) * on,
        z,
      ],
      away,
      tilt: SHOWS.tilt + up + CREW.more[1] * more,
      heading,
      lens: SHOWS.lens,
      near: NEAR,
      far: FAR,
    };
  }

  /** How high a make of vehicle is from the ground up, as it stands the first time one asks. */
  private top(v: Vehicle): number {
    let top = this.tops.get(v.name);
    if (top === undefined) {
      v.settle();
      const highest = v.rig.parts.map(({ gone, m, model: { vol } }) => {
        const up = (i: 2 | 6 | 10, n: number): number => Math.max(0, m[i]! * n);
        return gone ? 0 : m[14]! - v.z + up(2, vol.sx) + up(6, vol.sy) + up(10, vol.sz);
      });
      this.tops.set(v.name, (top = Math.max(...highest)));
    }
    return top;
  }

  /** The same camera as much up and nearer as it is by now for the wall behind it. */
  private pressed(cam: Camera, k = this.press): Camera {
    if (k <= 0) return cam;
    return {
      ...cam,
      tilt: cam.tilt + PRESSED.tilt * k,
      away: cam.away * (1 - PRESSED.off * k),
    };
  }

  /** How much of that it takes for the eye to be inside of what shuts the arena in, and no more. */
  private needs(cam: Camera): number {
    const inside = this.game.bout?.arena.inside;
    if (!inside) return 0;
    const fits = (k: number): boolean => {
      const [x, y, z] = eyeOf(this.pressed(cam, k));
      const over = Math.max(0, Math.min(1, (z - PRESSED.over) / PRESSED.by));
      return inside(x, y) > PRESSED.boards - (PRESSED.boards + PRESSED.out) * over;
    };
    if (fits(0)) return 0;
    let [low, high] = [0, 1];
    for (let i = 0; i < 10; i++) {
      const k = (low + high) / 2;
      if (fits(k)) high = k;
      else low = k;
    }
    return high;
  }

  /** It goes up there and down again softly, and in time: it looks where the eye will be in a
   * moment. */
  private presses(dt: number, vx: number, vy: number): void {
    const cam = this.sees(this.aspect, this.zoom, STILL, 0);
    const soon = PRESSED.sooner;
    const at: Vec3 = [cam.at[0] + vx * soon, cam.at[1] + vy * soon, cam.at[2]];
    const to = Math.max(this.needs(cam), this.needs({ ...cam, at }));
    const { stiff } = PRESSED;
    this.pressing += (stiff * stiff * (to - this.press) - 2 * stiff * this.pressing) * dt;
    this.press = Math.max(0, this.press + this.pressing * dt);
  }
}
