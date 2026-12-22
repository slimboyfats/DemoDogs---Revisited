import type { World } from '@demodogs/sim';
import type { Art } from './art';
import type { Effects } from './effects';
import type { Ground } from './ground';
import type { WorldRenderer } from './overlay';
import { drawParticle, overSmoke, type Put } from './pixel/particles';
import { queueShadows, queueStacks } from './stacks';
import { StackRenderer, tall, type Strip } from './stack';

const TAU = Math.PI * 2;
/** How far the camera tilts from looking straight down, in degrees: the TILT slider's range. */
export const TILT_DEFAULT = 56;
export const TILT_MIN = 32;
export const TILT_MAX = 64;
const TILT_SAVE = 'demodogs.tilt';

/** A tilt within the slider's range, or the default for nonsense. */
export function clampTilt(deg: number): number {
  return Number.isFinite(deg)
    ? Math.max(TILT_MIN, Math.min(TILT_MAX, Math.round(deg)))
    : TILT_DEFAULT;
}

function savedTilt(): number {
  try {
    const q =
      typeof location !== 'undefined' ? new URLSearchParams(location.search).get('tilt') : null;
    const s = q ?? (typeof localStorage !== 'undefined' ? localStorage.getItem(TILT_SAVE) : null);
    return s === null ? TILT_DEFAULT : clampTilt(Number(s));
  } catch {
    return TILT_DEFAULT;
  }
}

/**
 * The camera's pitch (radians from flat: 90° would look straight down). A setting (TILT on the
 * VIEW tab), so it is read where it is used, never kept: `setTilt` changes it for everything.
 */
export let PITCH = (savedTilt() * Math.PI) / 180;

/** The tilt in degrees. */
export function tilt(): number {
  return Math.round((PITCH * 180) / Math.PI);
}

/** Tilt the camera to `deg` and keep it on this device. */
export function setTilt(deg: number): void {
  const d = clampTilt(deg);
  PITCH = (d * Math.PI) / 180;
  try {
    localStorage.setItem(TILT_SAVE, String(d));
  } catch {
    // (a locked store: the tilt holds for this visit)
  }
}

interface Baked {
  img: HTMLCanvasElement;
  ax: number;
  ay: number;
}

export interface Camera {
  x: number;
  y: number;
  /** The shake: art pixels the picture is off by just now (game/feel.ts). */
  ox: number;
  oy: number;
  /** The turning view's turn, radians (render/turn.ts); left out or 0, north is up. */
  yaw?: number;
  /** How hard the edges of the picture are blurred round, 0 to 1: a drift turn (game/cam-plan.ts). */
  blur?: number;
  /** How many times more of the world than the screen's own scale shows is drawn, 1 or more:
   * the ROAD view pulls back through a turn (game/cam-plan.ts). Left out, 1. */
  zoom?: number;
  /** A cut of the ROAD view: `hold` asks for this frame to be kept, `mix` is how much of the kept
   * frame is laid over what is drawn (1 to 0: a dissolve). */
  hold?: boolean;
  mix?: number;
}

/**
 * The canvas renderer: the ground, shadows, every stack sorted by its ground point, and particles. Static props are baked once per angle into a canvas (the camera never turns, so
 * they always look the same) and drawn as one image each.
 */
export class Scene implements WorldRenderer {
  readonly R: StackRenderer;
  scale = 4;
  private bakes = new Map<string, Baked>();
  private readonly ids = new WeakMap<Strip, number>();
  private nextId = 1;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly art: Art,
  ) {
    this.R = new StackRenderer(ctx);
  }

  sx(x: number): number {
    return this.R.sx(x);
  }

  sy(y: number, z = 0): number {
    return this.R.sy(y, z);
  }

  /** (the canvas renderer never turns the view: render/turn.ts is the pixel engine's) */
  px(x: number): number {
    return this.R.sx(x);
  }

  py(_x: number, y: number, z = 0): number {
    return this.R.sy(y, z);
  }

  /** The canvas renderer draws the ground flat. */
  rise(): number {
    return 0;
  }

  setScale(s: number): void {
    if (s !== this.scale || PITCH !== this.pitch) this.bakes.clear();
    this.scale = s;
    this.pitch = PITCH;
    this.R.setView(s, PITCH);
  }

  /** The tilt the bakes were made at. */
  private pitch = PITCH;

  private baked(strip: Strip, rot: number): Baked {
    const q = Math.round(rot / (TAU / 32)) & 31;
    let id = this.ids.get(strip);
    if (!id) this.ids.set(strip, (id = this.nextId++));
    const key = `${id}:${q}`;
    let b = this.bakes.get(key);
    if (b) return b;
    const S = this.scale;
    const diag = Math.hypot(strip.cw, strip.ch) / strip.res;
    const w = Math.ceil(diag * S) + 4;
    const gy = Math.ceil(tall(strip) * this.R.zk + (diag * S * this.R.ys) / 2) + 3;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = gy * 2;
    const r2 = new StackRenderer(cv.getContext('2d')!);
    r2.setView(S, PITCH);
    r2.begin(0, 0, w, gy * 2);
    r2.stack(strip, 0, 0, 0, (q * TAU) / 32);
    r2.flush();
    b = { img: cv, ax: Math.round(w / 2), ay: gy };
    this.bakes.set(key, b);
    return b;
  }

  private shadow(x: number, y: number, rx: number, ry: number, rot: number, a: number): void {
    const ctx = this.ctx;
    const R = this.R;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.ellipse(
      R.sx(x),
      R.sy(y, 0),
      rx * this.scale,
      ry * this.scale * R.ys,
      Math.atan2(Math.sin(rot) * R.ys, Math.cos(rot)),
      0,
      TAU,
    );
    ctx.fill();
  }

  draw(w: World, fx: Effects, ground: Ground, cam: Camera, W: number, H: number): void {
    const ctx = this.ctx;
    const R = this.R;
    const S = this.scale;
    // a strip that was redrawn (scenery with a bite out of it) is baked again
    for (const s of fx.changed) {
      const id = this.ids.get(s);
      if (id) for (let q = 0; q < 32; q++) this.bakes.delete(`${id}:${q}`);
    }
    fx.changed.clear();
    fx.dropped.length = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = w.venue.colors.outside;
    ctx.fillRect(0, 0, W, H);
    R.begin(cam.x + cam.ox, cam.y + cam.oy, W, H);

    // the ground: only the part on screen, scaled up with hard pixels
    const vw = W / S;
    const vh = H / (S * R.ys);
    const x0 = cam.x - vw / 2 - 2;
    const y0 = cam.y - vh / 2 - 2;
    const sx0 = Math.max(0, Math.floor(x0));
    const sy0 = Math.max(0, Math.floor(y0));
    const sx1 = Math.min(w.w, Math.ceil(x0 + vw + 4));
    const sy1 = Math.min(w.h, Math.ceil(y0 + vh + 30));
    ctx.imageSmoothingEnabled = false;
    if (sx1 > sx0 && sy1 > sy0)
      ctx.drawImage(
        ground.cv,
        sx0,
        sy0,
        sx1 - sx0,
        sy1 - sy0,
        R.sx(sx0),
        R.sy(sy0),
        (sx1 - sx0) * S,
        (sy1 - sy0) * S * R.ys,
      );

    // shadows
    ctx.fillStyle = '#000';
    queueShadows(
      R,
      this.art,
      w,
      null,
      false,
      (x, y, rx, ry, rot, a) => this.shadow(x, y, rx, ry, rot, a),
      fx.ambient,
    );
    ctx.globalAlpha = 1;

    // stacks; still props are drawn as one baked image each
    queueStacks(R, this.art, w, fx, (s, strip) => {
      const b = this.baked(strip, s.rot);
      R.image(b.img, s.x, s.y, b.ax, b.ay);
      return true;
    });
    R.flush();

    // (here what has settled is painted into the ground: there are no blocks to lie on it)
    fx.litterMost = 0;
    // loose voxels (drawn over the stacks here; the pixel engine depth-tests them)
    for (const v of [...fx.voxels, ...fx.wreck.grains, ...fx.wreck.homing]) {
      const sx = R.sx(v.x);
      const sy = R.sy(v.y, v.z);
      if (sx < 0 || sx > W || sy < 0 || sy > H) continue;
      ctx.fillStyle = `#${v.rgb.toString(16).padStart(6, '0')}`;
      const d = Math.max(1, Math.round(v.s * S));
      ctx.fillRect(Math.round(sx - d / 2), Math.round(sy - d / 2), d, d);
    }

    // particles: the same blobs as the pixel engine, drawn here as plain squares
    const put =
      (lighter: boolean): Put =>
      (x, y, z, d, rgb, a) => {
        const sx = R.sx(x);
        const sy = R.sy(y, z);
        if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) return;
        const s = Math.max(lighter ? 2 : 1, d * S);
        ctx.globalCompositeOperation = lighter ? 'lighter' : 'source-over';
        ctx.globalAlpha = a;
        ctx.fillStyle = `#${rgb.toString(16).padStart(6, '0')}`;
        ctx.fillRect(Math.round(sx - s / 2), Math.round(sy - s / 2), Math.round(s), Math.round(s));
      };
    const normal = put(false);
    const glow = put(true);
    for (const f of fx.fx) if (!overSmoke(f)) drawParticle(f, normal, glow);
    for (const f of fx.fx) if (overSmoke(f)) drawParticle(f, normal, glow);
    fx.cells.draw(normal, glow, () => true);
    fx.shock.sparks.draw(normal, glow, () => true);
    fx.defence.draw(glow, () => true);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}
