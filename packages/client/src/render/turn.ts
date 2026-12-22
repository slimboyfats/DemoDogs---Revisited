/**
 * The turning view (TURNING VIEW on the VIEW tab, `?turn=1`): the camera swings round, slowly,
 * so the road ahead of the car on screen runs up the picture. Off, the view never turns and
 * north is always up, as it always was.
 *
 * The picture is worked out in "view" space: the world turned by `yaw` about the camera's point.
 * Everything that puts the world on the screen turns a world point into view space first
 * (`toView`), and everything that finds the world under a point of the screen turns it back
 * (`toWorld`). At no turn both are nothing, so the fixed view costs nothing more.
 */

const TURN_SAVE = 'demodogs.turn';

/**
 * How the view turns, the TURNING VIEW slider: 0 never, then SNAP, SMOOTH, FULL and the chase
 * views. A view that is always on the move makes players car sick (Joel was), so every level
 * waits: the road (or, chasing, the car) must lie off by more than the level's slack for a
 * moment before the picture turns at all, and then it eases into the turn and out of it. SNAP
 * holds square to north, east, south or west and makes one quarter turn at a time; ROAD keeps
 * to the track's own plan; FULL follows the road.
 */
export const TURN_LEVELS = ['OFF', 'SNAP', 'ROAD', 'FULL', 'CHASE', 'CHASE 3D'] as const;
/**
 * ROAD: the track owns the turns. The way up the screen at each point round it is planned from
 * the road (game/cam-plan.ts): still down a straight, one eased turn through a bend, quick
 * through a hairpin and slow round a sweeper. The chase views go by the same plan in a race.
 */
export const ROAD = 2;
/** The pace at which the picture keeps to the road's plan (an entry of PACES, not a level). */
export const PLANNED = 6;
/**
 * CHASE: the view from behind the car. It follows the way the car itself is going, briskly, and
 * the session holds the car low in the picture with the road stretching away up it.
 */
export const CHASE = 4;
/** CHASE 3D: the same, laid out in depth by the post pass (render/deep.ts). A test. */
export const DEEP_CHASE = 5;
interface Pace {
  /** The most it swings in a second (rad), and how eagerly it closes in. */
  most: number;
  rate: number;
  /** How far off up the road may lie before it swings (rad), and how near it swings to. */
  slack: number;
  near: number;
  /** How quickly it gets up to speed and stops (rad/s²): low, a turn eases in and out. */
  kick: number;
  /**
   * How long the road must have lain off by more than the slack before it swings at all (s), so
   * a swerve, a knock or a quick flick of the wheel and back never starts the picture turning.
   */
  wait: number;
  /**
   * The view only ever settles square to one of these many ways round (4: north, east, south,
   * west up; 0: any way), so it is still most of a lap and makes one slow turn as the road
   * heads off a new way, instead of turning all the time.
   */
  ways: number;
}
const PACES: readonly Pace[] = [
  { most: 0, rate: 0, slack: 0, near: 0, kick: 0, wait: 0, ways: 0 },
  { most: 1.5, rate: 2.2, slack: 0.4, near: 0.01, kick: 2.2, wait: 0.4, ways: 4 },
  { most: 0.6, rate: 0.9, slack: 0.2, near: 0.02, kick: 1, wait: 0.4, ways: 8 },
  { most: 1, rate: 1.4, slack: 0.14, near: 0.03, kick: 1.6, wait: 0.3, ways: 0 },
  { most: 1.3, rate: 1.7, slack: 0.3, near: 0.04, kick: 2, wait: 0.45, ways: 0 },
  { most: 1.3, rate: 1.7, slack: 0.3, near: 0.04, kick: 2, wait: 0.45, ways: 0 },
  // (the plan is smooth already: this only takes the steps out of it, and eases a car put back)
  { most: 3, rate: 6, slack: 0, near: 0, kick: 14, wait: 0, ways: 0 },
];

function savedTurn(): number {
  try {
    const q =
      typeof location !== 'undefined' ? new URLSearchParams(location.search).get('turn') : null;
    const s = q ?? (typeof localStorage !== 'undefined' ? localStorage.getItem(TURN_SAVE) : null);
    if (s === 'on' || s === 'true') return 1;
    const n = Math.round(Number(s));
    return Number.isFinite(n) ? Math.max(0, Math.min(TURN_LEVELS.length - 1, n)) : 0;
  } catch {
    return 0;
  }
}

let LEVEL = savedTurn();

/**
 * How the road's plan (game/cam-plan.ts) goes from one way to the next: CUT does not turn the
 * picture at all, it dissolves to the new way; SLOW, MEDIUM and QUICK turn it, each quicker than
 * the last. A quick turn leaves the picture still for longer, a slow one is easier on the stomach.
 */
export const TURN_PACES = ['CUT', 'SLOW', 'MEDIUM', 'QUICK'] as const;
const PACE_SAVE = 'demodogs.turnpace';
function savedPace(): number {
  try {
    const q =
      typeof location !== 'undefined' ? new URLSearchParams(location.search).get('pace') : null;
    const s = q ?? (typeof localStorage !== 'undefined' ? localStorage.getItem(PACE_SAVE) : null);
    const n = s === null || s === '' ? 1 : Math.round(Number(s));
    return Number.isFinite(n) ? Math.max(0, Math.min(TURN_PACES.length - 1, n)) : 1;
  } catch {
    return 1;
  }
}
let PACE = savedPace();
export function turnPace(): number {
  return PACE;
}
/** Set how the planned view turns, and keep it on this device. */
export function setTurnPace(pace: number): void {
  PACE = Math.max(0, Math.min(TURN_PACES.length - 1, Math.round(pace) || 0));
  try {
    localStorage.setItem(PACE_SAVE, String(PACE));
  } catch {
    // (a locked store: it holds for this visit)
  }
}
/** Whether this renderer can turn its view at all (the canvas fallback cannot). */
let ABLE = true;

/** Whether the view turns with the road. */
export function turning(): boolean {
  return LEVEL > 0 && ABLE;
}

/** Whether the road's own plan says which way is up, where there is a road (game/cam-plan.ts). */
export function planned(): boolean {
  return ABLE && (LEVEL === ROAD || LEVEL >= CHASE);
}

/** Whether the view is the one from behind the car (CHASE). */
export function chasing(): boolean {
  return ABLE && LEVEL >= CHASE;
}

/** Whether the picture is laid out in depth (CHASE 3D, render/deep.ts). */
export function deep(): boolean {
  return ABLE && LEVEL === DEEP_CHASE;
}

/** How it turns (0: never; see TURN_LEVELS). */
export function turnLevel(): number {
  return ABLE ? LEVEL : 0;
}

/** Say whether the renderer in use can turn its view. */
export function allowTurn(able: boolean): void {
  ABLE = able;
}

/** Set how the view turns (0 off), and keep it on this device. */
export function setTurnLevel(level: number): void {
  LEVEL = Math.max(0, Math.min(TURN_LEVELS.length - 1, Math.round(level) || 0));
  try {
    localStorage.setItem(TURN_SAVE, String(LEVEL));
  } catch {
    // (a locked store: it holds for this visit)
  }
}

/** This frame's turn: about (cx, cy), by `a` radians (cos c, sin s). Set by the renderer. */
export const TURN = { cx: 0, cy: 0, a: 0, c: 1, s: 0 };

/** Turn the view by `a` about (cx, cy) for this frame. */
export function aimTurn(cx: number, cy: number, a: number): void {
  TURN.cx = cx;
  TURN.cy = cy;
  TURN.a = a;
  TURN.c = Math.cos(a);
  TURN.s = Math.sin(a);
}

/** Whether this frame's view is turned at all. */
export function turned(): boolean {
  return TURN.s !== 0 || TURN.c !== 1;
}

/** A world point in view space (written into `out`). */
export function toView(x: number, y: number, out: number[] = [0, 0]): number[] {
  const T = TURN;
  const dx = x - T.cx;
  const dy = y - T.cy;
  out[0] = T.cx + dx * T.c - dy * T.s;
  out[1] = T.cy + dx * T.s + dy * T.c;
  return out;
}

/** A point in view space back in the world (written into `out`). */
export function toWorld(x: number, y: number, out: number[] = [0, 0]): number[] {
  const T = TURN;
  const dx = x - T.cx;
  const dy = y - T.cy;
  out[0] = T.cx + dx * T.c + dy * T.s;
  out[1] = T.cy - dx * T.s + dy * T.c;
  return out;
}

/**
 * The world box that a box in view space covers (x0, y0, x1, y1, written into `b`): the box
 * itself when the view is not turned.
 */
export function worldBox(b: number[]): number[] {
  if (!turned()) return b;
  const [x0, y0, x1, y1] = b as [number, number, number, number];
  let lx = Infinity;
  let ly = Infinity;
  let hx = -Infinity;
  let hy = -Infinity;
  const p = [0, 0];
  for (const [x, y] of [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ] as const) {
    toWorld(x, y, p);
    lx = Math.min(lx, p[0]!);
    ly = Math.min(ly, p[1]!);
    hx = Math.max(hx, p[0]!);
    hy = Math.max(hy, p[1]!);
  }
  b[0] = lx;
  b[1] = ly;
  b[2] = hx;
  b[3] = hy;
  return b;
}

/** Tell a program this frame's turn (`u_turn`: x, y, cos, sin), if it has one. */
const LOCS = new WeakMap<WebGLProgram, WebGLUniformLocation | null>();
export function bindTurn(gl: WebGL2RenderingContext, prog: WebGLProgram): void {
  let l = LOCS.get(prog);
  if (l === undefined) {
    l = gl.getUniformLocation(prog, 'u_turn');
    LOCS.set(prog, l);
  }
  if (l) gl.uniform4f(l, TURN.cx, TURN.cy, TURN.c, TURN.s);
  let k = UPS.get(prog);
  if (k === undefined) {
    k = gl.getUniformLocation(prog, 'u_upright');
    UPS.set(prog, k);
  }
  if (k) gl.uniform3f(k, UPRIGHT.mid, UPRIGHT.k, UPRIGHT.eye);
  let s = SPOTS.get(prog);
  if (s === undefined) {
    s = gl.getUniformLocation(prog, 'u_spot');
    SPOTS.set(prog, s);
  }
  if (s) gl.uniform4f(s, SPOT.x, SPOT.y, SPOT.k, SPOT.on ? 1 : 0);
}
const UPS = new WeakMap<WebGLProgram, WebGLUniformLocation | null>();
const SPOTS = new WeakMap<WebGLProgram, WebGLUniformLocation | null>();

/**
 * The 3D chase view (deep.ts) lays the flat picture out in depth, which would lean everything
 * that stands up in towards the middle and squash it flat far off, as if its height were more
 * ground. Seen in depth, a point going up moves straight away from the spot the picture's rows
 * close in on: so a thing drawn standing is pushed out from that spot by how high it is, and
 * comes out upright and as tall as it is wide at any distance. `mid` is that spot across the
 * picture (px), `k` down it (the picture's bottom edge plus the depth's reach; 0: the view is
 * not laid out in depth), `eye` how high the eye is, in px of lift: what stands that high
 * reaches the horizon.
 */
export const UPRIGHT = { mid: 0, k: 0, eye: 1 };

/**
 * The 3D camera (render/depth.ts): the spot of the picture the eye stands straight over, in view
 * space, and `k`, 1 over how many rows of lift the eye is high. A point of the ground that stands
 * up is drawn further from the spot by how high it is, so what stands up leans away from it.
 */
export const SPOT = { x: 0, y: 0, k: 0, on: false };

/** Whether the ground under a point of the picture has to be looked for along the eye's ray. */
export function walks(): boolean {
  return turned() || SPOT.on;
}

/** Where a view-space point `s` rows up is seen, as a point of the ground (written into `out`). */
export function over(x: number, y: number, s: number, out: number[] = [0, 0]): number[] {
  if (!SPOT.on) {
    out[0] = x;
    out[1] = y - s;
    return out;
  }
  const f = 1 / Math.max(0.1, 1 - s * SPOT.k);
  out[0] = SPOT.x + (x - SPOT.x) * f;
  out[1] = SPOT.y + (y - SPOT.y) * f;
  return out;
}

/** The other way: the ground under what is seen at picture point (x, y), `s` rows up. */
export function under(x: number, y: number, s: number, out: number[] = [0, 0]): number[] {
  const f = SPOT.on ? s * SPOT.k : 0;
  out[0] = x + (SPOT.x - x) * f;
  out[1] = SPOT.on ? y + (SPOT.y - y) * f : y + s;
  return out;
}

/** GLSL: the same two turns, from `u_turn` (x, y, cos, sin). */
export const TURN_GLSL = `
uniform vec4 u_turn;
vec2 toView(vec2 p) {
  vec2 d = p - u_turn.xy;
  return u_turn.xy + vec2(d.x * u_turn.z - d.y * u_turn.w, d.x * u_turn.w + d.y * u_turn.z);
}
vec2 toWorld(vec2 v) {
  vec2 d = v - u_turn.xy;
  return u_turn.xy + vec2(d.x * u_turn.z + d.y * u_turn.w, -d.x * u_turn.w + d.y * u_turn.z);
}
// (a way in the world as it lies in view space, and back: turns without the move)
vec2 viewWay(vec2 d) {
  return vec2(d.x * u_turn.z - d.y * u_turn.w, d.x * u_turn.w + d.y * u_turn.z);
}
vec2 worldWay(vec2 d) {
  return vec2(d.x * u_turn.z + d.y * u_turn.w, -d.x * u_turn.w + d.y * u_turn.z);
}
// (where a point lift px over the picture's point g is drawn, so it stands upright in depth)
uniform vec3 u_upright;
vec2 stood(vec2 g, float lift) {
  if (u_upright.y <= 0.0) return g - vec2(0.0, lift);
  // (what stands higher than the eye would go over the horizon, where the picture has no rows:
  // its top is eased in under it)
  float q = lift / u_upright.z;
  if (q > 0.6) q = 0.6 + 0.32 * (1.0 - exp(-(q - 0.6) / 0.32));
  return u_upright.xy + (g - u_upright.xy) / (1.0 - q);
}
// the 3D camera (render/depth.ts): the spot it stands over, 1 / its height in rows, 1 when it is on
uniform vec4 u_spot;
// the ground (view space) under what is seen at picture point q, s rows up
vec2 under(vec2 q, float s) {
  return u_spot.w > 0.5 ? q + (u_spot.xy - q) * (s * u_spot.z) : q + vec2(0.0, s);
}
// the point of the picture where what stands s rows up over ground point g is seen
vec2 over(vec2 g, float s) {
  return u_spot.w > 0.5 ? u_spot.xy + (g - u_spot.xy) / max(0.1, 1.0 - s * u_spot.z) : g - vec2(0.0, s);
}
// does the ground under a cell have to be looked for (a turned view, or the 3D camera)?
bool isTurned() {
  return u_turn.w != 0.0 || u_turn.z != 1.0 || u_spot.w > 0.5;
}`;

/** The way from yaw `now` to the yaw that puts heading `h` up the screen (up is -π/2), the short way. */
function offBy(now: number, h: number): number {
  const want = -Math.PI / 2 - h;
  let d = (want - now) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * The yaw `now` swung towards the one that puts heading `h` up the screen over `dt` seconds, at
 * the pace of `level` (FULL when left out): eased, never faster than the pace allows, the short
 * way round. A large `dt` is a cut: it lands there at once.
 */
export function swingTo(now: number, h: number, dt: number, level = 3): number {
  const P = PACES[level] ?? PACES[3]!;
  const d = offBy(now, h);
  if (dt >= 1) return keep(now + d);
  const step = Math.max(-P.most * dt, Math.min(P.most * dt, d * Math.min(1, P.rate * dt)));
  return keep(now + step);
}

/**
 * The turning view's swing, with a little give: it holds still while the road ahead lies within
 * its level's slack of straight up, and once it moves it swings on until the road is near
 * straight up again, so a wiggle of the road or the car never sets the picture swaying.
 */
export class Swing {
  yaw = 0;
  private moving = false;
  /** How fast it is turning now (rad/s). */
  private v = 0;
  /** How long the road has lain off by more than the slack (s). */
  private held = 0;
  /** The way the view is settling to (a heading), when it keeps to a few ways round. */
  private aim = 0;

  /** Land on heading `h` at once (a race's start, a replay's cut). */
  snap(h: number, level = 3): number {
    this.moving = false;
    this.v = 0;
    this.held = 0;
    this.aim = this.square(h, level, true);
    return (this.yaw = swingTo(this.yaw, this.aim, 99));
  }

  /** Heading `h` squared to the level's ways round, keeping the way it has unless `h` is well off it. */
  private square(h: number, level: number, fresh = false): number {
    const P = PACES[level] ?? PACES[3]!;
    if (!P.ways) return h;
    const step = (Math.PI * 2) / P.ways;
    let d = (h - this.aim) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    // (a little past half way to the next way before it takes that one, so it never dithers)
    if (fresh || Math.abs(d) > step / 2 + P.slack) this.aim = Math.round(h / step) * step;
    return this.aim;
  }

  step(h: number, dt: number, level: number): number {
    const P = PACES[level] ?? PACES[3]!;
    const to = this.square(h, level);
    const off = Math.abs(offBy(this.yaw, to));
    if (dt >= 1) return this.snap(h, level);
    if (this.moving) {
      if (off <= P.near) this.moving = false;
    } else if (off > (P.ways ? P.near : P.slack)) {
      // (off for long enough, not just for a moment)
      this.held += dt;
      if (this.held >= P.wait) this.moving = true;
    } else this.held = 0;
    if (!this.moving) {
      this.v = 0;
      return this.yaw;
    }
    this.held = 0;
    // (the speed it wants eases in near the end; the speed it has gets there by its kick)
    const d = offBy(this.yaw, to);
    const want = Math.max(-P.most, Math.min(P.most, d * P.rate));
    const k = P.kick * dt;
    this.v += Math.max(-k, Math.min(k, want - this.v));
    let step = this.v * dt;
    if (Math.abs(step) > Math.abs(d)) step = d;
    this.yaw = keep(this.yaw + step);
    return this.yaw;
  }
}

function keep(a: number): number {
  // (kept near nought, so it never winds up)
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}
