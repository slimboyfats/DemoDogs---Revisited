import { ROUGHLY } from './digits';
import { corners, Program, sets } from './gl';
import type { Vec3 } from './math';
import { HEAD } from './shaders';

/** How many blows on it are seen at once. */
const KNOCKS = 6;
/** Seconds each of them is seen for. */
export const RINGS = 0.7;

/** A dome of glass over a place on the ground, as it is this frame. */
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
/** How many of its blocks a dome is high. */
const CELLS = 13;

/** What its glass looks like, in parts of 1. All that is in it stands out before its far side, so that hides
 * more (`back`) and is darker (`dark`), and of the side that is before the eye there is next to nothing
 * (`clear`); from block to block each has a little more (`rolls`). At its foot all of it is of its colour, less
 * and less so with each layer (`foot`, `sinks`). */
const GLASS = {
  clear: 0.04,
  back: 0.5,
  dark: 0.55,
  rolls: 0.08,
  foot: 0.8,
  sinks: 1.1,
  /** The sun in it, and the sky on top of it: a little everywhere, and more the higher up. */
  sun: 0.62,
  sky: 0.05,
  high: 0.2,
  /** Where one looks along it there is more of its colour, and at its very edge the other one. */
  rim: 0.8,
  trim: 0.5,
} as const;
/** From so far off on, and all of it at so far, its colour is stronger by so much and its edges are weaker: it is
 * what one finds one's way by, and from there its edges were a net of white lines. */
const AFAR = { from: 600, to: 1600, clear: 0.28, back: 0.2, edges: 0.75 } as const;
/** The edges of its blocks: how strong and how wide (in blocks) they are where one looks right at it, and where one
 * looks along it. Those of its far side are weaker, and those of the wall about whoever looks out of it stronger. */
const EDGES = { least: 0.3, most: 0.95, thin: 0.07, wide: 0.16, back: 0.5, wall: 2.4 } as const;
const f = (n: number): string => n.toFixed(3);

export const DOME_VS = `${HEAD}
layout(location=0) in vec4 a_at;       // in its own blocks from its middle, and which way it looks; eight
                                       // times over, which ways it ends in a drop: x, y, z, and back
uniform vec4 u_at;                     // its middle on the ground, and how big its blocks are
uniform mediump vec3 u_color;
uniform vec4 u_how;                    // how much one looks out of it, 0 to 1; how much it flares, how thin it is, its knocks
uniform vec4 u_knocks[${KNOCKS}];
const vec3 N[5] = vec3[5](vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0), vec3(0,0,1));
out vec3 v_c;
out float v_rim;                       // how much one looks along the ball there, 0 to 1
flat out vec3 v_n;
flat out vec3 v_ends;                  // which ways one sees past its end, and not round it
flat out vec4 v_tone;                  // what this side of its block looks like, times how much it hides
flat out vec4 v_edge;                  // the colour of its edges, and how strong they are
flat out float v_left;                 // how much of all that is left

vec4 over(vec4 on, vec3 c, float a) { return vec4(c, 1.0) * a + on * (1.0 - a); }

// the sun in it: a strip of blocks one over another, on the side of it that the sun is on
float sun(vec3 up) {
  vec2 to = normalize(u_eye.xy - u_at.xy + 1e-3), right = vec2(-to.y, to.x), way = normalize(up.xy);
  if (dot(way, to) < 0.0) return 0.0;
  float s = dot(way, right), on = smoothstep(-0.35, 0.35, dot(u_sun.xy, right));
  vec2 strip = vec2(s, -s);
  strip = smoothstep(0.62, 0.7, strip) * (1.0 - smoothstep(0.74, 0.82, strip));
  return dot(strip, vec2(on, 1.0 - on)) * smoothstep(0.24, 0.62, up.z) * (1.0 - smoothstep(0.7, 0.78, up.z));
}

void main() {
  int k = int(a_at.w);
  v_c = a_at.xyz;
  v_n = N[k & 7];
  vec3 p = u_at.xyz + a_at.xyz * u_at.w, way = p - u_eye;
  // that is the end on the far side of it, or on the near one for a side seen from within
  vec3 to = sign(way) * -sign(dot(v_n, way));
  ivec3 bit = ivec3(k >> 3) >> (ivec3(0, 1, 2) + ivec3(lessThan(to, vec3(0.0))) * 3);
  v_ends = to * vec3(bit & 1) * (1.0 - abs(v_n));
  gl_Position = u_vp * vec4(p, 1.0);
  v_rim = 1.0 - abs(dot(normalize(way), normalize(a_at.xyz + vec3(0.0, 0.0, 0.01))));

  // each side of a block is of one colour all over: its last corner says which
  vec3 cell = a_at.xyz - max(v_n, vec3(0.0)), mid = cell + 0.5, up = normalize(mid);
  float roll = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.547);
  vec3 from = u_at.xyz + mid * u_at.w - u_eye;
  float off = length(from), face = dot(from / off, up);
  float afar = smoothstep(${f(AFAR.from)}, ${f(AFAR.to)}, off);
  // the far side of it, seen from within; whoever looks out of it has clear glass there, too
  float back = face > 0.0 ? 1.0 - u_how.x : 0.0;
  float much = mix(${f(GLASS.clear)} + ${f(AFAR.clear)} * afar, ${f(GLASS.back)} + ${f(AFAR.back)} * afar, back);
  vec4 t = over(vec4(0.0), u_color * mix(vec3(1.0), u_color * ${f(GLASS.dark)}, back), much + ${f(GLASS.rolls)} * roll);
  t = over(t, u_color, ${f(GLASS.foot)} * exp(-cell.z * ${f(GLASS.sinks)}));
  if (face < 0.0) t = over(t, vec3(1.0), ${f(GLASS.sun)} * sun(up));
  if (v_n.z > 0.5) t = over(t, vec3(1.0), ${f(GLASS.sky)} + ${f(GLASS.high)} * up.z * up.z);
  float ring = 0.0;
  for (int i = 0; i < int(u_how.w); i++) {
    vec4 q = u_knocks[i];
    ring += (1.0 - q.w) * exp(-abs(distance(mid, q.xyz) - 0.5 - q.w * 8.0) * 1.1);
  }
  t = over(t, mix(u_color, vec3(1.0), 0.6), min(0.9, ring * 0.8 + u_how.y * (0.18 + 0.2 * roll)));
  // what is right before the eye is hardly there, and for whoever looks out of it there is a low wall of
  // glass and nothing over that
  float is = smoothstep(40.0, 330.0, off) * 0.86 + 0.14;
  is *= mix(1.0, u_how.z, abs(face));
  is *= 1.0 - u_how.x * smoothstep(0.6, ${f(WALL)}, mid.z);
  v_tone = t * is;
  v_left = is;
  v_edge = vec4(mix(u_color, vec3(1.0), mix(0.85, 0.4, back)),
    mix(mix(1.0, ${f(EDGES.wall)}, u_how.x), ${f(EDGES.back)}, back) * (1.0 - ${f(AFAR.edges)} * afar));
}`;

export const DOME_FS = `${HEAD}
in vec3 v_c;
in mediump float v_rim;
flat in mediump vec3 v_n;
flat in mediump vec3 v_ends;
flat in mediump vec4 v_tone;
flat in mediump vec4 v_edge;
flat in mediump float v_left;
uniform mediump vec3 u_color;
uniform mediump vec3 u_trim;           // its colour at its very edge
out vec4 o_color;
${ROUGHLY}
void main() {
  // light along the edges past which one sees, and the more the more one looks along it
  highp vec3 px = max(fwidth(v_c), 1e-4);
  vec3 left = v_ends * 0.5 + 0.5 - v_ends * fract(v_c);
  float along = smoothstep(0.45, 0.8, v_rim), wide = mix(${f(EDGES.thin)}, ${f(EDGES.wide)}, along);
  vec3 line = (1.0 - smoothstep(vec3(wide), wide + px, left)) * abs(v_ends) * min(vec3(1.0), 1.5 * wide / px);
  float edge = max(line.x, max(line.y, line.z)) * mix(${f(EDGES.least)}, ${f(EDGES.most)}, along) * v_edge.a;
  edge = min(edge, 1.0) * v_left;
  float rim = ${f(GLASS.rim)} * v_rim * v_rim * v_rim * v_left;
  float last = ${f(GLASS.trim)} * smoothstep(0.86, 0.97, v_rim) * v_left;
  vec4 c = vec4(u_color, 1.0) * rim + v_tone * (1.0 - rim);
  c = vec4(u_trim, 1.0) * last + c * (1.0 - last);
  c = vec4(v_edge.rgb, 1.0) * edge + c * (1.0 - edge);
  if (u_tells) {
    // nothing smooths its edges for it: it ends as far on in the last of its points as it does
    highp vec3 steps = max(abs(dFdx(v_c)), abs(dFdy(v_c)));
    vec3 far = mix(vec3(9.0), left / max(steps, 1e-4), abs(v_ends));
    c *= clamp(min(far.x, min(far.y, far.z)) + 0.5, 0.0, 1.0);
  }
  o_color = c;
}`;

/** The ways a side can end, in this order (`DOME_VS`): along x, y and z, and back. */
const ENDS = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, -1, 0],
  [0, 0, -1],
] as const;

/** The skin of half a ball of blocks, `cells` of them from its middle up: the corners of its sides,
 * and which of them belong together, layer after layer from below. */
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
    // (the first of its corners is the last of both halves)
    order.push(at + 1, at + 2, at, at + 2, at + 3, at);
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
    this.program = new Program(gl, 'dome', DOME_VS, DOME_FS, units);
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

  /** Draw those there are, and forget them; `lit` tells the program of the picture. */
  draw(lit: (p: Program) => void, eye: Vec3): void {
    const { gl, l, knocks } = this;
    if (!l.length) return;
    this.vao ??= this.build();
    const p = this.program.use();
    lit(p);
    corners(gl, this.vao);
    sets(gl, gl.CULL_FACE, true);
    const off = ({ x, y }: Dome): number => Math.hypot(x - eye[0], y - eye[1]);
    for (const d of l.sort((a, b) => off(b) - off(a))) {
      const size = d.r / CELLS;
      const n = Math.min(KNOCKS, d.knocks.length);
      d.knocks.slice(-n).forEach(([x, y, z, ago], i) => {
        knocks.set([(x - d.x) / size, (y - d.y) / size, (z - d.z) / size, ago / RINGS], i * 4);
      });
      const out = Math.max(0, Math.min(1, (d.thin - OPEN.at) / (OPEN.to - OPEN.at)));
      p.four('u_at', d.x, d.y, d.z, size);
      p.three('u_color', d.color[0], d.color[1], d.color[2]);
      p.three('u_trim', d.trim[0], d.trim[1], d.trim[2]);
      p.four('u_how', 1 - out, d.flares, d.thin, n);
      if (n) gl.uniform4fv(p.u('u_knocks'), knocks);
      const much = out > 0 ? this.count : this.low;
      // its far side first, seen from within
      for (const which of [gl.FRONT, gl.BACK]) {
        gl.cullFace(which);
        gl.drawElements(gl.TRIANGLES, much, gl.UNSIGNED_SHORT, 0);
      }
    }
    l.length = 0;
  }

  private build(): WebGLVertexArrayObject {
    const { gl } = this;
    const { corners: all, order } = skinOf(CELLS);
    const vao = gl.createVertexArray();
    corners(gl, vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, 8, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    this.count = order.length;
    // layer after layer from below
    const over = order.findIndex((c) => all[c * 4 + 2]! > WALL);
    this.low = over < 0 ? order.length : over - (over % 6);
    return vao;
  }
}
