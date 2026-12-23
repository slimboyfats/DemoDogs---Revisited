import type { Vec3 } from '../engine/math';
import type { Camera } from '../engine/renderer';
import type { Looks } from '../world/pitch';
import type { Game } from './game';
import { FULL } from './load';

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
/** So many seconds go by from when whoever drives sees something until their thumb has said so. */
const SEES = 0.2;
/** From this speed on it is the way one goes that counts, and not where the nose points. */
const GOES = 60;
/** What a vehicle that is piled up to the top does to it: how much further off it is, how much more
 * it looks down, to see over all that, and how soon it has got there. */
const LOADED = { off: 0.34, tilt: 0.05, in: 1.3 } as const;
/** With its back to the wall the eye goes up and comes nearer instead of through that: how much of
 * each at the most. It stays so far off the boards; from so high up on, and wholly from so much
 * higher, it may stand over the heads of those behind them, as far out as that. */
const PRESSED = {
  tilt: 0.95,
  off: 0.42,
  boards: 16,
  over: 92,
  by: 16,
  out: 40,
} as const;
/** One's own vehicle while it is picked: seen from before it and a little to its side, from low
 * down, the stands behind it. How far round it the eye is, how far off, how far it looks down and
 * how much it takes in; and how far to its side it looks, for the card that lies over the rest of
 * the picture. */
const SHOWS = { round: 0.56, away: 112, tilt: 0.25, lens: 0.94, aside: 16 } as const;
/** Between it and the eye there may be somebody, or a flag, the cloth of which hangs so far beside its
 * pole: as wide as that to both sides, and there is a vehicle to be seen so wide. Then the eye goes
 * another way round it: the first of these from where there is nothing in between. */
const HIDES = { wide: 16, shown: 26, cloth: 24, round: [SHOWS.round, -0.3, 0.12, -0.12] } as const;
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

export class Chase {
  private x = 0;
  private y = 0;
  private z = 0;
  /** Which way it looks, as a vehicle's nose does: 0 along x, on round to its left. */
  a = 0;
  /** The same as it was a moment ago: what a thumb says is about that picture, and if it was taken
   * for the one there is now, whoever drives would miss all they point at while it turns. */
  seen = 0;
  private there = false;
  private rush = 0;
  private open = 0;
  /** How much of a full load it shows now. */
  private load = 0;
  /** How calmly it turns: the driver's own setting, 1 as it comes. */
  calm = 1;
  /** Whether whoever drives points the way to go, or has a wheel. */
  points = true;

  constructor(private readonly game: Game) {}

  jump(): void {
    this.there = false;
    this.rush = 0;
  }

  private get looks(): Looks {
    return this.game.bout?.arena.looks ?? LOOKS;
  }

  step(dt: number): void {
    const me = this.game.shown();
    const { mid } = me.spec;
    const z = mid + (me.z - mid) * this.looks.climbs;
    if (!this.there) {
      [this.x, this.y, this.z, this.a] = [me.x, me.y, z, me.a];
      this.seen = this.a;
      this.there = true;
    }
    // the place it looks from goes along with the vehicle at once, up and down it comes after
    [this.x, this.y] = [me.x, me.y];
    this.z += (z - this.z) * Math.min(1, dt * 5);
    if (me.alive) {
      // backwards one still looks to the front
      const on = Math.max(0, Math.min(1, (me.ahead - GOES * 0.4) / GOES));
      const goes = Math.atan2(me.vy, me.vx);
      const to = me.a + wrap(goes - me.a) * on * 0.55;
      const off = wrap(to - this.a);
      const turns = this.points ? TURNS.points : TURNS.wheel;
      const by = (off * turns.by) / this.calm;
      const most = turns.most / this.calm;
      this.a = wrap(this.a + Math.max(-most, Math.min(most, by)) * dt);
    }
    this.seen = wrap(this.seen + wrap(this.a - this.seen) * Math.min(1, dt / SEES));
    const { load } = this.game.me;
    this.load += ((load?.n ?? 0) / FULL - this.load) * Math.min(1, dt * LOADED.in);
    const boosts = me.boosting && me.ahead > 150;
    this.rush += (Number(boosts) - this.rush) * Math.min(1, dt * (boosts ? BOOSTS.in : BOOSTS.out));
    this.open += (Math.min(1, me.speed / OPENS.fast) - this.open) * Math.min(1, dt * 1.6);
  }

  /** `off`: how far a blow has thrown it out of its place; `shake`: how much it trembles. */
  camera(aspect: number, zoom: number, off: { x: number; y: number }, shake: number): Camera {
    const { time: t } = this.game;
    const { tilt, lens } = this.looks;
    const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
    // the first few of them do the most to it
    const full = this.load * (1.6 - 0.6 * this.load);
    const k =
      zoom *
      (1 + OPENS.by * this.open) *
      (1 + (BOOSTS.off - 1) * this.rush) *
      (1 + LOADED.off * full);
    // a phone held upright sees little to the sides: it stands further off
    const wide = Math.max(1, 1.15 / aspect);
    return this.pressed({
      at: [
        this.x + c * BEFORE * k + off.x * 0.5 + Math.sin(t * 71) * shake * 0.4,
        this.y + s * BEFORE * k + off.y * 0.5 + Math.sin(t * 83 + 1) * shake * 0.4,
        this.z + OVER * k + Math.sin(t * 97 + 2) * shake * 0.4,
      ],
      away: AWAY * k * wide,
      tilt: tilt * RADS + (zoom - 1) * 0.12 + LOADED.tilt * full,
      heading: Math.PI / 2 - this.a,
      lens: lens * RADS * (1 + (BOOSTS.lens - 1) * this.rush),
      near: NEAR,
      far: FAR,
    });
  }

  /** The picture on which a vehicle is picked. */
  shows(aspect: number): Camera {
    const { vehicles, world, me } = this.game;
    const all: { readonly x: number; readonly y: number }[] = [...vehicles];
    world.poles(me.x, me.y, SHOWS.away * 2, (p) => all.push(p, { x: p.x + HIDES.cloth, y: p.y }));
    const free = HIDES.round.find((round) => {
      const [x, y] = this.eyes(this.beside(aspect, round));
      const far = Math.hypot(x - me.x, y - me.y);
      const [c, s] = [(x - me.x) / far, (y - me.y) / far];
      return !all.some((o) => {
        const on = (o.x - me.x) * c + (o.y - me.y) * s;
        const off = Math.abs((o.y - me.y) * c - (o.x - me.x) * s);
        return on > 8 && on < far && off < HIDES.wide + HIDES.shown * (1 - on / far);
      });
    });
    return this.beside(aspect, free ?? SHOWS.round);
  }

  /** Where the eye of a picture is. */
  private eyes({ at, away, tilt, heading = 0 }: Camera): readonly [x: number, y: number] {
    const flat = away * Math.cos(tilt);
    return [at[0] - Math.sin(heading) * flat, at[1] - Math.cos(heading) * flat];
  }

  /** One's own vehicle seen from so far round it. */
  private beside(aspect: number, round: number): Camera {
    const { me, crew } = this.game;
    const upright = aspect < 1;
    const tall = Math.max(1, (me.spec.hull.high + 12) / 36);
    const away = SHOWS.away * tall * (upright ? 1.2 : 1) * (crew > 1 ? 1.3 : 1);
    const heading = -Math.PI / 2 - me.a - round;
    const aside = upright ? 0 : SHOWS.aside * aspect * (away / SHOWS.away);
    return {
      at: [
        me.x + Math.cos(heading) * aside,
        me.y - Math.sin(heading) * aside,
        me.spec.mid + (upright ? -26 : 4),
      ],
      away,
      tilt: SHOWS.tilt,
      heading,
      lens: SHOWS.lens,
      near: NEAR,
      far: FAR,
    };
  }

  /** The same camera with its eye inside of what shuts the arena in: as much up and nearer as that
   * takes, and no more. */
  private pressed(cam: Camera): Camera {
    const inside = this.game.bout?.arena.inside;
    if (!inside) return cam;
    const by = (k: number): Camera => ({
      ...cam,
      tilt: cam.tilt + PRESSED.tilt * k,
      away: cam.away * (1 - PRESSED.off * k),
    });
    const fits = (c: Camera): boolean => {
      const [x, y, z] = eyeOf(c);
      const over = Math.max(0, Math.min(1, (z - PRESSED.over) / PRESSED.by));
      return inside(x, y) > PRESSED.boards - (PRESSED.boards + PRESSED.out) * over;
    };
    if (fits(cam)) return cam;
    let [low, high] = [0, 1];
    for (let i = 0; i < 7; i++) {
      const k = (low + high) / 2;
      if (fits(by(k))) high = k;
      else low = k;
    }
    return by(high);
  }
}
