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

function savedTurn(): boolean {
  try {
    const q =
      typeof location !== 'undefined' ? new URLSearchParams(location.search).get('turn') : null;
    const s = q ?? (typeof localStorage !== 'undefined' ? localStorage.getItem(TURN_SAVE) : null);
    return s === '1' || s === 'on' || s === 'true';
  } catch {
    return false;
  }
}

let ON = savedTurn();
/** Whether this renderer can turn its view at all (the canvas fallback cannot). */
let ABLE = true;

/** Whether the view turns with the road. */
export function turning(): boolean {
  return ON && ABLE;
}

/** Say whether the renderer in use can turn its view. */
export function allowTurn(able: boolean): void {
  ABLE = able;
}

/** Turn the turning view on or off, and keep it on this device. */
export function setTurning(on: boolean): void {
  ON = on;
  try {
    localStorage.setItem(TURN_SAVE, on ? '1' : '0');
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
bool isTurned() {
  return u_turn.w != 0.0 || u_turn.z != 1.0;
}`;

/** How fast the view swings round to the road ahead: the most per second, and how eagerly. */
const SWING_MOST = 1.1;
const SWING_RATE = 1.6;

/**
 * The yaw that puts heading `h` up the screen (screen y runs down, so up is -π/2), and the yaw
 * `now` swung towards it over `dt` seconds: eased, never faster than `SWING_MOST`, the short
 * way round.
 */
export function swingTo(now: number, h: number, dt: number): number {
  const want = -Math.PI / 2 - h;
  let d = (want - now) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  const step = Math.max(
    -SWING_MOST * dt,
    Math.min(SWING_MOST * dt, d * Math.min(1, SWING_RATE * dt)),
  );
  let a = now + step;
  // (kept near nought, so it never winds up)
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}
