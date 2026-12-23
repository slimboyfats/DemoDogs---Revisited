import type { Controls } from '../game/vehicle';
import { idle } from '../game/vehicle';

/** The buttons under the right thumb. */
export const BUTTONS = ['fire', 'big', 'mine', 'boost', 'brake'] as const;
export type Button = (typeof BUTTONS)[number];

/** Which key does what. */
const KEYS: Readonly<Record<string, Button | 'left' | 'right' | 'gas'>> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'fire',
  KeyX: 'big',
  KeyE: 'big',
  KeyC: 'mine',
  KeyQ: 'mine',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
};

/** How far a thumb has to go from where it came down before it points somewhere, in points. */
const DEAD = 9;
/** How far the knob goes with it. */
const REACH = 46;

/**
 * Which way a thumb points on the ground. The picture looks down at a slant, so up and down the
 * screen it is further than it looks: `flat` is how much shorter it is drawn.
 */
export const pointing = (dx: number, dy: number, flat: number): number | null =>
  Math.hypot(dx, dy) < DEAD ? null : Math.atan2(-dy / flat, dx);

/**
 * What the driver's hands do: a thumb anywhere on the left points the way to go, and the car goes
 * there while it is down; the right thumb has the buttons, and may slide from one to the next.
 * Keys do the same on a computer.
 */
export class Hands {
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private readonly thumbs = new Map<number, Button | null>();
  private readonly keys = new Set<string>();
  /** A vehicle keeps going the way it was pointed for as long as the thumb rests. */
  private last: number | null = null;
  /** The driver is stuck and asked to be put back on the road: the next who reads this is told. */
  tow = false;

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

  /** Let go of everything. */
  drop(): void {
    this.keys.clear();
    this.thumbs.clear();
    this.stick = null;
    this.show();
  }

  private readonly down = (e: PointerEvent): void => {
    e.preventDefault();
    this.pad.setPointerCapture(e.pointerId);
    const on = this.under(e);
    if (on || e.clientX > innerWidth * 0.6) this.thumbs.set(e.pointerId, on);
    else {
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      this.last = null;
    }
    this.show();
  };

  private readonly move = (e: PointerEvent): void => {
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
    if (this.stick?.id === e.pointerId) this.stick = null;
    this.show();
  };

  /** The button a thumb is on, with some room round it. */
  private under(e: PointerEvent): Button | null {
    let best: Button | null = null;
    let least = 14;
    for (const b of BUTTONS) {
      if (this.buttons[b].hidden) continue;
      const r = this.buttons[b].getBoundingClientRect();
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
    return this.pressed(b);
  }

  private pressed(what: string): boolean {
    for (const k of this.keys) if (KEYS[k] === what) return true;
    return false;
  }

  read(): Controls {
    const c = idle();
    const s = this.stick;
    if (s) {
      this.last = pointing(s.dx, s.dy, this.flat) ?? this.last;
      c.want = this.last;
      c.gas = 1;
    } else {
      c.steer = Number(this.pressed('left')) - Number(this.pressed('right'));
      c.gas = this.pressed('gas') ? 1 : 0;
    }
    c.fire = this.holds('fire');
    c.big = this.holds('big');
    // the same button: in an arena one jumps, and lays no mines
    c.mine = c.jump = this.holds('mine');
    c.boost = this.holds('boost');
    c.brake = this.holds('brake');
    // boost alone is asking to go, too
    if (c.boost && !c.brake) c.gas = 1;
    c.tow = this.tow;
    this.tow = false;
    return c;
  }
}
