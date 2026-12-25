import { Program } from './gl';
import { linear, materialOf } from './materials';
import type { Vec3 } from './math';
import { CUBED, HEAD, LIGHTS, SHOWN } from './shaders';
import { SEEN } from './swarm';

/** What floats in the air of a world: flakes of snow, petals, bits of paper, lanterns. */
export interface Motes {
  /** What they are of, one like the next one or not, no more than `SORTS`. */
  readonly of: readonly number[];
  /** How many there are about one. Few big ones: many small ones only flicker. */
  readonly many: number;
  /** How broad one is, in blocks, and how thick beside that: 1 is a cube, next to nothing is paper. */
  readonly size: number;
  readonly thick: number;
  /** How far one goes in a second: the wind takes it along, and it comes down, or goes up. */
  readonly goes: Vec3;
  /** How far it swings to and fro on its way, and how often it turns over in ten seconds. */
  readonly sways: number;
  readonly turns: number;
  /** How far off on every side there are any, and from how low to how high. */
  readonly reach: number;
  readonly from: number;
  readonly to: number;
  /** How much light it gives off by itself, 0 to 1. */
  readonly glow?: number;
}

export const SORTS = 6;
/** They fill a box about what is ahead of the eye: how far ahead its middle is, as a part of how far
 * they reach. Near its sides they are small, over such a part, so that none is ever there all at once. */
const BOX = { ahead: 0.86, edge: 0.25 } as const;
/** None is nearer to the eye than this, and full in size from so far on. */
const NEAR = { from: 120, full: 260 } as const;
/** No side of one is smaller on the screen than so many points: what is would flicker. */
const LEAST = 2.4;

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
    gl.uniform4f(p.u('u_like'), of.size, of.size * (of.thick - 1), of.sways, of.turns / 10);
    gl.uniform4f(p.u('u_more'), point * LEAST, of.glow ?? 0, of.of.length, of.reach * 2);
    gl.uniform3fv(
      p.u('u_of'),
      of.of.flatMap((m) => linear(materialOf(m).color)),
    );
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
uniform vec4 u_like;           // how broad one is, how much thicker than that, how far it swings, how it turns
uniform vec4 u_more;           // how broad the least is one off, how much it glows, how many sorts there
                               // are, how broad the box is
uniform vec3 u_of[${SORTS}];
flat out mediump vec4 v_color;
out mediump float v_up;        // how far up on it, for what has a light in it: that is at its foot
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
  float wide = u_more.w;
  vec3 size = vec3(wide, wide, u_box.w);
  vec3 p = (a.xyz + vec3(b.xy, 0.0) / 256.0) * size + u_goes.xyz * time * (0.7 + 0.6 * a.w);
  float at = 6.2832 * c.x + time * (0.7 + 0.5 * c.y);
  p.xy += u_like.z * vec2(sin(at), cos(at * 0.83 + c.z * 6.0));
  vec3 corner = vec3(u_eye.xy + u_box.xy - wide * 0.5, 0.0);
  p = corner + mod(p - corner, size);
  // small near the sides of the box, and near the eye
  vec2 off = 1.0 - abs((p.xy - corner.xy) / wide * 2.0 - 1.0);
  float far = distance(vec3(p.xy, p.z + u_box.z), u_eye);
  float much = smoothstep(0.0, ${BOX.edge.toFixed(2)}, min(off.x, off.y)) * smoothstep(0.0, u_box.w * 0.12, min(p.z, size.z - p.z));
  much *= smoothstep(${NEAR.from.toFixed(1)}, ${NEAR.full.toFixed(1)}, far);
  p.z += u_box.z;
  float side = max(u_like.x * (0.75 + 0.5 * c.w), far * u_more.x) * much;
  float turn = u_like.w * 6.2832 * time * (0.6 + 0.8 * b.z);
  vec3 face;
  vec3 own = u_of[int(b.w * u_more.z)];
  vec3 seen = cubed(p, side, u_like.y * side / u_like.x, vec2(6.2832 * b.y + turn * 0.37, u_like.w > 0.0 ? 6.2832 * c.y + turn : 0.0), gl_VertexID, face);
  v_up = u_more.y > 0.0 ? clamp((seen.z - p.z) / max(side, 0.01), -0.6, 0.6) : 0.0;
  gl_Position = much > 0.0 ? u_vp * vec4(seen, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  // the sun shines through what is so thin
  float sun = dot(face, u_sun);
  sun = max(sun, -0.55 * sun * (1.0 - min(1.0 + u_like.y / u_like.x, 1.0)));
  vec3 light = SUN * (0.12 + 0.88 * sun) + SKY * (0.8 + 0.2 * face.z);
  v_color = vec4(shown(own * (light + 2.2 * u_more.y)), u_more.y);
}`;

const MOTES_FS = `${HEAD}
flat in mediump vec4 v_color;
in mediump float v_up;
out vec4 o_color;
void main() { o_color = vec4(v_color.rgb * (1.0 - vec3(0.35, 0.6, 0.7) * v_up), v_color.a); }`;
