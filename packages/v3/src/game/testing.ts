import { Cheers } from '../engine/cheers';
import { Lamps } from '../engine/lamps';
import { Marks } from '../engine/marks';
import type { Area, Camera, Handle, Renderer } from '../engine/renderer';
import type { Mesh } from '../engine/mesher';
import type { List } from '../engine/swarm';
import { Trodden } from '../engine/trodden';
import { work, type Done, type Job } from '../work/jobs';
import { Pool } from '../work/pool';
import { Layout } from '../world/layout';
import { Scene } from '../world/scene';
import type { ArenaName, WorldName } from '../world/worlds';
import { DT, Game, type Party } from './game';
import type { Make } from './garage';
import type { Mission } from './mission';
import type { Planet } from './planet';
import { idle, type Controls, type Vehicle } from './vehicle';

const nothing = (): void => undefined;

/** A renderer that draws nothing but keeps count, so that the game can run without a picture. */
export class Blank {
  /** Meshes handed over and not taken back. */
  held = 0;
  drawn = 0;
  private readonly list = { add: (): number => this.drawn++, put: (): number => this.drawn++ };
  readonly cubes = { ...this.list, takes: ({ n }: List): number => (this.drawn += n) };
  readonly puffs = this.list;
  readonly halos = this.list;
  readonly flights = { of: null };
  readonly marks = new Marks();
  readonly hole = { x: 0, y: 0, z: 0, r: 0 };
  readonly domes = { add: nothing };
  readonly bend = nothing;
  readonly mirrors = nothing;
  readonly mirror = { there: true, clear: nothing };
  readonly cheers = new Cheers();
  readonly screens = new Lamps();
  readonly from = [0, 0, 0];
  readonly sites = { of: () => null };
  readonly blades = {
    trodden: new Trodden(),
    blown: new Float32Array(16),
    far: new Float32Array(4),
    blows: 0,
    covers: nothing,
  };
  readonly pools = { shade: nothing, light: nothing, wave: nothing };
  readonly kept = {
    spoil: nothing,
    came: nothing,
    coats: { drop: nothing },
    slope: [0.4, 0.4],
    falls: (area: Area): Area => area,
  };
  readonly plain = {
    ...{
      lay: nothing,
      anew: nothing,
      put: nothing,
      refine: nothing,
      shade: nothing,
      darkens: nothing,
      burn: nothing,
      mend: nothing,
    },
  };

  upload(mesh: Mesh): Handle {
    this.held++;
    const [x, y, z] = mesh.size;
    const middle = [x / 2, y / 2, z / 2];
    return { middle, reach: Math.hypot(x, y, z) / 2, passes: 7 } as unknown as Handle;
  }

  release(): void {
    this.held--;
  }

  draw(): void {
    this.drawn++;
  }

  put(): void {
    this.drawn++;
  }

  stand(): void {
    this.drawn++;
  }

  far(): void {
    this.drawn++;
  }

  knows(): boolean {
    return true;
  }

  sure(): boolean {
    return true;
  }

  about(): boolean {
    return true;
  }

  size(): number {
    return 1;
  }

  place(): void {
    // it has no light
  }

  hour(): void {
    // nor a sky
  }

  beyond(): void {
    // nor anything far off
  }

  rises(): void {
    // so there is nothing to come up either
  }

  flash(): void {
    // nor does anything get white
  }

  before(): boolean {
    return false;
  }

  sees(): boolean {
    return true;
  }

  across(_y: number, _room: number, out: Float64Array): void {
    out[0] = -Infinity;
    out[1] = Infinity;
  }

  close(): boolean {
    return true;
  }

  among(_: Float64Array, n: number, _room: number, out: Int32Array): number {
    for (let i = 0; i < n; i++) out[i] = i;
    return n;
  }

  prepare(): void {
    // it keeps nothing
  }

  ground(): void {
    this.drawn++;
  }

  shows({ at }: Camera): Area {
    return { x0: at[0] - 380, x1: at[0] + 380, y0: at[1] - 210, y1: at[1] + 260 };
  }

  frame(): void {
    this.drawn = 0;
  }
}

/** Builds everything on the spot, but nothing that is only there to be looked at from afar: that
 * takes long, and there is no picture. */
class Near extends Pool {
  override do<J extends Job>(job: J, then: (done: Done[J['kind']]) => void): void {
    if (job.kind !== 'plain' && job.kind !== 'beyond') super.do(job, then);
  }
}

/** A game with no picture, everything that is built built on the spot unless there are builders. */
export function blankGame(
  make: Make = 'bruiser',
  others?: readonly Make[],
  world: WorldName = 'forest',
  pool: Pool = new Near(),
): { game: Game; r: Blank } {
  const r = new Blank();
  const to = r as unknown as Renderer;
  return { game: new Game(to, pool, make, others, new Scene(to, pool, new Layout(world))), r };
}

/** A builder that takes its time, as one on a phone with too much to do: of all that it was given
 * it does one thing each time it is told to work. */
export class Slow {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  private readonly jobs: { id: number; job: Job }[] = [];

  postMessage(m: { id: number; job: Job }, transfer: ArrayBuffer[] = []): void {
    this.jobs.push(structuredClone(m, { transfer }));
  }

  works(): void {
    const next = this.jobs.shift();
    if (!next) return;
    this.onmessage?.({ data: { id: next.id, done: structuredClone(work(next.job)) } });
  }
}

// ---- several who drive

/** The one of a party that has this number in it, whoever drives it now. */
export const member = (game: Game, k: number): Vehicle =>
  game.vehicles[game.race.entries.length - game.crew + k]!;

/** What a thumb might do for one of a party: along the road in a lane of its own, all the buttons
 * now and then. */
export function thumb(game: Game, k: number, step: number): Controls {
  const v = member(game, k);
  const to = game.world.course.stand(v.spot.s + 80 + v.ahead * 0.4, (k - 1) * 30);
  const n = step + k * 77;
  return {
    ...idle(),
    want: Math.atan2(to.y - v.y, to.x - v.x),
    gas: 1,
    fire: n % 240 < 150,
    big: n % 400 < 10,
    mine: n % 900 === 5,
    boost: n % 500 < 100,
    brake: n % 700 < 60,
  };
}

/** The driver down on the road in the middle of the straight, the lights just green; others stand
 * where they are put. */
export function onTheRoad(make?: Make, others: readonly Make[] = []): { game: Game; r: Blank } {
  const made = blankGame(make, others);
  const { game } = made;
  game.begin(9);
  game.race.clock = -0.001;
  Object.assign(game.me, { y: 0, z: 0 });
  // nobody drives them
  Object.assign(game, { drivers: [] });
  return made;
}

/** So many seconds of the race on, however slowly they go by just then: with these hands, else in
 * the lap. */
export function run(game: Game, seconds: number, hands: Partial<Controls> = {}): void {
  for (const till = game.time + seconds - 1e-6; game.time < till;)
    game.step({ ...idle(), ...hands });
}

// ---- on a mission

/** Whoever is on the driver's side, and not the driver. */
export const mates = (game: Game): Vehicle[] =>
  game.vehicles.filter((v) => !v.cat && v !== game.me);

/** The first there is of a kind. */
export const called = (game: Game, name: string): Vehicle =>
  game.vehicles.find((v) => v.name === name)!;

/** The driver stands so far along the road, the others behind, and nobody is safe any more. */
export function stand(game: Game, s: number, d = 0): void {
  for (const [i, v] of [game.me, ...mates(game)].entries()) {
    const p = game.world.course.stand(s - i * 70, d);
    const z = game.world.height(p.x, p.y);
    Object.assign(v, { x: p.x, y: p.y, z, a: p.a, vx: 0, vy: 0, safe: 0 });
    Object.assign(game.entry(v), { s: s - i * 70, run: s });
  }
}

/** Every cat at its post again and the dogs off. */
export function setOut(game: Game, s?: number): Mission {
  game.lineUp('bruiser');
  game.begin(1);
  game.race.clock = 0.5;
  if (s !== undefined) stand(game, s);
  run(game, 0.3);
  return game.mission!;
}

/** Whatever is to go for what is asked now is gone, by the driver's own hand. */
export function does(game: Game, tag: string): void {
  for (const t of [...game.mission!.targets(tag)]) {
    const s = game.world.marked.find((o) => o.x === t.x && o.y === t.y && o.tag === tag);
    if (s) game.ruins.batter(s, 1e6, game.me);
    else game.wreck(t as unknown as Vehicle, game.me);
  }
}

/** All that is asked for before that is done, and it is asked for now. */
export function onward(game: Game, tag: string): void {
  const m = game.mission!;
  for (let i = 0; i < 60 && m.task?.tag !== tag; i++) {
    if (m.task) does(game, m.task.tag);
    Object.assign(game.me, { strain: 0, safe: 1 });
    run(game, 0.5);
  }
}

// ---- in an arena

/** Somebody is kept where nobody goes, and has nothing to let go at anybody. */
export function aside(v: Vehicle, k: number, y = 2230): void {
  Object.assign(v, { x: -300 + k * 80, y, vx: 0, vy: 0, safe: 1, special: null });
}

/** One of those who are against whoever drives here, to try something on: not one that floats on air
 * and may have a bubble about it. */
export const foeOf = (game: Game): Vehicle =>
  game.vehicles.find((v) => game.foes(game.me, v) && v.name !== 'puffer')!;

/** An arena at the moment the lights go green, with nobody in it who does anything but the driver:
 * the others are far off where nobody goes. */
export function alone(make: Make = 'bruiser', world: ArenaName = 'arena'): Stage {
  const { game } = blankGame(make, undefined, world);
  return new Stage(game, make);
}

export class Stage {
  constructor(
    readonly game: Game,
    make: Make,
  ) {
    this.again(make);
  }

  /** From the beginning, in another vehicle. */
  again(make: Make): void {
    const { game } = this;
    game.lineUp(make);
    game.begin(1);
    while (!game.race.running) game.step(idle());
    // a test is about what it is about, not about who lets go a missile meanwhile, or shot off at the lights
    for (const v of game.vehicles) if (v !== game.me) Object.assign(v, { special: null, surge: 0 });
  }

  get me(): Vehicle {
    return this.game.me;
  }

  /** So many seconds of it, with these hands. The others are kept aside, all of them or all but one. */
  goes(
    seconds: number,
    hands: (v: Vehicle) => Partial<Controls>,
    others: boolean | Vehicle = true,
  ): void {
    const { game } = this;
    for (let i = 0; i < seconds * 120; i++) {
      if (others)
        for (const [k, v] of game.vehicles.entries()) {
          if (v === game.me || v === others) continue;
          aside(v, k);
          // nor has any of them a trick to let go from there
          game.bout?.tricks.gives(v, 0);
        }
      game.step({ ...idle(), ...hands(game.me) });
      game.news.length = game.noises.length = 0;
    }
  }

  put(v: Vehicle, x: number, y: number, a: number, speed = 0): void {
    const go = { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vz: 0 };
    Object.assign(v, { x, y, a, spin: 0, ahead: speed, safe: 0, ...go });
  }

  /** So many are on a vehicle. */
  loads(v: Vehicle, n: number): void {
    for (let i = 0; i < n; i++) v.load!.takes(v, 3, i & 255, v.x, v.y, v.z + 20);
  }

  /** Of its side it is the one who is free to go for something great: it has nothing on it, and the
   * others that nobody drives have too much. */
  frees(v: Vehicle): void {
    for (const o of this.game.vehicles) {
      if (o.driven || o.team !== v.team) continue;
      while (o.load!.n) o.load!.loses(o.load!.n - 1);
      if (o !== v) this.loads(o, 220);
    }
  }

  /** A side has brought home so many. */
  has(team: number, n: number): Planet {
    const planet = this.game.bout!.planets[team]!;
    planet.clear();
    for (let i = 0; i < n; i++) planet.takes(planet.x + 60, planet.y, 40, 3, i & 255);
    return planet;
  }
}

// ---- the same on every phone

/** Who of them drives what, `mine` being the one here. */
export const party = (crew: readonly Make[], mine = 0, seed = 4711): Party => ({
  crew,
  mine,
  seed,
  rivals: 1,
});

/** So many seconds of a party on the way, `each` being told of every step; what it all comes to,
 * looked at every so often. */
function plays(game: Game, seconds: number, each?: (step: number) => void): number[] {
  const out: number[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    game.step(Array.from({ length: game.crew }, (_, k) => thumb(game, k, i)));
    each?.(i);
    game.news.length = game.noises.length = 0;
    if (i % 60 === 59) out.push(game.print);
  }
  return out;
}

/** The same party on phones that have little in common, `sets` being done to it as it sets out: what
 * it comes to on each of them, looked at every so often. */
export function phones(
  world: WorldName,
  crew: readonly Make[],
  seconds: number,
  sets: (game: Game) => void = () => undefined,
): number[][] {
  // the first draws nothing, and has just been opened
  const first = blankGame('wasp', undefined, world).game;
  const off = (game: Game, mine: number): void => {
    game.lineUp(party(crew, mine));
    game.begin(1);
    sets(game);
    // the lights are the same for all of them, too
    game.race.clock = -0.5;
  };
  off(first, 0);
  const one = plays(first, seconds);

  // the second is held upright, draws every other step, and somebody has been driving on it before
  const second = blankGame('mule', undefined, world).game;
  second.rivals = 1.2;
  second.begin(3);
  second.race.clock = 0;
  for (let i = 0; i < 5 / DT; i++) second.step(thumb(second, 0, i));
  second.lineUp('tank');
  run(second, 1);
  off(second, 1);
  const two = plays(second, seconds, (i) => {
    if (i % 2) second.draw(second.camera(0.5, 1.3));
  });

  // the third has builders that are never done in time, and nothing at all in its picture
  const builders = [new Slow(), new Slow()];
  const pool = new Pool(builders as unknown as Worker[]);
  const { game: third, r } = blankGame('skitter', undefined, world, pool);
  r.shows = (): Area => ({ x0: 1e6, y0: 1e6, x1: 1e6 + 1, y1: 1e6 + 1 });
  off(third, 2);
  const three = plays(third, seconds, (i) => {
    if (i % 5 === 0) third.draw(third.camera(2.2));
    if (i % 7 === 0) builders[i % 2]!.works();
  });
  return [one, two, three];
}
