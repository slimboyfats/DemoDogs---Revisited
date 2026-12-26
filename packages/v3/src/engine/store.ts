import { sidesOf, type Sides } from './facing';
import { bind, corners, texture } from './gl';
import type { Mat4, Vec3 } from './math';
import type { Mesh } from './mesher';
import { LINE, printed } from './prints';
import { Room } from './room';

/**
 * Where the meshes lie on the graphics chip: in a few pages, each two tables with room for many
 * meshes, one of rectangles and one of the faces on them. A mesh that changes only touches its own
 * places, and what was thrown away makes room for the next.
 */
export interface Page {
  readonly id: number;
  readonly quadTex: WebGLTexture;
  readonly faceTex: WebGLTexture;
  /** Which units those two are on. */
  readonly quadAt: number;
  readonly faceAt: number;
  readonly quads: Room;
  /** Lines of faces (engine/prints.ts) where they are printed. */
  readonly faces: Room;
  /** What lies there is seen from afar alone: so all of that is in one call, or two. Its faces are printed, and a
   * program of its own draws it. */
  readonly far: boolean;
}

/** What a mesh is drawn into: the picture, lit there and then or with a coat of its own
 * (engine/coats.ts), as what is far off is, or `fine`, as what is right before the eye is (polish.ts);
 * the sun's map, the world from above; the ground, painted or `bare`, behind all else in the picture;
 * and what one sees through, over it: glass, and the water on the ground. */
export const PASS = {
  picture: 1,
  sun: 2,
  above: 4,
  all: 7,
  back: 8,
  glass: 16,
  bare: 32,
  coat: 64,
  water: 256,
  far: 512,
  fine: 2048,
} as const;

/** A mesh that lies ready on the graphics chip. */
export interface Handle {
  readonly page: Page;
  readonly first: number;
  readonly count: number;
  /** Where the rectangles of each of its sides begin. */
  readonly sides: Sides;
  /** Where its faces lie, and how many. */
  readonly base: number;
  readonly faces: number;
  /** Its middle and how far it reaches from there, in its own blocks: to leave out what is not seen. */
  readonly middle: Vec3;
  readonly reach: number;
  /** Which pictures of a frame it is in: `PASS`, added up. */
  readonly passes: number;
  /** Which are drawn first: those that share a page together. */
  readonly order: number;
  /** What of it one sees through: it goes wherever the rest goes. */
  readonly glass: Handle | null;
  /** What it is a picture of, for whoever makes a finer one of that; nothing if there is never any. */
  readonly of: string;
  /** The first of the places it is drawn at in each batch that is being put together, or -1. */
  readonly heads: Int32Array;
  /** How near to the eye the nearest of those is, and the furthest, and which passes any is seen in. */
  near: number;
  most: number;
  seen: number;
}

/** Another picture of something, that light bends over (engine/polish.ts). */
export interface Finer {
  readonly h: Handle;
  /** What makes its blocks small enough, if they are smaller than its own. */
  readonly small: Mat4 | null;
}

/** How many batches (engine/batch.ts) may be put together at a time. */
export const BATCHES = 2;

/** All that is drawn is drawn in runs of so many rectangles at the most, each out of one thing. A chip
 * goes through the corners of all of a run whether it is as long as that or not: with longer ones it
 * does more of them for nothing, with shorter ones there are more runs. */
export const RUN = 32;

export const ROW = 2048;
/** Rows of a page's two tables. It is the faces that fill it: a square of ground is one rectangle and
 * four thousand of them. Each page more is one call more in every pass, and more yet of what is only far
 * off (engine/sites.ts): so all of an arena's finds room on one, though there are four faces to a block. */
export const PAGE = { quads: 64, faces: 512, far: 1536 } as const;

/** So many pages are there from the start: a whole round takes four or five of them, and one in thirty
 * came to a seventh. */
const WHOLE = 7;

export class Store {
  readonly pages: Page[] = [];
  /** The corners of a run of rectangles, two triangles each: which of them it is the shaders look up. */
  readonly corners: WebGLVertexArrayObject;

  /** One more than the last unit there is. */
  private readonly units: number;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    /** The first unit nobody else has. A page has two of its own for as long as there are any: then none of its
     * textures has to be bound again in each pass, and all a program has to be told is which page it is. */
    private readonly free = Infinity,
  ) {
    this.units = Number(gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS));
    const two = [0, 1, 2, 0, 2, 3];
    const l = Uint16Array.from({ length: RUN * 6 }, (_, i) => ((i / 6) | 0) * 4 + two[i % 6]!);
    this.corners = gl.createVertexArray();
    corners(gl, this.corners);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, l, gl.STATIC_DRAW);
  }

  /** Put a mesh on the graphics chip. Its list of rectangles is made to fit, so it goes there once. */
  upload(mesh: Mesh, passes: number, of = '', far = passes === PASS.far): Handle {
    const { quadCount: count, faceCount: faces, quads, faces: list } = far ? printed(mesh) : mesh;
    const by = far ? LINE : 1;
    const much = Math.ceil(faces / by) || 1;
    let page: Page | null = null;
    let first = 0;
    let base = 0;
    for (const p of this.pages) {
      if (p.far !== far) continue;
      first = p.quads.take(count || 1);
      if (first < 0) continue;
      base = p.faces.take(much);
      if (base >= 0) {
        page = p;
        break;
      }
      p.quads.give(first, count || 1);
    }
    if (!page) {
      page = this.page(count, faces, far);
      first = page.quads.take(count || 1);
      base = page.faces.take(much);
    }
    base *= by;
    const sides = sidesOf(quads);
    if (count) {
      for (let i = 2; i < count * 4; i += 4) quads[i] = quads[i]! + base;
      const { RGBA, RGBA_INTEGER } = this.gl;
      this.write(page.quadAt, page.quadTex, first, quads, RGBA_INTEGER);
      this.write(page.faceAt, page.faceTex, base, list, far ? RGBA : RGBA_INTEGER);
      // taken back at once, for who hands the same mesh over again
      for (let i = 2; i < count * 4; i += 4) quads[i] = quads[i]! - base;
    }
    const [x, y, z] = mesh.size;
    return {
      page,
      first,
      count,
      sides,
      base,
      faces,
      middle: [x / 2, y / 2, z / 2],
      reach: Math.hypot(x, y, z) / 2,
      passes:
        (passes & PASS.picture ? passes | PASS.coat | PASS.far : passes) | (of ? PASS.fine : 0),
      order: page.id,
      glass: mesh.glass
        ? this.upload(mesh.glass, passes & PASS.back ? PASS.water : PASS.glass)
        : null,
      of,
      heads: new Int32Array(BATCHES).fill(-1),
      near: -Infinity,
      most: Infinity,
      seen: 0,
    };
  }

  /** Forget a mesh: its place goes to the next one. Nothing may draw it after this. */
  release(h: Handle): void {
    const by = h.page.far ? LINE : 1;
    h.page.quads.give(h.first, h.count || 1);
    h.page.faces.give(h.base / by, Math.ceil(h.faces / by) || 1);
    if (h.glass) this.release(h.glass);
  }

  /** How many rectangles there is room for, and how many of those places are taken. */
  get held(): { room: number; taken: number } {
    let room = 0;
    let left = 0;
    for (const { quads } of this.pages) {
      room += quads.size;
      left += quads.left;
    }
    return { room, taken: room - left };
  }

  /** Have room in time for a whole arena with all of its ground, what is broken in a round and the
   * holes: a picture that has to make a page first comes late. */
  readies(): void {
    while (this.pages.length < WHOLE) this.page(0, 0);
  }

  /** Another page, with room for a mesh that is bigger than most if there is one. */
  private page(count: number, faces: number, far = false): Page {
    const { gl } = this;
    const quadRows = Math.max(PAGE.quads, Math.ceil(count / ROW));
    const faceRows = Math.max(far ? PAGE.far : PAGE.faces, Math.ceil(faces / ROW));
    // (the program that draws them knows how high it is)
    if (far && faceRows > PAGE.far) throw new Error(`${faces} faces are too many for one page`);
    const quadTex = texture(gl, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, ROW, quadRows);
    const faceTex = texture(gl, far ? gl.LINEAR : gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, far ? gl.RGBA8 : gl.RGBA8UI, ROW, faceRows);
    const id = this.pages.length;
    const at = this.free + id * 2;
    // those that come later share the first two
    const [quadAt, faceAt] = at + 1 < this.units ? [at, at + 1] : [0, 1];
    const p = {
      ...{ id, quadTex, faceTex, quadAt, faceAt },
      quads: new Room(quadRows * ROW),
      faces: new Room((faceRows * ROW) / (far ? LINE : 1)),
      far,
    };
    this.pages.push(p);
    return p;
  }

  /** Write entries into a table from the `at`th on, over as many rows as they take. */
  private write(
    unit: number,
    tex: WebGLTexture,
    at: number,
    data: Uint32Array | Uint8Array,
    format: number,
  ): void {
    const { gl } = this;
    const type = data instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE;
    bind(gl, unit, tex);
    let from = 0;
    const n = data.length / 4;
    while (from < n) {
      const x = (at + from) % ROW;
      const y = Math.floor((at + from) / ROW);
      const whole = x === 0 ? Math.floor((n - from) / ROW) : 0;
      const w = whole ? ROW : Math.min(ROW - x, n - from);
      const h = whole || 1;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, format, type, data, from * 4);
      from += w * h;
    }
  }
}
