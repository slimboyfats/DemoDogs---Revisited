import type { Camera } from '../engine/renderer';
import type { Game } from './game';
import { FULL } from './load';

/**
 * The picture from behind one's own vehicle, as an arena is seen. It stands further off and higher
 * than one would sit, so that there is a lot to see and the vehicle hides little of it; it never
 * rolls or nods with the vehicle, only turns after the way that goes, and that softly: a picture
 * that swings about makes one sick.
 */
const TILT = (19 * Math.PI) / 180;
const LENS = (58 * Math.PI) / 180;
/** How far off the eye is, and how high over the vehicle's middle and how far before it the place is
 * that it looks at. */
const AWAY = 176;
const OVER = 26;
const BEFORE = 34;
/** How much further back it is when they go as fast as `fast`, and in a boost; how much more the
 * lens takes in then. */
const OPENS = { by: 0.1, fast: 340 } as const;
const BOOSTS = { off: 0.94, lens: 1.16, in: 4.6, out: 2 } as const;
/** How soon the picture has turned after the vehicle, a second, and how fast it turns at the most. */
const TURNS = { by: 3.1, most: 2.9 } as const;
/** From this speed on it is the way one goes that counts, and not where the nose points. */
const GOES = 60;
/** What a vehicle that is piled up to the top does to it: how much further off it is, how much more
 * it looks down, to see over all that, and how soon it has got there. */
const LOADED = { off: 0.55, tilt: 0.1, in: 1.3 } as const;
/** What is nearer than this is not in the picture, and how far one sees. */
const NEAR = 10;
const FAR = 16000;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class Chase {
  private x = 0;
  private y = 0;
  private z = 0;
  /** Which way it looks, as a vehicle's nose does: 0 along x, on round to its left. */
  a = 0;
  private there = false;
  private rush = 0;
  private open = 0;
  /** How much of a full load it shows now. */
  private load = 0;
  /** How calmly it turns: the driver's own setting, 1 as it comes. */
  calm = 1;

  constructor(private readonly game: Game) {}

  jump(): void {
    this.there = false;
    this.rush = 0;
  }

  step(dt: number): void {
    const me = this.game.shown();
    if (!this.there) {
      [this.x, this.y, this.z, this.a] = [me.x, me.y, me.z, me.a];
      this.there = true;
    }
    // the place it looks from goes along with the vehicle at once, up and down it comes after
    [this.x, this.y] = [me.x, me.y];
    this.z += (me.z - this.z) * Math.min(1, dt * 5);
    if (me.alive) {
      // backwards one still looks to the front
      const on = Math.max(0, Math.min(1, (me.ahead - GOES * 0.4) / GOES));
      const goes = Math.atan2(me.vy, me.vx);
      const to = me.a + wrap(goes - me.a) * on * 0.55;
      const off = wrap(to - this.a);
      const by = (off * TURNS.by) / this.calm;
      const most = TURNS.most / this.calm;
      this.a = wrap(this.a + Math.max(-most, Math.min(most, by)) * dt);
    }
    const { load } = this.game.me;
    this.load += ((load?.n ?? 0) / FULL - this.load) * Math.min(1, dt * LOADED.in);
    const boosts = me.boosting && me.ahead > 150;
    this.rush += (Number(boosts) - this.rush) * Math.min(1, dt * (boosts ? BOOSTS.in : BOOSTS.out));
    this.open += (Math.min(1, me.speed / OPENS.fast) - this.open) * Math.min(1, dt * 1.6);
  }

  /** `off`: how far a blow has thrown it out of its place; `shake`: how much it trembles. */
  camera(aspect: number, zoom: number, off: { x: number; y: number }, shake: number): Camera {
    const { time: t } = this.game;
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
    return {
      at: [
        this.x + c * BEFORE * k + off.x * 0.5 + Math.sin(t * 71) * shake * 0.4,
        this.y + s * BEFORE * k + off.y * 0.5 + Math.sin(t * 83 + 1) * shake * 0.4,
        this.z + OVER * k + Math.sin(t * 97 + 2) * shake * 0.4,
      ],
      away: AWAY * k * wide,
      tilt: TILT + (zoom - 1) * 0.12 + LOADED.tilt * full,
      heading: Math.PI / 2 - this.a,
      lens: LENS * (1 + (BOOSTS.lens - 1) * this.rush),
      near: NEAR,
      far: FAR,
    };
  }
}
