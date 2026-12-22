import { materialTable } from './materials';
import type { Mesh } from './mesher';
import { apply, lookAt, mul, normalize, ortho, perspective, type Mat4, type Vec3 } from './math';
import * as S from './shaders';

/**
 * Draws the world of blocks. A frame is: the sun's map (what stands in its light), the world from
 * straight above in small (what stands round a place and what colour it throws back), the picture
 * itself with smoothed edges, then the glow of what is bright and the last touch on the colours.
 */

/** A mesh that lies ready on the graphics chip. */
export interface Handle {
  readonly first: number;
  readonly count: number;
  /** Its middle and how far it reaches from there, in its own blocks: to leave out what is not seen. */
  readonly middle: Vec3;
  readonly reach: number;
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

const ROW = 2048;
/** The most rectangles in one draw call. */
const MOST = 1 << 15;
const FLOATS = 16;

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

  private readonly quadTex: WebGLTexture;
  private readonly faceTex: WebGLTexture;
  private readonly matTex: WebGLTexture;
  private quadRows = 0;
  private faceRows = 0;
  private quadTop = 0;
  private faceTop = 0;
  private readonly instances: WebGLBuffer;
  private readonly vao: WebGLVertexArrayObject;
  private readonly emptyVao: WebGLVertexArrayObject;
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
  private readonly queue = new Map<Handle, number[]>();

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
    this.quadTex = this.table();
    this.faceTex = this.table();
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
  upload(mesh: Mesh): Handle {
    const first = this.quadTop;
    const base = this.faceTop;
    this.quadTop += mesh.quadCount;
    this.faceTop += mesh.faceCount;
    this.quadRows = this.grow(this.quadTex, this.quadTop, this.quadRows, true);
    this.faceRows = this.grow(this.faceTex, this.faceTop, this.faceRows, false);
    const quads = mesh.quads.slice();
    for (let i = 2; i < quads.length; i += 4) quads[i] = quads[i]! + base;
    this.write(this.quadTex, first, quads, true);
    this.write(this.faceTex, base, mesh.faces, false);
    const [x, y, z] = mesh.size;
    return {
      first,
      count: mesh.quadCount,
      middle: [x / 2, y / 2, z / 2],
      reach: Math.hypot(x, y, z) / 2,
    };
  }

  /** Draw a mesh in this frame, where `m` puts it. `wear` is a material to wear instead of its own. */
  draw(h: Handle, m: Mat4, wear = 0, glow = 0): void {
    let list = this.queue.get(h);
    if (!list) this.queue.set(h, (list = []));
    list.push(m[0]!, m[4]!, m[8]!, m[12]!, m[1]!, m[5]!, m[9]!, m[13]!);
    list.push(m[2]!, m[6]!, m[10]!, m[14]!, wear, glow, 0, 0);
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
      perspective(cam.lens, aspect, cam.away * 0.15, cam.away * 4),
      lookAt(eye, cam.at, [0, 0, 1]),
    );
    return { eye, vp };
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

    const batches = this.lay();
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
    this.run(p, batches);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.over.fbo);
    gl.viewport(0, 0, this.over.w, this.over.h);
    gl.clearColor(0.2, 0.3, 0.12, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    p = this.program('over', S.BLOCK_VS, S.OVER_FS);
    gl.uniformMatrix4fv(this.at(p, 'u_vp'), false, overVP);
    gl.uniform3f(this.at(p, 'u_sun'), ...this.sun);
    gl.uniform1f(this.at(p, 'u_top'), TOP);
    this.run(p, batches);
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
    this.run(p, batches);

    this.finish(w, h);
    this.queue.clear();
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

  /** Every instance of this frame in one buffer, and where each mesh's own lie in it. */
  private lay(): { h: Handle; from: number; n: number }[] {
    const { gl } = this;
    let total = 0;
    for (const l of this.queue.values()) total += l.length;
    const all = new Float32Array(total);
    const out: { h: Handle; from: number; n: number }[] = [];
    let o = 0;
    for (const [h, l] of this.queue) {
      all.set(l, o);
      out.push({ h, from: o / FLOATS, n: l.length / FLOATS });
      o += l.length;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.bufferData(gl.ARRAY_BUFFER, all, gl.STREAM_DRAW);
    return out;
  }

  private run(p: WebGLProgram, batches: readonly { h: Handle; from: number; n: number }[]): void {
    const { gl } = this;
    this.bind(0, this.quadTex);
    this.bind(1, this.faceTex);
    this.bind(2, this.matTex);
    gl.uniform1i(this.at(p, 'u_quads'), 0);
    gl.uniform1i(this.at(p, 'u_faces'), 1);
    gl.uniform1i(this.at(p, 'u_mats'), 2);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    for (const { h, from, n } of batches) {
      if (!h.count) continue;
      for (let i = 0; i < 4; i++)
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, (from * FLOATS + i * 4) * 4);
      // the list of corners is only so long: a big mesh goes in pieces
      for (let q = 0; q < h.count; q += MOST) {
        gl.uniform1i(this.at(p, 'u_first'), h.first + q);
        const some = Math.min(MOST, h.count - q) * 6;
        gl.drawElementsInstanced(gl.TRIANGLES, some, gl.UNSIGNED_INT, 0, n);
      }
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

  /** Make a table long enough for `n` entries, keeping what is in it. Gives back its rows. */
  private grow(tex: WebGLTexture, n: number, rows: number, wide: boolean): number {
    if (n <= rows * ROW) return rows;
    const { gl } = this;
    const next = Math.max(64, rows);
    let r = next;
    while (n > r * ROW) r *= 2;
    const old = rows ? this.read(tex, rows, wide) : null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (wide)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA32UI,
        ROW,
        r,
        0,
        gl.RGBA_INTEGER,
        gl.UNSIGNED_INT,
        null,
      );
    else
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8UI,
        ROW,
        r,
        0,
        gl.RGBA_INTEGER,
        gl.UNSIGNED_BYTE,
        null,
      );
    if (old) this.write(tex, 0, old, wide);
    return r;
  }

  private read(tex: WebGLTexture, rows: number, wide: boolean): Uint32Array | Uint8Array {
    const { gl } = this;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    // both kinds of table are read as whole numbers of 32 bits, the only size every phone gives back
    const out = new Uint32Array(ROW * rows * 4);
    gl.readPixels(0, 0, ROW, rows, gl.RGBA_INTEGER, gl.UNSIGNED_INT, out);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    return wide ? out : Uint8Array.from(out);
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
