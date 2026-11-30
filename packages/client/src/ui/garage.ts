import type { CarManifest } from '@demodogs/shared';
import type { Art } from '../render/art';
import { roll } from '../render/dice';
import { StackRenderer, type Strip } from '../render/stack';

/** Where the sun throws a thing's shadow, art px along the floor for each px it is up. */
const SUN = [0.55, 0.35] as const;
/** How far round the turntable is at a time. */
const h0 = (t: number): number => t * 0.8;

/** Seconds to put a car together, and to take a whole one apart. */
const BUILD = 1.25;
const STRIP = 0.5;
/** How high over its place a piece is swung in from, art px. */
const LIFT = 16;

/** One piece of the car as the robot handles it: what it is, and its window of the build. */
export interface Step {
  kind: 'wheel' | 'band' | 'bumper' | 'top';
  /** Which of its kind: a wheel, a band of body slices from the bottom, the front or back bumper. */
  n: number;
  /** Where in the build (0 to 1) it is picked up, and where it is in place. */
  from: number;
  to: number;
}

/**
 * The order a car is put together in: the wheels, then the body a band at a time from the floor
 * up, the bumpers, and what sits on its roof last. Taken apart it goes the other way round.
 */
export function buildSteps(wheels: number, bands: number): Step[] {
  // (a robot has two arms: the wheels go on a pair at a time, and the bumpers together)
  const order: (Omit<Step, 'from' | 'to'> & { slot: number })[] = [];
  let slot = 0;
  for (let i = 0; i < wheels; i++) order.push({ kind: 'wheel', n: i, slot: slot + (i >> 1) });
  slot += Math.ceil(wheels / 2);
  for (let i = 0; i < bands; i++) order.push({ kind: 'band', n: i, slot: slot++ });
  order.push({ kind: 'bumper', n: 0, slot }, { kind: 'bumper', n: 1, slot: slot++ });
  order.push({ kind: 'top', n: 0, slot: slot++ });
  // each piece takes a few slots, so the next is already on its way down as one lands
  const span = Math.min(0.3, 3 / slot);
  const gap = (1 - span) / Math.max(1, slot - 1);
  return order.map(({ slot: k, ...s }) => ({ ...s, from: k * gap, to: k * gap + span }));
}

/** How far into place a step is at build b: 0 not yet picked up, 1 in place. */
export function placed(s: Step, b: number): number {
  return Math.min(1, Math.max(0, (b - s.from) / (s.to - s.from)));
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

const reduced = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The turntable on the menu: the chosen car spinning slowly, wheels rolling. When the car is
 * changed a robot takes the old one apart piece by piece and builds the new one, lowering each
 * piece in on its line and welding it on.
 */
export class Garage {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly R: StackRenderer;
  private t = 0;
  /** The car on the stand, and how much of it is built (0 to 1). */
  private car: CarManifest | null = null;
  private b = 1;
  private steps: Step[] = [];
  private readonly sparks: Spark[] = [];
  /** The shadow: every slice laid flat on the floor where the sun throws it, drawn here first. */
  private readonly shade = document.createElement('canvas');
  private readonly sctx: CanvasRenderingContext2D;
  private readonly S: StackRenderer;

  constructor(
    private readonly cv: HTMLCanvasElement,
    private readonly art: Art,
  ) {
    this.ctx = cv.getContext('2d')!;
    this.R = new StackRenderer(this.ctx);
    this.sctx = this.shade.getContext('2d')!;
    this.S = new StackRenderer(this.sctx);
  }

  draw(want: CarManifest, dt: number): void {
    dt = Math.max(0, Math.min(0.1, dt));
    this.t += dt;
    // the first car is there when the menu opens; another is built once this one is down
    if (!this.car) this.car = want;
    const was = this.b;
    if (want.id !== this.car.id || want.paint !== this.car.paint) {
      this.b -= dt / STRIP;
      if (this.b <= 0 || reduced()) {
        this.car = want;
        this.b = reduced() ? 1 : 0;
      }
    } else if (this.b < 1) this.b = Math.min(1, this.b + dt / BUILD);
    const car = this.car;
    const cv = this.cv;
    const ctx = this.ctx;
    const R = this.R;
    const r = cv.getBoundingClientRect();
    const d = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) {
      cv.width = Math.round(r.width * d);
      cv.height = Math.round(r.height * d);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const s = Math.max(3, Math.min(cv.width / 34, cv.height / 22));
    R.setView(s, (50 * Math.PI) / 180);
    R.begin(0, 0, cv.width, cv.height + s * 6);
    const S = this.S;
    const sh = this.shade;
    if (sh.width !== cv.width || sh.height !== cv.height) {
      sh.width = cv.width;
      sh.height = cv.height;
    }
    S.setView(s, (50 * Math.PI) / 180);
    S.begin(0, 0, cv.width, cv.height + s * 6);
    /** Queue slice i of a strip, and its shadow: the same slice flat on the floor, thrown off by the sun. */
    const put = (st: Strip, i: number, x: number, y: number, z: number, a: number) => {
      R.slice(st, i, x, y, z, h, 1, a);
      S.slice(st, i, x + z * SUN[0], y + z * SUN[1], 0, h, 0.01, a);
    };
    const stack = (st: Strip, x: number, y: number, z: number, a: number) => {
      for (let i = 0; i < st.n; i++) put(st, i, x, y, z + i / st.res, a);
    };
    const A = this.art.car(car.id, car.paint);
    const bands = Math.ceil(A.body.n / A.body.res);
    if (this.steps.length !== car.wheels.length * 2 + bands + 3)
      this.steps = buildSteps(car.wheels.length * 2, bands);
    const steps = this.steps;
    const h = h0(this.t);
    const cs = Math.cos(h);
    const sn = Math.sin(h);
    const wheel = this.art.wheels[((Math.floor(this.t * 10) % 3) + 3) % 3]!;
    const b = this.b;
    const building = want.id === car.id && want.paint === car.paint;
    // where each piece in the air hangs from, for the robot's lines (screen px)
    const lines: number[] = [];
    /** How a piece hangs at p: lifted, swung a little sideways, fading in at the top. */
    const hang = (step: Step, x: number, y: number, z: number, tall: number) => {
      const p = placed(step, b);
      const e = 1 - (1 - p) ** 3;
      const up = (1 - e) * LIFT;
      // (bands come in from alternate sides, as an arm would bring them round)
      const side = (1 - e) * 5 * (step.n % 2 ? 1 : -1);
      const wx = x - sn * side;
      const wy = y + cs * side;
      if (p > 0 && p < 1) lines.push(R.sx(wx), R.sy(wy, z + up + tall));
      // a piece that has just come down is welded on (sparks), and not when coming apart
      if (building && p >= 1 && step.to > was && step.to <= b)
        this.weld(R.sx(x), R.sy(y, z + tall * 0.5));
      return { x: wx, y: wy, z: z + up, a: Math.min(1, p * 4), on: p > 0 };
    };
    R.group(0);
    S.group(0);
    let k = 0;
    for (const w of car.wheels)
      for (const sg of [-1, 1]) {
        const step = steps[k++]!;
        const q = hang(step, cs * w[0] - sn * w[1] * sg, sn * w[0] + cs * w[1] * sg, 0, 3);
        if (q.on) stack(wheel, q.x, q.y, q.z, q.a);
      }
    for (let band = 0; band < bands; band++) {
      const step = steps[k++]!;
      const q = hang(step, 0, 0, 0.6 + band, 1);
      if (!q.on) continue;
      const top = Math.min(A.body.n, (band + 1) * A.body.res);
      for (let i = band * A.body.res; i < top; i++)
        put(A.body, i, q.x, q.y, q.z - band + i / A.body.res, q.a);
    }
    const a = car.body.halfLength - 0.1;
    for (const end of [1, -1]) {
      const step = steps[k++]!;
      const q = hang(step, end * cs * a, end * sn * a, 1.4, 1.5);
      if (q.on) stack(A.bumper, q.x, q.y, q.z, q.a);
    }
    {
      const step = steps[k]!;
      const q = hang(step, cs * car.top.x, sn * car.top.x, 0.6 + car.top.z, 2);
      if (q.on) stack(A.top, q.x, q.y, q.z, q.a);
    }
    // the shadow: the flat slices in one colour, soft at the edge, under the car
    const g = this.sctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, sh.width, sh.height);
    S.flush();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#0a1440';
    g.fillRect(0, 0, sh.width, sh.height);
    g.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.3;
    ctx.filter = `blur(${Math.max(1, s * 0.35).toFixed(1)}px)`;
    ctx.drawImage(sh, 0, 0);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    R.flush();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    // the robot's lines down to what it is carrying, each ending in a clamp
    for (let i = 0; i < lines.length; i += 2) {
      const x = Math.round(lines[i]!);
      const y = Math.round(lines[i + 1]!);
      ctx.fillStyle = '#0a1440';
      ctx.fillRect(x - Math.max(1, s * 0.15), 0, Math.max(2, s * 0.3), y - s * 0.6);
      ctx.fillRect(x - s * 1.1, y - s * 0.9, s * 2.2, s * 0.6);
      ctx.fillStyle = '#ffd60a';
      ctx.fillRect(x - s * 1.1, y - s * 0.9, s * 2.2, s * 0.2);
      ctx.fillStyle = '#0a1440';
      ctx.fillRect(x - s * 1.1, y - s * 0.4, s * 0.4, s * 0.6);
      ctx.fillRect(x + s * 0.7, y - s * 0.4, s * 0.4, s * 0.6);
    }
    this.sparkle(dt, s);
  }

  /** Throw a few sparks where a piece has been welded on. */
  private weld(x: number, y: number): void {
    for (let i = 0; i < 7; i++) {
      const a = roll() * Math.PI - Math.PI;
      const v = 60 + roll() * 140;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: roll() * 0.1 });
    }
  }

  private sparkle(dt: number, s: number): void {
    const ctx = this.ctx;
    const sp = this.sparks;
    for (let i = sp.length - 1; i >= 0; i--) {
      const p = sp[i]!;
      p.age += dt;
      if (p.age > 0.35) {
        sp[i] = sp[sp.length - 1]!;
        sp.pop();
        continue;
      }
      p.vy += 600 * dt;
      p.x += p.vx * dt * (s / 6);
      p.y += p.vy * dt * (s / 6);
      ctx.fillStyle = p.age < 0.12 ? '#fffbe0' : '#ffd60a';
      const z = Math.max(1, s * 0.45);
      ctx.fillRect(Math.round(p.x - z / 2), Math.round(p.y - z / 2), z, z);
    }
  }
}
