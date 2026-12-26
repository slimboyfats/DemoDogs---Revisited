import type { Controls } from '../game/vehicle';
import { idle } from '../game/vehicle';
import { turn } from '../world/course';

/** The buttons under the right thumb. */
export const BUTTONS = ['fire', 'big', 'mine', 'boost', 'brake'] as const;
export type Button = (typeof BUTTONS)[number];

type Does = Button | 'left' | 'right' | 'gas' | 'slide';
/** Which key does what. */
const KEYS: Readonly<Record<string, Does>> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'fire',
  KeyF: 'fire',
  KeyX: 'big',
  KeyE: 'big',
  KeyC: 'mine',
  KeyQ: 'mine',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
};

/** In an arena, where one jumps and there is no gun: the thumb on the longest key does that. */
const JUMPS: Readonly<Record<string, Does>> = {
  ...KEYS,
  Space: 'mine',
  KeyF: 'big',
  KeyR: 'big',
  KeyC: 'slide',
  KeyQ: 'slide',
};

/** How far a thumb has to go from where it came down before it points somewhere, in points. */
const DEAD = 9;
/** How far the knob goes with it. */
const REACH = 46;
/** A thumb on a wheel: so little of it to the side is still straight on, so far is all the way
 * round, and so far down it wants to go back. */
const WHEEL = { dead: 4, full: 54, back: 34 } as const;
/** One that points the way to go on a picture from behind the vehicle: how much shorter the ground is
 * drawn up and down that picture; how far off its nose that way must be for the vehicle to be thrown
 * about, sliding, or on the spot where it goes no faster than `slow`; from where on, nearly
 * straight down, it wants to go back, until it points further to the side again than that. If it was
 * flicked there it means one way until it has moved by `anew`; and says so once more when the
 * picture has come round but for so much and it is there still. */
const BEHIND = {
  flat: 0.62,
  slides: 1.2,
  whips: 1.05,
  slow: 190,
  back: 2.4,
  till: 2,
  anew: 0.25,
  round: 0.3,
} as const;
/** A thumb is late. If the way it points goes round, as it does when it is after something that one
 * drives past, that has gone round further since: so many seconds of it are made up for, by how fast
 * it went round over the last so many. That is no faster than `most`, and starts anew when the thumb
 * jumps by so much or has not been there for so long. */
const LATE = { by: 0.2, over: 0.12, most: 4, jumps: 0.35, after: 0.2 } as const;
/** One that follows something goes round no faster than `most`: it was flicked if it is further on
 * than that by so much. */
const FLICKS = { most: 5, by: 0.5 } as const;
/** The buttons of a gamepad, as its makers number them, and what each does; and in an arena. */
const PADS: Readonly<Partial<Record<Button, readonly number[]>>> = {
  fire: [2, 5],
  big: [3],
  mine: [0],
  boost: [1],
  brake: [4],
};
const FLIPS: typeof PADS = { big: [3, 5], mine: [0], boost: [1] };
const TRIGGERS = { brake: 6, gas: 7, slide: [2, 4] } as const;

/**
 * Which way a thumb points on the ground. The picture looks down at a slant, so up and down the
 * screen it is further than it looks: `flat` is how much shorter it is drawn.
 */
export const pointing = (dx: number, dy: number, flat: number): number | null =>
  Math.hypot(dx, dy) < DEAD ? null : Math.atan2(-dy / flat, dx);

/**
 * How far a wheel is turned by a thumb that far to the side of where it came down, -1 to 1: near the
 * middle it does little, so that one can go straight.
 */
export function turning(dx: number): number {
  const much = Math.min(1, Math.max(0, Math.abs(dx) - WHEEL.dead) / WHEEL.full);
  return Math.sign(dx) * much * (0.45 + 0.55 * much);
}

/** How far to the right of straight on a thumb points on a picture from behind the vehicle. */
export const veering = (dx: number, dy: number): number => Math.atan2(dx, -dy / BEHIND.flat);

/** What there is to know of a picture from behind the vehicle for hands to drive by it. */
export interface Behind {
  /** The game's clock. */
  readonly time: number;
  /** Which way it looked when the thumb was told where to go, which is a moment ago; which way the
   * vehicle's nose points, and how fast that goes ahead. */
  readonly looks: number;
  readonly faces: number;
  readonly ahead: number;
}

/**
 * A thumb that points somewhere on a picture from behind the vehicle: that is where it goes, and if
 * it has to turn round for that it does, at once and wherever it stands. Nobody has to back out of
 * anything.
 */
export class Pointer {
  /** Flicked back, it goes the `way` that was then, for as long as the thumb stays where it was `at`:
   * the picture comes round after it, so that what is back on it is another way every moment, and it
   * would never have done with turning. One that came there after something it points at goes on
   * after that: kept to one way, the vehicle went round and round whatever lay behind it. */
  private back: { at: number; way: number } | null = null;
  /** Where the thumb would be if it could only follow. */
  private goes = 0;
  /** The way it said last, and when; and how fast that goes round. */
  private said = 0;
  private when = -1;
  private turns = 0;

  /** The thumb is gone. */
  drop(): void {
    this.back = null;
    this.when = -1;
    this.goes = 0;
  }

  /** What it says: `dx` and `dy` are how far it has gone from where it came down. */
  tells(c: Controls, dx: number, dy: number, { time, looks, faces, ahead }: Behind): void {
    c.gas = 1;
    // until it has moved it is straight on
    if (Math.hypot(dx, dy) < DEAD) return;
    if (time - this.when > LATE.after) this.drop();
    const way = veering(dx, dy);
    const { slides, whips, slow, back, till, anew, round } = BEHIND;
    const flicked = this.flicked(time, way);
    if (Math.abs(way) < (this.back ? till : back)) this.back = null;
    else if (this.back && !flicked && Math.abs(turn(this.back.at, way)) > anew) this.back = null;
    else if (flicked || (this.back && Math.abs(turn(looks, this.back.way)) < round))
      this.back = { at: way, way: looks - way };
    const says = this.back?.way ?? looks - way;
    this.follows(time, says);
    c.want = says + this.turns * LATE.by;
    c.brake = Math.abs(turn(faces, c.want)) > (ahead > slow ? slides : whips);
  }

  /** Whether it went where it is all at once. */
  private flicked(time: number, way: number): boolean {
    const by = turn(this.goes, way);
    const most = this.when < 0 ? 0 : (time - this.when) * FLICKS.most;
    this.goes += Math.max(-most, Math.min(most, by));
    return Math.abs(by) > FLICKS.by;
  }

  /** How fast the way it says goes round. */
  private follows(time: number, says: number): void {
    const dt = time - this.when;
    if (dt <= 0) return;
    const by = turn(this.said, says);
    const { most } = LATE;
    if (this.when < 0 || Math.abs(by) > LATE.jumps) this.turns = 0;
    else {
      const rate = Math.max(-most, Math.min(most, by / dt));
      this.turns += (rate - this.turns) * Math.min(1, dt / LATE.over);
    }
    [this.said, this.when] = [says, time];
  }
}

/**
 * What the driver's hands do: a thumb anywhere on the left points the way to go, and the car goes
 * there while it is down; the right thumb has the buttons, and may slide from one to the next.
 * Where the picture is from behind the vehicle that way is one on the picture as it stands then, or
 * the thumb has a wheel, if the driver would rather. Keys, a mouse and a gamepad do the same on a
 * computer.
 */
export class Hands {
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private readonly thumbs = new Map<number, Button | null>();
  private readonly keys = new Set<string>();
  /** A vehicle keeps going the way it was pointed for as long as the thumb rests. */
  private last: number | null = null;
  /** The driver is stuck and asked to be put back on the road: the next who reads this is told. */
  tow = false;
  /** The picture, where it is from behind the vehicle; the button for mines is for jumping there. */
  behind: (() => Behind) | null = null;
  /** Whether a thumb has a wheel there. */
  wheel = false;
  /** Whether it was last steered by pointing the way, and not with a wheel or keys. */
  points = true;
  private readonly pointer = new Pointer();
  /** Which buttons of a mouse are down. */
  private mouse = 0;
  /** Whether a gamepad was plugged in, once somebody asked. */
  private pads: boolean | null = null;

  constructor(
    private readonly pad: HTMLElement,
    private readonly ring: HTMLElement,
    private readonly buttons: Readonly<Record<Button, HTMLElement>>,
    private readonly flat: number,
  ) {
    pad.addEventListener('pointerdown', this.down);
    pad.addEventListener('pointermove', this.move);
    for (const e of ['pointerup', 'pointercancel'] as const) pad.addEventListener(e, this.up);
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      // what is typed is no driving
      if (!(e.code in KEYS) || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.drop());
  }

  /** Somebody is about to drive. (To ask for gamepads keeps the page waiting, which is not to be as it opens.) */
  readies(): void {
    this.drop();
    if (this.pads !== null) return;
    this.pads = false;
    addEventListener('gamepadconnected', () => (this.pads = true));
  }

  /** Let go of everything. */
  drop(): void {
    this.keys.clear();
    this.thumbs.clear();
    this.stick = null;
    this.mouse = 0;
    this.show();
  }

  private readonly down = (e: PointerEvent): void => {
    e.preventDefault();
    this.pad.setPointerCapture(e.pointerId);
    const on = this.under(e);
    if (this.behind && !on && e.pointerType === 'mouse') this.mouse = e.buttons;
    else if (on || e.clientX > innerWidth * 0.6) this.thumbs.set(e.pointerId, on);
    else {
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      this.last = null;
      this.pointer.drop();
    }
    this.show();
  };

  private readonly move = (e: PointerEvent): void => {
    if (this.mouse) {
      this.mouse = e.buttons;
      this.show();
      return;
    }
    const s = this.stick;
    if (s?.id === e.pointerId) {
      s.dx = e.clientX - s.x;
      s.dy = e.clientY - s.y;
      // the middle comes along when the thumb goes far, so that turning back is never a long way
      const l = Math.hypot(s.dx, s.dy);
      if (l > REACH * 1.5) {
        const k = 1 - (REACH * 1.5) / l;
        s.x += s.dx * k;
        s.y += s.dy * k;
        s.dx -= s.dx * k;
        s.dy -= s.dy * k;
      }
    } else if (this.thumbs.has(e.pointerId)) this.thumbs.set(e.pointerId, this.under(e));
    else return;
    this.show();
  };

  private readonly up = (e: PointerEvent): void => {
    this.thumbs.delete(e.pointerId);
    this.mouse = 0;
    if (this.stick?.id === e.pointerId) this.stick = null;
    this.show();
  };

  /** The button a thumb is on, with some room round it; more of that where there are only two. */
  private under(e: PointerEvent): Button | null {
    let best: Button | null = null;
    let least = this.behind ? 44 : 14;
    for (const b of BUTTONS) {
      if (this.buttons[b].hidden) continue;
      const r = this.buttons[b].getBoundingClientRect();
      if (!r.width) continue;
      const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right);
      const dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
      const far = Math.hypot(dx, dy);
      if (far < least) [best, least] = [b, far];
    }
    return best;
  }

  private show(): void {
    const s = this.stick;
    this.ring.hidden = !s;
    if (s) {
      const l = Math.max(1, Math.hypot(s.dx, s.dy) / REACH);
      this.ring.style.transform = `translate(${s.x}px, ${s.y}px)`;
      const knob = this.ring.firstElementChild as HTMLElement;
      knob.style.transform = `translate(${s.dx / l}px, ${s.dy / l}px)`;
    }
    for (const b of BUTTONS) this.buttons[b].classList.toggle('held', this.holds(b));
  }

  private holds(b: Button): boolean {
    for (const t of this.thumbs.values()) if (t === b) return true;
    if ((b === 'boost' && this.mouse & 1) || (b === 'mine' && this.mouse & 2)) return true;
    if (b === 'big' && this.mouse & 4) return true;
    return this.pressed(b);
  }

  private pressed(what: Does): boolean {
    const does = this.behind ? JUMPS : KEYS;
    for (const k of this.keys) if (does[k] === what) return true;
    return false;
  }

  /** What is done with a gamepad comes on top. */
  private plays(c: Controls): void {
    const g = navigator.getGamepads().find((p) => p?.mapping === 'standard');
    if (!g) return;
    const down = (i: number): boolean => (g.buttons[i]?.value ?? 0) > 0.3;
    const [x = 0, y = 0] = g.axes;
    if (this.behind) {
      if (Math.abs(x) > 0.12) c.steer = -turning(x * (WHEEL.full + WHEEL.dead));
    } else if (Math.hypot(x, y) > 0.35) {
      c.want = Math.atan2(-y / this.flat, x);
      c.gas = 1;
    }
    if (down(TRIGGERS.gas)) c.gas = 1;
    if (down(TRIGGERS.brake)) c.brake = true;
    if (this.behind && TRIGGERS.slide.some(down)) this.slides(c);
    for (const [b, all] of Object.entries(this.behind ? FLIPS : PADS))
      if (all.some(down)) c[b as Button] = true;
  }

  /** The hand brake: round a bend it slides, straight on it does nothing. */
  private slides(c: Controls): void {
    c.brake ||= c.gas > 0 && c.steer !== 0;
  }

  read(): Controls {
    const c = idle();
    const s = this.stick;
    const behind = this.behind?.() ?? null;
    if (s && behind && this.wheel) {
      c.steer = -turning(s.dx);
      // pulled down it slows down, and then it goes back
      c.brake = s.dy > WHEEL.back && s.dy > Math.abs(s.dx) * 0.8;
      c.gas = c.brake ? 0 : 1;
    } else if (s && behind) this.pointer.tells(c, s.dx, s.dy, behind);
    else if (s) {
      this.last = pointing(s.dx, s.dy, this.flat) ?? this.last;
      c.want = this.last;
      c.gas = 1;
    } else {
      c.steer = Number(this.pressed('left')) - Number(this.pressed('right'));
      c.gas = this.pressed('gas') ? 1 : 0;
    }
    for (const b of BUTTONS) c[b] ||= this.holds(b);
    if (this.pressed('slide')) this.slides(c);
    if (this.pads) this.plays(c);
    // the last who steered says how
    if (s) this.points = !this.wheel;
    else if (c.steer) this.points = false;
    // the same button: in an arena one jumps, and lays no mines
    c.jump = c.mine;
    // boost alone is asking to go, too
    if (c.boost && !c.brake) c.gas = 1;
    c.tow = this.tow;
    this.tow = false;
    return c;
  }
}
