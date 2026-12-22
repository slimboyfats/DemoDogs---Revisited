import type { CarManifest } from '@demodogs/shared';
import type { Art } from '../render/art';
import { roll } from '../render/dice';
import { StackRenderer, sliceX, sliceY, type Strip } from '../render/stack';
import { settle } from '../render/strips';
import { Showroom } from '../render/pixel/showroom';

/** Where the sun throws a thing's shadow, art px along the floor for each px it is up. */
const SUN = [0.55, 0.35] as const;
/** How far round the turntable is at a time (`?turn=1.2` holds it there, for pictures). */
const HOLD = /[?&]turn=(-?[\d.]+)/.exec(globalThis.location?.search ?? '')?.[1];
const h0 = (t: number): number => (HOLD !== undefined ? Number(HOLD) : t * 0.8);

/** Seconds for a car's blocks to fly together, and to fly apart. */
const BUILD = 1.4;
const STRIP = 0.55;
/**
 * How far (css px) the canvas runs past the stand all round, blocks fading and blurring out in
 * it: a share of the stand, so a big screen gets a wide soft edge too, and never less than MARGIN.
 */
export function edgeOf(w: number, h: number): number {
  return Math.round(Math.max(MARGIN, Math.min(w, h) * 0.32));
}
const MARGIN = 64;
/** The edge round the car on a card (the career, the pit); theme.css `.careerCar` lays it out. */
export const CARD_EDGE = 40;
/** A block's side, art px. */
const BLOCK = 2.5;
/** How long one block is in the air, as a share of the build. */
const FLIGHT = 0.42;

/** One block of the car: a part of one of its pieces, flown in on its own. */
export interface Block {
  /** Which piece of the car (see `pieces`), and the texels of its slices the block is. */
  part: number;
  cut: [number, number, number, number];
  i0: number;
  i1: number;
  /** Its middle, art px from the piece's own middle (x forward, y across), and its foot. */
  x: number;
  y: number;
  z: number;
  /** Where it flies in from: a way round the car, how far out and how high, and its tumble. */
  dir: number;
  far: number;
  up: number;
  spin: number;
  /** Where in the build (0 to 1) it sets off; it is home FLIGHT later. */
  from: number;
}

/**
 * How far home a block is at build b: 0 still out where it flew from, 1 stuck on. A magnet's
 * pull: slow far out, faster and faster as it closes, so it lands with a snap.
 */
export function pull(from: number, b: number): number {
  const p = Math.min(1, Math.max(0, (b - from) / FLIGHT));
  return p * p * p;
}

/**
 * When each block sets off: the lowest first and the highest last, so the car rises from the
 * floor, with some spread at each height so they do not come in rows.
 */
export function departures(heights: readonly number[], jitter: readonly number[]): number[] {
  const top = Math.max(1e-6, ...heights);
  return heights.map((z, k) => (z / top) * (1 - FLIGHT) * 0.75 + jitter[k]! * (1 - FLIGHT) * 0.25);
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

/** Which texels of a strip have anything in them (alpha), kept per strip. */
const solid = new WeakMap<Strip, Uint8ClampedArray>();
function alphaOf(s: Strip): Uint8ClampedArray {
  let a = solid.get(s);
  if (!a) {
    if (s.px) a = s.px;
    else {
      const img = s.stale ? settle(s) : s.img;
      a = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data;
    }
    solid.set(s, a);
  }
  return a;
}

/** Cut a strip into blocks BLOCK art px a side, leaving out the empty ones. */
function cutStrip(s: Strip, part: number, out: Block[]): void {
  const a = alphaOf(s);
  const W = s.cw * s.cols;
  const step = Math.max(1, Math.round(BLOCK * s.res));
  for (let i0 = 0; i0 < s.n; i0 += step) {
    const i1 = Math.min(s.n, i0 + step);
    for (let y0 = 0; y0 < s.ch; y0 += step)
      for (let x0 = 0; x0 < s.cw; x0 += step) {
        const x1 = Math.min(s.cw, x0 + step);
        const y1 = Math.min(s.ch, y0 + step);
        let any = false;
        for (let i = i0; i < i1 && !any; i++) {
          const u = sliceX(s, i);
          const v = sliceY(s, i);
          for (let y = y0; y < y1 && !any; y++)
            for (let x = x0; x < x1; x++)
              if (a[((v + y) * W + u + x) * 4 + 3]! > 0) {
                any = true;
                break;
              }
        }
        if (!any) continue;
        out.push({
          part,
          cut: [x0, y0, x1, y1],
          i0,
          i1,
          x: ((x0 + x1) / 2 - s.cw / 2) / s.res,
          y: ((y0 + y1) / 2 - s.ch / 2) / s.res,
          z: i0 / s.res,
          dir: roll() * Math.PI * 2,
          // (out past the stand, 17 art px each side of the car, so none comes into being on it)
          far: 27 + roll() * 14,
          up: 5 + roll() * 14,
          spin: (roll() - 0.5) * 9,
          from: 0,
        });
      }
  }
}

/**
 * The turntable on the menu: the chosen car spinning slowly, wheels rolling. When the car is
 * changed the old one flies apart into blocks and the new one's blocks fly in from all round and
 * snap together, like magnets, from the floor up.
 */
export class Garage {
  private readonly ctx: CanvasRenderingContext2D;
  /** The car is drawn shining where WebGL2 can be had (pixel/showroom.ts), else on the canvas. */
  private readonly R: StackRenderer | Showroom;
  private t = 0;
  /** The car on the stand, and how much of it is together (0 to 1). */
  private car: CarManifest | null = null;
  private b = 1;
  private blocks: Block[] = [];
  private cutFor = '';
  private readonly sparks: Spark[] = [];
  /** The shadow: every slice laid flat on the floor where the sun throws it, drawn here first. */
  private readonly shade = document.createElement('canvas');
  private readonly sctx: CanvasRenderingContext2D;
  private readonly S: StackRenderer;
  /** Flying blocks go soft toward the edge: the picture blurred, and a band that is 1 at the edge. */
  private readonly soft = document.createElement('canvas');
  private readonly band = document.createElement('canvas');
  private bandFor = '';
  private edge = 0;

  /**
   * `edge`: how far (css px) the canvas runs past the room the car is sized for, all round; left
   * out, it is worked out from the stand the canvas sits in (home, the online room), where the
   * canvas is laid over its parent; given, the page lays the canvas out with that much more.
   */
  constructor(
    private readonly cv: HTMLCanvasElement,
    private readonly art: Art,
    private readonly fixedEdge?: number,
  ) {
    this.ctx = cv.getContext('2d')!;
    this.R = Showroom.get() ?? new StackRenderer(this.ctx);
    this.sctx = this.shade.getContext('2d')!;
    this.S = new StackRenderer(this.sctx);
  }

  draw(want: CarManifest, dt: number): void {
    dt = Math.max(0, Math.min(0.1, dt));
    this.t += dt;
    // the first car is there when the menu opens; another comes once this one has flown apart
    if (!this.car) this.car = want;
    const was = this.b;
    const leaving = want.id !== this.car.id || want.paint !== this.car.paint;
    if (leaving) {
      this.b -= dt / STRIP;
      if (this.b <= 0 || reduced()) {
        this.car = want;
        this.b = reduced() ? 1 : 0;
      }
    } else if (this.b < 1) this.b = Math.min(1, this.b + dt / BUILD);
    const car = this.car;
    const b = this.b;
    const cv = this.cv;
    const ctx = this.ctx;
    const R = this.R;
    const S = this.S;
    // (the canvas runs past the stand by the edge all round; see theme.css `.softEdge`)
    const box = cv.parentElement;
    const edge = this.fixedEdge ?? edgeOf(box?.clientWidth ?? 0, box?.clientHeight ?? 0);
    if (edge !== this.edge) {
      this.edge = edge;
      // (a card lays its canvas out itself; the stand's canvas is laid out by this)
      if (this.fixedEdge === undefined) cv.style.setProperty('--edge', `${edge}px`);
    }
    const r = cv.getBoundingClientRect();
    const d = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) {
      cv.width = Math.round(r.width * d);
      cv.height = Math.round(r.height * d);
    }
    const sh = this.shade;
    if (sh.width !== cv.width || sh.height !== cv.height) {
      sh.width = cv.width;
      sh.height = cv.height;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    // (the canvas runs past the stand by the edge all round, room for blocks to fly out and
    // fade, so the car is sized by the stand inside it)
    const m = this.edge * 2 * d;
    const s = Math.max(3, Math.min((cv.width - m) / 34, (cv.height - m) / 22));
    for (const Q of [R, S]) {
      Q.setView(s, (50 * Math.PI) / 180);
      Q.begin(0, 0, cv.width, cv.height + s * 6);
      Q.group(0);
    }
    const A = this.art.car(car.id, car.paint);
    const h = h0(this.t);
    const cs = Math.cos(h);
    const sn = Math.sin(h);
    const wheel = this.art.wheels[((Math.floor(this.t * 10) % 3) + 3) % 3]!;
    // the car's pieces: each a strip, where its middle is, the height of its foot
    const pieces: [Strip, number, number, number][] = [];
    for (const w of car.wheels)
      for (const sg of [-1, 1])
        pieces.push([wheel, cs * w[0] - sn * w[1] * sg, sn * w[0] + cs * w[1] * sg, 0]);
    pieces.push([A.body, 0, 0, 0.6]);
    const a = car.body.halfLength - 0.1;
    pieces.push([A.bumper, cs * a, sn * a, 1.4], [A.bumper, -cs * a, -sn * a, 1.4]);
    pieces.push([A.top, cs * car.top.x, sn * car.top.x, 0.6 + car.top.z]);

    /**
     * Queue slices i0 up to i1 of a strip, the lowest of them z over the stand: one solid block in
     * the showroom; on the canvas slice by slice, and the shadow of each: the same slice flat on
     * the floor, thrown off by the sun.
     */
    const put = (
      st: Strip,
      i0: number,
      i1: number,
      x: number,
      y: number,
      z: number,
      rot: number,
      al = 1,
      sal = al,
    ) => {
      if (R instanceof Showroom) {
        R.box(st, i0, i1, x, y, z, rot, al);
        return;
      }
      for (let i = i0; i < i1; i++) {
        const zi = z + (i - i0) / st.res;
        R.slice(st, i, x, y, zi, rot, 1, al);
        // (a block's shadow needs no more than one slice in each art px of it)
        if (sal > 0.02 && (sal >= 1 || i % st.res === 0))
          S.slice(st, i, x + zi * SUN[0], y + zi * SUN[1], 0, rot, 0.01, sal);
      }
    };

    if (b >= 1 && !leaving) {
      // all together: each piece whole
      for (const [st, x, y, z] of pieces) put(st, 0, st.n, x, y, z, h);
    } else {
      const key = car.id + car.paint;
      if (this.cutFor !== key) {
        this.cutFor = key;
        this.blocks = [];
        pieces.forEach(([st], k) => cutStrip(st, k, this.blocks));
        const from = departures(
          this.blocks.map((q) => pieces[q.part]![3] + q.z),
          this.blocks.map(() => roll()),
        );
        this.blocks.forEach((q, k) => (q.from = from[k]!));
      }
      for (const q of this.blocks) {
        const p = pull(q.from, b);
        if (p <= 0) continue;
        const [st0, px, py, pz] = pieces[q.part]!;
        // (the wheels keep turning while they fly)
        const st = q.part < car.wheels.length * 2 ? wheel : st0;
        const hx = px + cs * q.x - sn * q.y;
        const hy = py + sn * q.x + cs * q.y;
        const o = 1 - p;
        const x = hx + Math.cos(q.dir) * q.far * o;
        const y = hy + Math.sin(q.dir) * q.far * o;
        const z = pz + q.z + q.up * o;
        const rot = h + q.spin * o;
        // a block fades in as it is pulled out of the air, and out as it flies off, slowly, so
        // none pops: by the time it is over the stand it is whole
        const fa = Math.min(1, ((b - q.from) / FLIGHT) * 1.8);
        const al = fa * fa * (3 - 2 * fa);
        R.crop(q.cut);
        S.crop(q.cut);
        // (its shadow comes with it as it nears the floor: one high up and far out has none, or
        // the stand shows shadows of blocks that are not yet to be seen)
        const sal = al * p;
        put(st, q.i0, q.i1, x, y, z, rot, al, sal);
        // one that has just snapped on gives a spark, and none fly off a car coming apart
        if (!leaving && p >= 1 && q.from + FLIGHT > was && q.from + FLIGHT <= b && roll() < 0.35)
          this.snap(R.sx(hx), R.sy(hy, z + 1));
      }
      R.crop(null);
      S.crop(null);
    }
    if (R instanceof Showroom) R.flush(ctx, cv.width, cv.height);
    else {
      // the shadow: the flat slices in one colour, soft at the edge, under the car
      const g = this.sctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.clearRect(0, 0, sh.width, sh.height);
      S.flush();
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
    }
    this.sparkle(dt, s);
    if (b < 1 || leaving || this.sparks.length) this.soften(d);
  }

  /**
   * Blocks flying out past the stand are not cut off where the canvas ends: toward the edge the
   * picture goes over to a blurred copy of itself, and the canvas's own mask (theme.css) fades it
   * out, so a block goes soft and see-through as it leaves. Only while blocks fly.
   */
  private soften(d: number): void {
    const cv = this.cv;
    const w = cv.width;
    const h = cv.height;
    const e = this.edge * d;
    const band = this.band;
    const key = `${w}x${h}@${e}`;
    if (this.bandFor !== key) {
      this.bandFor = key;
      band.width = w;
      band.height = h;
      const g = band.getContext('2d')!;
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      // clear the stand with a soft-edged hole, so only what is out past it goes soft (the car
      // on a short stand would be blurred too otherwise)
      g.globalCompositeOperation = 'destination-out';
      g.filter = `blur(${(e * 0.3).toFixed(1)}px)`;
      g.fillRect(e * 1.05, e * 1.05, w - e * 2.1, h - e * 2.1);
      g.filter = 'none';
      g.globalCompositeOperation = 'source-over';
    }
    const soft = this.soft;
    if (soft.width !== w || soft.height !== h) {
      soft.width = w;
      soft.height = h;
    }
    const f = soft.getContext('2d')!;
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, w, h);
    f.filter = `blur(${(3 * d).toFixed(1)}px)`;
    f.drawImage(cv, 0, 0);
    f.filter = 'none';
    f.globalCompositeOperation = 'destination-in';
    f.drawImage(band, 0, 0);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(band, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(soft, 0, 0);
  }

  /** A little white flick where a block has snapped home. */
  private snap(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const a = roll() * Math.PI * 2;
      const v = 40 + roll() * 80;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, age: 0 });
    }
  }

  private sparkle(dt: number, s: number): void {
    const ctx = this.ctx;
    const sp = this.sparks;
    for (let i = sp.length - 1; i >= 0; i--) {
      const p = sp[i]!;
      p.age += dt;
      if (p.age > 0.25) {
        sp[i] = sp[sp.length - 1]!;
        sp.pop();
        continue;
      }
      p.vy += 300 * dt;
      p.x += p.vx * dt * (s / 6);
      p.y += p.vy * dt * (s / 6);
      ctx.fillStyle = p.age < 0.1 ? '#ffffff' : '#bfe4ff';
      const z = Math.max(1, s * 0.35);
      ctx.fillRect(Math.round(p.x - z / 2), Math.round(p.y - z / 2), z, z);
    }
  }
}
