import { corners } from './gl';

/** So many of them take turns. */
const TURNS = 3;

/**
 * A list the chip is told anew in each picture, such as where all is that flies: three of them take turns, so
 * that none is written to while it still draws from it, each with corners of its own. They stay, and are only
 * filled again. One that is made anew for each picture took Joel's phone three times as long: 0.15 ms for 40 KB,
 * and not 0.05.
 */
export class Turns {
  private readonly lists: {
    readonly vao: WebGLVertexArrayObject;
    readonly buffer: WebGLBuffer;
    /** So many bytes go into it. */
    room: number;
  }[] = [];
  private turn = 0;

  /** `lays` says for each of them how what is drawn comes out of the list that is bound; `least`: they have room for
   * so many bytes from the first one on, and need not be made longer over and over as a fight gets going. */
  constructor(
    private readonly gl: WebGL2RenderingContext,
    lays: () => void,
    private readonly least = 0,
  ) {
    for (let i = 0; i < TURNS; i++) {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      corners(gl, vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      lays();
      this.lists.push({ vao, buffer, room: 0 });
    }
  }

  /** The next of them has the first so many numbers of that in it from now on. */
  send(list: Float32Array | Uint32Array | Int16Array, n: number): void {
    const { gl } = this;
    this.turn = (this.turn + 1) % TURNS;
    const to = this.lists[this.turn]!;
    const long = n * list.BYTES_PER_ELEMENT;
    gl.bindBuffer(gl.ARRAY_BUFFER, to.buffer);
    // twice as much as it takes now, as a browser fills all of that with nothing first
    if (to.room < long) {
      to.room = long > this.least ? long * 2 : this.least;
      gl.bufferData(gl.ARRAY_BUFFER, to.room, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, list, 0, n);
  }

  /** What is drawn next comes out of the one that was filled last; `bound`: and what is said of how it does is
   * said of that one. */
  shows(bound = false): void {
    const { gl } = this;
    const { vao, buffer } = this.lists[this.turn]!;
    corners(gl, vao);
    if (bound) gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  }
}
