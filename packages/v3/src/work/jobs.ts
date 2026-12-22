import { settle, shatter, type Bit, type Broken, type Root } from '../engine/breaking';
import type { Mesh } from '../engine/mesher';
import { Volume } from '../engine/volume';
import { buildSquare, type Dig, type SquareMesh } from '../world/ground';
import { forestCourse, forestGround } from '../world/track';

/**
 * The heavy work of the world, done away from the picture on the phone's other cores: squares of
 * ground, things that lost blocks, things that go to pieces. Each job says all there is to know,
 * so any builder can do it.
 */
export type Job =
  | { kind: 'square'; a: number; b: number; digs: readonly Dig[] }
  | { kind: 'settle'; cells: Uint8Array; size: Size; root: Root; coarse: number }
  | { kind: 'shatter'; cells: Uint8Array; size: Size; n: number; seed: number };

export type Size = readonly [number, number, number];

export interface Done {
  square: SquareMesh;
  settle: Broken & { readonly cells: Uint8Array };
  shatter: { readonly bits: readonly Bit[] };
}

export function volumeOf(cells: Uint8Array, [x, y, z]: Size): Volume {
  const v = new Volume(x, y, z);
  v.cells.set(cells);
  return v;
}

let ground: ReturnType<typeof forestGround> | null = null;

export function work<J extends Job>(job: J): Done[J['kind']] {
  const done = (): Done[Job['kind']] => {
    switch (job.kind) {
      case 'square':
        ground ??= forestGround(forestCourse());
        return buildSquare(ground, job.a, job.b, job.digs);
      case 'settle': {
        const v = volumeOf(job.cells, job.size);
        return { ...settle(v, job.root, job.coarse), cells: v.cells };
      }
      case 'shatter':
        return { bits: shatter(volumeOf(job.cells, job.size), job.n, job.seed) };
    }
  };
  return done() as Done[J['kind']];
}

/** What can be handed over for good, instead of copied, when the work is sent back. */
export function owned(done: Done[Job['kind']]): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  const mesh = (m: Mesh | null): void => {
    if (m) out.push(m.quads.buffer as ArrayBuffer, m.faces.buffer as ArrayBuffer);
  };
  const bits = (l: readonly Bit[]): void => {
    for (const b of l) {
      out.push(b.cells.buffer as ArrayBuffer);
      mesh(b.mesh);
    }
  };
  if ('fine' in done) {
    mesh(done.fine);
    mesh(done.rough);
  } else {
    bits(done.bits);
    if ('mesh' in done) {
      mesh(done.mesh);
      mesh(done.rough);
      out.push(done.cells.buffer as ArrayBuffer);
    }
  }
  return out;
}
