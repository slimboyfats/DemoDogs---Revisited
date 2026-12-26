import { ROUGHLY } from './digits';
import { Program } from './gl';
import type { Mat4, Vec3 } from './math';
import { HEAD } from './shaders';

/** How many blows on it are seen at once. */
const KNOCKS = 6;
/** Seconds each of them is seen for. */
export const RINGS = 0.7;

/** A dome of light over a place on the ground, as it is this frame. */
export interface Dome {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  /** As the screen shows it, 0 to 1 each. */
  readonly color: Vec3;
  /** The same at its edge, where one looks along it. */
  readonly trim: Vec3;
  /** How much it flares up now, and how much of it is left where it stands before what matters. */
  readonly flares: number;
  readonly thin: number;
  /** Where something went through it, in the world, and how many seconds ago. */
  readonly knocks: readonly (readonly [x: number, y: number, z: number, ago: number])[];
}

/** So many of its layers are left for whoever looks out of it: that is so where it is as thin as this,
 * and from so much on it is whole. */
const WALL = 4;
const OPEN = { at: 0.3, to: 0.45 } as const;

const VS = `${HEAD}
layout(location=0) in vec4 a_at;       // in its own blocks from its middle, and which way it looks; eight
                                       // times over, which ways it ends in a drop: x, y, z, and back
uniform mat4 u_vp;
uniform vec3 u_eye;
uniform vec4 u_at;                     // its middle on the ground, and how big its blocks are
const vec3 N[5] = vec3[5](vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0), vec3(0,0,1));
out vec3 v_c;
out vec3 v_way;
flat out vec3 v_n;
flat out vec3 v_ends;                  // which ways one sees past its end, and not round it
void main() {
  int k = int(a_at.w);
  v_c = a_at.xyz;
  v_n = N[k & 7];
  vec3 p = u_at.xyz + a_at.xyz * u_at.w;
  v_way = p - u_eye;
  // that is the end on the far side of it, or on the near one for a side seen from within
  vec3 to = sign(v_way) * -sign(dot(v_n, v_way));
  ivec3 bit = ivec3(k >> 3) >> (ivec3(0, 1, 2) + ivec3(lessThan(to, vec3(0.0))) * 3);
  v_ends = to * vec3(bit & 1) * (1.0 - abs(v_n));
  gl_Position = u_vp * vec4(p, 1.0);
}`;

const FS = `${HEAD}
uniform mediump vec3 u_color;
uniform mediump vec3 u_trim;   // its colour at its very edge
uniform vec4 u_how;            // what o'clock it is, how much it flares, how thin it is, its knocks
uniform vec4 u_knocks[${KNOCKS}];
uniform float u_cells;
uniform float u_in;            // how much one looks out of it, 0 to 1
in vec3 v_c;
in vec3 v_way;
flat in mediump vec3 v_n;
flat in mediump vec3 v_ends;
out vec4 o_color;
${ROUGHLY}
void main() {
  highp vec3 cell = floor(v_c - v_n * 0.5);
  float roll = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.547);
  // the seams between its blocks
  vec3 f = abs(fract(v_c) - 0.5);
  vec3 px = max(fwidth(v_c), 1e-4);
  vec3 line = smoothstep(0.5 - max(vec3(0.07), px * 1.3), vec3(0.5), f) * (1.0 - abs(v_n)) * min(vec3(1.0), 0.3 / px);
  float seam = max(line.x, max(line.y, line.z));
  // brighter where one looks along it than where one looks through it, and at its foot
  float face = abs(dot(normalize(v_way), normalize(v_c)));
  float rim = 1.0 - face;
  rim *= rim * rim;
  float foot = exp(-max(v_c.z - 1.0, 0.0) * 0.9);
  // light goes up it, now and then
  float up = v_c.z / u_cells;
  float band = fract(u_how.x * 0.22) * 1.7 - 0.2;
  float sweep = exp(-abs(up - band) * 16.0);
  float ring = 0.0;
  for (int i = 0; i < int(u_how.w); i++) {
    highp vec4 k = u_knocks[i];
    ring += (1.0 - k.w) * exp(-abs(distance(v_c, k.xyz) - 0.5 - k.w * 8.0) * 1.1);
  }
  ring = min(ring, 1.2);
  // and the very edge of it is of the side's other colour, so that it stands out before anything
  float edge = smoothstep(0.72, 1.0, 1.0 - face);
  float a = 0.16 + 0.09 * roll + rim * 0.8 + seam * 0.22 + sweep * 0.12 + edge * 0.4;
  a = a * mix(1.0, u_how.z, face) + foot * 0.6 + ring * 0.6 + u_how.y * (0.18 + 0.2 * roll);
  // what is right before the eye is hardly there, and for whoever looks out of it there is a low wall of
  // light and nothing over that
  a *= smoothstep(40.0, 330.0, length(v_way)) * 0.86 + 0.14;
  a *= 1.0 - u_in * smoothstep(0.6, ${WALL.toFixed(1)}, v_c.z);
  a = clamp(a, 0.0, 0.94);
  if (u_tells) {
    // nothing smooths its edges for it: it ends as far on in the last of its points as it does
    vec3 left = v_ends * 0.5 + 0.5 - v_ends * fract(v_c), steps = max(abs(dFdx(v_c)), abs(dFdy(v_c)));
    vec3 far = mix(vec3(9.0), left / max(steps, 1e-4), abs(v_ends));
    a *= clamp(min(far.x, min(far.y, far.z)) + 0.5, 0.0, 1.0);
  }
  float white = clamp(seam * 0.3 + ring * 0.6 + u_how.y * 0.4 + sweep * 0.2, 0.0, 0.9);
  vec3 c = mix(mix(u_color, vec3(1.0), white), u_trim, edge) * (0.86 + 0.14 * v_n.z);
  o_color = vec4(c * a, a);
}`;

/** The ways a side can end, in this order (`VS`): along x, y and z, and back. */
const ENDS = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, -1, 0],
  [0, 0, -1],
] as const;

/** The skin of half a ball of blocks, `cells` of them from its middle up: the corners of its sides,
 * and which of them belong together. */
export function skinOf(cells: number): { corners: Int16Array; order: Uint16Array } {
  const corners: number[] = [];
  const order: number[] = [];
  const r = cells * cells;
  const is = (x: number, y: number, z: number): boolean =>
    (x + 0.5) * (x + 0.5) + (y + 0.5) * (y + 0.5) + (z + 0.5) * (z + 0.5) < r;
  const side = (k: number, a: number[], u: number[], v: number[], ends: number): void => {
    const at = corners.length / 4;
    for (const [p, q] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const)
      corners.push(...a.map((n, i) => n + u[i]! * p + v[i]! * q), k | (ends << 3));
    order.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };
  for (let z = 0; z < cells; z++)
    for (let y = -cells; y < cells; y++)
      for (let x = -cells; x < cells; x++) {
        if (!is(x, y, z)) continue;
        // (a ball never goes up again: where there is no block beside one, there is a drop)
        const ends = ENDS.reduce(
          (all, [i, j, k], n) => all | (Number(!is(x + i, y + j, z + k)) << n),
          0,
        );
        if (!is(x + 1, y, z)) side(0, [x + 1, y, z], [0, 1, 0], [0, 0, 1], ends);
        if (!is(x - 1, y, z)) side(1, [x, y, z], [0, 0, 1], [0, 1, 0], ends);
        if (!is(x, y + 1, z)) side(2, [x, y + 1, z], [0, 0, 1], [1, 0, 0], ends);
        if (!is(x, y - 1, z)) side(3, [x, y, z], [1, 0, 0], [0, 0, 1], ends);
        if (!is(x, y, z + 1)) side(4, [x, y, z + 1], [1, 0, 0], [0, 1, 0], ends);
      }
  return { corners: Int16Array.from(corners), order: Uint16Array.from(order) };
}

/** How many of its blocks a dome is high. */
const CELLS = 13;

/** Domes of see-through blocks: drawn after all that is solid, and before smoke. */
export class Domes {
  private readonly l: Dome[] = [];
  private readonly program: Program;
  private vao: WebGLVertexArrayObject | null = null;
  /** How many corners all of it takes, and how many its lowest layers. */
  private count = 0;
  private low = 0;
  private readonly knocks = new Float32Array(KNOCKS * 4);

  constructor(
    private readonly gl: WebGL2RenderingContext,
    units: Readonly<Record<string, number>>,
  ) {
    this.program = new Program(gl, 'dome', VS, FS, units);
  }

  get done(): boolean {
    return this.program.done;
  }

  get n(): number {
    return this.l.length;
  }

  /** There is one this frame. */
  add(d: Dome): void {
    this.l.push(d);
  }

  /** Draw those there are, and forget them; `tells`: into a picture whose points tell of their edges. */
  draw(vp: Mat4, eye: Vec3, time: number, tells: boolean): void {
    const { gl, l, knocks } = this;
    if (!l.length) return;
    this.vao ??= this.build();
    const p = this.program.use();
    gl.uniformMatrix4fv(p.u('u_vp'), false, vp);
    gl.uniform3fv(p.u('u_eye'), eye);
    gl.uniform1i(p.u('u_tells'), tells ? 1 : 0);
    gl.uniform1f(p.u('u_cells'), CELLS);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.CULL_FACE);
    const off = ({ x, y }: Dome): number => Math.hypot(x - eye[0], y - eye[1]);
    for (const d of l.sort((a, b) => off(b) - off(a))) {
      const size = d.r / CELLS;
      const n = Math.min(KNOCKS, d.knocks.length);
      d.knocks.slice(-n).forEach(([x, y, z, ago], i) => {
        knocks.set([(x - d.x) / size, (y - d.y) / size, (z - d.z) / size, ago / RINGS], i * 4);
      });
      gl.uniform4f(p.u('u_at'), d.x, d.y, d.z, size);
      gl.uniform3fv(p.u('u_color'), d.color);
      gl.uniform3fv(p.u('u_trim'), d.trim);
      gl.uniform4f(p.u('u_how'), time, d.flares, d.thin, n);
      gl.uniform4fv(p.u('u_knocks'), knocks);
      const out = Math.max(0, Math.min(1, (d.thin - OPEN.at) / (OPEN.to - OPEN.at)));
      gl.uniform1f(p.u('u_in'), 1 - out);
      const much = out > 0 ? this.count : this.low;
      // its far side first, seen from within
      for (const which of [gl.FRONT, gl.BACK]) {
        gl.cullFace(which);
        gl.drawElements(gl.TRIANGLES, much, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.bindVertexArray(null);
    l.length = 0;
  }

  private build(): WebGLVertexArrayObject {
    const { gl } = this;
    const { corners, order } = skinOf(CELLS);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, 8, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.count = order.length;
    // layer after layer from below
    const over = order.findIndex((c) => corners[c * 4 + 2]! > WALL);
    this.low = over < 0 ? order.length : over - (over % 6);
    return vao;
  }
}
