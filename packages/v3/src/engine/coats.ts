import type { Area } from './area';
import { Batch } from './batch';
import type { Program } from './gl';
import { sets, texture } from './gl';
import type { Mat4 } from './math';
import { Room } from './room';
import { PASS, ROW, type Handle, type Store } from './store';

/**
 * What stands still is painted once as well: how each face of each of its blocks looks in the
 * light that falls on it there, with every shadow, is worked out when it first comes near and kept
 * for as long as nothing changes about it. So there is time to do that well, and what is left to
 * do for each point of the picture is next to nothing.
 */
export interface Coat {
  /** Whose it is. */
  readonly h: Handle;
  readonly m: Mat4;
  /** Where its faces begin in the table. */
  readonly at: number;
  /** The stretch of level ground its own shadow falls on: there the sun's map tells of it. */
  readonly area: Area;
  /** Whether it was ever painted, and when it is to be again: something about it has changed since, or
   * not all of its light was known then. */
  done: boolean;
  due: number;
  /** When it was last asked for, in frames. */
  used: number;
}

/** Whether all that a coat is painted by is as it should be over a stretch. */
export type Known = (area: Area) => boolean;

/** Rows of the table: as many faces as there is room for, by 2048. */
export const COAT_ROWS = 1024;
/** Places are given out by so many at a time. */
const BY = 64;
/** How many of those that look another way by now are painted again in one frame, of sixty a second. */
export const AGAIN = 6;

export class Coats {
  readonly tex: WebGLTexture;
  /** How many were painted last time. */
  painted = 0;
  /** Whether they are looked at from every side: else what looks north or down is never seen. */
  round = false;
  private readonly fbo: WebGLFramebuffer;
  private readonly room = new Room((COAT_ROWS * ROW) / BY);
  private readonly coats = new Map<object, Coat>();
  private readonly batch: Batch;
  /** Those asked for in this frame that are to be painted. */
  private readonly wanted: Coat[] = [];
  /** The first and the last row of the table with any of what is painted now. */
  private from = 0;
  private to = 0;
  private frame = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    store: Store,
  ) {
    this.batch = new Batch(gl, store, 1);
    this.tex = texture(gl, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16UI, ROW, COAT_ROWS);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
  }

  /** Everything is to be painted anew. */
  clear(): void {
    for (const who of [...this.coats.keys()]) this.drop(who);
  }

  /** Something is no more. */
  drop(who: object): void {
    const c = this.coats.get(who);
    if (!c) return;
    this.room.give(c.at / BY, places(c.h));
    this.coats.delete(who);
  }

  /** The coat of something that stands where `m` puts it, its shadow falling `slope` to both sides
   * for each block of height; null where there is no room for one. */
  of(who: object, h: Handle, m: Mat4, slope: Float32Array): Coat | null {
    let c = this.coats.get(who);
    if (c?.h !== h) {
      this.drop(who);
      const at = this.take(places(h));
      if (at < 0) return null;
      c = {
        h,
        m: m.slice(),
        at: at * BY,
        area: shadeOf(h, m, slope),
        done: false,
        due: 0,
        used: 0,
      };
      this.coats.set(who, c);
    }
    c.used = this.frame;
    if (c.due < Infinity) this.wanted.push(c);
    return c;
  }

  /** A run of places, whoever was not seen for longest giving up theirs. */
  private take(n: number): number {
    const { room, coats, frame } = this;
    let at = room.take(n);
    if (at >= 0) return at;
    const l = [...coats]
      .filter(([, c]) => c.used < frame - 1)
      .sort((a, b) => a[1].used - b[1].used);
    for (const [who] of l) {
      this.drop(who);
      if ((at = room.take(n)) >= 0) return at;
    }
    return -1;
  }

  /** The light on some stretch of level ground has changed: whatever gets some of that is to be painted
   * again by then. */
  spoil({ x0, y0, x1, y1 }: Area, due: number): void {
    for (const c of this.coats.values()) {
      const { area: a } = c;
      if (a.x1 > x0 && a.x0 < x1 && a.y1 > y0 && a.y0 < y1) c.due = Math.min(c.due, due);
    }
  }

  /**
   * Which of those that were asked for since the last time are to be painted: whoever has none yet, and
   * no more than so many of those that look another way by `now`, or else all of them. Whether there are any.
   */
  pick(known: Known, some: { now: number; most: number } | null): boolean {
    const { batch, wanted } = this;
    this.frame++;
    this.painted = 0;
    this.from = COAT_ROWS;
    this.to = 0;
    let again = 0;
    for (const c of wanted) {
      if (c.done && some && c.due > some.now) continue;
      const sure = known(c.area);
      if (c.done && (!sure || (some && again++ >= some.most))) continue;
      c.done = true;
      c.due = sure ? Infinity : 0;
      batch.may = PASS.coat;
      batch.own[0] = c.at - c.h.base;
      batch.draw(c.h, c.m);
      this.from = Math.min(this.from, Math.floor(c.at / ROW));
      this.to = Math.max(this.to, Math.floor((c.at + c.h.faces - 1) / ROW));
      this.painted++;
    }
    wanted.length = 0;
    return this.painted > 0;
  }

  /** Paint them, with their program, that is at work already. */
  paint(p: Program, things: number): void {
    const { gl, batch } = this;
    batch.group();
    batch.all(PASS.coat);
    const calls = batch.pick(PASS.coat, {
      at: [0.5, -1, 1],
      far: true,
      both: true,
      all: this.round,
    });
    batch.send(things);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, ROW, COAT_ROWS);
    // nothing but those rows: a phone that is not told of it fetches all of the table first, and puts all of it back
    gl.scissor(0, this.from, ROW, this.to - this.from + 1);
    sets(gl, gl.SCISSOR_TEST, true);
    sets(gl, gl.DEPTH_TEST, false);
    sets(gl, gl.CULL_FACE, false);
    batch.show(p, calls);
    sets(gl, gl.SCISSOR_TEST, false);
    batch.clear();
  }
}

const places = (h: Handle): number => Math.ceil(h.faces / BY) || 1;

/** Where on level ground the shadow of a thing falls. */
function shadeOf(h: Handle, m: Mat4, slope: Float32Array): Area {
  const [a, b, c] = h.middle;
  const half = (i: number): number =>
    Math.abs(m[i]!) * a + Math.abs(m[i + 4]!) * b + Math.abs(m[i + 8]!) * c;
  const mid = (i: number): number => m[i]! * a + m[i + 4]! * b + m[i + 8]! * c + m[i + 12]!;
  const high = mid(2);
  const x = mid(0) - high * slope[0]!;
  const y = mid(1) - high * slope[1]!;
  const w = half(0) + half(2) * Math.abs(slope[0]!) + 1;
  const d = half(1) + half(2) * Math.abs(slope[1]!) + 1;
  return { x0: x - w, y0: y - d, x1: x + w, y1: y + d };
}
