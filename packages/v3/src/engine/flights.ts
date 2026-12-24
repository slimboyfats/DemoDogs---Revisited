import { linear, materialOf, M } from './materials';
import { CUBE_SUN_VS, CUBE_VS, CUBED } from './shaders';
import { SEEN } from './swarm';

/** Where in the numbers of one loose cube what is, and what its shadow is up to. */
export const FLOWN = {
  /** How many numbers. */
  SIZE: 18,
  /** Where it set off, and when. */
  X: 0,
  Y: 1,
  Z: 2,
  FROM: 3,
  /** How fast, and what pulls it down. */
  VX: 4,
  VY: 5,
  VZ: 6,
  FALL: 7,
  /** How it is turned there, how fast it spins, how much of its speed the air takes (under 0: it lies
   * there), and how long a streak it is, in seconds of its way. */
  TURN: 8,
  SPIN: 9,
  DRAG: 10,
  STREAK: 11,
  /** When it came to be, for how long it is, a side of it, and as what part of that it begins. */
  BORN: 12,
  LIFE: 13,
  WIDE: 14,
  SWELLS: 15,
  /** How far burnt down it began, under 0 for what does not burn; and its colour, a byte each. */
  BURNT: 16,
  PAINT: 17,
  /** So many of them are sent to the chip together. */
  page: 64,
  /** What shines more than this, of 255, throws no shadow, nor what is higher up than this. */
  burns: 51,
  high: 150,
} as const;

/** What the chip is told of: loose cubes, each by where it set off and how. */
export interface Flown {
  readonly n: number;
  readonly most: number;
  readonly floats: Float32Array;
  /** At which of its `changes` each page was last changed. */
  readonly changed: Uint32Array;
  changes: number;
  readonly now: number;
  shades(slope: ArrayLike<number>): void;
  dusky(x: number, y: number): boolean;
}

/** What something burning looks like as it cools. */
const COOLING = [
  ...[M.fireHot, M.fireHot, M.fireGold, M.fireGold, M.fire, M.fire],
  ...[M.flame, M.flame, M.ember, M.ember, M.cinder, M.char],
];
const cools = COOLING.map((m) => {
  const { color, glow = 0 } = materialOf(m);
  return `vec4(${[...linear(color), glow / 2].map((v) => v.toFixed(4)).join(', ')})`;
}).join(', ');

/**
 * A loose cube that flies by itself: where it is by now follows from where it set off, how fast and when,
 * so nobody has to tell the chip of it again until something else happens to it.
 */
const FLIES = `
layout(location=0) in vec4 a_from;     // where it set off, and when
layout(location=1) in vec4 a_go;       // how fast, and what pulls it down
layout(location=2) in vec4 a_spins;    // turned, spinning, slowed by the air, how long a streak
layout(location=3) in vec4 a_life;     // since when, for how long, a side of it, how small it began
layout(location=4) in float a_burnt;   // how far burnt down it began
layout(location=5) in vec4 a_looks;    // the root of its colour, and its glow; what burns: how light it is
uniform float u_now;
vec4 a_at, a_paint;
vec3 a_turn;
const vec4 COOLS[${COOLING.length}] = vec4[${COOLING.length}](${cools});
${CUBED}
void flies() {
  float t = (u_now - a_life.x) / max(a_life.y, 0.001);
  float s = a_spins.z < 0.0 ? 0.0 : max(u_now - a_from.w, 0.0), d = max(a_spins.z, 0.0);
  float keep = d > 0.0 ? exp(-d * s) : 1.0, e = d > 0.0 ? (1.0 - keep) / d : s;
  float falls = a_spins.z < 0.0 ? 0.0 : a_go.w;
  vec3 at = a_from.xyz + a_go.xyz * e;
  at.z -= d > 0.0 ? falls / d * (s - e) : falls * s * s * 0.5;
  // swells quickly, stays, and is gone small
  float left = min(1.0, (1.0 - t) * 2.6);
  float side = t < 0.0 || t >= 1.0 ? 0.0 : a_life.z * mix(a_life.w, 1.0, min(1.0, t * 3.2)) * left;
  a_at = vec4(at, side);
  a_paint = a_looks;
  if (a_burnt >= 0.0) {
    vec4 hot = COOLS[clamp(int((a_burnt + t * (1.0 - a_burnt)) * ${COOLING.length}.0), 0, ${COOLING.length - 1})];
    a_paint = vec4(sqrt(min(hot.rgb * a_looks.r * 1.2, 1.0)), min(hot.a + a_looks.a, 1.0));
  }
  // what swells is smoke or fire, and that has no worn edges: told by tipping it the other way
  a_turn = vec3(a_spins.x + a_spins.y * s, a_life.w < 1.0 ? -0.35 : a_spins.y != 0.0 ? 0.35 : 0.0, 0.0);
  if (a_spins.w > 0.0) {
    vec3 v = a_go.xyz * keep;
    v.z -= falls * e;
    a_turn.yz = vec2(-atan(v.z, max(length(v.xy), 0.001)), side > 0.0 ? length(v) * a_spins.w * left : 0.0);
  }
}
vec3 cube(out vec3 n) {
  return cubed(a_at.xyz, a_at.w, a_turn.z, a_turn.xy, gl_VertexID, n);
}
`;

/** The shader of loose cubes, for those that fly by themselves. */
const flown = (vs: string): string => {
  const from = vs.indexOf('layout(location=0)');
  const to = vs.indexOf('}', vs.indexOf('vec3 cube(out vec3 n)')) + 1;
  return (
    vs.slice(0, from) + FLIES + vs.slice(to).replace('void main() {', 'void main() {\n  flies();')
  );
};
export const FLOWN_VS = flown(CUBE_VS);
export const FLOWN_SUN_VS = flown(CUBE_SUN_VS);

/** Loose cubes that fly by themselves, on the graphics chip's side: it is sent only what changed. */
export class Flights {
  /** Those there are this frame. */
  of: Flown | null = null;
  private last: Flown | null = null;
  private readonly on: {
    vao: WebGLVertexArrayObject;
    buffer: WebGLBuffer;
    /** Up to which change it knows of them. */
    knows: number;
  }[] = [];
  private turn = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {}

  /** Whether one is drawn though there is none, to try everything out: it has no size. */
  tries = false;

  get n(): number {
    return this.of ? Math.max(this.of.n, Number(this.tries)) : 0;
  }

  /** Hand what changed to the chip: `draw` may then be called for each pass. */
  send(): void {
    const { of, gl } = this;
    if (!of) return;
    if (of !== this.last) {
      this.last = of;
      for (const o of this.on) {
        gl.deleteBuffer(o.buffer);
        gl.deleteVertexArray(o.vao);
      }
      this.on.length = 0;
      for (let i = 0; i < 3; i++) this.on.push(this.put(of));
    }
    // three of them, so that none is written to while the chip still draws from it
    this.turn = (this.turn + 1) % 3;
    const on = this.on[this.turn]!;
    const { page, SIZE } = FLOWN;
    const pages = Math.ceil(of.n / page);
    const news = (k: number): boolean => of.changed[k]! >= on.knows;
    gl.bindBuffer(gl.ARRAY_BUFFER, on.buffer);
    for (let k = 0; k < pages; k++) {
      if (!news(k)) continue;
      const from = k;
      // one that did not change between two that did goes along
      while (k + 1 < pages && (news(k + 1) || (k + 2 < pages && news(k + 2)))) k++;
      const at = from * page * SIZE;
      const n = Math.min(of.floats.length, (k + 1) * page * SIZE) - at;
      gl.bufferSubData(gl.ARRAY_BUFFER, at * 4, of.floats, at, n);
    }
    on.knows = ++of.changes;
  }

  private put(of: Flown): (typeof this.on)[number] {
    const { gl } = this;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, of.most * FLOWN.SIZE * 4, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 6; k++) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribDivisor(k, 1);
      const bytes = k === 5;
      gl.vertexAttribPointer(
        k,
        k === 4 ? 1 : 4,
        bytes ? gl.UNSIGNED_BYTE : gl.FLOAT,
        bytes,
        FLOWN.SIZE * 4,
        bytes ? FLOWN.PAINT * 4 : k * 16,
      );
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, SEEN, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, buffer, knows: 0 };
  }

  /** Draw them all; `now`: where the shader wants to be told the time. */
  draw(now: WebGLUniformLocation | null): void {
    const { gl, of, n } = this;
    if (!of || !n) return;
    gl.uniform1f(now, of.now);
    gl.bindVertexArray(this.on[this.turn]!.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, SEEN.length, gl.UNSIGNED_BYTE, 0, n);
    gl.bindVertexArray(null);
  }
}
