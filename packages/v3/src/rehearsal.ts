import { muted } from './engine/mute';
import { Renderer } from './engine/renderer';
import { Game } from './game/game';
import { MAKES, type Make } from './game/garage';
import { liveries } from './game/sides';
import { Stocks } from './game/stocks';
import { idle, type Controls } from './game/vehicle';
import { ARENA_ARMS } from './models/pickups';
import type { Done, Job } from './work/jobs';
import { Pool } from './work/pool';
import type { Layout } from './world/layout';
import { Scene } from './world/scene';

/** For how many seconds they fight: before the first round of all; in an arena one comes to later,
 * where only what is its own is new; and how much of that is enough for a round to begin that somebody
 * is in a hurry for. */
export const FIGHTS = { first: 14, later: 7, enough: 8 } as const;
/** Everybody has another weapon every so many seconds, and whoever is driven jumps so often. */
const ARMS = 2.4;
const JUMPS = 1.7;
/** For how long somebody else drives that one, before there are hands on it. */
const ALONE = 4;
/** After how many steps there is a picture: fewer pictures than there will be, as most of what they
 * need is known from the first screen. */
const EACH = 6;
/** How long before the next picture is due it has to be done, and how much of the time it takes at
 * the most, in milliseconds. */
const LEAVES = 2.5;
const TAKES = 8;
/** How much the latest one counts for how long a step, or a picture, is likely to take. */
const LEARNS = 0.2;
/** What the builders do for it comes after all that somebody waits for. */
const RANK = 1e5;
/** What is only there to be looked at from afar. */
const SPARED: ReadonlySet<Job['kind']> = new Set<Job['kind']>(['plain', 'beyond']);

/** The builders, for a game nobody looks at. */
class Behind extends Pool {
  over = false;

  constructor(private readonly pool: Pool) {
    super();
  }

  override do<J extends Job>(job: J, then: (done: Done[J['kind']]) => void): void {
    if (SPARED.has(job.kind)) return;
    const wants = (done: Done[J['kind']]): void => {
      if (!this.over) then(done);
    };
    this.pool.do(job, wants, () => (this.over ? Infinity : RANK));
  }
}

/**
 * A fight that nobody sees or hears, while one picks a vehicle. What a browser has never run before it
 * reads first and then runs slowly, up to twenty times as slow as it could; only what has run often is
 * made fast. So the first fight of all was full of pictures that came late, and the second had next to
 * none. Now the first fight is this one: the same game and the same renderer, on a chip that does
 * nothing, in the time that is left between two pictures.
 */
export class Rehearsal {
  private readonly pool: Behind;
  private acts: Iterator<'step' | 'draw'> | null;
  /** What comes next, and how long each of them takes, in milliseconds. */
  private next: 'step' | 'draw' = 'step';
  private readonly each = { step: 4, draw: 6 };
  private game: Game | null = null;
  private r: Renderer | null = null;
  /** What went wrong, if anything did. Nobody hears of it: then there is no practice. */
  fault: unknown = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    pool: Pool,
    private readonly layout: Layout,
    private readonly make: Make,
    private readonly seconds: number,
  ) {
    this.pool = new Behind(pool);
    this.acts = this.plays();
  }

  /** Whether there is nothing left to do. */
  get done(): boolean {
    return this.acts === null;
  }

  /** For how many seconds they have been fighting. */
  get time(): number {
    return this.game?.time ?? 0;
  }

  /** Get on with it, as the next picture is due then by the page's clock: with as much as is likely to
   * be done before that. How long it took, in milliseconds. */
  goes(due: number): number {
    const from = performance.now();
    const till = Math.min(due - LEAVES, from + TAKES);
    let now = from;
    while (this.acts && now + this.each[this.next] < till) {
      const what = this.next;
      this.act(this.acts);
      const took = performance.now() - now;
      this.each[what] += (Math.min(took, TAKES / 2) - this.each[what]) * LEARNS;
      now += took;
    }
    return now - from;
  }

  private act(acts: Iterator<'step' | 'draw'>): void {
    try {
      const { done, value } = acts.next();
      if (done) this.stops();
      else this.next = value;
    } catch (e) {
      this.fault = e;
      this.stops();
    }
  }

  /** That is enough of it. */
  stops(): void {
    // (the biggest of all its lists: this is not to wait until the browser clears up)
    this.r?.plain.lay(null);
    this.acts = this.game = this.r = null;
    this.pool.over = true;
  }

  /** All of it, bit by bit: after each it says what comes next. */
  private *plays(): Generator<'step' | 'draw', void> {
    const { pool, layout, make, canvas } = this;
    const r = (this.r = new Renderer(muted(canvas)));
    yield 'step';
    const scene = new Scene(r, pool, layout);
    yield 'step';
    for (const name of layout.names) {
      scene.model(name);
      yield 'step';
    }
    const stocks = new Stocks(r);
    for (const side of liveries(layout.name))
      for (const m of MAKES) {
        stocks.readies(m, side);
        yield 'step';
      }
    const game = (this.game = new Game(r, pool, make, undefined, scene, stocks));
    yield 'step';
    game.begin(1);
    // nobody waits for the lights
    game.race.clock = -0.01;
    game.view.jump();
    game.autopilot = game.bout?.mind(game.vehicles.indexOf(game.me)) ?? null;
    const shape = canvas.width / canvas.height;
    let armed = 0;
    for (let i = 0; game.time < this.seconds; i++) {
      if (game.time >= armed * ARMS) this.arm(game, armed++);
      if (game.autopilot && game.time > ALONE) game.autopilot = null;
      game.step(game.autopilot ? idle() : hands(game));
      // nobody is told
      game.news.length = game.noises.length = 0;
      if (i % EACH === EACH - 1) {
        yield 'draw';
        game.between.shows(0.5, () => game.draw(game.view.camera(shape, 1)));
      }
      yield 'step';
    }
  }

  /** Everybody has something else to let go at the others now. */
  private arm(game: Game, k: number): void {
    const arms = [...new Set(ARENA_ARMS)];
    for (const [i, v] of game.vehicles.entries())
      if (v.alive) game.arms.give(v, arms[(k * game.vehicles.length + i) % arms.length]!);
  }
}

/** What a thumb would do that has nothing else in mind than to run into the one that is nearest. */
function hands({ me, vehicles, time }: Game): Controls {
  let to = me;
  let least = Infinity;
  for (const v of vehicles) {
    const far = Math.hypot(v.x - me.x, v.y - me.y);
    if (v !== me && v.alive && far < least) [to, least] = [v, far];
  }
  const jumps = time % JUMPS;
  return {
    ...idle(),
    want: Math.atan2(to.y - me.y, to.x - me.x),
    gas: 1,
    boost: time % 3 < 1.2,
    big: time % 1 < 0.1,
    // up, and over once more in the air
    jump: jumps < 0.1 || (jumps > 0.3 && jumps < 0.4),
  };
}
