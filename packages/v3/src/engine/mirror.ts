import { bind, colorTarget, drop, Program, type Target } from './gl';
import { lookAt, mul, perspective, type Mat4, type Vec3 } from './math';
import { HEAD, SHEET_VS } from './shaders';

/**
 * What lies all round a place, for paint, chrome and glass to have it in them: the sky with its
 * clouds, the stands, the hills. It is drawn once for a world, as all is seen from afar, onto the
 * walls and the lid of a box, and from there laid out flat: way after way across, from the horizon at
 * its lower edge to right overhead. Over that it lies there once more, blurred, for what shines
 * without being polished.
 */

/** Points to a side of the box, and to the picture that is made of it, across and up. */
const BOX = 320;
const WIDE = 512;
const HIGH = 128;
/** How far off what is seen in it is taken to be: as far as the edge of an arena. */
const WALLS = 900;
/** What is nearer to the place than this is left out, and how far one sees. */
const NEAR = 10;
const FAR = 16000;

/** One side of the box: which way one looks at it, and which way is up and to the right there. */
export interface Side {
  readonly way: Vec3;
  readonly over: Vec3;
  readonly right: Vec3;
}
const SIDES: readonly Side[] = [
  { way: [1, 0, 0], over: [0, 0, 1], right: [0, -1, 0] },
  { way: [0, 1, 0], over: [0, 0, 1], right: [1, 0, 0] },
  { way: [-1, 0, 0], over: [0, 0, 1], right: [0, 1, 0] },
  { way: [0, -1, 0], over: [0, 0, 1], right: [-1, 0, 0] },
  { way: [0, 0, 1], over: [0, -1, 0], right: [1, 0, 0] },
];

const WAY = `
in vec2 v_uv;
out vec4 o_color;
uniform mediump sampler2D u_from;
const float TURN = 6.2831853;
vec3 wayOf(vec2 at) {
  float z = at.y * at.y, flat_ = sqrt(max(1.0 - z * z, 0.0)), a = at.x * TURN;
  return vec3(cos(a) * flat_, sin(a) * flat_, z);
}
`;
/** One side of the box, wherever it is what one sees. */
const LAY_FS = `${HEAD}
${WAY}
uniform mat3 u_side;           // to the right, up and ahead there
void main() {
  vec3 q = transpose(u_side) * wayOf(v_uv);
  if (q.z <= 0.0 || max(abs(q.x), abs(q.y)) > q.z * 1.002) discard;
  o_color = vec4(textureLod(u_from, q.xy / q.z * 0.5 + 0.5, 0.0).rgb, 1.0);
}`;
/** All of it, and all of it once more as somebody sees it who cannot see well. */
const BOTH_FS = `${HEAD}
${WAY}
const float WIDTH = 0.16;      // how far about a place it runs together
void main() {
  vec2 at = vec2(v_uv.x, fract(v_uv.y * 2.0));
  if (v_uv.y < 0.5) {
    o_color = vec4(textureLod(u_from, at, 0.0).rgb, 1.0);
    return;
  }
  vec3 way = wayOf(at);
  vec3 u = normalize(cross(way, abs(way.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0))), v = cross(way, u);
  vec3 all = vec3(0.0);
  for (int i = 0; i < 40; i++) {
    float r = sqrt((float(i) + 0.5) / 40.0) * WIDTH * 2.0, a = float(i) * 2.39996;
    vec3 q = normalize(way + (u * cos(a) + v * sin(a)) * r);
    vec3 c = textureLod(u_from, vec2(atan(q.y, q.x) / TURN, sqrt(clamp(q.z, 0.0, 1.0))), 3.0).rgb;
    all += c * c;
  }
  o_color = vec4(sqrt(all / 40.0), 1.0);
}`;

export class Mirror {
  private readonly lays: Program;
  private readonly both: Program;
  private readonly empty: WebGLVertexArrayObject;
  private readonly all: Target;
  /** Where it was taken, and how far off what is on it is: 0 for none. */
  readonly walls = new Float32Array(3);

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: { readonly u_from: number; readonly u_mirror: number },
  ) {
    this.lays = new Program(gl, 'lays', SHEET_VS, LAY_FS, units);
    this.both = new Program(gl, 'both', SHEET_VS, BOTH_FS, units);
    this.empty = gl.createVertexArray();
    this.all = colorTarget(gl, WIDE, HIGH * 2, { wrap: gl.REPEAT });
  }

  get done(): boolean {
    return this.lays.done && this.both.done;
  }

  /** Whether it has the world there is now in it. */
  get there(): boolean {
    return this.walls[2]! > 0;
  }

  clear(): void {
    this.walls.fill(0);
  }

  /** The picture all that shines looks it up in. */
  offer(): void {
    bind(this.gl, this.units.u_mirror, this.all.tex);
  }

  /** Have it anew, as it is about `eye`: `draws` draws what one sees through that matrix, in a picture
   * of so many points a side. */
  make(eye: Vec3, draws: (vp: Mat4, side: Side, points: number) => void): void {
    const { gl, units } = this;
    const [box, flat] = [
      colorTarget(gl, BOX, BOX),
      colorTarget(gl, WIDE, HIGH, { wrap: gl.REPEAT, levels: 5 }),
    ];
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, BOX, BOX);
    gl.bindFramebuffer(gl.FRAMEBUFFER, box.fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const whole = (to: Target): void => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
      gl.viewport(0, 0, to.w, to.h);
      gl.bindVertexArray(this.empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    };
    const lens = perspective(Math.PI / 2, 1, NEAR, FAR);
    for (const side of SIDES) {
      const { way, over, right } = side;
      const at: Vec3 = [eye[0] + way[0], eye[1] + way[1], eye[2] + way[2]];
      gl.bindFramebuffer(gl.FRAMEBUFFER, box.fbo);
      gl.viewport(0, 0, BOX, BOX);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      draws(mul(lens, lookAt(eye, at, over)), side, BOX);
      for (const what of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE]) gl.disable(what);
      bind(gl, units.u_from, box.tex);
      const p = this.lays.use();
      gl.uniformMatrix3fv(p.u('u_side'), false, [...right, ...over, ...way]);
      whole(flat);
    }
    bind(gl, units.u_from, flat.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.both.use();
    whole(this.all);
    gl.deleteRenderbuffer(depth);
    for (const t of [box, flat]) drop(gl, t);
    this.walls.set([eye[0], eye[1], WALLS]);
  }
}
