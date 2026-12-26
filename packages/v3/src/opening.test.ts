import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Renderer } from './engine/renderer';
import { Fines } from './game/fines';
import { Game, type Party } from './game/game';
import { Stocks } from './game/stocks';
import { Blank, blankGame, run } from './game/testing';
import { dawns, Opening } from './opening';
import { gearIn } from './tricks/gear';
import { work, type Done, type Job } from './work/jobs';
import { Pool } from './work/pool';
import type * as Shelf from './work/shelf';
import { Layout } from './world/layout';
import { Scene } from './world/scene';
import type { Solid } from './world/solid';
import type { WorldName } from './world/worlds';
import type { Spot } from './world/yard';

/** What the builders have made so far, and who waits to hear of it. A thing is a small red block here. */
const shelf = vi.hoisted(() => ({
  made: new Set<string>(),
  hears: new Map<string, () => void>(),
}));
vi.mock('./work/shelf', async (real) => {
  const all = await real<typeof Shelf>();
  const { Volume } = await import('./engine/volume');
  const { shaped } = await import('./engine/shaped');
  const { M } = await import('./engine/materials');
  const block = shaped(new Volume(6, 6, 6).box(0, 0, 0, 6, 6, 6, M.red), 1, {}, true);
  return {
    ...all,
    thing: () => block,
    isMade: (name: string) => shelf.made.has(name),
    soon: (name: string) => new Promise<void>((there) => shelf.hears.set(name, there)),
  };
});

const nap = (): Promise<void> => new Promise((next) => setTimeout(next, 0));

/** The builders are done with these. */
async function makes(...names: string[]): Promise<void> {
  for (const name of names) {
    shelf.made.add(name);
    shelf.hears.get(name)?.();
  }
  await nap();
}

/** Some who build all they are told to at once, but for what lies far off: of that there is the first rough
 * look and no more. */
class Crew extends Pool {
  override get many(): boolean {
    return true;
  }

  override do<J extends Job>(job: J, then: (done: Done[J['kind']]) => void): void {
    if (job.kind === 'beyond' || (job.kind === 'plain' && !job.rough)) return;
    then(work(job));
  }
}

/** What a phone may take away from a page. */
interface Canvas {
  readonly gl: { isContextLost: () => boolean };
}

/** An arena one gets to while it is still being built. */
function grows(name: WorldName): { r: Blank & Canvas; world: Scene; layout: Layout } {
  const gl = { isContextLost: () => false };
  const r = Object.assign(new Blank(), { canvas: { width: 750, height: 290 }, built: true, gl });
  const layout = new Layout(name);
  const world = new Scene(r as unknown as Renderer, new Crew(), layout, true);
  return { r, world, layout };
}

/** So many seconds of the scene are drawn. */
function passes(world: Scene, from: number, seconds: number): number {
  let t = from;
  for (; t < from + seconds; t += 1 / 60) world.draw(t, world.whole!, 0);
  return t;
}

/** Those of a name that a rule comes upon, and those of them that throw a shadow and are in one's way to be
 * drawn as what stands is. */
function found(world: Scene, spot: Spot): { near: Solid[]; stand: number } {
  const near: Solid[] = [];
  world.near(spot.x, spot.y, 1, (s) => {
    if (s.x === spot.x && s.y === spot.y) near.push(s);
  });
  let stand = 0;
  const to = { draw: () => stand++ };
  const { x, y } = spot;
  world.stands({ x0: x - 1, y0: y - 1, x1: x + 1, y1: y + 1 }, to as never);
  return { near, stand };
}

beforeEach(() => {
  shelf.made.clear();
  shelf.hears.clear();
});
afterEach(() => vi.unstubAllGlobals());

test('what is made comes up, counts for the rules at once, and stands there once it is up', async () => {
  const { world, layout } = grows('arena');
  world.restore();
  const spot = layout.laid.spots.find((s) => s.name === 'house1')!;
  expect(found(world, spot)).toEqual({ near: [], stand: 0 });
  // it is made before one's own vehicle has come down: that comes first
  await makes('house1');
  let t = passes(world, 0, 0.3);
  expect(found(world, spot).near).toEqual([]);
  world.grow();
  t = passes(world, t, 0.1);
  expect(found(world, spot).near[0]?.rises).toBe(true);
  const under = found(world, spot).stand;
  passes(world, t, 2);
  expect(found(world, spot).near[0]?.rises).toBe(false);
  expect(found(world, spot).stand).toBeGreaterThan(under);
});

test('what is there already comes up as well, and all of it can be told to wait', async () => {
  const { world, layout } = grows('arena');
  await makes('house1', 'tree1');
  world.restore();
  const at = (name: string): Spot => layout.laid.spots.find((s) => s.name === name)!;
  expect(found(world, at('house1')).near).toEqual([]);
  world.grow();
  let t = passes(world, 0, 2);
  expect(found(world, at('house1')).near.length).toBe(1);
  expect(world.calm).toBe(true);
  // the next one waits while nothing is to move
  world.pauses();
  await makes('hall1');
  t = passes(world, t, 1);
  expect(found(world, at('hall1')).near).toEqual([]);
  expect(world.calm).toBe(true);
  world.pauses(false);
  passes(world, t, 0.1);
  expect(found(world, at('hall1')).near.map((o) => o.rises)).toEqual([true]);
  expect(world.calm).toBe(false);
  // something stands before it: whatever waits still, or is on its way, is there at once
  world.pauses();
  await makes('house2');
  world.settles();
  expect(world.calm).toBe(true);
  for (const name of ['hall1', 'house2'])
    expect(found(world, at(name)).near.map((o) => o.rises)).toEqual([false]);
});

test('what a round takes away nobody sees come, and the round finds it there', () => {
  const { world } = grows('lake');
  world.restore();
  const poles = { name: 'bait-poles', x: 0, y: 0, z: 0, a: 0 };
  const there = (): boolean => found(world, poles).near.some((s) => s.model.name === poles.name);
  void makes('bait-poles');
  world.grow();
  passes(world, 0, 1);
  expect(there()).toBe(false);
  world.restore();
  expect(there()).toBe(true);
});

test('a world one leaves gives all of it back, once', async () => {
  const { r, world, layout } = grows('moon');
  await makes(...layout.names);
  world.restore();
  world.grow();
  passes(world, 0, 0.4);
  expect(r.held).toBeGreaterThan(20);
  world.leave();
  const { held } = r;
  expect(held).toBe(0);
  world.leave();
  expect(r.held).toBe(0);
  // what comes in after that is for nobody
  await makes('rocket');
  expect(r.held).toBe(0);
});

test('a round after an opening is the one it would have been without it', async () => {
  const party: Party = { crew: ['bruiser', 'wasp'], mine: 0, seed: 20261226, rivals: 1 };
  const plain = blankGame('bruiser', undefined, 'arena').game;
  const { r, world, layout } = grows('arena');
  const pool = new Crew();
  // half of it is made as one gets there, and more of it while one looks
  const names = [...layout.names];
  await makes(...names.filter((_, i) => i % 2));
  world.restore();
  world.grow();
  passes(world, 0, 0.3);
  await makes(...names.filter((_, i) => i % 4 === 0));
  passes(world, 0.3, 0.1);
  const game = new Game(
    r as unknown as Renderer,
    pool,
    'bruiser',
    undefined,
    world,
    undefined,
    undefined,
    false,
  );
  expect(game.vehicles).toEqual([]);
  game.unfolds(0.4);
  for (const g of [plain, game]) {
    g.lineUp(party);
    g.begin(1);
  }
  world.settles();
  for (let i = 0; i < 6; i++) {
    for (const g of [plain, game]) run(g, 1, { gas: 1, boost: true });
    expect(game.print).toBe(plain.print);
  }
});

test('while the page waits for the builders it draws a first picture that nobody sees', () => {
  const { r, world } = grows('arena');
  const does: string[] = [];
  const to = Object.assign(r, {
    *readies() {
      for (let i = 0; i < 3; i++) yield void does.push('programs');
    },
    prepare: () => does.push('paints'),
    frame: () => does.push('draws'),
  });
  const first = dawns(to as unknown as Renderer, world, 'bruiser');
  // the world stands before anybody drives in, however soon that is
  first.next();
  expect(world.up).toBe(true);
  expect(does).toEqual([]);
  for (let n = 1; n <= 3; n++) {
    first.next();
    expect(does).toHaveLength(n);
  }
  while (!first.next().done);
  expect(does).toEqual(['programs', 'programs', 'programs', 'paints', 'draws']);
});

/** A page that draws a picture when it is told to. */
class Screen {
  private asks: ((t: number) => void)[] = [];
  now = 0;

  constructor() {
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => this.asks.push(f));
  }

  get idle(): boolean {
    return this.asks.length === 0;
  }

  shows(seconds: number, each = 1000 / 60): void {
    for (const till = this.now + seconds * 1000; this.now < till;) {
      this.now += each;
      for (const f of this.asks.splice(0)) f(this.now);
    }
  }
}

test('one stands on the bare lawn from the first picture, all comes up round it, and it rests when it is asked to', async () => {
  const screen = new Screen();
  const { r, world, layout } = grows('arena');
  const to = r as unknown as Renderer;
  const stocks = new Stocks(to);
  const { spots } = layout.laid;
  const some = spots.find((s) => s.name === 'house1')!;
  await makes('house1');
  const none = new Fines(new Pool());
  const opening = new Opening(to, world, (m) => stocks.of(m), null, 'bruiser', none);
  expect(opening.makes()).toBe(1);
  const each: number[] = [];
  opening.begins((dt) => each.push(dt));
  const stood = opening.me.z;
  expect(stood).toBeCloseTo(world.height(opening.me.x, opening.me.y), 6);
  screen.shows(0.1);
  expect(Math.abs(opening.me.z - stood)).toBeLessThan(2);
  expect(found(world, some).near.map((o) => o.rises)).toEqual([true]);
  screen.shows(0.9);
  expect(found(world, some).near.map((o) => o.rises)).toEqual([false]);
  expect(opening.time).toBeGreaterThan(0.8);
  expect(each.length).toBeGreaterThan(50);
  // one looks at another one
  opening.looks('wasp');
  expect(opening.me.name).toBe('wasp');
  // that one comes down, so that one sees it is another
  expect(opening.me.z).toBeGreaterThan(stood + 20);
  screen.shows(1);
  // whatever comes now waits for the game
  let rests = false;
  void opening.rests().then(() => (rests = true));
  await makes('hall1');
  screen.shows(0.1);
  await nap();
  expect(rests).toBe(true);
  expect(world.calm).toBe(true);
  opening.ends();
  screen.shows(0.1);
  expect(screen.idle).toBe(true);
});

test('what somebody new drives has nothing bolted on it yet', () => {
  for (const plain of [false, true]) {
    const screen = new Screen();
    const { r, world } = grows('arena');
    const to = r as unknown as Renderer;
    const stocks = new Stocks(to);
    const wears = vi.spyOn(gearIn(to), 'wears');
    const fresh = { lure: true, plain };
    const none = new Fines(new Pool());
    const opening = new Opening(to, world, (m) => stocks.of(m), null, 'bruiser', none, fresh);
    opening.begins(() => undefined);
    screen.shows(0.1);
    expect(wears.mock.calls.length > 0).toBe(!plain);
    opening.ends();
  }
});

test('it does not wait for long until nothing moves', async () => {
  const screen = new Screen();
  const { r, world } = grows('arena');
  const to = r as unknown as Renderer;
  const stocks = new Stocks(to);
  const none = new Fines(new Pool());
  const opening = new Opening(to, world, (m) => stocks.of(m), null, 'wasp', none);
  opening.begins(() => undefined);
  screen.shows(2);
  await makes('house1', 'hall1', 'tree1');
  screen.shows(0.05);
  expect(world.calm).toBe(false);
  let rests = 0;
  const { now } = screen;
  void opening.rests().then(() => (rests = screen.now));
  while (!rests && screen.now < now + 3000) {
    screen.shows(0.02);
    await nap();
  }
  expect(rests - now).toBeLessThan(450);
});

test('nothing is drawn any more once the phone has taken the picture away', () => {
  const screen = new Screen();
  const { r, world } = grows('arena');
  const to = r as unknown as Renderer;
  const stocks = new Stocks(to);
  const none = new Fines(new Pool());
  const opening = new Opening(to, world, (m) => stocks.of(m), null, 'bruiser', none);
  opening.begins(() => undefined);
  screen.shows(0.1);
  const { time } = opening;
  expect(time).toBeGreaterThan(0);
  r.gl.isContextLost = () => true;
  screen.shows(0.1);
  expect(opening.time).toBe(time);
  expect(screen.idle).toBe(true);
});
