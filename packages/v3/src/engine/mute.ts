/**
 * A graphics chip that says yes to everything and draws nothing. Whoever draws with it does all of the
 * page's own work, and the chip at hand hears nothing of it.
 */

/** As much of a canvas as there has to be for a `Renderer`: as big as another one. */
export function muted(like: HTMLCanvasElement): HTMLCanvasElement {
  const gl = like.getContext('webgl2')!;
  const mute = quiet(gl, answers(gl));
  const { width, height } = like;
  return { width, height, getContext: () => mute } as unknown as HTMLCanvasElement;
}

type Does = (...given: never[]) => unknown;

/** What somebody waits for an answer to: whether all went well, and what there is on this phone. */
function answers(gl: WebGL2RenderingContext): Record<string, Does> {
  // whatever is read is the colour that was last wiped with, so whatever is tried out works
  let wiped: readonly number[] = [];
  const some = (): object => ({});
  return {
    getParameter: (what: number): unknown => gl.getParameter(what),
    getExtension: (name: string): unknown => {
      const more = gl.getExtension(name) as object | null;
      return more && quiet(more, {});
    },
    getProgramParameter: () => true,
    getUniformLocation: some,
    clearColor: (...color: number[]): void => {
      wiped = color;
    },
    readPixels: (...all: unknown[]): void => {
      const into = all[6] as Uint8Array;
      for (let i = 0; i < into.length; i++) into[i] = Math.round((wiped[i & 3] ?? 0) * 255);
    },
    ...Object.fromEntries(
      ['Buffer', 'Framebuffer', 'Program', 'Renderbuffer', 'Shader', 'Texture', 'VertexArray'].map(
        (what) => [`create${what}`, some],
      ),
    ),
  };
}

const nothing = (): void => undefined;

/** The same as something of the browser's, its numbers the same, and nothing that it does done. */
function quiet<T extends object>(like: T, answers: Record<string, Does>): T {
  const does: Record<string, unknown> = {};
  for (const name in like) {
    const it = like[name] as unknown;
    does[name] = typeof it === 'function' ? (answers[name] ?? nothing) : it;
  }
  // what is another's pattern is looked things up in as fast as in one of the browser's own
  return Object.create(does) as T;
}
