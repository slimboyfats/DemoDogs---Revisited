import { materialTable } from './materials';
import { facing, lit, sidesOf, stretches, type Sides } from './facing';
import type { Mesh } from './mesher';
import { apply, lookAt, mul, normalize, ortho, perspective, type Mat4, type Vec3 } from './math';
import { Room } from './room';
import * as S from './shaders';

/**
 * Draws the world of blocks. A frame is: the sun's map (what stands in its light), the world from
 * straight above in small (what stands round a place and what colour it throws back), the picture
 * itself with smoothed edges, then the glow of what is bright and the last touch on the colours.
 */

/** A mesh that lies ready on the graphics chip. */
export interface Handle {
  readonly page: Page;
  readonly first: number;
  readonly count: number;
  /** Where the rectangles of each of its sides begin. */
  readonly sides: Sides;
  /** Where its faces lie, and how many. */
  readonly base: number;
  readonly faces: number;
  /** Its middle and how far it reaches from there, in its own blocks: to leave out what is not seen. */
  readonly middle: Vec3;
  readonly reach: number;
  /** Which pictures of a frame it is in: `PASS`, added up. */
  readonly passes: number;
}

/**
 * Two tables on the graphics chip, one of rectangles and one of faces, with room for many meshes.
 * There are as many pages as it takes: a mesh that changes only touches its own, and what was
 * thrown away makes room for the next.
 */
interface Page {
  readonly quadTex: WebGLTexture;
  readonly faceTex: WebGLTexture;
  readonly quads: Room;
  readonly faces: Room;
}

/** What a mesh is drawn into: the picture, the sun's map, the world from above. */
export const PASS = { picture: 1, sun: 2, above: 4, all: 7 } as const;

/** One mesh's instances of a frame, sixteen numbers each. The room is kept from frame to frame. */
interface Batch {
  readonly h: Handle;
  list: Float32Array;
  n: number;
}

/** A run of one mesh's instances in the buffer of a frame. */
interface Run {
  readonly h: Handle;
  readonly from: number;
  readonly n: number;
  /** Which of its sides are drawn. */
  readonly bits: number;
}

export interface Camera {
  /** The place on the ground the picture is about. */
  readonly at: Vec3;
  /** How far the eye is from it, in blocks. */
  readonly away: number;
  /** How steeply it looks down, in radians: a quarter turn is straight down. */
  readonly tilt: number;
  /** Which way the picture faces: 0 looks along +y. */
  readonly heading?: number;
  /** The lens: how much it takes in up and down, in radians. */
  readonly lens: number;
}

/** The planes that shut in what a matrix shows: left, right, bottom, top, near. */
function sides(m: Mat4): number[][] {
  const row = (i: number): number[] => [m[i]!, m[4 + i]!, m[8 + i]!, m[12 + i]!];
  const w = row(3);
  return [
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [2, 1],
  ].map(([i, sign]) => {
    const r = row(i!).map((v, k) => w[k]! + v * sign!);
    const l = Math.hypot(r[0]!, r[1]!, r[2]!);
    return r.map((v) => v / l);
  });
}

/** A stretch of the ground. */
export interface Area {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

const ROW = 2048;
/** Rows of a page's two tables. */
const PAGE = { quads: 64, faces: 256 } as const;
/** The most rectangles in one draw call. */
const MOST = 1 << 15;
const FLOATS = 16;
const UP: Vec3 = [0, 0, 1];
/** How far under the road a shadow can still fall: the deepest hole. */
const BELOW = 12;
/** Numbers to a see-through cube: place and size, colour and thickness, turn and tip. */
const SOFT = 10;

interface Target {
  readonly fbo: WebGLFramebuffer;
  readonly tex: WebGLTexture;
  readonly w: number;
  readonly h: number;
}

export interface Options {
  /** The sun's map, texels a side. */
  readonly shadow?: number;
  readonly samples?: number;
}

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  sun: Vec3 = normalize([-0.62, -0.42, 0.95]);
  /** How far from the middle of the picture the sun's map and the one from above reach, in blocks. */
  range = 420;

  private readonly pages: Page[] = [];
  private readonly matTex: WebGLTexture;
  private readonly instances: WebGLBuffer;
  private readonly vao: WebGLVertexArrayObject;
  private readonly emptyVao: WebGLVertexArrayObject;
  private readonly softVao: WebGLVertexArrayObject;
  private readonly softBuffer: WebGLBuffer;
  private softList = new Float32Array(SOFT * 256);
  private softRoom = new Float32Array(0);
  private softCount = 0;
  private readonly programs = new Map<
    string,
    { p: WebGLProgram; at: Map<string, WebGLUniformLocation | null> }
  >();
  private readonly shadowFbo: WebGLFramebuffer;
  private readonly shadowTex: WebGLTexture;
  private readonly shadowSize: number;
  private readonly over: Target;
  private readonly samples: number;
  private main: {
    fbo: WebGLFramebuffer;
    color: WebGLRenderbuffer;
    depth: WebGLRenderbuffer;
  } | null = null;
  private scene: Target | null = null;
  private bloom: Target[] = [];
  private readonly queue = new Map<Handle, Batch>();
  /** What the last frame came to, over all its passes. */
  drawn = { rectangles: 0, calls: 0, sun: 0, above: 0 };
  private room = new Float32Array(FLOATS * 1024);

  constructor(
    readonly canvas: HTMLCanvasElement,
    options: Options = {},
  ) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('This phone cannot run WebGL2.');
    gl.getExtension('EXT_color_buffer_float');
    this.gl = gl;
    this.shadowSize = options.shadow ?? 2048;
    this.samples = Math.min(options.samples ?? 4, gl.getParameter(gl.MAX_SAMPLES) as number);
    this.matTex = this.table();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, 2, 0, gl.RGBA, gl.FLOAT, materialTable());

    this.instances = gl.createBuffer();
    this.vao = gl.createVertexArray();
    this.emptyVao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    const index = new Uint32Array(MOST * 6);
    for (let q = 0; q < MOST; q++)
      index.set(
        [0, 1, 2, 0, 2, 3].map((k) => q * 4 + k),
        q * 6,
      );
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    this.softVao = gl.createVertexArray();
    this.softBuffer = gl.createBuffer();
    gl.bindVertexArray(this.softVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.softBuffer);
    for (const [i, size, at] of [
      [0, 4, 0],
      [1, 4, 4],
      [2, 2, 8],
    ] as const) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, SOFT * 4, at * 4);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);

    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize);
    this.smooth(gl.LINEAR, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);

    const OVER = 512;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, OVER, OVER);
    this.smooth(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, OVER, OVER);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    this.over = { fbo, tex, w: OVER, h: OVER };
  }

  /** Put a mesh on the graphics chip. */
  upload(mesh: Mesh, passes: number = PASS.all): Handle {
    const { quadCount: count, faceCount: faces } = mesh;
    let page: Page | null = null;
    let first = 0;
    let base = 0;
    for (const p of this.pages) {
      first = p.quads.take(count || 1);
      if (first < 0) continue;
      base = p.faces.take(faces || 1);
      if (base >= 0) {
        page = p;
        break;
      }
      p.quads.give(first, count || 1);
    }
    if (!page) {
      page = this.page(count, faces);
      first = page.quads.take(count || 1);
      base = page.faces.take(faces || 1);
    }
    if (count) {
      const quads = mesh.quads.slice();
      for (let i = 2; i < quads.length; i += 4) quads[i] = quads[i]! + base;
      this.write(page.quadTex, first, quads, true);
      this.write(page.faceTex, base, mesh.faces, false);
    }
    const [x, y, z] = mesh.size;
    return {
      page,
      first,
      count,
      sides: sidesOf(mesh.quads),
      base,
      faces,
      middle: [x / 2, y / 2, z / 2],
      reach: Math.hypot(x, y, z) / 2,
      passes,
    };
  }

  /** Forget a mesh: its place goes to the next one. Nothing may draw it after this. */
  release(h: Handle): void {
    h.page.quads.give(h.first, h.count || 1);
    h.page.faces.give(h.base, h.faces || 1);
    this.queue.delete(h);
  }

  /** How many rectangles there is room for, and how many of those places are taken. */
  get held(): { room: number; taken: number } {
    let room = 0;
    let left = 0;
    for (const { quads } of this.pages) {
      room += quads.size;
      left += quads.left;
    }
    return { room, taken: room - left };
  }

  /** Another page, with room for a mesh that is bigger than most if there is one. */
  private page(count: number, faces: number): Page {
    const { gl } = this;
    const quadRows = Math.max(PAGE.quads, Math.ceil(count / ROW));
    const faceRows = Math.max(PAGE.faces, Math.ceil(faces / ROW));
    const quadTex = this.table();
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, ROW, quadRows);
    const faceTex = this.table();
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8UI, ROW, faceRows);
    const p = {
      quadTex,
      faceTex,
      quads: new Room(quadRows * ROW),
      faces: new Room(faceRows * ROW),
    };
    this.pages.push(p);
    return p;
  }

  /** Draw a mesh in this frame, where `m` puts it. `wear` is a material to wear instead of its own. */
  draw(h: Handle, m: Mat4, wear = 0, glow = 0): void {
    let b = this.queue.get(h);
    if (!b) this.queue.set(h, (b = { h, list: new Float32Array(FLOATS * 4), n: 0 }));
    let o = b.n * FLOATS;
    if (o === b.list.length) {
      const more = new Float32Array(o * 2);
      more.set(b.list);
      b.list = more;
    }
    const l = b.list;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) l[o++] = m[r + c * 4]!;
    l[o++] = wear;
    l[o] = glow;
    b.n++;
  }

  /** A see-through cube in this frame, for smoke and dust. `color` is light, not paint: linear. */
  soft(at: Vec3, size: number, color: Vec3, thick: number, turn: number, tip: number): void {
    const o = this.softCount * SOFT;
    if (o === this.softList.length) {
      const more = new Float32Array(o * 2);
      more.set(this.softList);
      this.softList = more;
    }
    this.softList.set(at, o);
    this.softList[o + 3] = size;
    this.softList.set(color, o + 4);
    this.softList[o + 7] = thick;
    this.softList[o + 8] = turn;
    this.softList[o + 9] = tip;
    this.softCount++;
  }

  /** The see-through cubes over the finished picture, the furthest first. */
  private drawSoft(vp: Mat4, sunVP: Mat4, texel: number, eye: Vec3): void {
    const n = this.softCount;
    this.softCount = 0;
    if (!n) return;
    const { gl, softList: l } = this;
    const order = Array.from({ length: n }, (_, i) => i);
    const far = order.map((i) =>
      Math.hypot(l[i * SOFT]! - eye[0], l[i * SOFT + 1]! - eye[1], l[i * SOFT + 2]! - eye[2]),
    );
    order.sort((a, b) => far[b]! - far[a]!);
    if (this.softRoom.length < n * SOFT) this.softRoom = new Float32Array(n * SOFT * 2);
    order.forEach((from, to) => {
      this.softRoom.set(l.subarray(from * SOFT, (from + 1) * SOFT), to * SOFT);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.softBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.softRoom.subarray(0, n * SOFT), gl.STREAM_DRAW);
    const p = this.program('soft', S.SOFT_VS, S.SOFT_FS);
    gl.uniformMatrix4fv(this.at(p, 'u_vp'), false, vp);
    gl.uniform3f(this.at(p, 'u_sun'), ...this.sun);
    gl.uniformMatrix4fv(this.at(p, 'u_shadowVP'), false, sunVP);
    gl.uniform1f(this.at(p, 'u_shadowTexel'), texel);
    this.bind(4, this.shadowTex);
    gl.uniform1i(this.at(p, 'u_shadow'), 4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(this.softVao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  /** Where the eye is, and the matrix that puts the world on the screen. */
  view(cam: Camera, aspect: number): { eye: Vec3; vp: Mat4 } {
    const a = cam.heading ?? 0;
    const flat = Math.cos(cam.tilt) * cam.away;
    const eye: Vec3 = [
      cam.at[0] - Math.sin(a) * flat,
      cam.at[1] - Math.cos(a) * flat,
      cam.at[2] + Math.sin(cam.tilt) * cam.away,
    ];
    const vp = mul(
      perspective(cam.lens, aspect, cam.away * 0.3, cam.away * 2.4),
      lookAt(eye, cam.at, [0, 0, 1]),
    );
    return { eye, vp };
  }

  /** The name of the chip that draws, as far as the browser tells it. */
  get chip(): string {
    const { gl } = this;
    const more = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  /** The stretch of level ground a camera shows, its corners taken in. */
  shows(cam: Camera): Area {
    const aspect = this.canvas.width / this.canvas.height;
    const { eye } = this.view(cam, aspect);
    const a = cam.heading ?? 0;
    const up = Math.tan(cam.lens / 2);
    const [c, s] = [Math.cos(cam.tilt), Math.sin(cam.tilt)];
    const xs: number[] = [];
    const ys: number[] = [];
    for (const v of [-up, up])
      for (const h of [-up * aspect, up * aspect]) {
        // the ray through a corner of the picture, down to the ground; a level one goes far, not for ever
        const ahead = c + s * v;
        const t = eye[2] / Math.max(s - c * v, 0.15);
        xs.push(eye[0] + (Math.sin(a) * ahead + Math.cos(a) * h) * t);
        ys.push(eye[1] + (Math.cos(a) * ahead - Math.sin(a) * h) * t);
      }
    return {
      x0: Math.min(...xs),
      y0: Math.min(...ys),
      x1: Math.max(...xs),
      y1: Math.max(...ys),
    };
  }

  /** Draw everything handed over since the last frame, and forget it. */
  frame(cam: Camera): void {
    const { gl } = this;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.fit(w, h);
    const { eye, vp } = this.view(cam, w / h);
    const R = this.range;

    // the sun's map, moved by whole texels so that shadows do not crawl as the picture moves
    const texel = (2 * R) / this.shadowSize;
    const from: Vec3 = [
      cam.at[0] + this.sun[0] * R * 2,
      cam.at[1] + this.sun[1] * R * 2,
      cam.at[2] + this.sun[2] * R * 2,
    ];
    const look = lookAt(from, cam.at, [0, 1, 0]);
    const origin = apply(look, [0, 0, 0]);
    const sx = origin[0] - Math.round(origin[0] / texel) * texel;
    const sy = origin[1] - Math.round(origin[1] / texel) * texel;
    const sunVP = mul(ortho(-R + sx, R + sx, -R + sy, R + sy, R * 0.2, R * 4), look);

    // the one from above, likewise
    const step = (2 * R) / this.over.w;
    const ox = Math.round((cam.at[0] - R) / step) * step;
    const oy = Math.round((cam.at[1] - R) / step) * step;
    const TOP = 128;
    const overVP = mul(
      ortho(ox, ox + 2 * R, oy, oy + 2 * R, 1, 600),
      lookAt([0, 0, 500], [0, 0, 0], [0, 1, 0]),
    );

    const { seen, sunlit, above } = this.lay(vp, eye, sunVP, cam.at, R);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    let p = this.program('depth', S.BLOCK_VS, S.DEPTH_FS);
    gl.uniformMatrix4fv(this.at(p, 'u_vp'), false, sunVP);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    this.run(p, sunlit);
    this.drawn.sun = this.drawn.rectangles;
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.over.fbo);
    gl.viewport(0, 0, this.over.w, this.over.h);
    gl.clearColor(0.2, 0.3, 0.12, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    p = this.program('over', S.BLOCK_VS, S.OVER_FS);
    gl.uniformMatrix4fv(this.at(p, 'u_vp'), false, overVP);
    gl.uniform3f(this.at(p, 'u_sun'), ...this.sun);
    gl.uniform1f(this.at(p, 'u_top'), TOP);
    this.run(p, above);
    this.drawn.above = this.drawn.rectangles - this.drawn.sun;
    this.bind(3, this.over.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.main!.fbo);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.62, 0.78, 0.95, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    p = this.program('block', S.BLOCK_VS, S.BLOCK_FS);
    gl.uniformMatrix4fv(this.at(p, 'u_vp'), false, vp);
    gl.uniform3f(this.at(p, 'u_sun'), ...this.sun);
    gl.uniform3f(this.at(p, 'u_eye'), ...eye);
    gl.uniformMatrix4fv(this.at(p, 'u_shadowVP'), false, sunVP);
    gl.uniform1f(this.at(p, 'u_shadowTexel'), texel);
    gl.uniform4f(this.at(p, 'u_overAt'), ox, oy, 1 / (2 * R), TOP);
    this.bind(4, this.shadowTex);
    gl.uniform1i(this.at(p, 'u_over'), 3);
    gl.uniform1i(this.at(p, 'u_shadow'), 4);
    this.run(p, seen);
    this.drawSoft(vp, sunVP, texel, eye);

    this.finish(w, h);
    for (const b of this.queue.values()) b.n = 0;
  }

  private finish(w: number, h: number): void {
    const { gl } = this;
    const scene = this.scene!;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.main!.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.fbo);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.emptyVao);
    let p = this.program('bright', S.SCREEN_VS, S.BRIGHT_FS);
    let src = scene;
    for (const [i, t] of this.bloom.entries()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.viewport(0, 0, t.w, t.h);
      this.bind(0, src.tex);
      gl.uniform1i(this.at(p, 'u_src'), 0);
      gl.uniform2f(this.at(p, 'u_step'), 1 / src.w, 1 / src.h);
      gl.uniform1f(this.at(p, 'u_keep'), i === 0 ? 1.15 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      src = t;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    p = this.program('final', S.SCREEN_VS, S.FINAL_FS);
    this.bind(0, scene.tex);
    this.bind(1, this.bloom[2]!.tex);
    this.bind(2, this.bloom[4]!.tex);
    gl.uniform1i(this.at(p, 'u_src'), 0);
    gl.uniform1i(this.at(p, 'u_bloom1'), 1);
    gl.uniform1i(this.at(p, 'u_bloom2'), 2);
    gl.uniform2f(this.at(p, 'u_texel'), 1 / w, 1 / h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  /**
   * The instances of this frame in one buffer: those in the picture, those the sun's map takes in,
   * those the world from above does. What is in none of them is left out.
   */
  private lay(
    vp: Mat4,
    eye: Vec3,
    sunVP: Mat4,
    at: Vec3,
    range: number,
  ): { seen: Run[]; sunlit: Run[]; above: Run[] } {
    const { gl } = this;
    const all = [...this.queue.values()].filter((b) => b.n > 0 && b.h.count > 0);
    // the ground last: most of it lies behind what stands on it
    all.sort(
      (a, b) =>
        b.h.passes - a.h.passes || this.pages.indexOf(a.h.page) - this.pages.indexOf(b.h.page),
    );
    let total = 0;
    for (const b of all) total += b.n * 3;
    if (this.room.length < total * FLOATS) this.room = new Float32Array(total * FLOATS * 1.5);
    const { room } = this;
    let o = 0;
    const [ux, uy, uz] = this.sun;
    const picture = sides(vp);
    const pick = (pass: number, planes: readonly (readonly number[])[]): Run[] => {
      const out: Run[] = [];
      for (const { h, list, n } of all) {
        if (!(h.passes & pass)) continue;
        const from = o;
        let bits = 0;
        const [mx, my, mz] = h.middle;
        for (let i = 0; i < n; i++) {
          const k = i * FLOATS;
          const x = list[k]! * mx + list[k + 1]! * my + list[k + 2]! * mz + list[k + 3]!;
          const y = list[k + 4]! * mx + list[k + 5]! * my + list[k + 6]! * mz + list[k + 7]!;
          const z = list[k + 8]! * mx + list[k + 9]! * my + list[k + 10]! * mz + list[k + 11]!;
          const size = Math.max(
            Math.hypot(list[k]!, list[k + 4]!, list[k + 8]!),
            Math.hypot(list[k + 1]!, list[k + 5]!, list[k + 9]!),
            Math.hypot(list[k + 2]!, list[k + 6]!, list[k + 10]!),
          );
          const edge = -h.reach * size;
          let inside = true;
          for (const p of planes)
            if (p[0]! * x + p[1]! * y + p[2]! * z + p[3]! < edge) {
              inside = false;
              break;
            }
          // the way its shadow falls, down to the ground: it only counts if that comes into the picture
          if (inside && pass === PASS.sun) {
            const down = Math.max(z + BELOW, 0) / uz;
            for (const p of picture) {
              const here = p[0]! * x + p[1]! * y + p[2]! * z + p[3]!;
              const there = here - (p[0]! * ux + p[1]! * uy + p[2]! * uz) * down;
              if (here < edge && there < edge) {
                inside = false;
                break;
              }
            }
          }
          if (!inside) continue;
          bits |=
            pass === PASS.picture
              ? facing(list, k, h.middle, eye[0] - x, eye[1] - y, eye[2] - z)
              : lit(list, k, pass === PASS.sun ? this.sun : UP);
          for (let j = 0; j < FLOATS; j++) room[o * FLOATS + j] = list[k + j]!;
          o++;
        }
        if (o > from) out.push({ h, from, n: o - from, bits });
      }
      return out;
    };
    const seen = pick(PASS.picture, picture);
    const sunlit = pick(PASS.sun, sides(sunVP).slice(0, 4));
    const above = pick(PASS.above, [
      [1, 0, 0, range - at[0]],
      [-1, 0, 0, range + at[0]],
      [0, 1, 0, range - at[1]],
      [0, -1, 0, range + at[1]],
    ]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.bufferData(gl.ARRAY_BUFFER, room.subarray(0, o * FLOATS), gl.STREAM_DRAW);
    this.drawn = { rectangles: 0, calls: 0, sun: 0, above: 0 };
    return { seen, sunlit, above };
  }

  private run(p: WebGLProgram, batches: readonly Run[]): void {
    const { gl } = this;
    this.bind(2, this.matTex);
    gl.uniform1i(this.at(p, 'u_quads'), 0);
    gl.uniform1i(this.at(p, 'u_faces'), 1);
    gl.uniform1i(this.at(p, 'u_mats'), 2);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    let page: Page | null = null;
    for (const { h, from, n, bits } of batches) {
      if (!h.count) continue;
      if (h.page !== page) {
        ({ page } = h);
        this.bind(0, page.quadTex);
        this.bind(1, page.faceTex);
      }
      for (let i = 0; i < 4; i++)
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, (from * FLOATS + i * 4) * 4);
      // the list of corners is only so long: a big mesh goes in pieces
      stretches(h.sides, bits, (at, much) => {
        for (let q = 0; q < much; q += MOST) {
          gl.uniform1i(this.at(p, 'u_first'), h.first + at + q);
          const some = Math.min(MOST, much - q);
          gl.drawElementsInstanced(gl.TRIANGLES, some * 6, gl.UNSIGNED_INT, 0, n);
          this.drawn.rectangles += some * n;
          this.drawn.calls++;
        }
      });
    }
    gl.bindVertexArray(null);
  }

  private fit(w: number, h: number): void {
    if (this.scene?.w === w && this.scene.h === h) return;
    const { gl } = this;
    if (this.main) {
      gl.deleteFramebuffer(this.main.fbo);
      gl.deleteRenderbuffer(this.main.color);
      gl.deleteRenderbuffer(this.main.depth);
    }
    for (const t of [this.scene, ...this.bloom])
      if (t) {
        gl.deleteFramebuffer(t.fbo);
        gl.deleteTexture(t.tex);
      }
    const fbo = gl.createFramebuffer();
    const color = gl.createRenderbuffer();
    const depth = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.bindRenderbuffer(gl.RENDERBUFFER, color);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.R11F_G11F_B10F, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    this.main = { fbo, color, depth };
    this.scene = this.target(w, h);
    this.bloom = [2, 4, 8, 16, 32].map((d) =>
      this.target(Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d))),
    );
  }

  private target(w: number, h: number): Target {
    const { gl } = this;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, w, h);
    this.smooth(gl.LINEAR, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fbo, tex, w, h };
  }

  private table(): WebGLTexture {
    const { gl } = this;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    this.smooth(gl.NEAREST, gl.NEAREST);
    return t;
  }

  private smooth(min: number, mag: number): void {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private bind(unit: number, tex: WebGLTexture): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
  }

  /** Write entries into a table from the `at`th on, over as many rows as they take. */
  private write(
    tex: WebGLTexture,
    at: number,
    data: Uint32Array | Uint8Array,
    wide: boolean,
  ): void {
    const { gl } = this;
    const type = wide ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    let from = 0;
    const n = data.length / 4;
    while (from < n) {
      const x = (at + from) % ROW;
      const y = Math.floor((at + from) / ROW);
      const whole = x === 0 ? Math.floor((n - from) / ROW) : 0;
      const w = whole ? ROW : Math.min(ROW - x, n - from);
      const h = whole || 1;
      const part = data.subarray(from * 4, (from + w * h) * 4);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA_INTEGER, type, part);
      from += w * h;
    }
  }

  private program(name: string, vs: string, fs: string): WebGLProgram {
    const { gl } = this;
    let e = this.programs.get(name);
    if (!e) {
      const p = gl.createProgram();
      for (const [type, src] of [
        [gl.VERTEX_SHADER, vs],
        [gl.FRAGMENT_SHADER, fs],
      ] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
          throw new Error(`${name}: ${gl.getShaderInfoLog(s) ?? ''}`);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(`${name}: ${gl.getProgramInfoLog(p) ?? ''}`);
      e = { p, at: new Map() };
      this.programs.set(name, e);
    }
    gl.useProgram(e.p);
    this.current = e;
    return e.p;
  }

  private current: { p: WebGLProgram; at: Map<string, WebGLUniformLocation | null> } | null = null;

  private at(p: WebGLProgram, name: string): WebGLUniformLocation | null {
    const { at } = this.current!;
    let l = at.get(name);
    if (l === undefined) at.set(name, (l = this.gl.getUniformLocation(p, name)));
    return l;
  }
}
