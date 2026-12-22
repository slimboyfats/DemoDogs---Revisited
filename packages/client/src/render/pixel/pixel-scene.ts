import type { StaticProp, World } from '@demodogs/sim';
import { armsLights } from '../arms-fx';
import { arsenalLights } from '../arsenal-fx';
import type { Art } from '../art';
import type { Effects } from '../effects';
import { groundMode, type Ground } from '../ground';
import type { WorldRenderer } from '../overlay';
import { PITCH, type Camera } from '../scene';
import {
  deep,
  aimTurn,
  over,
  SPOT,
  toView,
  toWorld,
  TURN,
  turned,
  turning,
  UPRIGHT,
  walks,
} from '../turn';
import { eyeOver } from '../depth';
import { BETWEEN } from '../between';
import { boostFire, type Burn } from '../boost-fire';
import { DEEP, deepPoint, deepReach, deepSize } from '../deep';
import type { Strip } from '../stack';
import { BODY_UP } from '../lamps';
import { lampsOut, queueShadows, queueStacks, type StackSink } from '../stacks';
import { QuadBatch, Shape } from './batch';
import { prelink } from './gl';
import { GroundLayer, groundSources } from './ground-layer';
import { SUN_PROGRAMS, SunShadow } from './sun-shadow';
import { LightBlock } from './light-block';
import { TRACED_PROGRAMS, TracedLight } from './traced-light';
import { BeamHaze, HAZE_PROGRAMS } from './beam-haze';
import { FOG_PROGRAMS, FogFluid, FogPass, MAX_STIRS, type Stir } from './fog';
import { SHADOW_PROGRAMS, ShadowLayer } from './shadow-layer';
import { ReliefLayer } from './relief-layer';
import { leapFaces, leapHeights } from '../leaps';
import { ShadowMap, casts } from '../cast';
import { pixels } from '../strips';
import { Lights, MAX_CONES, MAX_LIGHTS } from './lighting';
import { blocky, drawParticle, overSmoke, tumble, type Particle, type Put } from './particles';
import { fineGrid } from '../strips';
import { GAS_BULK_PROGRAMS } from './gas-bulk';
import { GAS_PROGRAMS, GasGpu, type GasView } from './gas-gpu';
import { StackAtlas } from './stack-atlas';
import { VoxelBatch, VOXEL_PROGRAMS, type Lie, type StackView, type VoxelSky } from './voxel-batch';
import { Atmosphere } from '../atmosphere';
import { moodOf } from '../mood';
import { LensPass, MAX_RIPPLES, POST_PROGRAMS, rippleAt, type Lens } from './post';
import { DUSK_PROGRAMS, DuskPass } from './dusk';
import { MARCH_PROGRAMS, MarchMap } from './march-map';
import type { WeatherDraw } from '../weather-fx';
import { OverdrawMeter, type Channel, type CountSource, type OverdrawStats } from './overdraw';

const hex = (h: string) => parseInt(h.slice(1), 16);

/**
 * The world drawn by the voxel engine (V2), on the core of mudders' pixel engine: WebGL2, every
 * thing a solid block of pixels in one instanced draw, each pixel of the screen lit once.
 *
 * Frame order: the maps first (sun, lamps, traced light, raised ground), then into the lens' own
 * bright picture the ground, soft shadows, wet reflections, what each pixel sees and its light
 * (VoxelBatch `see` and `shade`), fog, fire and smoke, particles and their glow, and the lens to
 * the screen. Words and the HUD go on the overlay.
 */
/**
 * A thing is taken to stand at least this high when its shadow is looked for (art px): for
 * callers that give no height.
 */
const SHADOW_OVER = 12;

/** Gas cells the GPU holds at once (a blast lets go thousands; a big fire tens of thousands). */
const GAS_CAP = 131072;

/** How dark a passing cloud's shade is, against a cast shadow's (1). */
const CLOUD_DARK = 0.5;
/** About how wide one patch of cloud shade is (art px). */
const CLOUD_SIZE = 340;

export class PixelScene implements WorldRenderer, StackSink, CountSource {
  readonly gl: WebGL2RenderingContext;
  private readonly atlas: StackAtlas;
  private fx: Effects | null = null;
  private readonly stacks: VoxelBatch;
  private readonly quads: QuadBatch;
  private readonly glow: QuadBatch;
  private readonly lights = new Lights();
  private groundLayer: GroundLayer | null = null;
  private relief: ReliefLayer | null = null;
  private shadowLayer: ShadowLayer | null = null;
  private shadows: ShadowMap | null = null;
  private ground: Ground | null = null;
  private scale = 4;
  /** The scale asked for: the 3D chase view draws its picture at less (`DEEP.fine`). */
  private base = 4;
  /** Screen cells to the art pixel for particles (see `fineGrid`). */
  private fxGrid = fineGrid(4);
  /** Fire and smoke on the GPU; null where it cannot (then they stay on the CPU). */
  private gas: GasGpu | null | undefined = undefined;
  private ys = Math.sin(PITCH);
  private cosP = Math.cos(PITCH);
  private ox = 0;
  private oy = 0;
  private vw = 1;
  private vh = 1;
  /** The overdraw meter (made on first use), the heat map shown, and a read-back asked for. */
  private meter: OverdrawMeter | null = null;
  private heat: Channel | null = null;
  private metering = false;
  private wantRead = false;
  private last: OverdrawStats | null = null;
  private frameW: World | null = null;
  /** How strong sun shadows are this frame, 0 to 1. */
  private shade = 1;
  /** The shockwave lens (made on first use), and whether to bend the picture at all. */
  private lens: LensPass | null = null;
  private readonly lenses: Lens[] = [];
  distort = true;
  /** The sky: how dark, how wet, how much snow (set its `dark`, `wet`, `snow`; see Atmosphere). */
  readonly sky = new Atmosphere();
  /** A modifier's tint over the picture (made the first time one is needed). */
  private dusk: DuskPass | null = null;
  /**
   * Shadows from the sun's own map: everything throws its shape on everything (see SunShadow).
   * Off: the old way, tall scenery's baked shadows and an oval under what moves.
   */
  sunCast = true;
  private sun: SunShadow | null = null;
  /** Lights throw shadows too: what stands in their way is mapped each frame there is a light. */
  lightCast = true;
  private block: LightBlock | null = null;
  /**
   * Light traced across the frame (see TracedLight): what lit and glowing things throw on what
   * is round them, and shade where the sky is shut out. Off: the sun's one bounce, as before.
   */
  traced = true;
  /** Lights keep to their own level: none over a raised road's edge or under a car in the air. */
  lightLevels = true;
  /** Flames are light of their own in the traced light (FLAME LIGHT when paused, `?flames=0`). */
  flames = true;
  /** Show the traced light's field itself in place of the ground (to look at it). */
  showTraced = false;
  private field: TracedLight | null = null;
  private haze: BeamHaze | null = null;
  /** Ground fog (`sky.fog`): the sheets it is drawn as, and the air it is pushed about in. */
  groundFog = true;
  private fog: FogPass | null = null;
  private fluid: FogFluid | null = null;
  private readonly stirs: Stir[] = [];
  /** Where each car was at the fluid's last step, and the race's clock then. */
  private readonly stirAt = new Map<number, [number, number]>();
  private fogT = 0;
  /** Draw wet ground's reflections (off on a weak phone: the stacks are drawn a second time). */
  reflections = true;
  /** A line round your own car: always, never, or only when it is dark enough to lose it. */
  outline: 'on' | 'off' | 'auto' = 'auto';
  /** Draw a venue's raised ground raised (off: flat, as the canvas renderer does; to compare). */
  raised = true;
  /** Draw with no depth (render/depth.ts): the track creator, where a thing stands where it is put. */
  plain = false;
  /** Let a new race rise out of the ground, slice by slice. */
  bloom = true;
  /** Seconds the sky moves on each frame drawn, instead of the clock's (captures). */
  fixedDt: number | null = null;
  private lastT = 0;
  /** The venue `sky.mood` was picked for. */
  private moodFor: World['venue'] | null = null;
  private readonly stackSky: VoxelSky;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly art: Art,
  ) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      depth: true,
      alpha: false,
      premultipliedAlpha: true,
    });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    // every shader the game draws with starts building now, while the menu is up: none is left
    // to be built in the middle of a race, the first time its effect is seen
    prelink(
      gl,
      ...VOXEL_PROGRAMS,
      ...SUN_PROGRAMS,
      ...TRACED_PROGRAMS,
      ...GAS_PROGRAMS,
      ...GAS_BULK_PROGRAMS,
      ...SHADOW_PROGRAMS,
      ...HAZE_PROGRAMS,
      ...FOG_PROGRAMS,
      ...POST_PROGRAMS,
      ...DUSK_PROGRAMS,
      ...MARCH_PROGRAMS,
    );
    this.atlas = new StackAtlas(gl);
    this.stacks = new VoxelBatch(gl, this.atlas);
    this.quads = new QuadBatch(gl);
    this.glow = new QuadBatch(gl, 1024);
    this.atlas.setLit(true);
    const A = this.sky;
    this.stackSky = {
      lit: true,
      amb: A.amb,
      sun: A.sun,
      dir: A.dir,
      glow: 0,
      snow: 0,
      wet: 0,
      time: 0,
    };
  }

  /** Flat light and no second atlas texture (as before there was a sky), or the lit look. */
  setFlat(flat: boolean): void {
    this.sky.flat = flat;
    this.atlas.setLit(!flat);
  }

  // StackSink: where the next instance will go, and a line round everything queued since
  mark(): number {
    return this.stacks.count;
  }
  rim(from: number, rgb: number): void {
    this.stacks.outline(from, rgb);
  }
  warm(on: boolean): void {
    this.stacks.warm = on;
  }
  lamps(out: number): void {
    this.stacks.lampsOut = out;
  }
  /** Should your own car get its line this frame? */
  get rimOn(): boolean {
    return this.outline === 'on' || (this.outline === 'auto' && this.sky.now.dark >= 0.4);
  }

  /** Can this browser run the pixel engine? */
  static supported(): boolean {
    try {
      return !!document.createElement('canvas').getContext('webgl2');
    } catch {
      return false;
    }
  }

  setScale(s: number): void {
    this.base = s;
    this.scale = s;
    this.fxGrid = fineGrid(s);
  }

  /** Device px across of view-space x (see turn.ts; the world's own x when the view is not turned). */
  sx(x: number): number {
    return this.ox + x * this.scale;
  }

  /** Device px down of view-space y, `z` high. */
  sy(y: number, z = 0): number {
    return this.oy + y * this.scale * this.ys - z * this.scale * this.cosP;
  }

  /** Where world point (x, y), `z` high, is on the screen: device px across and down. */
  px(x: number, y: number, z = 0): number {
    if (!this.far) {
      const at = this.seen(x, y, z);
      return this.cw / 2 + (this.ox + at[0]! * this.scale - this.vw / 2) / this.back;
    }
    const v = toView(x, y, this.tv);
    return this.onScreen(this.sx(v[0]!), this.sy(v[1]!))[0]! / this.fit;
  }
  py(x: number, y: number, z = 0): number {
    if (!this.far) {
      const at = this.seen(x, y, z);
      return this.ch / 2 + (this.oy + at[1]! * this.scale - this.vh / 2) / this.back;
    }
    const v = toView(x, y, this.tv);
    // (laid out in depth, a height is as large as a width is at its foot's distance: turn.ts)
    const foot = this.onScreen(this.sx(v[0]!), this.sy(v[1]!));
    const up = (z * this.scale * this.cosP * DEEP.high) / (DEEP.near * foot[2]!);
    return (foot[1]! - up) / this.fit;
  }

  /** The 3D chase view (render/deep.ts): whether this frame is laid out in depth, and the screen. */
  private far = false;
  /** How much smaller than the screen's own scale the 3D view's picture is drawn (`DEEP.fine`). */
  private fit = 1;
  private march: MarchMap | null = null;
  /** How many times larger than the screen the picture is drawn: a view pulled back (`Camera.zoom`). */
  private back = 1;
  private cw = 1;
  private ch = 1;
  private readonly dp = [0, 0, 1];
  /** Where a point of the flat picture is on the screen, laid out in depth. */
  private onScreen(x: number, y: number): number[] {
    return deepPoint(x, y, this.cw, this.ch, this.vw, this.vh, this.ys, this.dp);
  }

  /** (x, y) in view space, in `tv` (scratch: read it at once). */
  private readonly tv = [0, 0];
  private view(x: number, y: number): number[] {
    return toView(x, y, this.tv);
  }

  // StackSink: visibility and forwarding to the batch (the GPU needs no grouping)
  visible(x: number, y: number, rad: number, ht = 0): boolean {
    // (getting a race ready: everything in the world is "in view")
    if (this.everything) return true;
    const p = this.view(x, y);
    const sx = this.sx(p[0]!);
    const sy = this.sy(p[1]!);
    // (raised ground lifts things up the screen: allow for the highest it stands)
    ht += this.relief?.top ?? 0;
    const m = rad * this.scale;
    // (and what stands off the screen on the sun's side still throws its shadow onto it: a
    // thing is in view for as long as its shadow is, or the shadow goes out while it is watched)
    const tall = ht + SHADOW_OVER;
    const ex = (this.throwX * TURN.c - this.throwY * TURN.s) * tall * this.scale;
    const ey = (this.throwX * TURN.s + this.throwY * TURN.c) * tall * this.scale * this.ys;
    return (
      sx > -m - Math.max(0, ex) &&
      sx < this.vw + m + Math.max(0, -ex) &&
      sy > -m - Math.max(0, ey) &&
      sy < this.vh + m + ht * this.scale * this.cosP + Math.max(0, -ey)
    );
  }
  /** How far the sun throws a shadow this frame, ground px per px of height (0 when it casts none). */
  private throwX = 0;
  private throwY = 0;
  group(): void {}
  slice(
    s: Strip,
    i: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    thick?: number,
    alpha?: number,
  ): void {
    this.stacks.slice(s, i, x, y, z, rot, thick, alpha);
  }
  stack(s: Strip, x: number, y: number, z: number, rot: number, alpha?: number): void {
    this.stacks.stack(s, x, y, z, rot, alpha);
  }
  swayed(
    s: Strip,
    from: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    wx: number,
    wy: number,
    lean: 1 | 2,
    alpha?: number,
  ): void {
    this.stacks.swayed(s, from, x, y, z, rot, wx, wy, lean, alpha);
  }
  zoom(k: number): void {
    this.stacks.zoom(k);
  }
  tilt(lie: Lie | null): void {
    this.stacks.tilt(lie);
  }
  limb(s: Strip, a: readonly number[], b: readonly number[], n: number): void {
    this.stacks.limb(s, a, b, n);
  }

  /**
   * Where world point (x, y), `z` high, is on the picture's own map, for the quad batch: art px
   * across, and down it with the ground squashed; in `at` (scratch: read it at once).
   */
  private seen(x: number, y: number, z: number): number[] {
    const v = toView(x, y, this.tv);
    const at = over(v[0]!, v[1]!, (z * this.cosP) / this.ys, this.at);
    at[1]! *= this.ys;
    return at;
  }
  private readonly at = [0, 0];

  /** How high the ground stands at (x, y): everything drawn there is lifted by it. */
  rise(x: number, y: number): number {
    return this.relief ? this.relief.at(x, y) : 0;
  }

  /** Where this frame's lamp pools are (x, y each), to keep a row of lamps from taking every light. */
  private readonly lit: number[] = [];

  private gatherLights(w: World, fx: Effects): void {
    const L = this.lights;
    L.clear();
    const t = w.time;
    // and in daylight a fire, a flash or a lamp is no match for the sun: none of them lights the
    // ground or anything else. They come up as the light goes, from dusk on
    L.gain = this.sky.flat ? 1 : Math.max(0, Math.min(1, (this.sky.now.dark - 0.25) / 0.35));
    for (const f of fx.flashes) L.add(f.x, f.y, f.r, 1.6 * (f.life / f.max), f.rgb);
    // a blast's ball lights the ground and its own smoke for as long as it burns
    for (const b of fx.blasts) {
      const k = 1 - b.age / 70;
      L.add(b.x, b.y, b.r * 7, (1.8 + Math.sin(t * 37 + b.x) * 0.15) * k * k, 0xff9a38);
    }
    for (const c of w.cars)
      // (not from a car up on a deck: these lights lie on the ground, which there is the road
      // under the bridge)
      if ((c.wrecked || c.hp < 20) && !c.haunt && c.deck < 1 && this.visible(c.x, c.y, 60))
        L.add(c.x, c.y, 34, 0.7 + Math.sin(t * 23 + c.index * 3) * 0.2, 0xff7a20);
    for (const r of w.rockets) L.add(r.x, r.y, 28, 0.9, 0xffb060);
    for (const H of w.hunters) L.add(H.x, H.y, 54, 1, 0xff6040);
    armsLights(L, w);
    arsenalLights(L, w);
    for (const f of fx.fires)
      L.add(
        f.x,
        f.y,
        30 + f.r * 3,
        (0.5 + Math.sin(t * 31 + f.x) * 0.2) * (f.life / f.max) + 0.3,
        0xff8a30,
      );
    for (const m of w.mines)
      if (Math.floor(m.t * 4) % 2 && this.visible(m.x, m.y, 30)) L.add(m.x, m.y, 18, 0.8, 0xff2020);
    for (const p of w.pickups)
      if (p.on && this.visible(p.x, p.y, 30))
        L.add(p.x, p.y, p.gives ? 26 : 20, p.gives ? 0.6 : 0.45, p.gives ? 0xffd040 : 0x60f0ff);
    if (!this.sky.lamps) return;
    // dark enough for lamps: every running car throws a beam from its nose, your own first
    const lamp = (c: World['cars'][number]) => {
      if (c.wrecked || !c.has.front || !this.visible(c.x, c.y, 110)) return;
      // (a beam from whichever head lamps are lit this instant: both, one to its side, or none)
      const out = lampsOut(c, w.time) & 3;
      if (out === 3) return;
      // a car in the air: its beams leave its lamps where they are drawn, up off the ground, so
      // they never come loose from the car, and they tip and swing with it as on the ground
      const air = Math.max(0, c.z - c.deck);
      // from the lamps themselves: where this car's look has them, ahead of its middle, out to
      // each side and up off the ground (a car with none drawn throws its beam from its nose)
      const spot = this.art.headLamp(c.def.id);
      const a = (spot ? spot.x - 0.5 : c.def.body.halfLength - 1) * c.size;
      const wide = (spot ? spot.y : c.def.body.halfWidth * 0.6) * c.size;
      const high = spot ? (BODY_UP + spot.z) * c.size : 0;
      // a lamp up off the ground is drawn that far up the picture, and so is the start of its
      // beam: the light is seen to leave the lamp, not the ground under the bumper
      const up = Math.round(((air + high) * this.cosP) / this.ys);
      const side = out === 0 ? 0 : (out === 1 ? 1 : -1) * wide;
      const from = toView(
        c.x + Math.cos(c.h) * a - Math.sin(c.h) * side,
        c.y + Math.sin(c.h) * a + Math.cos(c.h) * side,
        this.tv,
      );
      over(from[0]!, from[1]!, up, this.at);
      toWorld(this.at[0]!, this.at[1]!, this.at);
      L.cone(
        this.at[0]!,
        this.at[1]!,
        // (the beam lies as the car does: tipped to a side, it swings towards the low one; nose
        // up, it leaves the ground; nose down, it falls short)
        c.h - c.bank * 0.35,
        // (up on a deck it is the deck's light, and none of the ground's under it)
        c.deck,
        // (in the air too, as far as keeps some of it on the ground: nose up it reaches out and
        // thins, nose down it falls short under the car)
        air > 1 ? Math.max(-0.6, Math.min(0.12, c.pitch * 1.5)) : c.pitch * 1.5,
        // (two lamps, a beam from each, unless one of them is out)
        // (with how far up the picture the beam starts: its shadows fall from the car's foot)
        (out === 0 ? Math.min(31, wide) : 0) + up * 32,
      );
    };
    lamp(w.player);
    // (a phone that is struggling gets your own beam and two more)
    const most = fx.quality > 0.6 ? MAX_CONES : 3;
    for (const c of w.cars) if (c !== w.player && L.coneCount < most) lamp(c);
    const k = (this.sky.now.dark - 0.42) / 0.58;
    // and scenery with a lamp in it lights the ground round its foot. A row of lit things (a run
    // of barriers) is a few pools, not one each: lights are few, and the cars' come first
    const lit = this.lit;
    lit.length = 0;
    for (const s of w.statics) {
      // (and only into light slots still free: a lamp post never puts a car's lamps out)
      if (lit.length >= 10 || L.count >= MAX_LIGHTS) break;
      if (s.down || !this.visible(s.x, s.y, 50)) continue;
      if (!this.art.prop(s.def.id).glow) continue;
      let near = false;
      for (let n = 0; n < lit.length; n += 2)
        if (Math.abs(lit[n]! - s.x) + Math.abs(lit[n + 1]! - s.y) < 70) near = true;
      if (near) continue;
      lit.push(s.x, s.y);
      L.add(s.x, s.y, 44, 0.6 * k, 0xffd890);
    }
  }

  /** Getting a race ready (`prepare`): everything counts as in view, and every pass is drawn. */
  private everything = false;
  private warming = false;

  /**
   * A venue's ground is known: start building the shader it is painted with, while the rest of
   * the race is still being made.
   */
  early(w: World, ground: Ground): void {
    prelink(this.gl, groundSources(ground, this.raised && !!w.relief));
    // and its heights and textures go to the GPU now, while the art is built on other threads
    this.lay(w, ground);
  }

  /**
   * Everything a race's first frames would otherwise stop to do, done behind the loader: the
   * raised ground's map, the ground's textures, the shadow map, every pass the frame may go
   * through, and every strip in the world packed into the atlas. `say` tells the loader what is
   * being done and comes back once that has been shown. Then one frame is drawn, with every pass
   * in it, so the first frame the player sees is like any other.
   */
  async prepare(
    w: World,
    fx: Effects,
    ground: Ground,
    cam: Camera,
    W: number,
    H: number,
    say: (text: string) => Promise<void>,
  ): Promise<void> {
    const gl = this.gl;
    await say('Raising the ground');
    this.adopt(w, fx, ground);
    await say('Lighting the scenery');
    this.sun ??= new SunShadow(gl);
    this.block ??= new LightBlock(gl);
    this.field ??= new TracedLight(gl);
    this.haze ??= new BeamHaze(gl);
    this.fog ??= new FogPass(gl);
    this.lens ??= new LensPass(gl);
    this.dusk ??= new DuskPass(gl);
    this.warming = true;
    try {
      this.draw(w, fx, ground, cam, W, H);
    } finally {
      this.warming = false;
    }
    // and wait until the GPU has really drawn it (a read-back of one pixel is the one call that
    // does): whatever it had to do for the first time is done behind the loader too
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /**
   * The camera's tilt changed (the TILT slider): the picture is laid out again for it, and the
   * raised ground, which is baked for one tilt, is baked again.
   */
  retilt(w: World, ground: Ground): void {
    if (this.ys === Math.sin(PITCH)) return;
    this.ys = Math.sin(PITCH);
    this.cosP = Math.cos(PITCH);
    this.relief?.dispose();
    this.relief = null;
    this.ground = null;
    this.lay(w, ground);
  }

  /** A race's ground and its heights onto the GPU (once: nothing to do for the ground there is). */
  private lay(w: World, ground: Ground): void {
    if (ground === this.ground) return;
    const gl = this.gl;
    this.groundLayer?.dispose();
    const relief = this.raised ? w.relief : null;
    const rise = this.cosP / this.ys;
    const faces = leapFaces(w);
    const heights = leapHeights(w);
    // the same map with its ground changed here and there (the track creator, building a track
    // again after a change): the heights it has are kept, and only what changed is baked again
    const same = !faces && !heights && this.relief?.update(relief, w.w, w.h, rise);
    if (!same) {
      this.relief?.dispose();
      // (a world that stands still to be built on keeps its bake, to change it part by part)
      this.relief = new ReliefLayer(gl, relief, w.w, w.h, rise, faces, heights, w.sandbox);
      this.stacks.relief = this.relief;
    }
    this.groundLayer = new GroundLayer(gl, ground, this.relief);
    this.ground = ground;
  }

  /**
   * The ground of the world on show has changed height where it stands (`liftGround`): the
   * heights go to the GPU again, and the part of the picture that changed is baked again. False
   * when it could not be done in place (then the world is built again, as for any change).
   */
  reground(w: World): boolean {
    if (!this.relief || !this.raised) return false;
    return this.relief.update(w.relief, w.w, w.h, this.cosP / this.ys, true);
  }

  /** Take a race in: its ground and heights on the GPU, its shadows mapped, last race's art dropped. */
  private adopt(w: World, fx: Effects, ground: Ground): void {
    const gl = this.gl;
    this.lay(w, ground);
    // a new race: nothing of the last one's damaged art will be drawn again
    if (fx !== this.fx) {
      this.atlas.reset();
      if (this.fx) this.fx.cells.gpu = null;
      this.fx = fx;
      // fire and smoke go to the GPU from here on (if it can take them)
      if (this.gas === undefined) {
        try {
          this.gas = new GasGpu(gl, GAS_CAP);
        } catch {
          this.gas = null;
        }
      }
      this.gas?.clear();
      fx.cells.gpu = this.gas;
      // still air over the new map
      this.fluid?.reset(w.w, w.h);
      this.stirAt.clear();
      this.fogT = w.time;
      // and its tall scenery throws its shadows anew, from its own shape
      this.shadowLayer?.dispose();
      const art = this.art;
      this.shadows = new ShadowMap(
        w.w,
        w.h,
        (s) => fx.scarred.get(s) ?? art.prop(s.def.id),
        pixels,
      );
      this.shadows.build(w.statics);
      this.shadowLayer = new ShadowLayer(gl, this.shadows, this.relief);
    }
  }

  draw(w: World, fx: Effects, ground: Ground, cam: Camera, SW: number, SH: number): void {
    const gl = this.gl;
    // the 3D chase view draws the flat picture larger than the screen, and the post pass lays
    // it out in depth (render/deep.ts): from here on W and H are the picture's, not the screen's
    const far = deep();
    // (and at a smaller scale, as if for a smaller screen, CW by CH: most of that picture is
    // shown further off than it is drawn, and the post pass fits the lot to the real screen)
    const fit = far ? DEEP.fine : 1;
    const CW = SW * fit;
    const CH = SH * fit;
    this.fit = fit;
    this.scale = this.base * fit;
    this.fxGrid = fineGrid(this.scale);
    const S = this.scale;
    const size = far ? deepSize(CW, CH, this.ys) : null;
    // (and a view pulled back draws a larger picture too, which the post pass fits to the screen)
    const back = far || !turning() ? 1 : Math.max(1, Math.min(1.5, cam.zoom ?? 1));
    // (in a few sizes only, a tenth apart: a new size is a new picture to make)
    const room = Math.ceil((back - 1e-3) * 10) / 10;
    const W = size ? Math.round(size[0]) : Math.round(CW * room);
    const H = size ? Math.round(size[1]) : Math.round(CH * room);
    this.far = far;
    this.back = back;
    // the 3D camera (render/depth.ts): one eye over a spot below the picture's middle
    const eye = far || this.plain ? 0 : eyeOver(W, H);
    UPRIGHT.mid = W / 2;
    UPRIGHT.k = far ? H + deepReach(CW, this.ys) : eye ? H / 2 + eye : 0;
    UPRIGHT.eye = far ? (DEEP.near * CH * (1 - DEEP.vh)) / DEEP.high : eye || 1;
    this.cw = CW;
    this.ch = CH;
    this.adopt(w, fx, ground);
    // the sky follows its targets, and strips waiting for their lighting get a little time
    const clock = performance.now();
    const dt = this.fixedDt ?? (this.lastT ? Math.min(0.1, (clock - this.lastT) / 1000) : 0);
    this.lastT = clock;
    const A = this.sky;
    A.ask.dark = fx.weather.dark;
    A.ask.wet = fx.weather.wet;
    A.ask.fog = fx.weather.fog;
    if (this.moodFor !== w.venue) {
      this.moodFor = w.venue;
      A.mood = moodOf(w.venue.colors);
    }
    A.update(dt);
    this.atlas.work(2.5, () => performance.now());
    const sky = this.stackSky;
    sky.lit = !A.flat;
    sky.glow = A.glow;
    sky.snow = A.now.snow;
    sky.wet = A.now.wet;
    sky.time = A.time;
    // (glass and metallic paint go plain on the lowest quality, where a slow phone ends up)
    sky.shine = fx.quality > 0.35;
    sky.grow = this.bloom && w.time < 2.6 ? [w.player.x, w.player.y, w.time * 70 - 6] : undefined;
    const tint = A.plain ? undefined : A.ground;
    this.shadows!.update(w);
    this.shadowLayer!.sync();
    for (const s of fx.dropped) this.atlas.release(s);
    fx.dropped.length = 0;
    // (what was dented is sent up again a strip or two a frame, each at most every third one: a
    // car under fire is hit many times over in that while, and one sending does for them all)
    let sent = 0;
    for (const s of fx.changed) {
      if (!this.atlas.due(s, 3)) continue;
      this.atlas.refresh(s);
      fx.changed.delete(s);
      if (++sent >= 2) break;
    }
    this.groundLayer!.sync();
    // (the water moves with the race's own clock: stopped, it is a still picture like the rest)
    this.groundLayer!.waterTime = w.time % 3600;

    // the view: the camera point in the middle, origin snapped to whole device pixels (as mudders' Camera)
    const cx = cam.x + cam.ox;
    const cy = cam.y + cam.oy;
    // (the turning view turns about the camera's point, which stays in the middle: turn.ts)
    aimTurn(cx, cy, turning() ? (cam.yaw ?? 0) : 0);
    this.vw = W;
    this.vh = H;
    this.ox = Math.round(W / 2 - cx * S);
    // (the camera point is on the ground, however high the ground stands there)
    this.oy = Math.round(H / 2 - cy * S * this.ys + this.rise(cam.x, cam.y) * S * this.cosP);
    SPOT.on = eye > 0;
    SPOT.x = (UPRIGHT.mid - this.ox) / S;
    SPOT.y = (UPRIGHT.k - this.oy) / (S * this.ys);
    SPOT.k = eye ? (S * this.ys) / eye : 0;
    const view: StackView = {
      w: W,
      h: H,
      ox: this.ox,
      oy: this.oy,
      scale: S,
      ys: this.ys,
      zk: S * this.cosP,
      worldH: w.h,
      worldW: w.w,
      top: this.relief!.top,
    };

    // raised ground is found once for the whole picture (march-map.ts): always in a turned view;
    // in the view from the south, where there is a baked map too, for edges as fine as the screen
    const walked = this.relief!.top > 0 && (walks() || this.warming || fx.quality > 0.6);
    if (walked)
      (this.march ??= new MarchMap(gl)).build(
        this.relief!,
        view,
        far || fx.quality <= 0.5 ? 1 : fineGrid(S),
      );

    // every slice of the frame is queued first: the sun's map is drawn from them before anything
    // that reads it
    if (this.warming) {
      // every strip in the world takes its place in the atlas now, not as it comes into view
      this.everything = true;
      this.atlas.gather();
      this.stacks.begin(view);
      queueStacks(this, this.art, w, fx);
      this.atlas.pack();
      this.everything = false;
    }
    {
      const casts = this.sunCast && sky.lit && A.shade > 0.03 && fx.quality > 0.3;
      this.throwX = casts ? A.reach[0]! : 0;
      this.throwY = casts ? A.reach[1]! : 0;
    }
    this.stacks.begin(view);
    queueStacks(this, this.art, w, fx);
    for (const c of w.cars) {
      const S = fx.chassis[c.index];
      if (S && S.burn > 0 && this.visible(c.x, c.y, 34, 10))
        boostFire(this.burn, c, w.time, S.burn, c.size, S.lurch);
    }
    // (what flies is where it is in this frame, on its way between two ticks: between.ts)
    const lag = BETWEEN.lag;
    for (const v of fx.voxels)
      this.stacks.voxel(
        v.rgb,
        v.x - v.vx * lag,
        v.y - v.vy * lag,
        Math.max(0, v.z - v.vz * lag),
        v.rot - v.spin * lag,
        v.s,
      );
    for (const v of fx.loose.lying)
      if (this.visible(v.x, v.y, 8, v.z)) this.stacks.voxel(v.rgb, v.x, v.y, v.z, v.rot, v.s);
    for (const v of fx.wreck.grains) this.stacks.voxel(v.rgb, v.x, v.y, v.z, v.rot, v.s);
    for (const v of fx.wreck.homing) this.stacks.voxel(v.rgb, v.x, v.y, v.z, v.rot, v.s);
    for (const f of fx.fx) {
      if (!blocky(f) || !this.visible(f.x, f.y, 8, f.z)) continue;
      const s = Math.min(1, (f.life / f.max) * 5) * f.size;
      if (s > 0.1)
        this.stacks.voxel(
          f.rgb,
          f.x - f.vx * lag,
          f.y - f.vy * lag,
          Math.max(0, f.z - f.vz * lag),
          tumble(f),
          s,
        );
    }
    this.stacks.ready();
    // the bright look casts lighter shadows
    this.shade =
      A.shade * (sky.grow ? Math.min(1, w.time / 2.6) : 1) * (groundMode.bright ? 0.6 : 1);
    const warm = this.warming;
    const cast = this.sunCast && sky.lit && (warm || (this.shade > 0.03 && fx.quality > 0.3));
    if (cast) {
      const sun = (this.sun ??= new SunShadow(gl));
      // (the 3D view's picture is drawn smaller, and its shadows need no finer a map than it)
      sun.density = fx.quality > 0.6 && !far ? 2 : 1;
      sun.begin(view, A.reach[0]!, A.reach[1]!);
      // passing clouds drift with the wind, their shade a little lighter than a cast shadow's
      sun.cloud[0] = -w.time * (9 + w.wind[0] * 0.05);
      sun.cloud[1] = -w.time * (4 + w.wind[1] * 0.05);
      sun.cloud[2] = A.clouds * CLOUD_DARK * (fx.quality > 0.3 ? 1 : 0);
      sun.cloud[3] = 1 / CLOUD_SIZE;
      sun.castGround(this.relief!);
      this.stacks.cast(sun);
      sun.end(null, W, H);
      sky.cast = sun;
      sky.shade = this.shade;
    } else {
      sky.cast = undefined;
      sky.shade = 0;
    }

    this.gatherLights(w, fx);
    // (how high the ground stands under each light: none of it goes over a raised road's edge)
    {
      const L = this.lights;
      if (!this.lightLevels) {
        L.gz.fill(0);
        L.coneh.fill(0);
      } else {
        for (let i = 0; i < L.count; i++) L.gz[i] = this.rise(L.pos[i * 4]!, L.pos[i * 4 + 1]!);
        for (let i = 0; i < L.coneCount; i++)
          L.coneh[i * 4 + 1] = this.rise(L.cones[i * 4]!, L.cones[i * 4 + 1]!);
      }
    }
    const lit = this.lights.count + this.lights.coneCount > 0;
    // (by day it is wanted for the light things throw back on the ground beside them)
    const blocked = this.lightCast && sky.lit && (lit || cast) && (warm || fx.quality > 0.5);
    const rl = Math.hypot(A.reach[0]!, A.reach[1]!) || 1;
    const bounce: [number, number, number] = [
      A.reach[0]! / rl,
      A.reach[1]! / rl,
      cast ? this.shade * (A.sun[0]! + A.sun[1]! + A.sun[2]!) * 0.24 : 0,
    ];
    if (blocked) {
      const block = (this.block ??= new LightBlock(gl));
      block.begin(view);
      this.stacks.block(block);
      // (the flames too, as light: the traced light takes its shape from them)
      // (not by day: in the sun a flame lays no pool of light on the road)
      const lamps = this.lights.gain;
      if (this.traced && this.flames && lamps > 0 && fx.quality > 0.6) this.gas?.emit(block.box);
      block.end(null, W, H);
      sky.block = block;
      // (the rays are walked while nothing else is bound: the frame's own target comes after)
      if (this.traced && (warm || fx.quality > 0.6)) {
        const field = (this.field ??= new TracedLight(gl));
        const k = cast ? this.shade : 0;
        field.trace(
          block,
          this.lights,
          this.relief!,
          cast ? this.sun : null,
          [A.sun[0]! * k, A.sun[1]! * k, A.sun[2]! * k],
          A.glow * lamps,
          lamps,
          null,
          W,
          H,
          // (the 3D view shows three times the ground, most of it far off: traced half as fine)
          far ? 2 : 1,
        );
        sky.traced = field;
      } else sky.traced = undefined;
    } else {
      sky.block = undefined;
      sky.traced = undefined;
    }

    // ground fog: the air it lies in moves on, stirred by what drives and bursts in it
    const foggy = this.groundFog && sky.lit ? (warm ? Math.max(A.now.fog, 0.5) : A.now.fog) : 0;
    const drift: [number, number] = [7 + w.wind[0] * 0.5, 2.5 + w.wind[1] * 0.5];
    if (foggy > 0.01) {
      this.stir(w, fx, drift, W, H);
      (this.fog ??= new FogPass(gl)).gather(
        view,
        this.lights,
        this.relief!,
        [w.w, w.h],
        this.fluid!.pushed,
        {
          amount: foggy,
          time: w.time,
          wind: drift,
          light: A.ground,
          dark: A.now.dark,
          sheets: fx.quality > 0.6 ? 3 : fx.quality > 0.35 ? 2 : 1,
        },
      );
    } else this.fogT = w.time;

    // shockwaves bend the picture: while one is on screen the frame goes through the lens pass
    const lenses = this.gatherLenses(fx);
    const blur = turning() ? (cam.blur ?? 0) : 0;
    const hold = turning() && !!cam.hold;
    const mix = turning() ? (cam.mix ?? 0) : 0;
    const lens = (this.lens ??= new LensPass(gl));
    lens.begin(W, H);

    gl.viewport(0, 0, W, H);
    const bg = hex(w.venue.colors.outside);
    gl.clearColor(((bg >> 16) & 255) / 255, ((bg >> 8) & 255) / 255, (bg & 255) / 255, 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    // raised ground writes its depth as it is drawn, so a bank hides what is behind it
    const raised = !!this.relief!.map;
    if (raised) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.ALWAYS);
      gl.depthMask(true);
    } else gl.disable(gl.DEPTH_TEST);
    const groundSky = {
      ground: A.ground,
      amb: A.amb,
      snow: sky.snow,
      wet: sky.wet,
      cast: sky.cast,
      shade: Math.min(1, this.shade * 1.4),
    };
    this.groundLayer!.draw(
      view,
      this.lights,
      groundSky,
      blocked ? this.block : null,
      bounce,
      sky.traced,
      this.showTraced,
      walked,
      warm || (fx.quality > 0.5 && this.scale > 1.4),
    );
    gl.disable(gl.DEPTH_TEST);

    // shadows, in projected map space (x, squashed y) so mudders' quad batch draws them as is
    const quadView: [number, number] = [W, H];
    const quadOrigin: [number, number] = [this.ox, this.oy];
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.shadowLayer!.draw(view, this.shade, cast);
    this.queueShadows(w, fx, cast);
    this.quads.flush(quadView, quadOrigin, S);

    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    if (sky.wet > 0.02 && this.reflections && fx.quality > 0.5) {
      // wet ground: everything low again, upside down under its foot, laid over the ground
      this.stacks.mirror(sky);
      lens.bind();
      gl.enable(gl.BLEND);
      this.stacks.wet(this.lights, sky);
      gl.disable(gl.BLEND);
    }
    // what stands up: first which cell of which thing each pixel sees, then each pixel lit once
    this.stacks.see(lens.depth, sky);
    lens.bind();
    this.stacks.shade(this.lights, sky);
    // the fog lies over the ground and the feet of everything on it; fire and smoke are over it
    if (foggy > 0.01) this.fog!.draw(view, this.relief!, [w.w, w.h]);

    // particles: mudders' single cells, on the screen's fine grid (about 2 device px a cell).
    // Smoke first, fire over it, then the additive cells (sparks, embers, the hot core of a flame).
    gl.enable(gl.BLEND);
    const gas: GasView = {
      w: W,
      h: H,
      ox: this.ox,
      oy: this.oy,
      scale: S,
      grid: this.fxGrid,
      ys: this.ys,
      cosP: this.cosP,
    };
    // (smoke is a body: lit from the sun's side, dark in its belly, with a shadow on the ground)
    const rx = A.reach[0]! / rl;
    const ry = A.reach[1]! / rl;
    const sx = rx * TURN.c - ry * TURN.s;
    const sy = rx * TURN.s + ry * TURN.c;
    const ray: [number, number] = [-sx * 0.7 * S * 0.5, (sy * 0.5 + 0.8) * S * 0.5];
    if (this.gas?.gather(gas, ray, fx.quality > 0.35 || warm ? 1 : 0, this.relief!)) {
      lens.bind();
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      // (its shadow on the ground goes first when a phone falls behind: it is as big as the screen)
      if (cast && (warm || fx.quality > 0.5))
        this.gas.bulk!.shadow(
          W,
          H,
          [sx * rl * S, sy * rl * S * this.ys + (SPOT.on ? 0 : S * this.cosP)],
          Math.min(0.5, this.shade * 0.9),
          SPOT.on ? [UPRIGHT.mid, H - UPRIGHT.k, (S * this.cosP) / UPRIGHT.eye] : undefined,
        );
    }
    this.gas?.draw(gas, this.lights, 0, tint, this.relief!);
    this.gas?.cloud(gas, tint);
    this.queueParticles(fx);
    this.queueSnow(W, H);
    this.quads.flush(quadView, quadOrigin, S / this.fxGrid, undefined, tint);
    this.darken(fx, W, H);
    this.gas?.draw(gas, this.lights, 1, tint, this.relief!);
    gl.blendFunc(gl.ONE, gl.ONE);
    // the beams in the air: thin on a clear night, thick in rain and snow
    if (this.lightCast && this.lights.coneCount && fx.quality > 0.5)
      (this.haze ??= new BeamHaze(gl)).draw(
        view,
        this.lights,
        blocked ? this.block : null,
        this.relief!,
        [w.w, w.h],
        fineGrid(S),
        0.3 + 0.5 * Math.max(sky.wet, sky.snow),
      );
    this.glow.flush(quadView, quadOrigin, S / this.fxGrid);
    this.gas?.draw(gas, this.lights, 2, undefined, this.relief!);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
    {
      // (the far rows fade into the sky's own light: pale by day, dark by night)
      const day = 1 - 0.85 * A.now.dark;
      lens.grade.glow = fx.quality > 0.35 || warm ? 0.55 + 0.45 * A.now.dark : 0;
      lens.grade.dark = A.now.dark;
      lens.end(
        lenses,
        [this.ox, this.oy],
        S / this.fxGrid,
        this.ys,
        far
          ? {
              cw: SW,
              ch: SH,
              near: DEEP.near * fit,
              vh: DEEP.vh,
              reach: deepReach(CW, this.ys),
              haze: [0.74 * day, 0.85 * day, 0.93 * day],
              turn: cam.yaw ?? 0,
              fov: 2 * Math.atan(0.5 / DEEP.z0),
              drift: w.time * 0.004,
            }
          : undefined,
        blur,
        W !== CW ? [CW, CH, back] : undefined,
        hold,
        mix,
      );
    }

    this.frameW = w;
    if (this.metering && (this.heat || this.wantRead)) {
      this.meter ??= new OverdrawMeter(gl);
      this.meter.count(this, W, H);
      if (this.wantRead) {
        this.last = this.meter.read(this.stacks.count);
        this.wantRead = false;
      }
      if (this.heat) this.meter.drawHeat(this.heat, W, H);
    }
  }

  /**
   * Move the fog's air on to the race's clock (see FogFluid). Cars on the ground shove it aside
   * and drag it after them, the faster the more; a rocket cuts a thin line; a blast blows a hole.
   */
  private stir(w: World, fx: Effects, wind: readonly [number, number], W: number, H: number): void {
    const gl = this.gl;
    if (!this.fluid) {
      this.fluid = new FogFluid(gl);
      this.fluid.reset(w.w, w.h);
      this.fogT = w.time;
    }
    const S = this.stirs;
    let n = 0;
    const put = (
      ax: number,
      ay: number,
      bx: number,
      by: number,
      vx: number,
      vy: number,
      r: number,
      push: number,
      clear: number,
    ) => {
      if (n >= MAX_STIRS) return;
      const s = (S[n] ??= { ax: 0, ay: 0, bx: 0, by: 0, vx: 0, vy: 0, r: 0, push: 0, clear: 0 });
      n++;
      s.ax = ax;
      s.ay = ay;
      s.bx = bx;
      s.by = by;
      s.vx = vx;
      s.vy = vy;
      s.r = r;
      s.push = push;
      s.clear = clear;
    };
    for (const b of fx.blasts) if (b.age < 8) put(b.x, b.y, b.x, b.y, 0, 0, b.r * 3.4, 170, 1);
    for (const c of w.cars) {
      const speed = Math.hypot(c.vx, c.vy);
      const was = this.stirAt.get(c.index);
      // (not from the air, and a car put back on the road did not drive there)
      if (c.z > 6 || speed < 10) continue;
      const far = was ? Math.hypot(was[0] - c.x, was[1] - c.y) : 99;
      const from = was && far < 70 ? was : [c.x, c.y];
      put(
        from[0]!,
        from[1]!,
        c.x,
        c.y,
        c.vx,
        c.vy,
        8 * c.size,
        speed * 0.32,
        Math.min(0.92, speed / 95),
      );
    }
    for (const r of w.rockets) {
      const vx = Math.cos(r.h) * r.v;
      const vy = Math.sin(r.h) * r.v;
      put(r.x - vx / 30, r.y - vy / 30, r.x, r.y, vx, vy, 4, 30, 0.6);
    }
    S.length = n;
    const dt = Math.min(0.1, Math.max(0, w.time - this.fogT));
    this.fogT = w.time;
    if (this.fluid.advance(dt, S, wind, null, W, H, this.warming) > 0)
      for (const c of w.cars) {
        const at = this.stirAt.get(c.index);
        if (at) {
          at[0] = c.x;
          at[1] = c.y;
        } else this.stirAt.set(c.index, [c.x, c.y]);
      }
  }

  /**
   * A modifier's own colour (dust in a gale, the heat of a dry spell): multiply the world drawn so
   * far by the weather's tint, less where a fire or a flash lights the ground, and blink the lot
   * for a bolt. Night and rain are the sky's work; fire and glow are drawn after this.
   */
  private darken(fx: Effects, W: number, H: number): void {
    const A = fx.weather;
    if (!A.dim && A.flash <= 0 && !this.warming) return;
    const D = (this.dusk ??= new DuskPass(this.gl));
    D.clear();
    D.take(this.lights);
    const f = A.flash * 0.85;
    const T = A.tint;
    D.draw({ w: W, h: H, ox: this.ox, oy: this.oy, scale: this.scale, ys: this.ys }, [
      T[0] + (1 - T[0]) * f,
      T[1] + (1 - T[1]) * f,
      T[2] + (1 - T[2]) * f,
    ]);
  }

  /** The frame's lens rings in device pixels: every ripple that has started and is near the view. */
  private gatherLenses(fx: Effects): Lens[] {
    const L = this.lenses;
    L.length = 0;
    if (!this.distort) return L;
    const S = this.scale;
    for (const r of fx.ripples) {
      if (L.length >= MAX_RIPPLES) break;
      if (r.t < 0 || r.t > r.dur) continue;
      const at = rippleAt(r.t / r.dur, r.maxR, r.width, r.strength);
      if (!this.visible(r.x, r.y, at.r + 4)) continue;
      L.push({
        x: this.px(r.x, r.y, r.z + this.rise(r.x, r.y)),
        y: this.py(r.x, r.y, r.z + this.rise(r.x, r.y)),
        r: at.r * S,
        width: at.width * S,
        strength: at.strength,
      });
    }
    return L;
  }

  private queueShadows(w: World, fx: Effects, sun: boolean): void {
    const art = this.art;
    const cast = (s: StaticProp) => casts(s, fx.scarred.get(s) ?? art.prop(s.def.id));
    queueShadows(
      this,
      art,
      w,
      cast,
      sun,
      (x, y, rx, ry, rot, a, box) => {
        const at = this.seen(x, y, this.rise(x, y));
        const r = rot + TURN.a;
        this.quads.push(
          at[0]!,
          at[1]!,
          rx * 2,
          ry * 2 * this.ys,
          0x000000,
          a * this.shade,
          box ? Shape.Rect : Shape.Disc,
          Math.atan2(Math.sin(r) * this.ys, Math.cos(r)),
        );
      },
      fx.ambient,
    );
  }

  /**
   * Particles, on the screen's own fine grid: one cell is `fxGrid` to the art pixel, about two
   * device pixels (one CSS pixel), as small as mudders draws its fire and smoke at a whole-map
   * view. Fire, smoke, sparks and embers are single cells on that grid; the few blob particles
   * left (art px sizes) are drawn on it too, so their edges step in fine cells. Smoke first, fire
   * over it; the additive cells (sparks, embers, the hot core of a flame) go to the glow batch.
   */
  private readonly burn: Burn = (rgb, x, y, z, rot, s) => this.stacks.fire(rgb, x, y, z, rot, s);

  private queueParticles(fx: Effects): void {
    const G = this.fxGrid;
    // a cell's place on the grid: odd sizes sit on a cell, even ones on the line between cells
    const on = (v: number, n: number) => (n & 1 ? Math.floor(v * G) + 0.5 : Math.round(v * G));
    // sizes in art px (blobs)
    // (each in view space first: turn.ts)
    // (and where it is in this frame, on its way between two ticks: between.ts)
    let [bx, by, bz] = [0, 0, 0];
    const normal: Put = (x, y, z, d, rgb, a, shape) => {
      const n = Math.max(1, Math.round(d * G));
      const at = this.seen(x - bx, y - by, Math.max(0, z - bz) + this.rise(x, y));
      this.quads.push(on(at[0]!, n), on(at[1]!, n), n, n, rgb, a, shape);
    };
    const glow: Put = (x, y, z, d, rgb, a) => {
      const n = Math.max(1, Math.round(d * G));
      const at = this.seen(x - bx, y - by, Math.max(0, z - bz) + this.rise(x, y));
      this.glow.push(on(at[0]!, n), on(at[1]!, n), n, n, rgb, a, Shape.Rect);
    };
    // sizes in fine cells (fire, smoke, leaves, arcs: mudders' single cells)
    const cellN: Put = (x, y, z, n, rgb, a, shape) => {
      const at = this.seen(x, y, z + this.rise(x, y));
      this.quads.push(on(at[0]!, n), on(at[1]!, n), n, n, rgb, a, shape);
    };
    const cellG: Put = (x, y, z, n, rgb, a) => {
      const at = this.seen(x, y, z + this.rise(x, y));
      this.glow.push(on(at[0]!, n), on(at[1]!, n), n, n, rgb, a, Shape.Rect);
    };
    const one = 1 / G;
    const lag = BETWEEN.lag;
    const draw = (f: Particle) => {
      bx = f.vx * lag;
      by = f.vy * lag;
      bz = f.vz * lag;
      drawParticle(f, normal, glow, one);
    };
    for (const f of fx.fx)
      if (!overSmoke(f) && !blocky(f) && this.visible(f.x, f.y, 40, f.z)) draw(f);
    for (const f of fx.fx) if (overSmoke(f) && this.visible(f.x, f.y, 40, f.z)) draw(f);
    bx = by = bz = 0;
    fx.cells.draw(cellN, cellG, (x, y, z) => this.visible(x, y, 4, z));
    fx.shock.sparks.draw(cellN, cellG, (x, y, z) => this.visible(x, y, 4, z));
    fx.defence.draw(glow, (x, y) => this.visible(x, y, 30, 10));
    const S = this.scale;
    // (turned, the rain falls over a square round the middle that the screen fits in at any turn)
    const hw = this.vw / (2 * S);
    const hh = this.vh / (2 * S * this.ys);
    const round = turned() ? Math.hypot(hw, hh) : 0;
    const wd: WeatherDraw = {
      cx: turned() ? TURN.cx : (this.vw / 2 - this.ox) / S,
      cy: turned() ? TURN.cy : (this.vh / 2 - this.oy) / (S * this.ys),
      hw: round || hw,
      hh: round || hh,
      cell: (x, y, z, n, rgb, a) => cellN(x, y, z, n, rgb, a, Shape.Rect),
      glow: (x, y, z, n, rgb, a) => cellG(x, y, z, n, rgb, a, Shape.Rect),
      bar: (x, y, z, bw, bh, rgb, a, rot) => {
        const at = this.seen(x, y, z + this.rise(x, y));
        this.quads.push(
          Math.round(at[0]! * G),
          Math.round(at[1]! * G),
          bw,
          bh,
          rgb,
          a,
          Shape.Rect,
          rot,
        );
      },
      shade: (x, y, d, a) => {
        const at = this.seen(x, y, this.rise(x, y));
        this.quads.push(at[0]! * G, at[1]! * G, d * G, d * G * this.ys, 0x000000, a, Shape.Disc);
      },
      ys: this.ys,
      cosP: this.cosP,
    };
    fx.weather.draw(wd);
  }

  /**
   * Falling snow: single cells on the fine grid, each on its own slow path down the screen,
   * drifting with the ground as the camera moves so they do not stick to the glass.
   */
  private queueSnow(W: number, H: number): void {
    const A = this.sky;
    const fall = Math.min(1, A.snow) * (this.fx ? Math.min(1, this.fx.quality + 0.2) : 1);
    if (fall <= 0.01 || A.flat) return;
    const cell = this.scale / this.fxGrid;
    const cw = W / cell;
    const ch = H / cell;
    const n = Math.round(((W * H) / 5200) * fall);
    const t = A.time;
    const ox = this.ox / cell;
    const oy = this.oy / cell;
    for (let i = 0; i < n; i++) {
      // a cheap hash per flake: where it starts, how fast it falls, how it wanders
      const a = Math.sin(i * 12.9898) * 43758.5453;
      const b = Math.sin(i * 78.233) * 12543.123;
      const fa = a - Math.floor(a);
      const fb = b - Math.floor(b);
      const near = 0.5 + fa * 0.9;
      const x = fa * cw * 7 + ox * near + Math.sin(t * (0.6 + fb) + i) * 5 + t * 6 * near;
      const y = fb * ch * 5 + oy * near + t * (16 + 22 * fb) * near;
      const sx = ((x % cw) + cw) % cw;
      const sy = ((y % ch) + ch) % ch;
      const big = near > 1.15 ? 2 : 1;
      this.glow.push(
        Math.floor(sx - ox) + 0.5 * (big & 1),
        Math.floor(sy - oy) + 0.5 * (big & 1),
        big,
        big,
        0xdfe8f4,
        0.55 + 0.4 * fb,
        Shape.Rect,
      );
    }
  }

  // ---- the overdraw meter (?dev OVERDRAW, ?overdraw with the perf recorder, __dd.overdraw())

  /** Turn the meter on or off. */
  setMeter(on: boolean): void {
    if (on === this.metering) return;
    this.metering = on;
    if (!on) {
      this.heat = null;
      this.last = null;
    }
  }

  get meterOn(): boolean {
    return this.metering;
  }

  /** Show one count as a heat map over the world, or none. */
  setHeat(ch: Channel | null): void {
    if (ch) this.setMeter(true);
    this.heat = ch;
  }

  get heatShown(): Channel | null {
    return this.heat;
  }

  /** Ask for a read-back with the next frame; `overdraw` has it after that frame is drawn. */
  measureNext(): void {
    if (this.metering) this.wantRead = true;
  }

  /** The last read-back, if any. */
  get overdraw(): OverdrawStats | null {
    return this.last;
  }

  // CountSource: the frame's blocks and particles drawn again with counting shaders
  blocks(step: number): void {
    this.stacks.tally(step, this.stackSky);
  }
  particles(step: number): void {
    if (!this.frameW || !this.fx) return;
    const q: [number, number] = [this.vw, this.vh];
    const o: [number, number] = [this.ox, this.oy];
    this.queueShadows(this.frameW, this.fx, !!this.stackSky.cast);
    this.quads.flush(q, o, this.scale, step);
    this.queueParticles(this.fx);
    this.quads.flush(q, o, this.scale / this.fxGrid, step);
    this.glow.flush(q, o, this.scale / this.fxGrid, step);
  }

  /** The sprite atlas: how full it is, and how often it filled up and was started again. */
  get atlasState(): { fill: number; flushes: number } {
    return { fill: this.atlas.fill, flushes: this.atlas.flushes };
  }

  /** Strips still waiting for their lighting to be baked. */
  get baking(): number {
    return this.atlas.baking;
  }

  /** Blocks drawn last frame (for the perf readout and tests). */
  get instances(): number {
    return this.stacks.count;
  }
}
