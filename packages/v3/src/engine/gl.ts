/** What every pass needs of WebGL: programs that know their uniforms, textures, things to draw into. */
export interface Target {
  readonly fbo: WebGLFramebuffer;
  readonly tex: WebGLTexture;
  readonly w: number;
  readonly h: number;
}

/** One program, with the places of its uniforms looked up once. */
export class Program {
  private readonly at = new Map<string, WebGLUniformLocation | null>();
  private ready = false;
  /** As of when it knows what hardly ever changes (`tells` in renderer.ts). */
  told = -1;
  private readonly shaders: readonly WebGLShader[];
  readonly p: WebGLProgram;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly name: string,
    vs: string,
    fs: string,
    /** Which unit each texture is on, by its name in the shaders. */
    private readonly units: Readonly<Record<string, number>>,
  ) {
    this.p = gl.createProgram();
    this.shaders = (
      [
        [gl.VERTEX_SHADER, vs],
        [gl.FRAGMENT_SHADER, fs],
      ] as const
    ).map(([type, src]) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(this.p, s);
      return s;
    });
    gl.linkProgram(this.p);
  }

  /** Whether it is ready to draw, as far as the browser can tell without waiting for it. */
  get done(): boolean {
    const { gl, p } = this;
    const tells = gl.getExtension('KHR_parallel_shader_compile');
    return !tells || gl.getProgramParameter(p, tells.COMPLETION_STATUS_KHR) !== false;
  }

  /** Have it draw what comes next. Only here is it asked whether it came out well: asking waits. */
  use(): this {
    const { gl, p } = this;
    speaks(gl);
    if (held.program !== p) gl.useProgram((held.program = p));
    if (this.ready) return this;
    this.ready = true;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const said = [...this.shaders.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(p)];
      throw new Error(`${this.name}: ${said.filter(Boolean).join(' ')}`);
    }
    for (const [name, unit] of Object.entries(this.units)) gl.uniform1i(this.u(name), unit);
    return this;
  }

  u(name: string): WebGLUniformLocation | null {
    let l = this.at.get(name);
    if (l === undefined) this.at.set(name, (l = this.gl.getUniformLocation(this.p, name)));
    return l;
  }
}

/** A new texture, bound to the first unit, that reads smoothly or block by block and ends at its
 * edges or goes on. */
export function texture(
  gl: WebGL2RenderingContext,
  min: number,
  mag = min,
  wrap: number = gl.CLAMP_TO_EDGE,
): WebGLTexture {
  const t = gl.createTexture();
  bind(gl, 0, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}

/** Which program draws, what each unit has bound to it, flat pictures and stacks of them, and which unit
 * was spoken of last: most of what a picture asks for is so already. All that changes any of it goes by
 * here. */
const held = {
  gl: null as WebGL2RenderingContext | null,
  program: null as WebGLProgram | null,
  unit: -1,
  flat: [] as WebGLTexture[],
  stack: [] as WebGLTexture[],
};

/** Nothing is known of a chip that was not spoken to before. */
function speaks(gl: WebGL2RenderingContext): void {
  if (held.gl === gl) return;
  held.gl = gl;
  held.program = null;
  held.unit = -1;
  held.flat.length = held.stack.length = 0;
}

function speak(gl: WebGL2RenderingContext, unit: number): void {
  speaks(gl);
  if (held.unit !== unit) gl.activeTexture(gl.TEXTURE0 + (held.unit = unit));
}

/** Have a texture at that unit, and whatever is done to one next be done to it. */
export function bind(gl: WebGL2RenderingContext, unit: number, tex: WebGLTexture): void {
  speak(gl, unit);
  if (held.flat[unit] !== tex) gl.bindTexture(gl.TEXTURE_2D, (held.flat[unit] = tex));
}

/** Have a texture at that unit to be read from there, and nothing done to it: the chip need not even be
 * told of the unit if it has it already. */
export function shows(gl: WebGL2RenderingContext, unit: number, tex: WebGLTexture): void {
  speaks(gl);
  if (held.flat[unit] !== tex) bind(gl, unit, tex);
}

export function bindArray(gl: WebGL2RenderingContext, unit: number, tex: WebGLTexture): void {
  speak(gl, unit);
  if (held.stack[unit] !== tex) gl.bindTexture(gl.TEXTURE_2D_ARRAY, (held.stack[unit] = tex));
}

/** Forget a target and what it holds. */
export function drop(gl: WebGL2RenderingContext, t: Target | null): void {
  if (!t) return;
  gl.deleteFramebuffer(t.fbo);
  gl.deleteTexture(t.tex);
}

/** The sun's map: how far things are from the sun, asked whether a place lies behind them. */
export function depthTarget(gl: WebGL2RenderingContext, w: number, h: number): Target {
  const tex = texture(gl, gl.LINEAR);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  return { fbo, tex, w, h };
}

/** A picture of colours to draw into, that reads smoothly and ends at its edges or goes on, with room
 * for so many copies of it, each half as fine. */
export function colorTarget(
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
  { wrap, levels = 1 }: { wrap?: number; levels?: number } = {},
): Target {
  const min = levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR;
  const tex = texture(gl, min, gl.LINEAR, wrap);
  gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { fbo, tex, w, h };
}
