import { Afar, type Beyond, type Hills, type Hour } from './afar';
import { about, clip, type Area } from './area';
import { Batch, CUT, PLAIN, ROAMS, SIDES, SITS, SUNK, type Many, type Run } from './batch';
import { Blades } from './blades';
import { Domes } from './domes';
import { pow, sq } from './exact';
import { Floating } from './motes';
import { bind, depthTarget, drop, Program, texture, type Target } from './gl';
import { HALF_FS, ROW_FS, tryFS } from './halves';
import { Kept, SWELL, UNIT, type Still } from './kept';
import { BENDS, Lens } from './lens';
import { Mirror, type Side } from './mirror';
import { lights, NOON, type Light } from './light';
import { Marks } from './marks';
import { linear, M, MATERIAL_ROWS, materialOf, materialTable } from './materials';
import { lookAt, mul, perspective, sides, type Mat4, type Vec3 } from './math';
import type { Mesh } from './mesher';
import { COAT_ROWS } from './coats';
import { Dusky } from './dusky';
import {
  COAT_FS,
  coatVS,
  EVEN_FS,
  groundFS,
  groundVS,
  LIGHT_FS,
  PAINT_FS,
  SQUARE,
} from './painter';
import { Plain } from './plain';
import { Cheers } from './cheers';
import { POOL_FS, POOL_VS, Pools } from './pools';
import { Flights, FLOWN_SUN_VS, FLOWN_VS } from './flights';
import { PUFF_FS, PUFF_SUN_VS, PUFF_VS, Puffs } from './puffs';
import { Screens } from './screens';
import * as S from './shaders';
import { Signs } from './signs';
import { PASS, Store, type Handle } from './store';
import { Swarm } from './swarm';
import { Rings, WATER_FS, waterVS } from './water';
import { aside, Weave } from './weave';

export type { Area } from './area';
export type { Still } from './kept';
export { PASS, type Handle } from './store';

/**
 * Draws the world of blocks. What stays as it is from one frame to the next is kept (kept.ts): the
 * shadows of what stands still, what stands about a place, the ground with all that grows on it. A
 * frame is then the shadows of what moves, the things in the picture, those near first, the ground
 * under them, and one look through the lens on its way to the screen (lens.ts).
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
  /** What is nearer to the eye than this, or further from it, is not in the picture: where nothing
   * is said, that goes by how far away the eye is. */
  readonly near?: number;
  readonly far?: number;
}

/** What more is wanted of a chip than all of them can do. */
const ASKED = [
  'WEBGL_multi_draw',
  'KHR_parallel_shader_compile',
  'EXT_texture_filter_anisotropic',
] as const;

export interface Options {
  /** The map of the shadows of what moves: as many points as a square of this side has. */
  readonly shadow?: number;
  /** Smooth the edges of things. */
  readonly smooth?: boolean;
  /** Whatever changed is drawn anew at once, however long that takes, and not by and by: for who
   * looks at single pictures. */
  readonly thorough?: boolean;
}

/** How far under the road a shadow can still fall. */
const BELOW = 12;
/** How far down the picture what stands before a place may be. */
const VEIL = 170;
/** The picture is drawn in slices from the eye on, as what is near hides what is far: how many, and
 * where they begin in a world that is looked at from all round. */
const SLICES = 8;
const FROM = [70, 140, 220, 330, 480, 700, 1000] as const;
/** There the shadows of what moves are worked out for so far about a place this far before the one
 * the picture is about: what is further off is too small for one to miss them. */
const MOVING = { ahead: 190, about: 300 } as const;

/** In a big world what is further off than this from the eye is seen from afar whatever is known of
 * it; the ground goes over into the picture of it from so much of the way out on, and to where. */
const OVER = { from: 0.72, to: 0.93 } as const;
/** A block takes in no less than this many points of the screen, or bigger ones are drawn. */
const LEAST = 1.7;
/** How high up the middle of a thing is, more or less; and what is right beside the eye counts as this
 * part of how far off it is, as nobody sees it there. */
const MIDDLING = 40;
/** Where the ground is where there is none to be seen. */
const NO_GROUND = new Float32Array(4);
const SIDEWAYS = 0.4;

/** What draws things of blocks: lit there and then, or painted before. */
type Blocks = 'block' | 'thing' | 'sun' | 'pane';

/** How bright what tyres leave is, and the ground they leave it on, beside the materials of `place`:
 * rubber on the road, trodden earth, pressed grass, scratched ice. */
const TREADS = [1, 0.72, 1, 1, 1.15, 0.6, 1, 0.92] as const;

/** No world at all. */
const NOWHERE: Still = {
  stands: () => undefined,
  soil: () => null,
  level: 12,
  high: 0,
};

/** In ice one sees what stands on it upside down: what is no further off than this, and its loose
 * cubes. */
const MIRROR = 1150;
/** The eye as far under the ice as it is over it, and the picture it has of what stands there: right
 * where that is seen in the ice. */
const under = (vp: Mat4, [x, y, z]: Vec3): { vp: Mat4; eye: Vec3 } => ({
  vp: vp.map((v, i) => (i >> 2 === 2 ? -v : v)),
  eye: [x, y, -z],
});

/** What one pass takes in: what is whole, and what has a hole in it. */
type Picked = readonly [readonly Run[], readonly Run[]];

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  /** What stands and lies still here. */
  still: Still = NOWHERE;
  /** Towards the sun, and the light of the day as the shaders are given it. */
  private sun: Vec3 = NOON.from;
  private day = lights(NOON);
  private living: readonly [number, number] = [0, 0];
  /** What colour shade is beside the light it is taken out of. */
  private dusk: Vec3 = [1, 1, 1];
  private readonly earth = new Float32Array(24);
  /** What the last frame came to, over all its passes. */
  drawn = { rectangles: 0, calls: 0, sun: 0, above: 0 };
  /** How solid cubes, smoke and glow are handed over. */
  readonly cubes: Swarm;
  /** Smoke, dust and fire in heaps. */
  readonly puffs: Puffs;
  readonly halos: Swarm;
  /** Loose cubes that fly by themselves, if there are any (`of`). */
  readonly flights: Flights;
  /** What tyres have left on the ground: these stay until they are cleared. */
  readonly marks = new Marks();
  /** Shade and light on the ground for this frame. */
  readonly pools = new Pools();
  /** What those who watch do just now. */
  readonly cheers = new Cheers();
  /** What o'clock it is, in seconds: water runs by it; and the rings on it. */
  time = 0;
  readonly rings = new Rings();
  /** Whether what is handed over now is in the sun whatever stands before that. */
  sunned = false;
  /** A place that is to be seen whatever stands before it, and how wide a hole that takes; and how
   * wide a way from there to the eye loose cubes leave free. */
  readonly hole = { x: 0, y: 0, z: 0, r: 0, clear: 0 };
  /** Whether what is handed over now has that hole cut into it. */
  cut = false;
  /** Whether it is under the ice, or a part of it is. */
  sunk = false;
  /** How sharp the picture is drawn, 1 being as sharp as the screen: it may change with every one. */
  scale = 1;
  /** How fast all streams by, 0 to 1, for the edges of the picture. */
  rush = 0;
  /** Rings of pressed air this frame, five numbers each: their middle, how wide, how hard. */
  private readonly presses: number[] = [];
  private readonly pressed = new Float32Array(BENDS * 4);
  readonly lens: Lens;
  readonly weave: Weave;
  /** How many of the points are drawn of what stands, a side, and the rest is put together out of the
   * last few pictures (weave.ts); 0: all of them are drawn each time. */
  weaves = 0;
  /** Whether what moves is drawn over that several times a point, for its edges, and does not tell of
   * them (edges.ts): dearer by far, and there to be held against the other. */
  many = false;
  /** How much finer the screen is than what is drawn into now, as `HEAD` in shaders.ts has it. */
  private finer: Vec3 = [0, 0, 0];
  /** What lies all round, for whatever shines. */
  readonly mirror: Mirror;
  /** The planes that shut in the picture there is to be. */
  private planes: Float64Array = new Float64Array(0);

  readonly kept: Kept;
  private readonly store: Store;
  /** Everything that is drawn this frame. */
  private readonly all: Batch;
  /** Whether any of it has a hole in it. */
  private cuts = false;
  /** Whether all of it is to have one, as this picture is there to try everything out. */
  private tries = false;
  private readonly matTex: WebGLTexture;
  private readonly programs: Record<
    | Blocks
    | 'ground'
    | 'lawn'
    | 'far'
    | 'water'
    | 'mark'
    | 'pool'
    | 'cube'
    | 'cubeSun'
    | 'flown'
    | 'flownSun'
    | 'puff'
    | 'puffSun'
    | 'halo'
    | 'above'
    | 'floor'
    | 'round'
    | 'light'
    | 'even'
    | 'paint'
    | 'coat'
    | 'half'
    | 'row'
    | 'tryFlat'
    | 'tryBook',
    Program
  >;
  /** The same for what has a hole in it. They leave points out, which costs a phone much, so
   * nothing else is drawn with them. */
  private readonly holed: Record<Blocks, Program>;
  private readonly afar: Afar;
  /** The ground of a big world as it is from afar. */
  readonly plain: Plain;
  /** The grass that stands about the place the picture is about. */
  readonly blades: Blades;
  /** What floats in the air there. */
  private readonly floating: Floating;
  /** The big screens round an arena. */
  readonly screens: Screens;
  /** The domes over the homes of an arena, for this frame. */
  readonly domes: Domes;
  /** What goes about over the picture. */
  readonly signs: Signs;
  /** Where the eye was when what is kept was last seen to, the place the picture was about, and how
   * many points of the screen a block a thousand off is broad. `ahead`: which way the eye looks. */
  from: Vec3 = [0, 0, 0];
  private at: Vec3 = [0, 0, 0];
  private ahead: Vec3 = [0, 1, 0];
  private broad = 1;
  private shadow: Target | null = null;
  private shape = '';
  private readonly shadowSize: number;
  private readonly thorough: boolean;
  private readonly matrix = new Float32Array(16);
  /** The corner of the map of what moves, and one over its size. */
  private readonly shadowAt = new Float32Array(4);
  private readonly dusky = new Dusky();
  /** All that hardly ever changes of what the programs are told, and how often it has. */
  private readonly known = new Float32Array(64).fill(NaN);
  private told = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    options: Options = {},
  ) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      depth: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('This phone cannot run WebGL2.');
    this.gl = gl;
    // whoever asks for something more of the chip has to wait until it is done with all it was told
    // before: so all of that is asked for at once
    const [takes] = ASKED.map((name) => gl.getExtension(name) as unknown) as [Many | null];
    this.shadowSize = options.shadow ?? 1536;
    this.thorough = options.thorough ?? false;
    const many = takes !== null;
    // all of them set to work at once: most phones build them side by side
    const make = (name: string, vs: string, fs: string): Program =>
      new Program(gl, name, vs, fs, UNIT);
    const blocks = (cut: boolean): Record<Blocks, Program> => ({
      block: make('block', S.blockVS(many, cut), S.blockFS(cut)),
      thing: make('thing', S.thingVS(many, cut), S.thingFS(cut)),
      sun: make('sun', S.sunVS(many, cut), S.depthFS(cut)),
      pane: make('pane', S.blockVS(many, cut), S.paneFS(cut)),
    });
    this.programs = {
      ...blocks(false),
      ground: make('ground', groundVS(many), groundFS()),
      lawn: make('lawn', groundVS(many, true), groundFS(true)),
      far: make('far', S.farVS(many), S.FAR_FS),
      water: make('water', waterVS(many), WATER_FS),
      mark: make('mark', S.MARK_VS, S.MARK_FS),
      pool: make('pool', POOL_VS, POOL_FS),
      cube: make('cube', S.CUBE_VS, S.CUBE_FS),
      cubeSun: make('cubeSun', S.CUBE_SUN_VS, S.depthFS()),
      flown: make('flown', FLOWN_VS, S.CUBE_FS),
      flownSun: make('flownSun', FLOWN_SUN_VS, S.depthFS()),
      puff: make('puff', PUFF_VS, PUFF_FS),
      puffSun: make('puffSun', PUFF_SUN_VS, S.depthFS()),
      halo: make('halo', S.HALO_VS, S.HALO_FS),
      above: make('above', S.aboveVS(many), S.ABOVE_FS),
      floor: make('floor', S.SHEET_VS, S.FLOOR_FS),
      round: make('round', S.SHEET_VS, S.ROUND_FS),
      light: make('light', S.SHEET_VS, LIGHT_FS),
      even: make('even', S.SHEET_VS, EVEN_FS),
      paint: make('paint', S.SHEET_VS, PAINT_FS),
      coat: make('coat', coatVS(many, COAT_ROWS), COAT_FS),
      half: make('half', S.SHEET_VS, HALF_FS),
      row: make('row', S.SHEET_VS, ROW_FS),
      tryFlat: make('try', S.SHEET_VS, tryFS(false)),
      tryBook: make('try', S.SHEET_VS, tryFS(true)),
    };
    this.holed = blocks(true);
    this.lens = new Lens(gl, UNIT, options.smooth ?? true);
    this.weave = new Weave(gl, UNIT);
    this.mirror = new Mirror(gl, UNIT);
    this.afar = new Afar(gl, UNIT);
    this.domes = new Domes(gl, UNIT);
    this.blades = new Blades(gl, UNIT);
    this.floating = new Floating(gl, UNIT);
    this.screens = new Screens(gl, UNIT);
    this.plain = new Plain(gl, UNIT);
    this.signs = new Signs(gl, UNIT);
    this.store = new Store(gl);
    this.all = new Batch(gl, this.store, takes, 0);
    this.kept = new Kept(gl, this.store, takes, this.programs);
    this.cubes = new Swarm(gl);
    this.puffs = new Puffs(gl);
    this.flights = new Flights(gl);
    this.halos = new Swarm(gl, true);

    this.matTex = texture(gl, gl.NEAREST);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      256,
      MATERIAL_ROWS,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      materialTable(),
    );
    this.place(NOON, M.asphalt, M.rubber, M.sand, M.dirt);
  }

  /**
   * Where all this is: the light of the day, and what tyres run on, material by material: the road,
   * what they leave on it, the earth beside it, and that when it is trodden. Nothing that was kept
   * holds after this.
   */
  place(day: Light, road: number, worn: number, earth: number, trodden: number): void {
    this.sun = day.from;
    this.day = lights(day);
    this.living = [day.breeze ?? 0, day.glitter ?? 0];
    const all = [road, worn, earth, trodden, M.grassLight, M.grassDark, M.ice, M.iceWhite];
    all.forEach((m, i) => {
      const much = TREADS[i]!;
      linear(materialOf(m).color).forEach((c, k) => (this.earth[i * 3 + k] = c * much));
    });
    // the sky alone beside sky and sun, on a level place: how much of each colour is left there
    const left = [0, 1, 2].map((c) => {
      const sky = this.day[12 + c]!;
      return Math.sqrt(sky / (sky + this.day[c]! * day.from[2]));
    });
    const mean = left[0]! * 0.3 + left[1]! * 0.55 + left[2]! * 0.15;
    this.dusk = left.map((l) => l / mean) as unknown as Vec3;
    this.kept.clear(this.sun);
    this.weave.forget();
  }

  /** What hour it is out there, that of a clear day if nothing is said. */
  hour(now?: Hour): void {
    this.afar.hour(now);
    this.floating.of = now?.motes;
  }

  /** What lies beyond the world, as `landOf` has it, or that nothing does. */
  beyond(b: Beyond | null, hills: Hills | null): void {
    if (b && hills) this.afar.lay(b, hills);
    else this.afar.clear();
    this.mirror.clear();
  }

  /** Put a mesh on the graphics chip. */
  upload(mesh: Mesh, passes: number = PASS.all): Handle {
    return this.store.upload(mesh, passes);
  }

  /** Forget a mesh: its place goes to the next one. Nothing may draw it after this. */
  release(h: Handle): void {
    this.store.release(h);
    // what was drawn of it in this frame is not
    for (const p of [h, h.glass]) if (p) this.all.forget(p);
  }

  /** How many rectangles there is room for, and how many of those places are taken. */
  get held(): { room: number; taken: number } {
    return this.store.held;
  }

  /** Whether all that draws has been made ready: before that the first picture has to wait for it. */
  get built(): boolean {
    return (
      this.afar.done &&
      this.lens.done &&
      this.weave.done &&
      this.mirror.done &&
      this.domes.done &&
      this.blades.done &&
      this.floating.done &&
      this.screens.done &&
      this.plain.done &&
      this.signs.done &&
      [this.programs, this.holed].every((l) => Object.values(l).every((p) => p.done))
    );
  }

  /** How often each point is drawn over what is woven, 0: once. */
  private get often(): number {
    return this.many ? this.lens.samples : 0;
  }

  /** Find out what this chip can do, before the first picture has to wait for that. */
  asks(): void {
    this.kept.tries();
    if (this.weaves) this.weave.fits(this.often);
  }

  /** The name of the chip that draws, as far as the browser tells it. */
  get chip(): string {
    const { gl } = this;
    const more = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  /** How coarser copies of pictures are made on it. */
  get ways(): string {
    return this.kept.ways.join(' and ');
  }

  /** The air is pressed hard there, in a ring `r` blocks wide: what is behind is seen aside. */
  bend(x: number, y: number, z: number, r: number, hard: number): void {
    this.presses.push(x, y, z, r, hard);
  }

  /** How many points across and up the picture is drawn. */
  get points(): readonly [w: number, h: number] {
    const { width, height } = this.canvas;
    const k = Math.min(1, Math.max(0.2, this.scale));
    return [Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k))];
  }

  /** Wait until the chip has drawn all it was given: only to find out how long that takes. */
  wait(): void {
    const { gl } = this;
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** Whether something there that reaches so far may stand before the place that is to be seen. */
  before(x: number, y: number, reach: number): boolean {
    const { hole } = this;
    if (this.still.whole) {
      // somewhere on the way from the eye to it
      if (hole.r <= 1) return false;
      const [ex, ey] = this.from;
      const [dx, dy] = [ex - hole.x, ey - hole.y];
      const l = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - hole.x) * dx + (y - hole.y) * dy) / l));
      return Math.hypot(hole.x + dx * t - x, hole.y + dy * t - y) < reach + hole.r;
    }
    return (
      hole.r > 1 &&
      Math.abs(x - hole.x) < reach + hole.r &&
      y - reach < hole.y &&
      y + reach > hole.y - VEIL
    );
  }

  /** Whether all is known about a stretch that has something so high on it: else it is to be drawn
   * as from afar. */
  knows(area: Area, high: number): boolean {
    return this.kept.knows(area, high);
  }

  /** The same, asked with numbers: for what is asked of each of many. */
  sure(x0: number, y0: number, x1: number, y1: number, high: number): boolean {
    return this.kept.sure(x0, y0, x1, y1, high);
  }

  /** How big the blocks have to be of what is so far off. What counts is how far ahead of the eye it
   * is and not how far from it: towards its edges a picture shows all a good deal bigger. */
  size(x: number, y: number): number {
    const { from, ahead } = this;
    const dx = x - from[0];
    const dy = y - from[1];
    const deep = dx * ahead[0] + dy * ahead[1] + (MIDDLING - from[2]) * ahead[2];
    return (LEAST * Math.max(deep, Math.hypot(dx, dy) * SIDEWAYS)) / (this.broad * 1000);
  }

  /** What moves is so much lighter from here on, all of it: 0 is as it is, 1 nothing but white. */
  flash(k: number): void {
    this.all.own.fill(1 + k, 0, 3);
  }

  /** Draw a mesh in this frame, where `m` puts it. One that stands upright may lean over by `lx`,
   * `ly` for each block it is high, its foot staying where it is. */
  draw(h: Handle, m: Mat4, lx = 0, ly = 0): void {
    if (this.about(h, m)) this.put(h, m, lx, ly);
    else this.far(h, m, lx, ly);
  }

  /** Whether all is known about the place of a mesh that `m` puts there, so that it is not far off. */
  about(h: Handle, m: Mat4): boolean {
    const { kept } = this;
    if (kept.reach === Infinity) return true;
    const x = m[12]!;
    const y = m[13]!;
    const r = Math.min(h.reach, 32);
    return kept.sure(x - r, y - r, x + r, y + r, Math.max(m[14]!, 0) + 32);
  }

  /** The same where one knows that all is known about the place. `shades`: it throws a shadow; `sits`:
   * it holds still just now, and is drawn along with all that stands. */
  put(h: Handle, m: Mat4, lx = 0, ly = 0, shades = true, sits = false): void {
    const { all } = this;
    all.may =
      PASS.picture |
      PASS.glass |
      (shades ? PASS.sun : 0) |
      (this.sunk ? SUNK : 0) |
      (sits ? SITS : 0) |
      this.holes();
    all.own[3] = this.sunned ? 1 : 0;
    all.draw(h, m, lx, ly);
  }

  /** The same for something that stands still, `who`: what it looks like in its light, and the
   * shadow it throws, are kept. `thrown`: its shadow goes along with it as it leans. */
  stand(who: object, h: Handle, m: Mat4, lx = 0, ly = 0, thrown = false): void {
    const { all, kept } = this;
    const coat = kept.coats.of(who, h, m, kept.slope);
    all.may =
      (coat ? PASS.coat : PASS.picture) | PASS.glass | (thrown ? PASS.sun : 0) | this.holes();
    if (coat) all.own.set([coat.at - h.base, 0, 0, 0]);
    all.draw(h, m, lx, ly);
    if (coat) all.own.set(PLAIN);
  }

  /** The same for what is so far off that nothing is kept about it: lit by the sun and the sky, in
   * no shade at all, and with the air there is in between. `still`: it stands where it is. */
  far(h: Handle, m: Mat4, lx = 0, ly = 0, still = false): void {
    this.all.may = still ? PASS.far : PASS.far | ROAMS;
    this.all.draw(h, m, lx, ly);
  }

  private holes(): number {
    if (!this.cut && !this.tries) return 0;
    this.cuts = true;
    return CUT;
  }

  /** Draw a square of the ground, as it was painted if it was. */
  ground(h: Handle, m: Mat4, a: number, b: number): void {
    const { all, still, kept } = this;
    if (
      still.sees !== undefined &&
      !this.close(
        (a + 0.5) * SQUARE,
        (b + 0.5) * SQUARE,
        kept.reach * (OVER.to - 1) + SQUARE * 0.75,
      )
    )
      return;
    const layer = kept.layer(a, b);
    if (still.sees !== undefined) {
      // where it is not painted yet it is seen as from afar
      if (layer < 0) return;
      this.plain.leave(a, b);
      if (this.living[0] || still.tufts) {
        const [x, y, z] = this.from;
        const mx = (a + 0.5) * SQUARE;
        const my = (b + 0.5) * SQUARE;
        this.blades.square(m[12]!, m[13]!, layer, Math.hypot(mx - x, my - y, z));
      }
      if (all.level(h, m[12]!, m[13]!, m[14]!, layer)) return;
    }
    all.may = (layer < 0 ? PASS.bare : PASS.back) | PASS.water;
    const { own } = all;
    own[0] = m[12]!;
    own[1] = m[13]!;
    own[2] = 0;
    own[3] = layer;
    all.draw(h, m);
    own.set(PLAIN);
  }

  /** Whether a place is so near to the one the picture is about that something may be kept there,
   * or no more than `room` further off. */
  close(x: number, y: number, room: number): boolean {
    return sq(x - this.at[0]) + sq(y - this.at[1]) < sq(this.kept.reach + room);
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
      perspective(cam.lens, aspect, cam.near ?? cam.away * 0.4, cam.far ?? cam.away * 2.2),
      lookAt(eye, cam.at, [0, 0, 1]),
    );
    return { eye, vp };
  }

  private get aspect(): number {
    return this.canvas.width / this.canvas.height;
  }

  /** Where the corners of the picture are on level ground `z` high, the lower ones first. */
  private onGround(cam: Camera, z: number): (readonly [number, number])[] {
    const { eye } = this.view(cam, this.aspect);
    const a = cam.heading ?? 0;
    const up = Math.tan(cam.lens / 2);
    const c = Math.cos(cam.tilt);
    const s = Math.sin(cam.tilt);
    const out: (readonly [number, number])[] = [];
    for (const v of [-up, up])
      for (const h of [-up * this.aspect, up * this.aspect]) {
        // the ray through a corner, down to the ground; a level one goes far, not for ever
        const ahead = c + s * v;
        const t = (eye[2] - z) / Math.max(s - c * v, 0.15);
        out.push([
          eye[0] + (Math.sin(a) * ahead + Math.cos(a) * h) * t,
          eye[1] + (Math.cos(a) * ahead - Math.sin(a) * h) * t,
        ]);
      }
    return out;
  }

  /** The stretch of the ground a camera shows, its corners taken in: down at the lower edge of the
   * picture that of a rise begins before level ground does. */
  shows(cam: Camera): Area {
    const { whole, sees } = this.still;
    if (whole && sees !== undefined) return clip(about(cam.at[0], cam.at[1], sees), whole);
    return whole ?? round([0, SWELL].flatMap((z) => this.onGround(cam, z)));
  }

  /** Whether any of a ball is in the picture there is to be: what is not need not be handed over.
   * After `prepare`. */
  sees(x: number, y: number, z: number, r: number): boolean {
    const { planes } = this;
    for (let p = 0; p < planes.length; p += 4)
      if (planes[p]! * x + planes[p + 1]! * y + planes[p + 2]! * z + planes[p + 3]! < -r)
        return false;
    return true;
  }

  /** The stretch of level ground the shadows of all a camera shows fall on, that and whatever
   * stands there. */
  private cast(cam: Camera): Area {
    const [ux, uy, uz] = this.sun;
    const whole = this.still.whole && this.shows(cam);
    return round(
      [-BELOW, this.still.high].flatMap((z) =>
        (whole
          ? ([[whole.x0, whole.y0] as const, [whole.x1, whole.y1] as const] as const)
          : this.onGround(cam, z)
        ).map(([x, y]) => [x - (z * ux) / uz, y - (z * uy) / uz] as const),
      ),
    );
  }

  /** The stretch of it the shadows of what moves are worked out for. */
  private stirs(cam: Camera): Area {
    if (!this.still.whole) return this.cast(cam);
    const a = cam.heading ?? 0;
    return about(
      cam.at[0] + Math.sin(a) * MOVING.ahead,
      cam.at[1] + Math.cos(a) * MOVING.ahead,
      MOVING.about,
    );
  }

  /**
   * See to what is kept, for a frame that looks like this: to be called before anything is handed
   * over for it.
   */
  prepare(cam: Camera): void {
    const { eye, vp } = this.view(cam, this.aspect);
    const planes = (this.planes = sides(vp));
    const within = (a: number, b: number): boolean => {
      const [x, y] = [(a + 0.5) * SQUARE, (b + 0.5) * SQUARE];
      for (let p = 0; p < 16; p += 4)
        if (planes[p]! * x + planes[p + 1]! * y + planes[p + 3]! < -REACH) return false;
      return true;
    };
    // how many points of the screen a block in the middle of it is broad
    const fine =
      this.canvas.height /
      (2 * Math.tan(cam.lens / 2) * Math.hypot(...eye.map((v, i) => v - cam.at[i]!)));
    bind(this.gl, UNIT.u_mats, this.matTex);
    this.from = eye;
    this.at = cam.at;
    this.blades.begin(cam.away, this.still.tufts !== undefined);
    const off = cam.at.map((v, i) => v - eye[i]!) as [number, number, number];
    this.ahead = off.map((v) => v / Math.hypot(...off)) as [number, number, number];
    this.broad = this.canvas.height / (2 * Math.tan(cam.lens / 2) * 1000);
    this.kept.step(
      this.still,
      { view: this.shows(cam), within, cast: this.cast(cam), fine, eye, at: cam.at },
      this.day,
      this.sun,
      this.thorough,
    );
  }

  /**
   * Have `draws` draw a frame that also has in it whatever only comes in a fight: smoke, light,
   * loose cubes, marks, holes in things, all of no size. A chip makes a program ready for good when
   * it first draws with it, and the picture that has to wait for that comes too late.
   */
  rehearse(draws: () => void): void {
    const { marks, pools } = this;
    if (this.still.whole) {
      this.store.readies();
      // a bubble is one, and where there are no homes nobody has seen any yet
      this.domes.add({ x: 0, y: 0, z: 0, r: 0, color: [0, 0, 0], flares: 0, thin: 0, knocks: [] });
    }
    this.tries = this.flights.tries = true;
    for (const l of [this.cubes, this.halos]) l.add(0, 0, 0, 0, 0, 0, M.ash, 0);
    this.puffs.add(0, 0, 0, 0, 0, 0, 0, 1, M.ash);
    pools.shade(0, 0, 0, 0, 0, 0, 0, 1);
    const none = !marks.n;
    if (none) marks.lay(0, 0, 0, 0, 0, 0);
    draws();
    this.signs.rehearse();
    if (none) marks.clear();
    this.tries = this.flights.tries = false;
  }

  /** Draw everything handed over since the last frame, and forget it. */
  frame(cam: Camera): void {
    const { gl, programs, all, kept } = this;
    const [w, h] = this.points;
    const { aspect } = this;
    const whole = this.still.whole !== undefined;
    this.fit(whole ? 1 : aspect);
    const shadow = this.shadow!;
    const { eye, vp: straight } = this.view(cam, aspect);
    let vp = straight;

    // the map of what moves takes in all the picture shows and moves by whole points, its points of
    // a size out of a list: or shadows would crawl
    const area = this.stirs(cam);
    const least = Math.max(
      (area.x1 - area.x0) / (shadow.w - 4),
      (area.y1 - area.y0) / (shadow.h - 4),
    );
    const texel = pow(1.04, Math.ceil(Math.log(least) / Math.log(1.04)));
    const [lx, ly] = [shadow.w * texel, shadow.h * texel];
    const ox = Math.round((area.x0 + area.x1 - lx) / 2 / texel) * texel;
    const oy = Math.round((area.y0 + area.y1 - ly) / 2 / texel) * texel;
    const sunVP = this.matrix;
    S.castMatrix(sunVP, kept.slope, ox, oy, lx, ly);
    this.shadowAt.set([ox, oy, 1 / lx, 1 / ly]);

    all.tally.rectangles = all.tally.calls = 0;
    all.look(sides(vp), this.sun, BELOW);
    const way: Vec3 = [cam.at[0] - eye[0], cam.at[1] - eye[1], cam.at[2] - eye[2]].map(
      (v) => v / cam.away,
    ) as unknown as Vec3;
    all.sort(eye, way);
    // most of what stands lies in the shadow of nothing that moves
    this.dusky.begin(area, kept.slope);
    this.cubes.shade(this.dusky);
    this.puffs.shade(this.dusky);
    const { of: flown } = this.flights;
    if (flown?.n) {
      flown.shades(kept.slope);
      this.dusky.flecks(flown);
    }
    all.shaded(PASS.sun, PASS.coat | PASS.back, this.dusky);
    const pick = (pass: number, from = -Infinity, to = Infinity, but = 0): Picked => [
      all.pick(pass, { at: eye }, { but, from, to }),
      this.cuts ? all.pick(pass, { at: eye }, { cut: CUT, but, from, to }) : [],
    ];
    const low: Picked = [
      all.pick(PASS.sun, { at: this.sun, far: true }),
      this.cuts ? all.pick(PASS.sun, { at: this.sun, far: true }, { cut: CUT }) : [],
    ];
    const casts = all.tally.rectangles;
    // as deep as the picture is from its lower edge to its upper one
    const { ice } = this.still;
    const woven = this.weaves > 0 && this.weave.fits(this.often);
    const movers = pick(PASS.picture, -Infinity, Infinity, woven ? SITS : 0);
    const sitting: Picked = [
      woven ? all.pick(PASS.picture, { at: eye }, { cut: SITS, but: SITS }) : [],
      [],
    ];
    // what is under the ice is seen through it, so it has to be there before that is
    const sunk = [SUNK, SUNK | CUT].map((cut) =>
      woven && ice ? all.pick(PASS.picture, { at: eye }, { cut, but: SUNK }) : [],
    ) as [Run[], Run[]];
    const slices = Array.from({ length: SLICES }, (_, i) => {
      const at = (k: number): number =>
        whole ? FROM[k - 1]! : cam.away * (0.72 + (0.5 * k) / SLICES);
      return pick(PASS.coat, i ? at(i) : -Infinity, i < SLICES - 1 ? at(i + 1) : Infinity);
    });
    const bare = all.pick(PASS.bare, { at: eye }, { plain: true });
    const steps = all.pick(PASS.back, { at: eye }, { plain: true, sides: SIDES.rest });
    const tops = all.pick(PASS.back, { at: eye }, { sides: SIDES.top });
    all.levels(tops);
    const but = woven ? ROAMS : 0;
    const afar = [0, 1500, 3000].map((from, i, l) =>
      all.pick(
        PASS.far,
        { at: eye },
        { but, from: i ? from : -Infinity, to: l[i + 1] ?? Infinity },
      ),
    );
    const roaming = woven ? all.pick(PASS.far, { at: eye }, { cut: ROAMS, but: ROAMS }) : [];
    const below: Vec3 = [eye[0], eye[1], -eye[2]];
    const turned = [PASS.picture, PASS.coat].map((pass) =>
      ice
        ? (this.cuts ? [0, CUT] : [0]).flatMap((cut) =>
            all.pick(pass, { at: below }, { cut, but: SUNK, to: MIRROR }),
          )
        : [],
    );
    const glass = pick(PASS.glass);
    const water = all.pick(PASS.water, { at: eye });
    all.send(UNIT.u_things);
    this.cubes.send();
    const some = this.kept.reach < Infinity;
    this.puffs.send(eye);
    this.flights.send();
    this.halos.send();

    bind(gl, UNIT.u_mats, this.matTex);
    gl.disable(gl.BLEND);
    this.mirror.offer();
    kept.dress(this.day, this.sun, this.mirror.walls, this.thorough);
    bind(gl, UNIT.u_things, all.tex);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);

    /** Draw what a pass takes in, what is whole and what has a hole in it. */
    const blocks = (name: Blocks, l: readonly Picked[], set: (p: Program) => void): void => {
      for (const k of [0, 1] as const) {
        if (!l.some((p) => p[k].length)) continue;
        const p = [programs, this.holed][k]![name].use();
        set(p);
        const { hole } = this;
        if (k) gl.uniform4f(p.u('u_hole'), hole.x, hole.y, hole.z, hole.r);
        for (const runs of l) all.run(p, runs[k], UNIT.u_quads, UNIT.u_faces);
      }
    };

    /** Loose cubes do not hide that place. */
    const leaves = (p: Program): void => {
      const { hole } = this;
      gl.uniform4f(p.u('u_own'), hole.x, hole.y, hole.z, hole.clear);
    };

    // ---- the shadows of what moves
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fbo);
    gl.viewport(0, 0, shadow.w, shadow.h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (whole) {
      // its rim stays empty: what lies outside it reads that, and is in the sun
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(2, 2, shadow.w - 4, shadow.h - 4);
    }
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    blocks('sun', [low], (p) => {
      gl.uniformMatrix4fv(p.u('u_vp'), false, sunVP);
      gl.uniform3fv(p.u('u_sun'), this.sun);
    });
    let p: Program;
    for (const [l, name] of [
      [this.cubes, 'cubeSun'],
      [this.puffs, 'puffSun'],
      [this.flights, 'flownSun'],
    ] as const) {
      if (!l.n) continue;
      gl.disable(gl.CULL_FACE);
      p = programs[name].use();
      gl.uniformMatrix4fv(p.u('u_vp'), false, sunVP);
      const [x, y, z] = this.sun;
      gl.uniform3f(p.u('u_eye'), x * 1e6, y * 1e6, z * 1e6);
      if (l instanceof Flights) l.draw(p.u('u_now'));
      else l.draw(true);
      gl.enable(gl.CULL_FACE);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.disable(gl.SCISSOR_TEST);

    // ---- the picture
    const { lens, weave } = this;
    const { width, height } = this.canvas;
    // what stands goes into a smaller one first, looked at through another part of its points each time
    let shift: readonly [number, number] = [0, 0];
    if (woven) {
      const k = this.finely(this.weaves);
      const [sw, sh] = [Math.round(w * k), Math.round(h * k)];
      weave.open(Math.ceil(width * k), Math.ceil(height * k), sw, sh);
      shift = [(2 * weave.shift[0]) / sw, (2 * weave.shift[1]) / sh];
      vp = aside(vp, ...shift);
    } else {
      this.finely(0, !this.many);
      lens.open(width, height, w, h, !this.many);
    }
    const mirror = ice && under(vp, eye);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.62, 0.78, 0.95, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    kept.offer();
    this.plain.send(UNIT.u_plain);
    bind(gl, UNIT.u_shadow, shadow.tex);
    const { afar: beyond, plain } = this;
    beyond.drifts(this.sun, this.time);
    bind(gl, UNIT.u_clouds, beyond.clouds);
    this.facts();
    const lit = (p: Program): void => this.tells(p, vp, eye);
    const up = Math.tan(cam.lens / 2);
    const flat = Math.hypot(way[0], way[1]) || 1;
    const right: Vec3 = [way[1] / flat, -way[0] / flat, 0];
    const over: Vec3 = [-right[1] * -way[2], right[0] * -way[2], flat];
    /** The sky, wherever nothing is yet. */
    const heaven = (): void => this.heaven(eye, { way, over, right }, up * aspect, up, shift);
    blocks('block', woven ? [sunk, sitting] : [movers], lit);
    blocks('thing', slices, lit);
    blocks('block', [[[...bare, ...steps], []]], lit);
    const beyonds = (l: readonly Run[][]): void => {
      if (!l.some((runs) => runs.length)) return;
      p = programs.far.use();
      lit(p);
      gl.uniform4fv(p.u('u_crowd'), this.cheers.told);
      gl.uniform1i(p.u('u_sides'), this.still.sides ? 1 : 0);
      for (const runs of l) all.run(p, runs, UNIT.u_quads, UNIT.u_faces);
    };
    // (before the ground: that lies under them, and is not worked out where they hide it)
    beyonds(afar);
    if (mirror) {
      // what one sees in the ice, and the sky behind that: the ice is laid over it
      const below = (p: Program): void => this.tells(p, mirror.vp, mirror.eye);
      gl.frontFace(gl.CW);
      blocks('block', [[turned[0]!, []]], below);
      blocks('thing', [[turned[1]!, []]], below);
      gl.disable(gl.CULL_FACE);
      for (const [l, name] of [
        [this.cubes, 'cube'],
        [this.puffs, 'puff'],
        [this.flights, 'flown'],
      ] as const) {
        if (!l.n) continue;
        p = programs[name].use();
        below(p);
        gl.uniform4f(p.u('u_own'), 0, 0, 0, 0);
        if (l instanceof Flights) l.draw(p.u('u_now'));
        else l.draw();
      }
      gl.frontFace(gl.CCW);
      heaven();
      gl.enable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(
        gl.ONE,
        gl.SRC_ALPHA,
        gl.ZERO,
        !woven && !this.many ? gl.ZERO : gl.SRC_ALPHA,
      );
    }
    if (tops.length) {
      p = (some ? programs.lawn : programs.ground).use();
      lit(p);
      gl.uniform1f(p.u('u_level'), this.still.level);
      all.run(p, tops, UNIT.u_quads, UNIT.u_faces);
    }
    if (some) plain.draw(lit);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    if (some) {
      this.screens.draw(lit, (x, y, z, r) => this.tries || this.sees(x, y, z, r));
      const point = 1 / (this.broad * 1000);
      this.blades.draw(lit, way, point, h, this.time, this.thorough, this.still.tufts);
    }
    if (this.marks.n) {
      p = programs.mark.use();
      lit(p);
      gl.uniform3fv(p.u('u_ground'), this.earth);
      gl.uniform2f(p.u('u_age'), ...this.marks.age);
      this.marks.draw(gl, p.u('u_icy'));
    }
    if (this.pools.n) {
      gl.uniformMatrix4fv(programs.pool.use().u('u_vp'), false, vp);
      this.pools.draw(gl);
    }
    const flies = (): void => {
      if (this.cubes.n) {
        p = programs.cube.use();
        lit(p);
        leaves(p);
        this.cubes.draw();
      }
      if (this.flights.n) {
        p = programs.flown.use();
        lit(p);
        leaves(p);
        this.flights.draw(p.u('u_now'));
      }
      if (this.puffs.n) {
        p = programs.puff.use();
        lit(p);
        leaves(p);
        this.puffs.draw();
      }
      if (!whole) return;
      const point = 1 / (this.broad * 1000);
      this.floating.draw((to) => (lit(to), leaves(to)), way, point, this.time);
    };
    if (!woven) flies();
    if (whole) {
      beyond.draw(vp, eye, this.day, this.sun);
      gl.disable(gl.CULL_FACE);
      if (!mirror) heaven();
    }
    if (woven) {
      // all that stands is there: that goes where one sees it, and what moves over it, which tells of
      // its edges as it goes
      this.finely(0, !this.many);
      vp = straight;
      lens.open(width, height, w, h, !this.many);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      weave.lay(vp, ice ? Infinity : eye[2], w, h, !this.many);
      gl.enable(gl.CULL_FACE);
      blocks('block', [movers], lit);
      beyonds([roaming]);
      gl.disable(gl.CULL_FACE);
      flies();
    }
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    // what is seen through something shines through it as well, and has the edges it had
    const tells = !this.many;
    gl.blendFuncSeparate(
      ...([gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO] as const),
      tells ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA,
    );
    gl.enable(gl.CULL_FACE);
    if (water.length) {
      p = programs.water.use();
      lit(p);
      gl.uniform1f(p.u('u_time'), this.time);
      gl.uniform1i(p.u('u_ringed'), this.rings.n);
      if (this.rings.n) gl.uniform4fv(p.u('u_rings'), this.rings.all);
      all.run(p, water, UNIT.u_quads, UNIT.u_faces);
    }
    blocks('pane', [glass], lit);
    this.domes.draw(vp, eye, this.time, this.finer);
    gl.disable(gl.CULL_FACE);
    if (this.halos.n) {
      // light laid over light: it fills up what is missing to white, and never goes past it
      // (from behind, what it is about may be hidden, and it with that)
      if (!whole) gl.disable(gl.DEPTH_TEST);
      gl.blendFuncSeparate(
        ...([gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE] as const),
        tells ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA,
      );
      p = programs.halo.use();
      gl.uniformMatrix4fv(p.u('u_vp'), false, vp);
      gl.uniform3f(p.u('u_eye'), eye[0], eye[1], eye[2]);
      const f = 1 / Math.tan(cam.lens / 2);
      gl.uniform2f(p.u('u_wide'), f / aspect, f);
      gl.uniform3f(p.u('u_finer'), ...this.finer);
      this.halos.draw();
    }
    this.finely(0);
    gl.depthMask(true);
    this.lens.close(
      {
        rush: this.tries ? 1 : this.rush,
        towards: [0.5, 0.6],
        rings: this.pressed,
        n: this.bends(vp, cam),
      },
      this.tries,
    );
    const more =
      (this.cubes.n ? 2 : 0) +
      (this.flights.n ? 2 : 0) +
      (this.puffs.n ? 2 : 0) +
      (this.halos.n ? 1 : 0);
    const { rectangles, calls } = all.tally;
    this.drawn = { rectangles, calls: calls + more, sun: casts, above: 0 };
    for (const l of [this.cubes, this.puffs, this.halos]) l.clear();
    this.flights.of = null;
    this.rings.n = 0;
    this.blades.end();
    all.clear();
    this.cuts = false;
  }

  /** See whether any of what hardly ever changes is not as it was: then every program is told. */
  private facts(): void {
    const { known, kept, afar, mirror } = this;
    const { from, over, air } = afar.haze;
    let i = 0;
    let same = true;
    for (const l of [this.day, this.sun, kept.slope, kept.stillAt, this.dusk, air, mirror.walls])
      for (let k = 0; k < l.length; k++, i++) {
        const v = Math.fround(l[k]!);
        if (known[i] === v) continue;
        known[i] = v;
        same = false;
      }
    for (const v of [from, over]) {
      if (known[i] !== Math.fround(v)) same = false;
      known[i++] = v;
    }
    if (!same) this.told++;
  }

  /** What a program has to know of where all this is, by what light, and who looks at it. */
  private tells(p: Program, vp: Mat4, eye: Vec3): void {
    const { gl, kept, afar, plain, still, at } = this;
    const { reach } = kept;
    const some = reach < Infinity;
    if (p.told !== this.told) {
      p.told = this.told;
      gl.uniform3fv(p.u('u_light'), this.day);
      gl.uniform3fv(p.u('u_sun'), this.sun);
      gl.uniform2fv(p.u('u_slope'), kept.slope);
      gl.uniform2fv(p.u('u_stillAt'), kept.stillAt);
      gl.uniform2fv(p.u('u_overAt'), kept.stillAt);
      gl.uniform3fv(p.u('u_dusk'), this.dusk);
      afar.airs(p);
      gl.uniform3fv(p.u('u_walls'), this.mirror.walls);
    }
    gl.uniformMatrix4fv(p.u('u_vp'), false, vp);
    gl.uniform3f(p.u('u_eye'), eye[0], eye[1], eye[2]);
    gl.uniform4fv(p.u('u_shadowAt'), this.shadowAt);
    gl.uniform3f(p.u('u_finer'), ...this.finer);
    gl.uniform3f(p.u('u_known'), at[0], at[1], some ? reach - SQUARE * 1.5 : 1e9);
    gl.uniform4fv(p.u('u_drift'), afar.drift);
    if (!some) return;
    gl.uniform4f(p.u('u_fade'), at[0], at[1], reach * OVER.from, reach * OVER.to);
    gl.uniform4fv(p.u('u_whole'), plain.at);
    gl.uniform3f(p.u('u_living'), this.time % 3600, ...this.living);
    if (still.ice) gl.uniform2f(p.u('u_ice'), ...still.ice);
  }

  /** What is drawn from now on has so many points a side to one of the screen's, or, 0, is it: does what
   * moves there tell of its edges? */
  private finely(k: number, tells = false): number {
    this.finer = this.afar.finer = k ? [1 - k, Math.log(k) / Math.LN2, 1] : [0, 0, tells ? -1 : 0];
    return k;
  }

  /** The sky, wherever nothing is yet, for whoever looks that way and so far to the side and up, but
   * for a `shift` of that. */
  private heaven(
    eye: Vec3,
    { way, over, right }: Side,
    across: number,
    up: number,
    [x, y]: readonly [number, number] = [0, 0],
  ): void {
    const ways = Float32Array.of(
      ...right.map((v) => v * across),
      ...over.map((v) => v * up),
      ...way.map((v, i) => v - right[i]! * across * x - over[i]! * up * y),
    );
    // (over ice nothing is under one's feet but what the ice has in it)
    const whole = this.still.ice || this.kept.reach === Infinity ? NO_GROUND : this.plain.at;
    const { day, sun } = this;
    this.afar.heaven(eye, ways, { day, sun, whole }, this.time, UNIT.u_things);
    bind(this.gl, UNIT.u_things, this.all.tex);
  }

  /** Have what lies all round a place in whatever shines from now on: `draws` hands it over as it is
   * from afar, each time for another way to look. Before `prepare`. */
  mirrors(eye: Vec3, draws: () => void): void {
    const { gl, all, afar, programs } = this;
    bind(gl, UNIT.u_mats, this.matTex);
    afar.drifts(this.sun, this.time);
    this.mirror.make(eye, (vp, side, points) => {
      this.facts();
      this.planes = sides(vp);
      this.from = eye;
      this.ahead = side.way;
      this.broad = points / 2000;
      draws();
      all.look(this.planes, this.sun, BELOW);
      all.sort(eye, side.way);
      const runs = all.pick(PASS.far, { at: eye });
      all.send(UNIT.u_things);
      this.plain.send(UNIT.u_plain);
      bind(gl, UNIT.u_clouds, afar.clouds);
      gl.enable(gl.CULL_FACE);
      const p = programs.far.use();
      this.tells(p, vp, eye);
      gl.uniform4fv(p.u('u_crowd'), this.cheers.told);
      gl.uniform1i(p.u('u_sides'), this.still.sides ? 1 : 0);
      all.run(p, runs, UNIT.u_quads, UNIT.u_faces);
      afar.draw(vp, eye, this.day, this.sun);
      this.heaven(eye, side, 1, 1);
      all.clear();
    });
  }

  /** Where those rings are in the picture, the hardest of them: how many. */
  private bends(vp: Mat4, cam: Camera): number {
    const { presses, pressed } = this;
    const up = 2 * Math.tan(cam.lens / 2);
    let n = 0;
    for (let i = 0; i < presses.length && n < BENDS; i += 5) {
      const [x, y, z] = [presses[i]!, presses[i + 1]!, presses[i + 2]!];
      const deep = vp[3]! * x + vp[7]! * y + vp[11]! * z + vp[15]!;
      if (deep < 40) continue;
      const u = (vp[0]! * x + vp[4]! * y + vp[8]! * z + vp[12]!) / deep;
      const v = (vp[1]! * x + vp[5]! * y + vp[9]! * z + vp[13]!) / deep;
      const wide = presses[i + 3]! / (up * deep);
      pressed.set([u * 0.5 + 0.5, v * 0.5 + 0.5, wide, presses[i + 4]!], n * 4);
      n++;
    }
    presses.length = 0;
    return n;
  }

  /** The map of what moves in the shape of the picture: broad, or tall. */
  private fit(aspect: number): void {
    const shape = aspect > 1.25 ? 'broad' : aspect < 0.8 ? 'tall' : 'square';
    if (this.shape === shape) return;
    this.shape = shape;
    const { gl, shadowSize: n } = this;
    drop(gl, this.shadow);
    const to = (v: number): number => Math.round(v / 32) * 32;
    const [w, h] = { broad: [1.3, 0.77], tall: [0.77, 1.3], square: [1, 1] }[shape] as [
      number,
      number,
    ];
    this.shadow = depthTarget(gl, to(n * w), to(n * h));
  }
}

/** How far a square of the ground reaches from its middle, with all that swells or grows on it. */
const REACH = SQUARE * 0.71 + 10;

/** The stretch that takes in some places. */
function round(l: readonly (readonly [number, number])[]): Area {
  const [x, y] = [l.map((p) => p[0]), l.map((p) => p[1])];
  return { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) };
}
