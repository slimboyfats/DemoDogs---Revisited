import { Afar, type Beyond, type Hills, type Hour } from './afar';
import { about, clip, type Area } from './area';
import { Batch, CUT, PLAIN, SIDES, SUNK, type Call } from './batch';
import { Blades } from './blades';
import { Domes } from './domes';
import { pow, sq } from './exact';
import { Facts, Tints, Told } from './facts';
import { Floating } from './motes';
import { depthTarget, drop, primes, Program, sets, shows, type Target, texture } from './gl';
import { HALF_FS, ROW_FS, tryFS } from './halves';
import { FREE, Kept, SWELL, UNIT, type Still } from './kept';
import { BENDS, Lens, SPILT } from './lens';
import { Mirror, type Side } from './mirror';
import { lights, NOON, type Light } from './light';
import { Marks } from './marks';
import { linear, M, MATERIAL_ROWS, materialOf, materialTable } from './materials';
import {
  lookAt,
  mul,
  narrows,
  normalize,
  perspective,
  sides,
  sub,
  type Mat4,
  type Vec3,
} from './math';
import type { Mesh } from './mesher';
import { COAT_ROWS } from './coats';
import { Dusky } from './dusky';
import {
  COAT_FS,
  coatVS,
  EVEN_FS,
  FLOOR_FS,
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
import { Sites } from './sites';
import { Screens } from './screens';
import * as S from './shaders';
import { Signs } from './signs';
import { polishFS } from './polish';
import { RIM, stirred } from './stirs';
import { PASS, Store, type Finer, type Handle } from './store';
import { Swarm } from './swarm';
import { Rings, WATER_FS, WATER_VS } from './water';

export type { Area } from './area';
export type { Still } from './kept';
export { PASS, type Finer, type Handle } from './store';
export type { Site } from './sites';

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

/** So many milliseconds at a time the page is at what the first picture would have to wait for. */
const READIES = 12;
/** What more is wanted of a chip than all of them can do. */
const ASKED = ['KHR_parallel_shader_compile', 'EXT_texture_filter_anisotropic'] as const;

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
/** A picture of a race, which has some hundreds of things near by, is drawn in so many slices from the eye on, as what
 * is near hides what is far. */
const SLICES = 8;

/** In a big world what is further off than this from the eye is seen from afar whatever is known of
 * it; the ground goes over into the picture of it from so much of the way out on, and to where. */
const OVER = { from: 0.72, to: 0.93 } as const;
/** A block takes in no less than this many points of the screen, or bigger ones are drawn. */
const LEAST = 1.7;
/** How high up the middle of a thing is, more or less; and what is right beside the eye counts as this
 * part of how far off it is, as nobody sees it there. */
const MIDDLING = 40;
const SIDEWAYS = 0.4;
/** How much shows through ice where there is none. */
const NO_ICE = [0, 0] as const;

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
type Picked = readonly [readonly Call[], readonly Call[]];
const NONE: readonly Call[] = [];

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  /** What stands and lies still here. */
  still: Still = NOWHERE;
  /** Towards the sun, and the light of the day as the shaders are given it. */
  private sun: Vec3 = NOON.from;
  private day = lights(NOON);
  private living: readonly [number, number] = [0, 0];
  /** What wheels leave on the ground, and what that is like without it. */
  private readonly earth = new Told('u_ground', 24, 3);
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
  /** What light bends over in this picture (engine/polish.ts), by what it is a picture of (`Handle.of`): that is
   * what is drawn in place of it. Who stands right before the eye to be looked at, as before a round and after it,
   * is there in smaller blocks as well. */
  finer: ReadonlyMap<string, Finer> | null = null;
  /** How sharp the picture is drawn, 1 being as sharp as the screen: it may change with every one. */
  scale = 1;
  /** How fast all streams by, 0 to 1, for the edges of the picture. */
  rush = 0;
  /** Rings of pressed air this frame, five numbers each: their middle, how wide, how hard. */
  private readonly presses: number[] = [];
  private readonly pressed = new Float32Array(BENDS * 4);
  readonly lens: Lens;
  /** Whether each point is drawn several times over, for the edges in it, and does not tell of them
   * (edges.ts): dearer by far, and there to be held against the other. */
  many = false;
  /** What lies all round, for whatever shines. */
  readonly mirror: Mirror;
  /** The planes that shut in the picture there is to be. */
  private planes: Float64Array = new Float64Array(0);

  readonly kept: Kept;
  private readonly store: Store;
  /** Everything that is drawn this frame. */
  private readonly all: Batch;
  /** What stands far off: that is told of once. */
  readonly sites: Sites;
  /** Whether any of it has a hole in it. */
  private cuts = false;
  /** Whether all of it is to have one, as this picture is there to try everything out. */
  private tries = false;
  /** How many places the air glowed at in the last picture. */
  private glowed = 0;
  private readonly matTex: WebGLTexture;
  private readonly programs: Record<
    | Blocks
    | 'ground'
    | 'lawn'
    | 'far'
    | 'print'
    | 'fine'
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
   * many points of the screen a block a thousand off is broad. */
  from: Vec3 = [0, 0, 0];
  private at: Vec3 = [0, 0, 0];
  private broad = 1;
  /** What `size` goes by. */
  private readonly sized = new Float64Array(6);
  private shadow: Target | null = null;
  private shape = '';
  private readonly shadowSize: number;
  private readonly thorough: boolean;
  private readonly matrix = new Float32Array(16);
  private readonly dusky = new Dusky();
  /** What the programs are told: of the picture, of the one there is of it in ice, and of the map of what
   * moves; and by what light all that is. */
  private readonly facts = { seen: new Facts(), ice: new Facts(), sun: new Facts() } as const;
  private readonly tints = new Tints();
  /** The corner of the map of what moves, and one over its size. */
  private readonly shadowAt = new Float32Array(4);
  /** To the right, up and ahead, as far as the edges of the picture are. */
  private readonly aims = new Float32Array(9);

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
    for (const name of ASKED) gl.getExtension(name);
    this.shadowSize = options.shadow ?? 1536;
    this.thorough = options.thorough ?? false;
    // all of them set to work at once: most phones build them side by side
    const make = (name: string, vs: string, fs: string): Program =>
      new Program(gl, name, vs, fs, UNIT);
    const blocks = (cut: boolean): Record<Blocks, Program> => ({
      block: make('block', S.blockVS(cut), S.blockFS(cut)),
      thing: make('thing', S.thingVS(cut), S.thingFS(cut)),
      sun: make('sun', S.sunVS(cut), S.depthFS(cut)),
      pane: make('pane', S.blockVS(cut), S.paneFS(cut)),
    });
    this.programs = {
      ...blocks(false),
      ground: make('ground', groundVS(), groundFS()),
      lawn: make('lawn', groundVS(true), groundFS(true)),
      far: make('far', S.FAR_VS, S.FAR_FS),
      print: make('print', S.PRINT_VS, S.PRINT_FS),
      fine: make('fine', S.blockVS(), polishFS()),
      water: make('water', WATER_VS, WATER_FS),
      mark: make('mark', S.MARK_VS, S.MARK_FS),
      pool: make('pool', POOL_VS, POOL_FS),
      cube: make('cube', S.CUBE_VS, S.CUBE_FS),
      cubeSun: make('cubeSun', S.CUBE_SUN_VS, S.depthFS()),
      flown: make('flown', FLOWN_VS, S.CUBE_FS),
      flownSun: make('flownSun', FLOWN_SUN_VS, S.depthFS()),
      puff: make('puff', PUFF_VS, PUFF_FS),
      puffSun: make('puffSun', PUFF_SUN_VS, S.depthFS()),
      halo: make('halo', S.HALO_VS, S.HALO_FS),
      above: make('above', S.ABOVE_VS, S.ABOVE_FS),
      floor: make('floor', S.SHEET_VS, FLOOR_FS),
      round: make('round', S.SHEET_VS, S.ROUND_FS),
      light: make('light', S.SHEET_VS, LIGHT_FS),
      even: make('even', S.SHEET_VS, EVEN_FS),
      paint: make('paint', S.SHEET_VS, PAINT_FS),
      coat: make('coat', coatVS(COAT_ROWS), COAT_FS),
      half: make('half', S.SHEET_VS, HALF_FS),
      row: make('row', S.SHEET_VS, ROW_FS),
      tryFlat: make('try', S.SHEET_VS, tryFS(false)),
      tryBook: make('try', S.SHEET_VS, tryFS(true)),
    };
    this.holed = blocks(true);
    this.lens = new Lens(gl, UNIT, options.smooth ?? true, this.thorough ? 0 : SPILT);
    this.mirror = new Mirror(gl, UNIT);
    this.afar = new Afar(gl, UNIT);
    this.domes = new Domes(gl, UNIT);
    this.blades = new Blades(gl, UNIT);
    this.floating = new Floating(gl, UNIT);
    this.screens = new Screens(gl, UNIT);
    this.plain = new Plain(gl, UNIT);
    this.signs = new Signs(gl, UNIT);
    this.store = new Store(gl, FREE);
    this.all = new Batch(gl, this.store, 0);
    this.sites = new Sites(gl, UNIT.u_sites);
    this.kept = new Kept(gl, this.store, this.programs, this.tints);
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
      linear(materialOf(m).color).forEach((c, k) => {
        this.earth.set(i * 3 + k, c * much);
      });
    });
    // the sky alone beside sky and sun, on a level place: how much of each colour is left there
    const left = [0, 1, 2].map((c) => {
      const sky = this.day[12 + c]!;
      return Math.sqrt(sky / (sky + this.day[c]! * day.from[2]));
    });
    const mean = left[0]! * 0.3 + left[1]! * 0.55 + left[2]! * 0.15;
    this.tints.lay('u_light', this.day);
    this.tints.lay(
      'u_dusk',
      left.map((l) => l / mean),
    );
    this.kept.clear(this.sun);
  }

  /** What hour it is out there, that of a clear day if nothing is said. */
  hour(now?: Hour): void {
    this.afar.hour(now);
    this.floating.of = now?.motes;
  }

  /** What lies beyond the world, as `landOf` has it, or that nothing does; without `hills` it is only known
   * what sky it lies under. */
  beyond(b: Beyond | null, hills: Hills | null): void {
    if (b) this.afar.lay(b, hills);
    else this.afar.clear();
    this.mirror.clear();
  }

  /** So much of its height has the land beyond, 1 being all of it. */
  rises(up: number): void {
    this.afar.up = up;
  }

  /** Put a mesh on the graphics chip. `of`: what it is a picture of, if there may be a finer one of that. */
  upload(mesh: Mesh, passes: number = PASS.all, of = ''): Handle {
    return this.store.upload(mesh, passes, of);
  }

  /** Forget a mesh: its place goes to the next one. Nothing may draw it after this. */
  release(h: Handle): void {
    this.store.release(h);
    // what was drawn of it in this frame is not
    for (const p of [h, h.glass]) {
      if (!p) continue;
      this.all.forget(p);
      this.sites.forget(p);
    }
  }

  /** How many rectangles there is room for, and how many of those places are taken. */
  get held(): { room: number; taken: number } {
    return this.store.held;
  }

  /** Whether all that draws has been made ready: before that the first picture has to wait for it. */
  get built(): boolean {
    return (this.ready ||=
      this.afar.done &&
      this.lens.done &&
      this.mirror.done &&
      this.domes.done &&
      this.blades.done &&
      this.floating.done &&
      this.screens.done &&
      this.plain.done &&
      this.signs.done &&
      [this.programs, this.holed].every((l) => Object.values(l).every((p) => p.done)));
  }
  private ready = false;

  /** What the first picture would have to wait for, one bit after another for as long as nobody looks on: each
   * program is told what it has need of, and then it is found out what this chip can do. */
  *readies(): Generator<void> {
    for (let more = true; more; yield) {
      const till = performance.now() + READIES;
      do more = primes();
      while (more && performance.now() < till);
      more ||= !this.built;
    }
    this.kept.tries();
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
    const { sized: s } = this;
    const dx = x - s[0]!;
    const dy = y - s[1]!;
    const deep = dx * s[2]! + dy * s[3]! + s[4]!;
    const wide = Math.sqrt(dx * dx + dy * dy) * SIDEWAYS;
    return (deep > wide ? deep : wide) * s[5]!;
  }

  /** What that takes, worked out once for a picture seen from there and that way, `broad` points of it a thousandth
   * of a block one block off. */
  private looks(from: Vec3, ahead: Vec3, broad: number): void {
    this.from = from;
    this.broad = broad;
    const { sized: s } = this;
    s[0] = from[0];
    s[1] = from[1];
    s[2] = ahead[0];
    s[3] = ahead[1];
    s[4] = (MIDDLING - from[2]) * ahead[2];
    s[5] = LEAST / (broad * 1000);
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

  /** The same where one knows that all is known about the place. `shades`: it throws a shadow. */
  put(h: Handle, m: Mat4, lx = 0, ly = 0, shades = true): void {
    const { all } = this;
    const sunk = this.sunk ? SUNK : 0;
    all.own[3] = this.sunned ? 1 : 0;
    const fine = h.of ? this.finer?.get(h.of) : undefined;
    if (fine) {
      all.may = PASS.fine | PASS.glass | sunk;
      all.draw(fine.h, fine.small ? mul(m, fine.small) : m, lx, ly);
    } else if (this.tries && h.of) {
      all.may = PASS.fine;
      all.draw(h, m);
    }
    // (the shadow it throws is the one it always has)
    const seen = fine ? 0 : PASS.picture | PASS.glass | sunk | this.holes();
    all.may = seen | (shades ? PASS.sun : 0);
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
   * no shade at all, and with the air there is in between. */
  far(h: Handle, m: Mat4, lx = 0, ly = 0): void {
    this.all.may = PASS.far | PASS.glass;
    this.all.draw(h, m, lx, ly);
  }

  /** The glass alone of something that is drawn as one of the `sites`. */
  glazes(h: Handle, m: Mat4): void {
    this.all.may = PASS.glass;
    this.all.draw(h, m);
  }

  private holes(): number {
    if (!this.cut && !this.tries) return 0;
    this.cuts = true;
    return CUT;
  }

  /**
   * From where to where the row of squares of the ground lies in the picture whose middles are as far north as
   * `y`, each of them reaching `room` from there; and no further off than any of it is painted. The least and the
   * most a middle may lie to the east go into `out`: all in between are.
   */
  across(y: number, room: number, out: Float64Array): void {
    const { planes, at, kept } = this;
    const far = kept.reach * OVER.to + SQUARE * 0.75;
    const north = y - at[1];
    const wide = Math.sqrt(Math.max(0, far * far - north * north));
    out[0] = at[0] - wide;
    out[1] = at[0] + wide;
    narrows(planes, y, room, out);
  }

  /** Draw a square of the ground, as it was painted if it was. */
  ground(h: Handle, m: Mat4, a: number, b: number): void {
    const { all, still, kept } = this;
    const layer = kept.layer(a, b);
    if (still.sees !== undefined) {
      // where it is not painted yet it is seen as from afar
      if (layer < 0) return;
      this.plain.leave(a, b);
      if (this.living[0] || still.tufts) {
        this.blades.square(a, b, layer, kept.grows(layer));
      }
      if (all.level(h, m, layer)) return;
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

  /**
   * Which of `n` places have anything in the picture, or may have within `room` of that: three numbers to
   * each, where on level ground it is and how far all that is there reaches. `about`: only those near
   * which something is kept, or no more than so much further off. Their numbers go into `out`; how many.
   */
  among(at: Float64Array, n: number, room: number, out: Int32Array, about = Infinity): number {
    const { planes: p } = this;
    const [a, b, d, e, f, h] = [p[0]!, p[1]!, p[3]!, p[4]!, p[5]!, p[7]!];
    const [i, j, l, m, o, q] = [p[8]!, p[9]!, p[11]!, p[12]!, p[13]!, p[15]!];
    const [s, t, u] = [p[16]!, p[17]!, p[19]!];
    let many = 0;
    for (let k = 0, w = 0; k < n; k++, w += 3) {
      const x = at[w]!;
      const y = at[w + 1]!;
      const far = at[w + 2]!;
      const off = -far - room;
      if (a * x + b * y + d < off || e * x + f * y + h < off) continue;
      if (i * x + j * y + l < off || m * x + o * y + q < off || s * x + t * y + u < off) continue;
      if (about < Infinity && !this.close(x, y, far + about)) continue;
      out[many++] = k;
    }
    return many;
  }

  /** The stretch of level ground the shadows of all a camera shows fall on, that and whatever
   * stands there. */
  private cast(cam: Camera): Area {
    const [ux, uy, uz] = this.sun;
    const { high, whole } = this.still;
    if (whole) {
      const { x0, y0, x1, y1 } = this.shows(cam);
      // how far to both sides that of the lowest falls, and that of the highest
      const [low, up] = [BELOW / uz, -high / uz];
      return {
        x0: x0 + Math.min(low * ux, up * ux),
        y0: y0 + Math.min(low * uy, up * uy),
        x1: x1 + Math.max(low * ux, up * ux),
        y1: y1 + Math.max(low * uy, up * uy),
      };
    }
    return round(
      [-BELOW, high].flatMap((z) =>
        this.onGround(cam, z).map(([x, y]) => [x - (z * ux) / uz, y - (z * uy) / uz] as const),
      ),
    );
  }

  /** The stretch of it the shadows of what moves are worked out for. */
  private stirs(cam: Camera): Area {
    return this.still.whole ? stirred(cam) : this.cast(cam);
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
    shows(this.gl, UNIT.u_mats, this.matTex);
    this.at = cam.at;
    this.blades.begin(eye, planes, cam.away, this.still.tufts);
    const broad = this.canvas.height / (2 * Math.tan(cam.lens / 2) * 1000);
    this.looks(eye, normalize(sub(cam.at, eye)), broad);
    this.kept.step(
      this.still,
      { view: this.shows(cam), within, cast: this.cast(cam), fine, eye, at: cam.at },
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
      this.kept.readies();
      // a bubble is one, and where there are no homes nobody has seen any yet
      this.domes.add({
        ...{ x: 0, y: 0, z: 0, r: 0, color: [0, 0, 0], trim: [0, 0, 0] },
        ...{ flares: 0, thin: 0, knocks: [[0, 0, 0, 0]] },
      });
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
    const { eye, vp } = this.view(cam, aspect);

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
    const pick = (pass: number, from = -Infinity, to = Infinity): Picked => [
      all.pick(pass, { at: eye }, { from, to }),
      this.cuts ? all.pick(pass, { at: eye }, { cut: CUT, from, to }) : [],
    ];
    const low: Picked = [
      all.pick(PASS.sun, { at: this.sun, far: true }),
      this.cuts ? all.pick(PASS.sun, { at: this.sun, far: true }, { cut: CUT }) : [],
    ];
    const casts = all.tally.rectangles;
    // as deep as the picture is from its lower edge to its upper one
    const { ice } = this.still;
    const movers = pick(PASS.picture);
    const finest = this.finer || this.tries ? all.pick(PASS.fine, { at: eye }) : NONE;
    // (there are only a few of them near by in an arena: they need not be cut up by how near they are)
    const slices = whole
      ? [pick(PASS.coat)]
      : Array.from({ length: SLICES }, (_, i) => {
          const at = (k: number): number => cam.away * (0.72 + (0.5 * k) / SLICES);
          return pick(PASS.coat, i ? at(i) : -Infinity, i < SLICES - 1 ? at(i + 1) : Infinity);
        });
    const bare = all.pick(PASS.bare, { at: eye }, { plain: true });
    const steps = all.pick(PASS.back, { at: eye }, { plain: true, sides: SIDES.rest });
    const tops = all.pick(PASS.back, { at: eye }, { sides: SIDES.top });
    all.levels(tops);
    const sited = this.sites.calls(all);
    const afar = all.pick(PASS.far, { at: eye });
    const below: Vec3 = [eye[0], eye[1], -eye[2]];
    const turned = [PASS.picture, PASS.coat, PASS.fine].map((pass) =>
      ice
        ? (this.cuts ? [0, CUT] : [0]).flatMap((cut) =>
            all.pick(pass, { at: below }, { cut, but: SUNK, to: MIRROR }),
          )
        : [],
    );
    const glass = pick(PASS.glass);
    const water = all.pick(PASS.water, { at: eye });
    // all that is new goes to the chip before any of the picture is drawn: a phone draws that a tile at a
    // time, all that goes into it over and over, and has to stop for what comes in the middle
    all.send(UNIT.u_things);
    shows(gl, UNIT.u_sites, this.sites.send());
    const some = kept.reach < Infinity;
    this.cubes.send();
    this.puffs.send(eye);
    this.flights.send();
    this.halos.send();
    this.marks.send(gl);
    this.pools.send(gl);
    this.plain.send(UNIT.u_plain, this.thorough);
    if (some) {
      this.plain.tells();
      this.screens.send((x, y, z, r) => this.tries || this.sees(x, y, z, r));
      this.blades.send(h, this.time, this.thorough);
    }

    shows(gl, UNIT.u_mats, this.matTex);
    sets(gl, gl.BLEND, false);
    this.mirror.offer();
    kept.dress(this.still, this.sun, this.mirror.walls, this.thorough);
    shows(gl, UNIT.u_things, all.tex);
    sets(gl, gl.DEPTH_TEST, true);
    sets(gl, gl.CULL_FACE, true);
    gl.depthMask(true);

    // where all is there to be tried out each program draws something, if only what is meant for another: on the first
    // screen of the canyon there is nothing that moves and could have a hole, and no glass, and three of them drew for
    // the first time as somebody drove behind a rock
    const spare = this.tries
      ? [...movers, ...low, ...slices.flat()].find((l) => l.length)?.slice(0, 1)
      : undefined;
    /** Draw what a pass takes in, what is whole and what has a hole in it. */
    const blocks = (name: Blocks, l: readonly Picked[], set: (p: Program) => void): void => {
      for (const k of [0, 1] as const) {
        const none = !l.some((p) => p[k].length);
        if (none && !spare) continue;
        const p = [programs, this.holed][k]![name].use();
        set(p);
        for (const calls of l) all.show(p, calls[k]);
        if (none) all.show(p, spare!);
      }
    };

    // ---- the shadows of what moves
    const { seen, ice: turnedOver, sun: thrown } = this.facts;
    const { sun, hole, tints } = this;
    thrown.lay('u_vp', sunVP);
    thrown.lay('u_sun', sun);
    thrown.put('u_eye', sun[0] * 1e6, sun[1] * 1e6, sun[2] * 1e6);
    thrown.put('u_hole', hole.x, hole.y, hole.z, hole.r);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fbo);
    gl.viewport(0, 0, shadow.w, shadow.h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (whole) {
      // its rim stays empty: what lies outside it reads that, and is in the sun
      sets(gl, gl.SCISSOR_TEST, true);
      gl.scissor(2, 2, shadow.w - 4, shadow.h - 4);
    }
    sets(gl, gl.POLYGON_OFFSET_FILL, true);
    gl.polygonOffset(1.5, 2);
    blocks('sun', [low], (p) => {
      thrown.tell(gl, p);
    });
    let p: Program;
    for (const [l, name] of [
      [this.cubes, 'cubeSun'],
      [this.puffs, 'puffSun'],
      [this.flights, 'flownSun'],
    ] as const) {
      if (!(l instanceof Puffs ? l.casts : l.n)) continue;
      sets(gl, gl.CULL_FACE, false);
      p = programs[name].use();
      thrown.tell(gl, p);
      if (l instanceof Flights) l.draw(p);
      else l.draw(true);
    }
    sets(gl, gl.CULL_FACE, true);
    sets(gl, gl.POLYGON_OFFSET_FILL, false);
    sets(gl, gl.SCISSOR_TEST, false);

    // ---- the picture
    const tells = !this.many;
    kept.offer();
    shows(gl, UNIT.u_shadow, shadow.tex);
    const { afar: beyond, plain } = this;
    beyond.drifts(sun, this.time);
    shows(gl, UNIT.u_clouds, beyond.clouds);
    const up = Math.tan(cam.lens / 2);
    const point = (2 * up) / h;
    this.writes(seen, vp, eye, point, tells, hole.clear);
    const lit = (p: Program): void => {
      seen.tell(gl, p);
      tints.tell(gl, p);
    };
    if (some) this.blades.grows(lit, way, 1 / (this.broad * 1000));
    const { width, height } = this.canvas;
    this.lens.open(width, height, w, h, tells);
    const mirror = ice && under(vp, eye);
    sets(gl, gl.DEPTH_TEST, true);
    gl.clearColor(0.62, 0.78, 0.95, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const flat = Math.hypot(way[0], way[1]) || 1;
    const right: Vec3 = [way[1] / flat, -way[0] / flat, 0];
    const over: Vec3 = [-right[1] * -way[2], right[0] * -way[2], flat];
    /** The sky, wherever nothing is yet. */
    const heaven = (): void => this.heaven(seen, { way, over, right }, up * aspect, up);
    if (finest.length) {
      p = programs.fine.use();
      lit(p);
      all.show(p, finest);
    }
    blocks('block', [movers], lit);
    blocks('thing', slices, lit);
    blocks('block', [[[...bare, ...steps], []]], lit);
    // (before the ground: that lies under them, and is not worked out where they hide it; and where all is there to be
    // tried out, what is near as well, or a program may have nothing to draw)
    this.farOff(sited, this.tries ? [...afar, ...movers.flat()] : afar, lit);
    if (mirror) {
      // what one sees in the ice, and the sky behind that: the ice is laid over it
      this.writes(turnedOver, mirror.vp, mirror.eye, point, tells);
      const turns = (p: Program): void => {
        turnedOver.tell(gl, p);
        tints.tell(gl, p);
      };
      gl.frontFace(gl.CW);
      blocks('block', [[turned[0]!, []]], turns);
      blocks('thing', [[turned[1]!, []]], turns);
      if (turned[2]!.length) {
        p = programs.fine.use();
        turns(p);
        all.show(p, turned[2]!);
      }
      sets(gl, gl.CULL_FACE, false);
      for (const [l, name] of [
        [this.cubes, 'cube'],
        [this.puffs, 'puff'],
        [this.flights, 'flown'],
      ] as const) {
        if (!l.n) continue;
        p = programs[name].use();
        turns(p);
        if (l instanceof Flights) l.draw(p);
        else l.draw();
      }
      gl.frontFace(gl.CCW);
      heaven();
      sets(gl, gl.CULL_FACE, true);
      sets(gl, gl.BLEND, true);
      gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, tells ? gl.ZERO : gl.SRC_ALPHA);
    }
    if (tops.length) {
      p = (some ? programs.lawn : programs.ground).use();
      lit(p);
      all.show(p, tops);
    }
    if (some) plain.draw(lit);
    sets(gl, gl.BLEND, false);
    sets(gl, gl.CULL_FACE, false);
    if (some) this.screens.draw(lit);
    // grass, marks and pools leave no depth behind: what comes after them is laid over them
    gl.depthMask(false);
    if (some) this.blades.draw(lit, vp, way);
    if (this.marks.n) {
      p = programs.mark.use();
      lit(p);
      this.earth.tell(gl, p);
      this.marks.draw(gl, p);
    }
    if (this.pools.n) {
      lit(programs.pool.use());
      this.pools.draw(gl);
    }
    gl.depthMask(true);
    sets(gl, gl.BLEND, false);
    if (this.cubes.n) {
      lit(programs.cube.use());
      this.cubes.draw();
    }
    if (this.flights.n) {
      p = programs.flown.use();
      lit(p);
      this.flights.draw(p);
    }
    if (this.puffs.n) {
      lit(programs.puff.use());
      this.puffs.draw();
    }
    if (whole) {
      const point = 1 / (this.broad * 1000);
      this.floating.draw(lit, way, point);
      beyond.draw(seen, tints, vp);
      sets(gl, gl.CULL_FACE, false);
      if (!mirror) heaven();
    }
    sets(gl, gl.BLEND, true);
    gl.depthMask(false);
    // what is seen through something shines through it as well, and has the edges it had
    gl.blendFuncSeparate(
      ...([gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO] as const),
      tells ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA,
    );
    sets(gl, gl.CULL_FACE, true);
    if (water.length) {
      p = programs.water.use();
      lit(p);
      p.many('u_ringed', this.rings.n);
      if (this.rings.n) gl.uniform4fv(p.u('u_rings'), this.rings.all);
      all.show(p, water);
    }
    blocks('pane', [glass], lit);
    this.domes.draw(lit, eye);
    sets(gl, gl.CULL_FACE, false);
    if (this.halos.n) {
      // light laid over light: it fills up what is missing to white, and never goes past it
      // (from behind, what it is about may be hidden, and it with that)
      if (!whole) sets(gl, gl.DEPTH_TEST, false);
      gl.blendFuncSeparate(
        ...([gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE] as const),
        tells ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA,
      );
      p = programs.halo.use();
      lit(p);
      const f = 1 / Math.tan(cam.lens / 2);
      p.two('u_wide', f / aspect, f);
      this.halos.draw();
    }
    gl.depthMask(true);
    if (this.halos.n > this.glowed) this.lens.flares();
    this.glowed = this.halos.n;
    this.lens.close(
      {
        rush: this.tries ? 1 : this.rush,
        towards: [0.5, 0.6],
        rings: this.pressed,
        n: this.bends(vp, cam),
      },
      performance.now(),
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
    this.sites.clear();
    all.clear();
    this.cuts = false;
  }

  /** Draw what is far off: what stands there for good (engine/sites.ts), and all else. What is only ever seen from
   * there has a program of its own, as it is printed (engine/prints.ts); the rest is nearer, and may hide some of it. */
  private farOff(sited: readonly Call[], others: readonly Call[], lit: (p: Program) => void): void {
    const { all, programs } = this;
    for (const far of [false, true]) {
      const some = (l: readonly Call[]): boolean => l.some(({ page }) => page.far === far);
      if (!some(sited) && !some(others)) continue;
      const p = (far ? programs.print : programs.far).use();
      lit(p);
      for (const calls of [sited, others]) {
        if (!some(calls)) continue;
        p.many('u_sited', calls === sited ? 1 : 0);
        all.show(p, calls, far);
      }
    }
  }

  /** What there is to know of a picture (engine/facts.ts): from where all this is seen, and by what way it
   * gets there. `point`: how broad a point of it is one block off; `tells`: its points tell of their edges;
   * `clear`: how wide a way loose cubes leave free. */
  private writes(to: Facts, vp: Mat4, eye: Vec3, point: number, tells: boolean, clear = 0): void {
    const { kept, afar, plain, still, at, hole, living, marks } = this;
    const { reach } = kept;
    const { from, over, air } = afar.haze;
    // whether it is a big world, of which something is kept only about that place
    const some = reach < Infinity;
    const { ice = NO_ICE } = still;
    to.lay('u_vp', vp);
    to.lay('u_eye', eye);
    to.put('u_broad', point);
    to.put('u_tells', tells ? 1 : 0);
    to.lay('u_shadowAt', this.shadowAt);
    to.put('u_rim', this.still.whole ? RIM : 1e6);
    to.put('u_known', at[0], at[1], some ? reach - SQUARE * 1.5 : 1e9);
    to.put('u_time', this.time);
    to.lay('u_drift', afar.drift);
    to.put('u_fade', at[0], at[1], some ? reach * OVER.from : 0, some ? reach * OVER.to : 0);
    to.lay('u_whole', plain.at);
    to.put('u_living', this.time % 3600, living[0], living[1]);
    to.put('u_level', still.level);
    to.lay('u_sun', this.sun);
    // (over ice nothing is under one's feet but what the ice has in it)
    to.put('u_footed', some && !still.ice ? 1 : 0);
    to.lay('u_slope', kept.slope);
    to.lay('u_stillAt', kept.stillAt);
    to.put('u_haze', from, 1 / over, 1 / Math.max(...air));
    to.put('u_sides', still.sides ? 1 : 0);
    to.lay('u_walls', this.mirror.walls);
    to.put('u_clear', clear);
    to.put('u_hole', hole.x, hole.y, hole.z, hole.r);
    to.lay('u_crowd', this.cheers.told);
    to.put('u_ice', ice[0], ice[1]);
    to.put('u_age', marks.age[0], marks.age[1]);
    this.tints.lay('u_air', air);
  }

  /** The sky, wherever nothing is yet, for whoever looks that way and so far to the side and up. */
  private heaven(of: Facts, { way, over, right }: Side, across: number, up: number): void {
    const { aims } = this;
    for (let i = 0; i < 3; i++) {
      aims[i] = right[i]! * across;
      aims[i + 3] = over[i]! * up;
      aims[i + 6] = way[i]!;
    }
    this.afar.heaven(of, this.tints, aims);
  }

  /** Have what lies all round a place in whatever shines from now on: `draws` hands it over as it is
   * from afar, each time for another way to look. Before `prepare`. */
  mirrors(eye: Vec3, draws: () => void): void {
    const { gl, all, afar, tints } = this;
    const { seen } = this.facts;
    shows(gl, UNIT.u_mats, this.matTex);
    afar.drifts(this.sun, this.time);
    this.mirror.make(eye, (vp, side, points) => {
      this.writes(seen, vp, eye, 2 / points, false);
      this.planes = sides(vp);
      this.looks(eye, side.way, points / 2000);
      draws();
      all.look(this.planes, this.sun, BELOW);
      all.sort(eye, side.way);
      const calls = all.pick(PASS.far, { at: eye });
      all.send(UNIT.u_things);
      this.plain.send(UNIT.u_plain, true);
      shows(gl, UNIT.u_clouds, afar.clouds);
      sets(gl, gl.CULL_FACE, true);
      this.farOff([], calls, (p) => {
        seen.tell(gl, p);
        tints.tell(gl, p);
      });
      afar.draw(seen, tints, vp);
      this.heaven(seen, side, 1, 1);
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
