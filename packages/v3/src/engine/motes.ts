import { ROUGHLY } from './digits';
import { Program } from './gl';
import { linear, materialOf } from './materials';
import type { Vec3 } from './math';
import { CUBE_EDGED, CUBED, HEAD, LIGHTS, SHOWN } from './shaders';
import { SEEN } from './swarm';

/** What floats in the air of a world: flakes of snow. In the colours of what lies about on the ground
 * they would be taken for loose blocks: paper and petals were. */
export interface Motes {
  /** What they are of. */
  readonly of: number;
  /** How many there are about one: a thousand take the chip less than a hundredth of a picture. */
  readonly many: number;
  /** How broad one is, in blocks: they are cubes. */
  readonly size: number;
  /** How far one goes in a second: the wind takes it along, and it comes down, or goes up. */
  readonly goes: Vec3;
  /** How far it swings to and fro on its way, and how often it turns over in ten seconds. */
  readonly sways: number;
  readonly turns: number;
  /** How far off on every side there are any, and from how low to how high. */
  readonly reach: number;
  readonly from: number;
  readonly to: number;
}

/** They fill a box about what is ahead of the eye: how far ahead its middle is, as a part of how far
 * they reach. Near its sides they are small, over such a part, so that none is ever there all at once. */
const BOX = { ahead: 0.86, edge: 0.25 } as const;
/** None is nearer to the eye than this, and full in size from so far on. */
const NEAR = { from: 120, full: 260 } as const;
/** No side of one is smaller on the screen than so many points: what is would flicker. */
const LEAST = 2.4;
/** And none looks bigger than this, for each block it is off: a bit more than half as big as a loose
 * block beside the vehicle one drives (`EDGE` in game/seats.ts, `AWAY` in game/chase.ts). White ones
 * as big as those were taken for something to pick up. */
const MOST = 0.0095;

/**
 * Something light in the air. The chip works out by itself where each one is: from its number and the
 * clock, in a box that goes along with the eye but in which each keeps its place in the world. They are
 * solid, cast no shadow, and get small where they would come between the eye and the vehicle one drives.
 * For show only.
 */
export class Floating {
  /** What there is to be seen of it now, if anything. */
  of: Motes | undefined;
  private readonly p: Program;
  private vao: WebGLVertexArrayObject | null = null;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    units: Readonly<Record<string, number>>,
  ) {
    this.p = new Program(gl, 'motes', MOTES_VS, MOTES_FS, units);
  }

  /** Whether what draws them is ready. */
  get done(): boolean {
    return this.p.done;
  }

  /** Draw them; `tells`: what every program is told, `ahead`: which way the eye looks, `point`: how
   * broad a point of the screen is one block off. */
  draw(tells: (p: Program) => void, ahead: Vec3, point: number, time: number): void {
    const { of, gl } = this;
    if (!of) return;
    const p = this.p.use();
    tells(p);
    const on = (of.reach * BOX.ahead) / (Math.hypot(ahead[0], ahead[1]) || 1);
    gl.uniform4f(p.u('u_box'), ahead[0] * on, ahead[1] * on, of.from, of.to - of.from);
    gl.uniform4f(p.u('u_goes'), ...of.goes, time);
    gl.uniform3f(p.u('u_like'), of.size, of.sways, of.turns / 10);
    gl.uniform2f(p.u('u_more'), point * LEAST, of.reach * 2);
    gl.uniform3f(p.u('u_of'), ...linear(materialOf(of.of).color));
    this.vao ??= this.lay();
    gl.bindVertexArray(this.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, SEEN.length, gl.UNSIGNED_BYTE, 0, of.many);
    gl.bindVertexArray(null);
  }

  private lay(): WebGLVertexArrayObject {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, SEEN, gl.STATIC_DRAW);
    return vao;
  }
}

const MOTES_VS = `${HEAD}
${LIGHTS}
${SHOWN}
${CUBED}
uniform vec3 u_sun;
uniform vec4 u_box;            // where its middle is from the eye, how low it begins, how high it is
uniform vec4 u_goes;           // how far one goes in a second; the clock
uniform vec3 u_like;           // how broad one is, how far it swings, how it turns
uniform vec2 u_more;           // how broad the least is one off, how broad the box is
uniform vec3 u_of;
flat out mediump vec3 v_color;
flat out vec3 v_side;          // which way that side of it looks
out vec3 v_on;                 // where on it, -1 to 1
// what is random about one, 0 to 1 each
vec4 dice(inout uint n) {
  n = n * 747796405u + 2891336453u;
  uint w = ((n >> ((n >> 28u) + 4u)) ^ n) * 277803737u;
  w = (w >> 22u) ^ w;
  return vec4(uvec4(w, w >> 8, w >> 16, w >> 24) & 255u) / 256.0;
}
void main() {
  uint n = uint(gl_InstanceID) * 7919u + 13u;
  vec4 a = dice(n), b = dice(n), c = dice(n);
  float time = u_goes.w;
  // where it is by now: the box is the same one over and over, wherever one goes
  float wide = u_more.y;
  vec3 size = vec3(wide, wide, u_box.w);
  vec3 p = (a.xyz + vec3(b.xy, 0.0) / 256.0) * size + u_goes.xyz * time * (0.7 + 0.6 * a.w);
  float at = 6.2832 * c.x + time * (0.7 + 0.5 * c.y);
  p.xy += u_like.y * vec2(sin(at), cos(at * 0.83 + c.z * 6.0));
  vec3 corner = vec3(u_eye.xy + u_box.xy - wide * 0.5, 0.0);
  p = corner + mod(p - corner, size);
  // small near the sides of the box, and near the eye
  vec2 off = 1.0 - abs((p.xy - corner.xy) / wide * 2.0 - 1.0);
  float far = distance(vec3(p.xy, p.z + u_box.z), u_eye);
  float much = smoothstep(0.0, ${BOX.edge.toFixed(2)}, min(off.x, off.y)) * smoothstep(0.0, u_box.w * 0.12, min(p.z, size.z - p.z));
  much *= smoothstep(${NEAR.from.toFixed(1)}, ${NEAR.full.toFixed(1)}, far);
  p.z += u_box.z;
  float side = max(min(u_like.x, far * ${MOST}) * (0.75 + 0.5 * c.w), far * u_more.x) * much;
  float turn = u_like.z * 6.2832 * time * (0.6 + 0.8 * b.z);
  vec3 face;
  vec3 seen = cubed(p, side, 0.0, 6.2832 * b.yw + turn * vec2(0.37, 1.0), gl_VertexID, face);
  gl_Position = much > 0.0 ? u_vp * vec4(seen, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  v_on = CORNERS[gl_VertexID];
  v_side = vec3(0.0);
  if (gl_VertexID >= OWN) v_side[gl_VertexID - OWN] = 1.0;
  vec3 light = SUN * (0.12 + 0.88 * max(dot(face, u_sun), 0.0)) + SKY * (0.8 + 0.2 * face.z);
  v_color = shown(u_of * light);
}`;

export const MOTES_FS = `${HEAD}
${CUBE_EDGED}
flat in mediump vec3 v_color;
flat in mediump vec3 v_side;
in vec3 v_on;
out vec4 o_color;
${ROUGHLY}
void main() { o_color = vec4(v_color, says(0.0, edged(v_on, v_side), gl_FragCoord.xy)); }`;
