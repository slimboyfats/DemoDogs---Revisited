import { landOf, type Hills } from '../engine/afar';
import { settle, shatter, type Bit, type Broken, type Root } from '../engine/breaking';
import { chops, cleave, type Cleft, type Way } from '../engine/cleave';
import { meshVolume, type Mesh } from '../engine/mesher';
import { rowsOf, type Rows } from '../engine/plain';
import { distant, shaped, type Distant, type Shaped } from '../engine/shaped';
import { smoothed } from '../engine/smooth';
import { spent } from '../engine/spent';
import { Fine, finely, Volume } from '../engine/volume';
import { GARAGE, MAKES, type Kin, type Make } from '../game/garage';
import type { Paint } from '../game/prizes';
import { listsOf, seatsOf, type Seats } from '../game/seats';
import { picturesOf, type Vehicle } from '../models/kit';
import { clad } from '../models/liveries';
import { coated } from '../models/paints';
import { portrayed, type Sitter } from '../models/portraits';
import { LITTERS } from '../models/pups';
import { CROWDS } from '../models/stadium';
import { sizeOf, THINGS } from '../models/things';
import { buildSquare, type Dig, type Ground, type SquareMade } from '../world/ground';
import { kindOf } from '../world/kinds';
import { lotsOf } from '../world/lots';
import { sunsOf } from '../world/moods';
import type { Waters } from '../world/water';
import { worldOf, type WorldName } from '../world/worlds';

/**
 * The heavy work of the world, done away from the picture on the phone's other cores: sculpting
 * everything there is while the page loads, squares of ground, things that lost blocks, things
 * that go to pieces. Each job says all there is to know, so any builder can do it.
 */
export type Job =
  /** `afar`: with what it looks like from there. */
  | { kind: 'thing'; name: string; afar?: boolean }
  /** What a thing that lost blocks looks like from afar. */
  | { kind: 'distant'; cells: Uint8Array; size: Size; scale: number }
  /** The ground of a big world as it looks from afar, a stretch of its rows; `quick`: about; `rough`: so
   * that there is something to be seen. */
  | {
      kind: 'plain';
      world: WorldName;
      from: number;
      rows: number;
      quick: boolean;
      rough?: boolean;
    }
  /** The land that lies beyond it. */
  | { kind: 'beyond'; world: WorldName }
  | { kind: 'vehicle'; make: Kin }
  /** The same in a coat of paint one won. */
  | { kind: 'painted'; make: Make; paint: Paint }
  /** All the parts of that in blocks `n` times as small and with the light bent over them, or of one of the
   * THINGS (game/fines.ts). `name`: a make, `+` its coat of paint, `@` its side. In its own blocks (1) it is
   * driven, and what runs round is there as well. */
  | { kind: 'fine'; name: string; n: number }
  /** A small picture of something there is to win, so many points wide and high and with a line round
   * it. */
  | { kind: 'portrait'; who: Sitter; w: number; h: number; line: number }
  | { kind: 'square'; world: WorldName; a: number; b: number; digs: readonly Dig[] }
  /** Those of an arena that one sees first, the `n`th lot of them (world/lots.ts). */
  | { kind: 'lot'; world: WorldName; n: number }
  | {
      kind: 'settle';
      cells: Uint8Array;
      size: Size;
      root: Root;
      coarse: number;
      crumb: number;
      bears: number;
      propped: boolean;
      under: number;
    }
  | { kind: 'shatter'; cells: Uint8Array; size: Size; n: number; seed: number }
  /** What a thing looks like that somebody goes right through (game/splits.ts). */
  | { kind: 'cleave'; cells: Uint8Array; size: Size; way: Way; bears: number }
  /** What one goes to that is smashed (game/bursts.ts): about so many blocks. */
  | { kind: 'chop'; cells: Uint8Array; size: Size; n: number }
  /** Lay in what is needed for a world, the `n`th thing of that (stock.ts); only a builder has a
   * cellar. */
  | { kind: 'stock'; world: WorldName; n: number };

/** What of a job goes to a builder for good, instead of copied: whoever asks took its blocks down for
 * that alone. */
export const given = (job: Job): ArrayBuffer[] =>
  'cells' in job ? [job.cells.buffer as ArrayBuffer] : [];

export type Size = readonly [number, number, number];

export interface Done {
  thing: Shaped;
  distant: Distant;
  plain: Rows;
  beyond: Hills;
  vehicle: Assembled;
  painted: Assembled;
  /** One for each part, in the order it has them in (`picturesOf`); none for one that looks like one before
   * it. */
  fine: { readonly fine: readonly (Mesh | null)[] };
  portrait: { readonly dots: Uint8ClampedArray };
  square: SquareMade;
  lot: { readonly squares: readonly SquareMade[] };
  settle: Broken;
  shatter: { readonly bits: readonly Bit[] };
  cleave: { readonly cleft: Cleft | null };
  chop: { readonly bits: readonly Bit[] };
  /** Of how many, and whether it lies there now. */
  stock: { readonly many: number; readonly kept: boolean };
}

/** A vehicle with the pictures of all its parts, by their blocks: many a part is there twice. */
export interface Assembled {
  readonly vehicle: Vehicle;
  readonly shaped: ReadonlyMap<Volume, Shaped>;
  /** Where cubes sit on it, if it is one that carries any. */
  readonly seats?: Seats;
}

const volumeOf = (cells: Uint8Array, [x, y, z]: Size): Volume => new Volume(x, y, z, cells);

function assemble(vehicle: Vehicle): Assembled {
  const all = new Map<Volume, Shaped>();
  for (const p of vehicle.parts)
    for (const v of [p.vol, ...(p.frames ?? [])]) if (!all.has(v)) all.set(v, shaped(v));
  return { vehicle, shaped: all };
}

/** A vehicle as it is called there. */
function dressed(name: string): Vehicle {
  const [own, side] = name.split('@') as [string, string?];
  const [make, paint = null] = own.split('+') as [Make, Paint?];
  const bare = GARAGE[make].model();
  const all = paint ? coated(bare, make, paint) : bare;
  return side ? clad(all, make, paint, Number(side)) : all;
}

function fineOf(name: string, n: number): (Mesh | null)[] {
  const all = finely(n, () => {
    if (name in THINGS) return [THINGS[name]!()];
    if (name in LITTERS) return LITTERS[name]!();
    const made = dressed(name);
    return n > 1 ? made.parts.map((p) => p.vol) : picturesOf(made);
  });
  return all.map((v, i) => {
    if (all.indexOf(v) < i) return null;
    const own = v instanceof Fine ? v.opened() : v;
    const mesh = smoothed(own, meshVolume(own, { plain: true }));
    // (it is only there to be looked at: nobody asks for all these blocks again)
    if (own !== v) spent(own.cells);
    return mesh;
  });
}

/** What the ground of a world is made of, for the one last asked about. */
let ground: {
  world: WorldName;
  made: Ground;
  waters: Waters | null;
  /** Whether it is looked at from every side. */
  round: boolean;
} | null = null;

function squareOf(world: WorldName, a: number, b: number, digs: readonly Dig[]): SquareMade {
  if (ground?.world !== world) {
    const w = worldOf(world);
    ground = {
      world,
      made: w.ground(w.course()),
      waters: w.waters ?? null,
      round: w.arena !== undefined,
    };
  }
  return buildSquare(ground.made, a, b, digs, ground.waters, ground.round);
}

export function work<J extends Job>(job: J): Done[J['kind']] {
  const done = (): Done[Job['kind']] => {
    switch (job.kind) {
      case 'thing': {
        const { name, afar } = job;
        const crowd = afar ? CROWDS[name]?.() : null;
        return shaped(THINGS[name]!(), sizeOf(name), kindOf(name), afar, crowd);
      }
      case 'distant':
        return distant(volumeOf(job.cells, job.size), job.scale);
      case 'plain': {
        const { floor, arena } = worldOf(job.world);
        return rowsOf(floor!, arena!.whole, job.from, job.rows, job.quick, job.rough);
      }
      case 'beyond': {
        const { arena, day, hours } = worldOf(job.world);
        return landOf(arena!.beyond, hours ? sunsOf(hours) : [day.from]);
      }
      case 'vehicle': {
        const { model, spec } = GARAGE[job.make];
        const all = assemble(model());
        const carries = (MAKES as readonly Kin[]).includes(job.make);
        return carries ? { ...all, seats: seatsOf(all.vehicle, spec) } : all;
      }
      case 'painted':
        return assemble(coated(GARAGE[job.make].model(), job.make, job.paint));
      case 'fine':
        return { fine: fineOf(job.name, job.n) };
      case 'portrait':
        return { dots: portrayed(job.who, job.w, job.h, job.line) };
      case 'square':
        return squareOf(job.world, job.a, job.b, job.digs);
      case 'lot':
        return {
          squares: lotsOf(job.world)[job.n]!.map(([a, b]) => squareOf(job.world, a, b, [])),
        };
      case 'settle':
        return settle(
          volumeOf(job.cells, job.size),
          job.root,
          job.coarse,
          job.crumb,
          job.bears,
          job.propped,
          job.under,
        );
      case 'shatter':
        return { bits: shatter(volumeOf(job.cells, job.size), job.n, job.seed) };
      case 'cleave':
        return { cleft: cleave(volumeOf(job.cells, job.size), job.way, job.bears) };
      case 'chop':
        return { bits: chops(volumeOf(job.cells, job.size), job.n) };
      case 'stock':
        return { many: 0, kept: false };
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
  const far = (d: Distant): void => {
    for (const l of d.looks) mesh(l.mesh);
    give(d.casts.cells);
  };
  const shape = (s: Shaped): void => {
    give(s.vol.cells);
    mesh(s.mesh);
    mesh(s.rough);
    if (s.distant) far(s.distant);
    for (const c of s.crowd ?? []) mesh(c.mesh);
  };
  const square = ({ mesh: seen, heights, tops, soil }: SquareMade): void => {
    mesh(seen);
    give(heights, soil, ...(tops ? [tops] : []));
  };
  if ('kept' in done) return out;
  if ('vol' in done) shape(done);
  else if ('looks' in done) far(done);
  else if ('colours' in done) give(done.colours);
  else if ('fine' in done) done.fine.forEach(mesh);
  else if ('dots' in done) out.push(done.dots.buffer as ArrayBuffer);
  else if ('cake' in done) out.push(done.corners, done.order.buffer as ArrayBuffer);
  else if ('vehicle' in done) {
    done.shaped.forEach(shape);
    if (done.seats) for (const l of listsOf(done.seats)) out.push(l.buffer as ArrayBuffer);
  } else if ('soil' in done) square(done);
  else if ('squares' in done) done.squares.forEach(square);
  else if ('cleft' in done) {
    mesh(done.cleft?.stump);
    for (const half of done.cleft?.halves ?? []) {
      if (half) give(half.cells);
      mesh(half?.mesh);
    }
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
