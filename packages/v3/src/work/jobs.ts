import { settle, shatter, type Bit, type Broken, type Root } from '../engine/breaking';
import type { Mesh } from '../engine/mesher';
import { shaped, type Shaped } from '../engine/shaped';
import { Volume } from '../engine/volume';
import { GARAGE, type Kin } from '../game/garage';
import type { Vehicle } from '../models/kit';
import { sizeOf, THINGS } from '../models/things';
import { buildSquare, type Dig, type Ground, type SquareMade } from '../world/ground';
import { kindOf } from '../world/kinds';
import type { Waters } from '../world/water';
import { worldOf, type WorldName } from '../world/worlds';

/**
 * The heavy work of the world, done away from the picture on the phone's other cores: sculpting
 * everything there is while the page loads, squares of ground, things that lost blocks, things
 * that go to pieces. Each job says all there is to know, so any builder can do it.
 */
export type Job =
  | { kind: 'thing'; name: string }
  | { kind: 'vehicle'; make: Kin }
  | { kind: 'square'; world: WorldName; a: number; b: number; digs: readonly Dig[] }
  | {
      kind: 'settle';
      cells: Uint8Array;
      size: Size;
      root: Root;
      coarse: number;
      crumb: number;
      bears: number;
      propped: boolean;
    }
  | { kind: 'shatter'; cells: Uint8Array; size: Size; n: number; seed: number };

export type Size = readonly [number, number, number];

export interface Done {
  thing: Shaped;
  vehicle: Assembled;
  square: SquareMade;
  settle: Broken;
  shatter: { readonly bits: readonly Bit[] };
}

/** A vehicle with the pictures of all its parts, by their blocks: many a part is there twice. */
export interface Assembled {
  readonly vehicle: Vehicle;
  readonly shaped: ReadonlyMap<Volume, Shaped>;
}

const volumeOf = (cells: Uint8Array, [x, y, z]: Size): Volume => new Volume(x, y, z, cells);

function assemble(vehicle: Vehicle): Assembled {
  const all = new Map<Volume, Shaped>();
  for (const p of vehicle.parts)
    for (const v of [p.vol, ...(p.frames ?? [])]) if (!all.has(v)) all.set(v, shaped(v));
  return { vehicle, shaped: all };
}

/** What the ground of a world is made of, for the one last asked about. */
let ground: {
  world: WorldName;
  made: Ground;
  waters: Waters | null;
  /** Whether it is looked at from every side. */
  round: boolean;
} | null = null;

export function work<J extends Job>(job: J): Done[J['kind']] {
  const done = (): Done[Job['kind']] => {
    switch (job.kind) {
      case 'thing':
        return shaped(THINGS[job.name]!(), sizeOf(job.name), kindOf(job.name));
      case 'vehicle':
        return assemble(GARAGE[job.make].model());
      case 'square':
        if (ground?.world !== job.world) {
          const w = worldOf(job.world);
          ground = {
            world: job.world,
            made: w.ground(w.course()),
            waters: w.waters ?? null,
            round: w.arena !== undefined,
          };
        }
        return buildSquare(ground.made, job.a, job.b, job.digs, ground.waters, ground.round);
      case 'settle':
        return settle(
          volumeOf(job.cells, job.size),
          job.root,
          job.coarse,
          job.crumb,
          job.bears,
          job.propped,
        );
      case 'shatter':
        return { bits: shatter(volumeOf(job.cells, job.size), job.n, job.seed) };
    }
  };
  return done() as Done[J['kind']];
}

/** What can be handed over for good, instead of copied, when the work is sent back. */
export function owned(done: Done[Job['kind']]): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  const give = (...l: readonly Uint8Array[]): void => {
    for (const a of l) out.push(a.buffer as ArrayBuffer);
  };
  const mesh = (m?: Mesh | null): void => {
    if (!m) return;
    out.push(m.quads.buffer as ArrayBuffer);
    give(m.faces);
    mesh(m.glass);
  };
  const shape = (s: Shaped): void => {
    give(s.vol.cells);
    mesh(s.mesh);
    mesh(s.rough);
  };
  if ('vol' in done) shape(done);
  else if ('vehicle' in done) done.shaped.forEach(shape);
  else if ('soil' in done) {
    mesh(done.mesh);
    give(done.heights, done.tops, done.soil);
  } else {
    for (const b of done.bits) {
      give(b.cells);
      mesh(b.mesh);
    }
    if ('mesh' in done) {
      mesh(done.mesh);
      mesh(done.rough);
    }
  }
  return out;
}
