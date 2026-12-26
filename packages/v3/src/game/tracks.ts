import { M } from '../engine/materials';
import { MARK, type Marks } from '../engine/marks';
import type { Trodden } from '../engine/trodden';
import type { Vehicle } from './vehicle';

/** Where a wheel is leaving a mark: which stretch, where that began, and which way it went. */
interface Trace {
  stretch: number;
  x: number;
  y: number;
  /** How dark it is, and what: a new one begins when that changes. */
  dark: number;
  what: number;
  /** The way it set out, once it has gone far enough to tell. */
  way: number | null;
}

/** The longest stretch laid in one, and the shortest that is worth another. */
const LONG = 40;
const SHORT = 4;
const LOOSE = new Set<number>([
  ...[M.sand, M.sandDark, M.dirt, M.dirtDark],
  ...[M.moon, M.moonLight, M.moonPale, M.moonSea, M.moonDark, M.moonDeep],
  ...[M.mare, M.mareLight, M.mareDark, M.mareDeep],
  ...[M.beach, M.beachLight, M.beachDark, M.beachDeep],
  ...[M.snow, M.snowShade, M.snowDeep, M.drift, M.driftShade, M.driftDeep],
]);
/** On ice it is scratches that they leave: so much narrower than what tyres do elsewhere. */
const ICE = new Set<number>([
  ...[M.ice, M.iceDeep, M.iceLight, M.iceWhite, M.iceDark],
  ...[M.rinkRed, M.rinkBlue],
]);
const SCRATCH = 0.62;
/** Grass is only pressed down: a mark is so much fainter on it. */
const GRASS = new Set<number>([M.grass, M.grassLight, M.grassDark]);
const PRESSED = 0.8;
/** On the lawn of an arena it gets up again: so many of them there are at the most. Eight who turn
 * and slide on it all the while would have it bare in a minute. */
const LAWN = 1500;
/** What stands of it bends under what drives: right under a wheel, so many blocks about it, and in
 * the wake of what glides over it. */
const BENDS = { wheel: 1.5, soft: 7, glide: 14 } as const;
/** Half as broad is what a wheel tears out of the ground. */
const TORN = 7.5;
/** Where a tank's tracks run, how broad they are and how far behind its middle they end. */
const TREAD = { off: 17, wide: 6, back: -30 } as const;

/**
 * What everyone leaves on the ground as they go: black lines where tyres slide, spin or lock, the
 * print of a tank's tracks, the feet of a mech, white scratches in ice. For show only: nothing is
 * slower for it.
 */
export class Tracks {
  private readonly traces = new Map<Vehicle, (Trace | null)[]>();
  private lawn = false;

  constructor(
    private readonly marks: Marks,
    /** What lies on top of the ground at a place. */
    private readonly top: (x: number, y: number) => number,
    /** The grass that stands there. */
    private readonly grass: Trodden,
  ) {}

  clear(): void {
    this.traces.clear();
    this.marks.clear();
    this.grass.clear();
  }

  /** Whether it is all on a lawn, before anybody leaves anything there. */
  onLawn(is: boolean): void {
    this.lawn = is;
    this.marks.lasts = is ? LAWN : this.marks.most;
  }

  /** A vehicle has gone a little further. `tears`: the ground comes off under its wheels. */
  step(v: Vehicle, tears = false): void {
    const { kind, feet } = v.spec;
    if (this.lawn && v.z < 6 && v.alive) this.bends(v);
    if (!tears && (kind === 'mech' || kind === 'hover')) return;
    let l = this.traces.get(v);
    if (!l) this.traces.set(v, (l = [null, null, null, null]));
    if (!v.alive || v.flying || v.wet || v.z > 3 || v.z < -3) {
      l.fill(null);
      return;
    }
    const c = Math.cos(v.a);
    const s = Math.sin(v.a);
    const at = (i: number, x: number, y: number, wide: number, dark: number, what: number): void =>
      this.trace(l, i, v.x + c * x - s * y, v.y + s * x + c * y, wide, dark, what);
    if (tears) {
      l[0] = l[1] = null;
      for (const i of [2, 3]) at(i, feet[i]!.x, feet[i]!.y, TORN, 1, MARK.torn);
      return;
    }
    if (kind === 'tank') {
      const dark = 0.34 + Math.min(0.4, Math.abs(v.spin) * 0.22);
      for (const [i, side] of [-TREAD.off, TREAD.off].entries())
        at(i, TREAD.back, side, TREAD.wide, v.speed > 8 ? dark : 0, MARK.tread);
      return;
    }
    const slip = Math.abs(v.aside);
    const locked = v.braking && v.ahead > 60;
    // off with a squeal: more push than the tyres can hold
    const spins = v.gas > 0 && v.ahead < 130 && v.ahead > 3 ? 0.75 * (1 - v.ahead / 150) : 0;
    const slides = Math.min(1, Math.max(0, slip - 24) / 80);
    for (let i = 0; i < 4; i++) {
      const f = feet[i]!;
      const rear = f.x < 0;
      const dark =
        f.part && !v.has(f.part)
          ? 0
          : Math.max(slides * (rear ? 1 : 0.6), locked ? 0.7 : 0, rear ? spins : 0);
      if (v.paved || dark) at(i, f.x, f.y, 2.1, dark, MARK.rubber);
      else l[i] = null;
    }
  }

  /** The grass gives way to it. */
  private bends(v: Vehicle): void {
    const { grass } = this;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const { kind, feet, hull } = v.spec;
    if (kind === 'hover' || kind === 'mech') {
      grass.press(v.x, v.y, BENDS.glide, BENDS.soft * 1.5, kind === 'hover' ? 0.8 : 0.5);
      return;
    }
    const at = (x: number, y: number, r: number): void => {
      grass.press(v.x + c * x - s * y, v.y + s * x + c * y, r, BENDS.soft);
    };
    if (kind === 'tank')
      for (const side of [-TREAD.off, TREAD.off])
        for (let x = -hull.long * 0.8; x <= hull.long * 0.8; x += 8) at(x, side, TREAD.wide * 0.6);
    else for (const f of feet) at(f.x, f.y, BENDS.wheel);
  }

  /** Fire went over the ground there. */
  scorch(x0: number, y0: number, x1: number, y1: number, wide: number): void {
    this.marks.lay(x0, y0, x1, y1, wide, 0.55, MARK.rubber);
  }

  /** The foot of a mech came down. */
  print(x: number, y: number, a: number): void {
    const [c, s] = [Math.cos(a) * 6, Math.sin(a) * 6];
    this.marks.lay(x - c, y - s, x + c, y + s, 6.5, 0.42);
  }

  private trace(
    l: (Trace | null)[],
    i: number,
    x: number,
    y: number,
    wide: number,
    dark: number,
    what: number,
  ): void {
    // a furrow is a stretch of its own
    if (l[i] && (l[i].what % 4 === MARK.torn) !== (what === MARK.torn)) l[i] = null;
    const t = l[i];
    if (dark < 0.08) {
      l[i] = null;
      return;
    }
    const { marks } = this;
    if (t) {
      const [dx, dy] = [x - t.x, y - t.y];
      const far = Math.hypot(dx, dy);
      if (far > SHORT) t.way ??= Math.atan2(dy, dx);
      // the last of it is under the wheel still: it goes on with it for as long as that is straight
      const bent = t.way !== null && Math.abs(Math.sin(Math.atan2(dy, dx) - t.way)) > 0.05;
      marks.drag(t.stretch, x, y);
      if (far < LONG && !(bent && far > SHORT * 2) && Math.abs(dark - t.dark) < 0.2) return;
    }
    const top = this.top(x, y);
    const grass = GRASS.has(top);
    const ice = ICE.has(top);
    const on = grass ? what + MARK.grass : ice ? what + MARK.ice : what;
    const torn = what === MARK.torn && !ice;
    const is = torn ? what : LOOSE.has(top) ? MARK.earth : on;
    const broad = ice ? wide * SCRATCH : wide;
    const stretch = marks.lay(x, y, x, y, broad, grass && !torn ? dark * PRESSED : dark, is);
    l[i] = { stretch, x, y, dark, what: is, way: null };
  }
}
