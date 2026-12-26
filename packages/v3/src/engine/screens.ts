import { ROUGHLY } from './digits';
import { bind, corners, Program, shows } from './gl';
import { Lamps, LAMPS, TALL } from './lamps';
import { HAZE, HEAD } from './shaders';

/** The most of them there are in one picture. */
const MOST = 8;
/** How far a frame of bigger blocks comes out before the lamps at the most: those are that much behind
 * its front (`FRAME.lamps` in models/screens.ts), and that is filled up then. */
const BEFORE = LAMPS.big + 1;

/** The big screens round an arena, drawn: a sheet of light to each, in a frame that is a thing like
 * any other (models/screens.ts). What is on them goes to the chip when it has changed. */
export class Screens extends Lamps {
  private readonly p: Program;
  private tex: WebGLTexture | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private readonly at = new Float32Array(MOST * 4);
  private readonly along = new Float32Array(MOST * 2);
  private n = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly units: Readonly<Record<string, number>>,
  ) {
    super();
    this.p = new Program(gl, 'screens', SCREEN_VS, SCREEN_FS, units);
  }

  get done(): boolean {
    return this.p.done;
  }

  /** Those are in the picture of which `seen` lets any through that is so far from a place or nearer: what
   * they show goes to the chip, if it is something new. */
  send(seen: (x: number, y: number, z: number, r: number) => boolean): void {
    const [half, r] = [(LAMPS.high * LAMPS.big) / 2, (LAMPS.wide * LAMPS.big) / 2];
    let n = 0;
    for (const s of this.all) {
      if (n === MOST || !seen(s.x, s.y, s.z + half, r + half)) continue;
      this.at.set([s.x, s.y, s.z, Lamps.row(s.shows)], n * 4);
      this.along.set([Math.cos(s.a), Math.sin(s.a)], n * 2);
      n++;
    }
    this.n = n;
    if (n) this.tell();
  }

  /** Draw them. */
  draw(lit: (p: Program) => void): void {
    const { gl, n } = this;
    if (!n) return;
    shows(gl, this.units['u_sheet']!, this.tex!);
    const p = this.p.use();
    lit(p);
    gl.uniform4fv(p.u('u_at'), this.at);
    gl.uniform2fv(p.u('u_along'), this.along);
    corners(gl, (this.vao ??= gl.createVertexArray()));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
  }

  private tell(): void {
    const { gl } = this;
    const unit = this.units['u_sheet']!;
    const make = !this.tex;
    this.tex ??= gl.createTexture();
    bind(gl, unit, this.tex);
    if (make) {
      gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, LAMPS.wide, TALL);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    if (!this.fresh && !make) return;
    this.fresh = false;
    const bytes = new Uint8Array(this.sheet.buffer);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(
      ...([gl.TEXTURE_2D, 0, 0, 0, LAMPS.wide, TALL] as const),
      ...([gl.RGBA, gl.UNSIGNED_BYTE, bytes] as const),
    );
    gl.generateMipmap(gl.TEXTURE_2D);
  }
}

const SCREEN_VS = `${HEAD}
uniform vec4 u_at[${MOST}];        // the middle of its lower edge, and where its picture begins
uniform vec2 u_along[${MOST}];
out vec2 v_p;
flat out float v_from;
out float v_far;
void main() {
  int k = int[6](0, 1, 2, 0, 2, 3)[gl_VertexID];
  vec2 q = vec2(k == 1 || k == 2 ? 1.0 : 0.0, k >= 2 ? 1.0 : 0.0);
  vec4 at = u_at[gl_InstanceID];
  const vec2 size = vec2(${LAMPS.wide}, ${LAMPS.high});
  vec2 on = (q - vec2(0.5, 0.0)) * size * ${LAMPS.big.toFixed(1)};
  vec3 p = vec3(at.xy + u_along[gl_InstanceID] * on.x, at.z + on.y);
  v_p = vec2(q.x, 1.0 - q.y) * size;
  v_from = at.w;
  v_far = distance(p, u_eye);
  // where the blocks of its frame are drawn bigger they would be before it: so it goes towards the eye,
  // where it looks the same, until it is that far before its place
  float off = abs(dot(u_eye.xy - at.xy, vec2(-u_along[gl_InstanceID].y, u_along[gl_InstanceID].x)));
  gl_Position = u_vp * vec4(mix(p, u_eye, clamp(${BEFORE.toFixed(1)} / max(off, 1.0), 0.012, 0.4)), 1.0);
}`;
/** Near by each lamp is one of its own with some dark about it, from afar they run together. */
const SCREEN_FS = `${HEAD}
uniform mediump sampler2D u_sheet;
${HAZE}
in vec2 v_p;
flat in float v_from;
in float v_far;
out vec4 o_color;
${ROUGHLY}
void main() {
  vec2 px = max(fwidth(v_p), 1e-4);
  float broad = max(px.x, px.y);
  highp vec2 lamp = min(floor(v_p), vec2(${LAMPS.wide - 1}, ${LAMPS.high - 1})) + 0.5;
  highp vec2 at = (broad < 1.0 ? lamp : v_p) + vec2(0.0, v_from);
  vec3 c = textureLod(u_sheet, at / vec2(${LAMPS.wide}, ${TALL}), max(log2(broad), 0.0)).rgb;
  vec2 f = abs(v_p - lamp);
  vec2 rim = smoothstep(0.5 - max(vec2(0.12), px), vec2(0.5), f) * min(vec2(1.0), 0.16 / px);
  c = min(c * 1.15, 1.0) * (1.0 - 0.5 * max(rim.x, rim.y)) + 0.02;
  o_color = vec4(hazed(c, v_far), says(0.12, 0.0, gl_FragCoord.xy));
}`;
