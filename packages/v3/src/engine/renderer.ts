import type { Area } from './area';
import { pow } from './exact';
import { facing, lit, stretches } from './facing';
import { Marks } from './marks';
import { bind, colorTarget, depthTarget, drop, Program, texture, type Target } from './gl';
import { lights, NOON, type Light } from './light';
import { linear, M, materialOf, materialTable } from './materials';
import type { Mesh } from './mesher';
import { lookAt, mul, perspective, type Mat4, type Vec3 } from './math';
import * as S from './shaders';
import { PASS, Store, type Handle } from './store';
import { Swarm } from './swarm';

export type { Area } from './area';
export { PASS, type Handle } from './store';

/**
 * Draws the world of blocks. A frame is: the sun's map (what stands in its light), the world from
 * straight above in small (what stands round a place and what colour it throws back), then the
 * picture itself, straight to the screen.
 */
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

export interface Options {
  /** The sun's map: as many points as a square of this side has. */
  readonly shadow?: number;
  /** Smooth the edges of things. */
  readonly smooth?: boolean;
}

/** The browser's way to take many draws in one call, where it has one. */
interface Many {
  multiDrawElementsInstancedWEBGL(
    mode: number,
    counts: Int32Array,
    countsAt: number,
    type: number,
    offsets: Int32Array,
    offsetsAt: number,
    instances: Int32Array,
    instancesAt: number,
    draws: number,
  ): void;
}

/** How far under the road a shadow can still fall. */
const BELOW = 12;
/** Numbers to a thing that is drawn: three rows of its matrix. */
const FLOATS = 12;
/** Points across the table of things, rows at its head for where each draw's things begin. */
const WIDE = 768;
const HEAD = 2;
const DRAWS = WIDE * HEAD;
/** The ground from above: points a side, blocks to a point, and points a side of one square. */
const FAR = { size: 512, step: 4, square: 16 } as const;
const SLOTS = FAR.size / FAR.square;
const AROUND = FAR.size * FAR.step;

/** What draws things of blocks. */
type Blocks = 'block' | 'sun' | 'above' | 'pane';

/** Which unit each texture is on, the same in every program. */
const UNIT = {
  u_quads: 0,
  u_faces: 1,
  u_mats: 2,
  u_things: 3,
  u_shadow: 4,
  u_over: 5,
  u_round: 6,
  u_far: 7,
} as const;

/** The mark of what has a hole cut into it, beside the passes it is seen in. */
const CUT = 128;
/** How far down the picture what stands before a place may be. */
const VEIL = 170;

/** A run of draws out of one page. */
interface Run {
  readonly quadTex: WebGLTexture;
  readonly faceTex: WebGLTexture;
  readonly first: number;
  n: number;
}

/** What one pass takes in: what is whole, and what has a hole in it. */
type Picked = readonly [readonly Run[], readonly Run[]];

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  /** Towards the sun, and the light of the day as the shaders are given it. */
  private sun: Vec3 = NOON.from;
  /** How high the tallest thing is that throws a shadow. */
  private high = 110;
  private day = lights(NOON);
  private earth = new Float32Array(12);
  /** What the last frame came to, over all its passes. */
  drawn = { rectangles: 0, calls: 0, sun: 0, above: 0 };
  /** How solid cubes, smoke and glow are handed over. */
  readonly cubes: Swarm;
  readonly softs: Swarm;
  readonly halos: Swarm;
  /** What tyres have left on the ground: these stay until they are cleared. */
  readonly marks = new Marks();
  /** Whether what is handed over now is up in the air: it throws its shadow, but what is under it
   * is not dark because of it. */
  aloft = false;
  /** A place that is to be seen whatever stands before it, and how wide a hole that takes. */
  readonly hole = { x: 0, y: 0, z: 0, r: 0 };
  /** Whether what is handed over now has that hole cut into it. */
  cut = false;

  private readonly store: Store;
  private readonly many: Many | null;
  private readonly matTex: WebGLTexture;
  private readonly farTex: WebGLTexture;
  private readonly farOwner = new Float64Array(SLOTS * SLOTS).fill(NaN);
  private readonly emptyVao: WebGLVertexArrayObject;
  private readonly vao: WebGLVertexArrayObject;
  private readonly index: WebGLBuffer;
  private indexed = 0;
  private readonly programs: Record<
    Blocks | 'far' | 'round' | 'mark' | 'cube' | 'cubeSun' | 'soft' | 'halo',
    Program
  >;
  /** The same for what has a hole in it. They leave points out, which costs a phone much, so
   * nothing else is drawn with them. */
  private readonly holed: Record<Blocks, Program>;
  private shadow: Target | null = null;
  private over: Target | null = null;
  private round: Target | null = null;
  private shape = '';
  private readonly shadowSize: number;

  // everything that is drawn this frame: its matrix, its middle and how far it reaches from there
  private count = 0;
  /** Whether any of it has a hole in it. */
  private cuts = false;
  private room = 1024;
  private things = new Float32Array(this.room * FLOATS);
  private middles = new Float32Array(this.room * 4);
  /** How far it leans over, for each block it is high. */
  private leans = new Float32Array(this.room * 2);
  private next = new Int32Array(this.room);
  /** Which passes it may be seen in, and which it is. */
  private may = new Uint8Array(this.room);
  private seen = new Uint8Array(this.room);
  private readonly used: Handle[] = [];
  // the table of things as it goes to the chip, and the draws of all the passes
  private table = new Float32Array(WIDE * 4 * (HEAD + 8));
  private readonly tables: { tex: WebGLTexture; rows: number }[] = [];
  private turn = 0;
  private laid = 0;
  private draws = 0;
  private readonly counts = new Int32Array(DRAWS);
  private readonly offsets = new Int32Array(DRAWS);
  private readonly instances = new Int32Array(DRAWS);
  private readonly stretch = new Int32Array(8);

  constructor(
    readonly canvas: HTMLCanvasElement,
    options: Options = {},
  ) {
    const gl = canvas.getContext('webgl2', {
      antialias: options.smooth ?? true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('This phone cannot run WebGL2.');
    this.gl = gl;
    this.many = gl.getExtension('WEBGL_multi_draw') as Many | null;
    this.shadowSize = options.shadow ?? 1792;
    const many = this.many !== null;
    // all of them set to work at once: most phones build them side by side
    const make = (name: string, vs: string, fs: string): Program =>
      new Program(gl, name, vs, fs, UNIT);
    const blocks = (cut: boolean): Record<Blocks, Program> => ({
      block: make('block', S.blockVS(many, cut), S.blockFS(cut)),
      sun: make('sun', S.sunVS(many, cut), S.depthFS(cut)),
      above: make('above', S.aboveVS(many, cut), S.aboveFS(cut)),
      pane: make('pane', S.blockVS(many, cut), S.paneFS(cut)),
    });
    this.programs = {
      ...blocks(false),
      far: make('far', S.SHEET_VS, S.FAR_FS),
      round: make('round', S.SHEET_VS, S.ROUND_FS),
      mark: make('mark', S.MARK_VS, S.MARK_FS),
      cube: make('cube', S.CUBE_VS, S.CUBE_FS),
      cubeSun: make('cubeSun', S.CUBE_SUN_VS, S.depthFS()),
      soft: make('soft', S.SOFT_VS, S.SOFT_FS),
      halo: make('halo', S.HALO_VS, S.HALO_FS),
    };
    this.holed = blocks(true);
    this.store = new Store(gl);
    this.place(NOON, 110, M.asphalt, M.rubber, M.sand, M.dirt);
    this.cubes = new Swarm(gl);
    this.softs = new Swarm(gl);
    this.halos = new Swarm(gl);

    this.matTex = texture(gl, gl.NEAREST);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      256,
      2,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      materialTable(),
    );
    this.farTex = texture(gl, gl.LINEAR, gl.LINEAR, gl.REPEAT);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, FAR.size, FAR.size);
    for (let i = 0; i < 3; i++) this.tables.push({ tex: texture(gl, gl.NEAREST), rows: 0 });

    this.emptyVao = gl.createVertexArray();
    this.vao = gl.createVertexArray();
    this.index = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
    gl.bindVertexArray(null);
  }

  /** The corners of every rectangle a page has room for, so that a draw can begin at any of them. */
  private corners(most: number): void {
    if (this.indexed >= most) return;
    const { gl } = this;
    const l = new Uint32Array(most * 6);
    for (let q = 0, o = 0, c = 0; q < most; q++, c += 4) {
      l[o++] = c;
      l[o++] = c + 1;
      l[o++] = c + 2;
      l[o++] = c;
      l[o++] = c + 2;
      l[o++] = c + 3;
    }
    gl.bindVertexArray(this.vao);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, l, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.indexed = most;
  }

  /**
   * Where all this is: the light of the day, how high the tallest thing there is, and what tyres run
   * on, material by material: the road, what they leave on it, the earth beside it, and that when it
   * is trodden.
   */
  place(
    day: Light,
    high: number,
    road: number,
    worn: number,
    earth: number,
    trodden: number,
  ): void {
    this.sun = day.from;
    this.high = high;
    this.day = lights(day);
    [road, worn, earth, trodden].forEach((m, i) => {
      const dark = i === 1 ? 0.72 : 1;
      linear(materialOf(m).color).forEach((c, k) => (this.earth[i * 3 + k] = c * dark));
    });
  }

  /** Put a mesh on the graphics chip. */
  upload(mesh: Mesh, passes: number = PASS.all): Handle {
    return this.store.upload(mesh, passes);
  }

  /** Forget a mesh: its place goes to the next one. Nothing may draw it after this. */
  release(h: Handle): void {
    this.store.release(h);
    // what was drawn of it in this frame is not
    for (const p of [h, h.glass]) {
      if (!p || p.head < 0) continue;
      p.head = -1;
      this.used.splice(this.used.indexOf(p), 1);
    }
  }

  /** How many rectangles there is room for, and how many of those places are taken. */
  get held(): { room: number; taken: number } {
    return this.store.held;
  }

  /** Whether all that draws has been made ready: before that the first picture has to wait for it. */
  get built(): boolean {
    return [this.programs, this.holed].every((l) => Object.values(l).every((p) => p.done));
  }

  /** The name of the chip that draws, as far as the browser tells it. */
  get chip(): string {
    const { gl } = this;
    const more = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  /** Whether something there that reaches so far may stand before the place that is to be seen. */
  before(x: number, y: number, reach: number): boolean {
    const { hole } = this;
    return (
      hole.r > 1 &&
      Math.abs(x - hole.x) < reach + hole.r &&
      y - reach < hole.y &&
      y + reach > hole.y - VEIL
    );
  }

  /** Draw a mesh in this frame, where `m` puts it. One that stands upright may lean over by `lx`,
   * `ly` for each block it is high, its foot staying where it is. */
  draw(h: Handle, m: Mat4, lx = 0, ly = 0): void {
    if (h.glass) this.draw(h.glass, m, lx, ly);
    if (!h.count) return;
    if (h.head < 0) this.used.push(h);
    const i = this.count++;
    if (i === this.room) this.grow();
    this.next[i] = h.head;
    h.head = i;
    const t = this.things;
    const o = i * FLOATS;
    const [a, b, c] = h.middle;
    const m0 = (t[o] = m[0]!);
    const m4 = (t[o + 1] = m[4]!);
    const m10 = (t[o + 10] = m[10]!);
    const m8 = (t[o + 2] = m[8]! + lx * m10);
    const m12 = (t[o + 3] = m[12]!);
    const m1 = (t[o + 4] = m[1]!);
    const m5 = (t[o + 5] = m[5]!);
    const m9 = (t[o + 6] = m[9]! + ly * m10);
    const m13 = (t[o + 7] = m[13]!);
    const m2 = (t[o + 8] = m[2]!);
    const m6 = (t[o + 9] = m[6]!);
    const m14 = (t[o + 11] = m[14]!);
    const k = i * 4;
    const l = this.middles;
    l[k] = m0 * a + m4 * b + m8 * c + m12;
    l[k + 1] = m1 * a + m5 * b + m9 * c + m13;
    l[k + 2] = m2 * a + m6 * b + m10 * c + m14;
    const big = Math.max(
      m0 * m0 + m1 * m1 + m2 * m2,
      m4 * m4 + m5 * m5 + m6 * m6,
      m8 * m8 + m9 * m9 + m10 * m10,
    );
    l[k + 3] = h.reach * Math.sqrt(big) * (1 + Math.abs(lx) + Math.abs(ly));
    this.leans[i * 2] = lx;
    this.leans[i * 2 + 1] = ly;
    this.may[i] =
      PASS.glass |
      (this.aloft ? PASS.picture | PASS.sun : PASS.all) |
      (this.cut ? ((this.cuts = true), CUT) : 0);
  }

  private grow(): void {
    this.room *= 2;
    const things = new Float32Array(this.room * FLOATS);
    things.set(this.things);
    this.things = things;
    const middles = new Float32Array(this.room * 4);
    middles.set(this.middles);
    this.middles = middles;
    const leans = new Float32Array(this.room * 2);
    leans.set(this.leans);
    this.leans = leans;
    const next = new Int32Array(this.room);
    next.set(this.next);
    this.next = next;
    const may = new Uint8Array(this.room);
    may.set(this.may);
    this.may = may;
    this.seen = new Uint8Array(this.room);
  }

  /**
   * What the square of ground `a`, `b` looks like from far above. It is kept in a picture that goes
   * round and round; a square that has lost its place there to another is put back.
   */
  far(a: number, b: number, tile: Uint8Array, anew = false): void {
    const u = ((a % SLOTS) + SLOTS) % SLOTS;
    const v = ((b % SLOTS) + SLOTS) % SLOTS;
    const owner = a * 65536 + b;
    if (!anew && this.farOwner[u + v * SLOTS] === owner) return;
    this.farOwner[u + v * SLOTS] = owner;
    const { gl } = this;
    const n = FAR.square;
    bind(gl, UNIT.u_far, this.farTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, u * n, v * n, n, n, gl.RGBA, gl.UNSIGNED_BYTE, tile);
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
      perspective(cam.lens, aspect, cam.away * 0.4, cam.away * 2.2),
      lookAt(eye, cam.at, [0, 0, 1]),
    );
    return { eye, vp };
  }

  /** Where the corners of the picture are on level ground `z` high: two numbers each, lowest first. */
  private onGround(cam: Camera, aspect: number, z: number): number[] {
    const { eye } = this.view(cam, aspect);
    const a = cam.heading ?? 0;
    const up = Math.tan(cam.lens / 2);
    const c = Math.cos(cam.tilt);
    const s = Math.sin(cam.tilt);
    const out: number[] = [];
    for (const v of [-up, up])
      for (const h of [-up * aspect, up * aspect]) {
        // the ray through a corner, down to the ground; a level one goes far, not for ever
        const ahead = c + s * v;
        const t = (eye[2] - z) / Math.max(s - c * v, 0.15);
        out.push(
          eye[0] + (Math.sin(a) * ahead + Math.cos(a) * h) * t,
          eye[1] + (Math.cos(a) * ahead - Math.sin(a) * h) * t,
        );
      }
    return out;
  }

  /** The stretch of level ground a camera shows, its corners taken in. */
  shows(cam: Camera): Area {
    const [ax, ay, bx, by, cx, cy, dx, dy] = this.onGround(
      cam,
      this.canvas.width / this.canvas.height,
      0,
    ) as [number, number, number, number, number, number, number, number];
    return {
      x0: Math.min(ax, bx, cx, dx),
      y0: Math.min(ay, by, cy, dy),
      x1: Math.max(ax, bx, cx, dx),
      y1: Math.max(ay, by, cy, dy),
    };
  }

  /**
   * The sun's own view: its matrix, and how many blocks one of its points is. It takes in all that
   * the picture shows and no more, and moves by whole points, so that shadows do not crawl as the
   * picture moves.
   */
  private sunView(cam: Camera, aspect: number, w: number, h: number): { vp: Mat4; texel: number } {
    const [ux, uy, uz] = this.sun;
    const l = Math.hypot(ux, uz);
    const X: Vec3 = [uz / l, 0, -ux / l];
    const Y: Vec3 = [uy * X[2], uz * X[0] - ux * X[2], -uy * X[0]];
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const z of [-BELOW, this.high]) {
      const l = this.onGround(cam, aspect, z);
      for (let i = 0; i < 8; i += 2) {
        const x = l[i]! * X[0] + z * X[2];
        const y = l[i]! * Y[0] + l[i + 1]! * Y[1] + z * Y[2];
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
    // a size of point out of a list, or it would change with every nudge of the picture
    const least = Math.max((x1 - x0) / (w - 4), (y1 - y0) / (h - 4));
    const texel = pow(1.04, Math.ceil(Math.log(least) / Math.log(1.04)));
    const cx = Math.round((x0 + x1) / 2 / texel) * texel;
    const cy = Math.round((y0 + y1) / 2 / texel) * texel;
    const [rx, ry] = [(w / 2) * texel, (h / 2) * texel];
    // from high over all that throws a shadow into the picture, down to under the deepest hole
    const mid = cam.at[0] * ux + cam.at[1] * uy + cam.at[2] * uz;
    const deep = Math.hypot(rx, ry) + this.high * 2;
    const m = new Float32Array(16);
    for (let i = 0; i < 3; i++) {
      m[i * 4] = X[i]! / rx;
      m[i * 4 + 1] = Y[i]! / ry;
      m[i * 4 + 2] = -this.sun[i]! / deep;
    }
    m[12] = -cx / rx;
    m[13] = -cy / ry;
    m[14] = mid / deep;
    m[15] = 1;
    return { vp: m, texel };
  }

  /** Draw everything handed over since the last frame, and forget it. */
  frame(cam: Camera): void {
    const { gl, programs } = this;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const aspect = w / h;
    this.fit(aspect);
    const shadow = this.shadow!;
    const over = this.over!;
    const { eye, vp } = this.view(cam, aspect);
    const { vp: sunVP, texel } = this.sunView(cam, aspect, shadow.w, shadow.h);

    // the one from above takes in the picture and a little more, and moves by whole points as well
    const area = this.shows(cam);
    const least = Math.max((area.x1 - area.x0) / over.w, (area.y1 - area.y0) / over.h);
    const step = Math.max(1, Math.ceil(least * 4) / 4);
    const ox = Math.round((area.x0 + area.x1) / 2 / step - over.w / 2) * step;
    const oy = Math.round((area.y0 + area.y1) / 2 / step - over.h / 2) * step;
    const [lx, ly] = [over.w * step, over.h * step];
    const overVP = new Float32Array(16);
    overVP[0] = 2 / lx;
    overVP[5] = 2 / ly;
    overVP[10] = -1 / 512;
    overVP[12] = (-2 * ox) / lx - 1;
    overVP[13] = (-2 * oy) / ly - 1;
    overVP[15] = 1;

    this.laid = this.draws = 0;
    this.drawn = { rectangles: 0, calls: 0, sun: 0, above: 0 };
    this.look(sides(vp), sides(sunVP), ox, oy, ox + lx, oy + ly);
    this.used.sort(byOrder);
    const pick = (pass: number): Picked => [
      this.pick(pass, 0, eye),
      this.cuts ? this.pick(pass, CUT, eye) : [],
    ];
    const sunlit = pick(PASS.sun);
    this.drawn.sun = this.drawn.rectangles;
    const above = pick(PASS.above);
    this.drawn.above = this.drawn.rectangles - this.drawn.sun;
    const seen = pick(PASS.picture);
    const glass = pick(PASS.glass);
    this.send();
    this.cubes.send();
    this.softs.sort(eye[0], eye[1], eye[2], cam.away * 0.7, cam.away * 1.5);
    this.softs.send();
    this.halos.send();

    bind(gl, UNIT.u_mats, this.matTex);
    bind(gl, UNIT.u_far, this.farTex);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    /** Draw what a pass takes in, what is whole and what has a hole in it. */
    const blocks = (name: Blocks, [whole, holed]: Picked, set: (p: Program) => void): void => {
      for (const [p, runs] of [
        [programs[name], whole],
        [this.holed[name], holed],
      ] as const) {
        if (!runs.length) continue;
        set(p.use());
        const { hole } = this;
        if (runs === holed) gl.uniform4f(p.u('u_hole'), hole.x, hole.y, hole.z, hole.r);
        this.run(p, runs);
      }
    };

    // ---- the sun's map
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fbo);
    gl.viewport(0, 0, shadow.w, shadow.h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    blocks('sun', sunlit, (p) => {
      gl.uniformMatrix4fv(p.u('u_vp'), false, sunVP);
      gl.uniform3fv(p.u('u_sun'), this.sun);
    });
    let p: Program;
    if (this.cubes.n) {
      gl.disable(gl.CULL_FACE);
      p = programs.cubeSun.use();
      gl.uniformMatrix4fv(p.u('u_vp'), false, sunVP);
      const [x, y, z] = this.sun;
      gl.uniform3f(p.u('u_eye'), x * 1e6, y * 1e6, z * 1e6);
      this.cubes.draw(18);
      gl.enable(gl.CULL_FACE);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // ---- from above, the ground first, then what stands on it
    gl.bindFramebuffer(gl.FRAMEBUFFER, over.fbo);
    gl.viewport(0, 0, over.w, over.h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    p = programs.far.use();
    gl.uniform4f(p.u('u_at'), ox / AROUND, oy / AROUND, lx / AROUND, ly / AROUND);
    gl.uniform1f(p.u('u_lit'), 0.55 + 1.15 * this.sun[2]);
    this.sheet();
    gl.enable(gl.DEPTH_TEST);
    blocks('above', above, (p) => {
      gl.uniform3fv(p.u('u_light'), this.day);
      gl.uniformMatrix4fv(p.u('u_vp'), false, overVP);
      gl.uniform3fv(p.u('u_sun'), this.sun);
    });
    bind(gl, UNIT.u_over, over.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.round!.fbo);
    p = programs.round.use();
    const lod = (reach: number): number => Math.max(0, Math.log(reach / step) * Math.LOG2E + 0.3);
    gl.uniform4f(p.u('u_lods'), lod(2.5), lod(5.5), lod(12.3), lod(27.3));
    this.sheet();

    // ---- the picture
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.62, 0.78, 0.95, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    bind(gl, UNIT.u_round, this.round!.tex);
    bind(gl, UNIT.u_shadow, shadow.tex);
    const lit = (p: Program): void => {
      gl.uniform3fv(p.u('u_light'), this.day);
      gl.uniformMatrix4fv(p.u('u_vp'), false, vp);
      gl.uniform3fv(p.u('u_sun'), this.sun);
      gl.uniform3f(p.u('u_eye'), eye[0], eye[1], eye[2]);
      gl.uniform4f(p.u('u_frame'), 1 / w, 1 / h, 0.5, 0.5);
      gl.uniformMatrix4fv(p.u('u_shadowVP'), false, sunVP);
      gl.uniform4f(p.u('u_shadowAt'), 1 / shadow.w, 1 / shadow.h, texel, 0);
    };
    const about = (p: Program): void => {
      lit(p);
      gl.uniform4f(p.u('u_overAt'), ox, oy, 1 / lx, 1 / ly);
    };
    blocks('block', seen, about);
    gl.disable(gl.CULL_FACE);
    if (this.marks.n) {
      p = programs.mark.use();
      gl.uniform3fv(p.u('u_light'), this.day);
      gl.uniform3fv(p.u('u_ground'), this.earth);
      gl.uniformMatrix4fv(p.u('u_vp'), false, vp);
      gl.uniform3fv(p.u('u_sun'), this.sun);
      this.marks.draw(gl);
    }
    if (this.cubes.n) {
      p = programs.cube.use();
      lit(p);
      this.cubes.draw(18);
    }
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE);
    blocks('pane', glass, about);
    gl.disable(gl.CULL_FACE);
    if (this.softs.n || this.halos.n) {
      p = programs.soft.use();
      lit(p);
      this.softs.draw(18);
      gl.disable(gl.DEPTH_TEST);
      p = programs.halo.use();
      gl.uniformMatrix4fv(p.u('u_vp'), false, vp);
      const f = 1 / Math.tan(cam.lens / 2);
      gl.uniform2f(p.u('u_wide'), f / aspect, f);
      this.halos.draw(6);
    }
    gl.depthMask(true);
    this.drawn.calls += (this.cubes.n ? 2 : 0) + (this.softs.n ? 1 : 0) + (this.halos.n ? 1 : 0);
    this.cubes.n = this.softs.n = this.halos.n = 0;
    for (const u of this.used) u.head = -1;
    this.used.length = this.count = 0;
    this.cuts = false;
  }

  /** The whole of a target in one. */
  private sheet(): void {
    const { gl } = this;
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  /**
   * Which passes each of this frame's things is seen in. What only throws its shadow outside the
   * picture is left out of the sun's map.
   */
  private look(
    picture: Float64Array,
    light: Float64Array,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): void {
    const { middles: l, may, seen, count } = this;
    const [ux, uy, uz] = this.sun;
    for (let i = 0, k = 0; i < count; i++, k += 4) {
      const x = l[k]!;
      const y = l[k + 1]!;
      const z = l[k + 2]!;
      const far = l[k + 3]!;
      // the way its shadow falls, down to the ground: it only counts if that comes into the picture
      const down = Math.max(z + BELOW, 0) / uz;
      let whole = true;
      let there = true;
      let shades = true;
      for (let p = 0; p < 20; p += 4) {
        const a = picture[p]!;
        const b = picture[p + 1]!;
        const c = picture[p + 2]!;
        const d = a * x + b * y + c * z + picture[p + 3]!;
        if (d >= far) continue;
        whole = false;
        if (d >= -far) continue;
        there = false;
        if (d - (a * ux + b * uy + c * uz) * down < -far) shades = false;
      }
      // what is wholly in the picture is in the two maps as well: they are cut out to take it in
      if (whole) {
        seen[i] = may[i]!;
        continue;
      }
      let bits = CUT | (there ? PASS.picture | PASS.glass : 0);
      if (shades) {
        bits |= PASS.sun;
        for (let p = 0; p < 16; p += 4)
          if (light[p]! * x + light[p + 1]! * y + light[p + 2]! * z + light[p + 3]! < -far)
            bits &= ~PASS.sun;
      }
      if (x + far > x0 && x - far < x1 && y + far > y0 && y - far < y1) bits |= PASS.above;
      seen[i] = bits & may[i]!;
    }
  }

  /**
   * The draws of one pass: what of this frame's things it takes in, those with a hole in them (`CUT`)
   * or the others, each mesh's one after another in the table, those out of one page together.
   */
  private pick(pass: number, cut: number, eye: Vec3): Run[] {
    const { used, middles: l, things: t, leans, next, seen, stretch } = this;
    const { sun } = this;
    const runs: Run[] = [];
    let run: Run | undefined;
    for (const h of used) {
      if (!(h.passes & pass)) continue;
      const from = this.laid;
      let bits = 0;
      for (let i = h.head; i >= 0; i = next[i]!) {
        if ((seen[i]! & (pass | CUT)) !== (pass | cut)) continue;
        const o = i * FLOATS;
        const k = i * 4;
        // once all that can be is known to be seen there is no more to ask
        if (bits !== 63) {
          // to one that leans it is as if the eye, or the sun, had moved over the other way
          const lx = leans[i * 2]!;
          const ly = leans[i * 2 + 1]!;
          if (pass & (PASS.picture | PASS.glass)) {
            const z = eye[2] - l[k + 2]!;
            const x = eye[0] - l[k]! - lx * z;
            const y = eye[1] - l[k + 1]! - ly * z;
            bits |= facing(t, o, h.middle, x, y, z);
          } else if (pass === PASS.sun)
            bits |= lit(t, o, sun[0] - lx * sun[2], sun[1] - ly * sun[2], sun[2]);
          else bits |= lit(t, o, 0, 0, 1);
        }
        let at = (HEAD * WIDE + this.laid * 3) * 4;
        if (at + FLOATS > this.table.length) {
          const more = new Float32Array(this.table.length * 2);
          more.set(this.table);
          this.table = more;
        }
        const to = this.table;
        for (let j = 0; j < FLOATS; j++) to[at++] = t[o + j]!;
        this.laid++;
      }
      const n = this.laid - from;
      if (!n) continue;
      const parts = stretches(h.sides, bits, stretch);
      const { quadTex, faceTex } = h.page;
      if (!run || run.quadTex !== quadTex)
        runs.push((run = { quadTex, faceTex, first: this.draws, n: 0 }));
      for (let i = 0; i < parts && this.draws < DRAWS; i++) {
        const d = this.draws++;
        const much = stretch[i * 2 + 1]!;
        this.table[d * 4] = from;
        this.offsets[d] = (h.first + stretch[i * 2]!) * 24;
        this.counts[d] = much * 6;
        this.instances[d] = n;
        this.drawn.rectangles += much * n;
        run.n++;
      }
    }
    return runs;
  }

  /** The table of this frame's things to the chip: three by turns, as it may still read the last. */
  private send(): void {
    const { gl } = this;
    this.turn = (this.turn + 1) % 3;
    const t = this.tables[this.turn]!;
    bind(gl, UNIT.u_things, t.tex);
    const rows = HEAD + Math.ceil(this.laid / (WIDE / 3));
    if (t.rows < rows) {
      t.rows = Math.max(rows + 4, t.rows * 2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, WIDE, t.rows, 0, gl.RGBA, gl.FLOAT, null);
    }
    if (this.table.length < rows * WIDE * 4) {
      const more = new Float32Array(rows * WIDE * 4);
      more.set(this.table);
      this.table = more;
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, rows, gl.RGBA, gl.FLOAT, this.table);
  }

  private run(p: Program, runs: readonly Run[]): void {
    const { gl, many } = this;
    this.corners(this.store.most);
    gl.bindVertexArray(this.vao);
    for (const { quadTex, faceTex, first, n } of runs) {
      bind(gl, UNIT.u_quads, quadTex);
      bind(gl, UNIT.u_faces, faceTex);
      if (many) {
        gl.uniform1i(p.u('u_draws'), first);
        many.multiDrawElementsInstancedWEBGL(
          gl.TRIANGLES,
          this.counts,
          first,
          gl.UNSIGNED_INT,
          this.offsets,
          first,
          this.instances,
          first,
          n,
        );
        this.drawn.calls++;
        continue;
      }
      gl.uniform1i(p.u('u_draws'), 0);
      for (let d = first; d < first + n; d++) {
        gl.uniform1i(p.u('u_draw'), d);
        gl.drawElementsInstanced(
          gl.TRIANGLES,
          this.counts[d]!,
          gl.UNSIGNED_INT,
          this.offsets[d]!,
          this.instances[d]!,
        );
        this.drawn.calls++;
      }
    }
    gl.bindVertexArray(null);
  }

  /** The sun's map and the one from above in the shape of the picture: broad, or tall. */
  private fit(aspect: number): void {
    const shape = aspect > 1.25 ? 'broad' : aspect < 0.8 ? 'tall' : 'square';
    if (this.shape === shape) return;
    this.shape = shape;
    const { gl, shadowSize: n } = this;
    for (const t of [this.shadow, this.over, this.round]) drop(gl, t);
    const to = (v: number): number => Math.round(v / 32) * 32;
    const [w, h] = { broad: [1.155, 0.866], tall: [0.866, 1.155], square: [1, 1] }[shape] as [
      number,
      number,
    ];
    this.shadow = depthTarget(gl, to(n * w), to(n * h));
    const [a, b] = { broad: [512, 288], tall: [288, 512], square: [416, 416] }[shape] as [
      number,
      number,
    ];
    this.over = colorTarget(gl, a, b, { levels: 6, depth: true });
    this.round = colorTarget(gl, a, b);
  }
}

const byOrder = (a: Handle, b: Handle): number => a.order - b.order;

/** The planes that shut in what a matrix shows, four numbers each: left, right, bottom, top, near. */
function sides(m: Mat4): Float64Array {
  const out = new Float64Array(20);
  for (let p = 0; p < 5; p++) {
    const sign = p % 2 ? -1 : 1;
    const v = [0, 4, 8, 12].map((c) => m[c + 3]! + m[c + (p >> 1)]! * sign);
    const l = Math.hypot(v[0]!, v[1]!, v[2]!);
    v.forEach((n, i) => (out[p * 4 + i] = n / l));
  }
  return out;
}
