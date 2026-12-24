import { beforeEach, describe, expect, test } from 'vitest';
import type { Mission } from './mission';
import { blankGame, called, onward, run, setOut, stand } from './testing';
import { idle, type Vehicle } from './vehicle';
import { Layout, untouched } from '../world/layout';

const { game } = blankGame('bruiser', undefined, 'catnap');
const { world } = game;

/** Nobody else is about. */
function alone(...left: readonly Vehicle[]): void {
  for (const v of game.vehicles)
    if (v !== game.me && !left.includes(v)) Object.assign(v, { dead: 0, away: true, safe: 99 });
}
const far = (v: Vehicle, x: number, y: number): number => Math.hypot(v.x - x, v.y - y);
const said = (): string[] => game.news.map((n) => n.text);

test('a cage that is open lets go of whoever is in it, and of nobody else', () => {
  const m = setOut(game);
  const [cage, other] = world.marked.filter((s) => s.tag === 'cage');
  game.news.length = 0;
  game.ruins.batter(cage!, 1e6, game.me);
  expect(cage!.gone).toBe(true);
  expect(m.done(m.task!)).toEqual([1, 4]);
  expect(said()).toContain('CAGE OPEN: 1 OF 4');
  // there is nobody left in it to be let out
  expect(world.free(cage!.x, cage!.y, cage!.reach)).toBe(0);
  expect(world.free(other!.x, other!.y, other!.reach)).toBe(10);
});

describe('a tank in a house', () => {
  const post = world.cats.find((c) => c.lurks)!;
  const door = world.course.near(post.x, post.y)!;
  let tank: Vehicle;
  let house: { gone: boolean; vol: object; model: { vol: object } };
  beforeEach(() => {
    setOut(game);
    tank = game.vehicles.find((v) => v.cat && far(v, post.x, post.y) < 1)!;
    alone(tank);
    let least = Infinity;
    world.near(post.x, post.y, 40, (s) => {
      const d = Math.hypot(s.x - post.x, s.y - post.y);
      if (/^house/.test(s.model.name) && d < least) [house, least] = [s, d];
    });
  });

  test('stays there until a dog is before the door, and comes out through it', () => {
    expect(house.vol === house.model.vol).toBe(true);
    stand(game, door.s - 480);
    game.me.safe = 9;
    run(game, 0.5);
    expect(tank.asleep).toBe(true);
    stand(game, door.s - 150);
    game.me.safe = 9;
    game.news.length = 0;
    run(game, 1.6);
    expect(tank.asleep).toBe(false);
    expect(house.gone || house.vol !== house.model.vol).toBe(true);
    expect(far(tank, post.x, post.y)).toBeGreaterThan(70);
    expect(Math.abs(tank.spot.d)).toBeLessThan(Math.abs(door.d) - 60);
    expect(said()).toContain('THEY HIDE IN THE HOUSES!');
  });

  test('comes sooner if it is shot at through the wall', () => {
    stand(game, door.s - 480);
    game.me.safe = 9;
    tank.strain = 0.1;
    run(game, 0.5);
    expect(tank.asleep).toBe(false);
  });
});

describe('General Boots', () => {
  let m: Mission;
  let he: Vehicle;
  beforeEach(() => {
    m = setOut(game, 500);
    he = called(game, 'cat-boots');
    onward(game, 'boots');
    alone(he);
    Object.assign(game.me, { safe: 0 });
  });
  /** On until something is so, the driver whole all the time; how many seconds that took. */
  function until(is: () => boolean, most = 20, each?: () => void): number {
    const since = game.time;
    while (game.time - since < most) {
      if (is()) return game.time - since;
      Object.assign(game.me, { strain: 0 });
      each?.();
      game.step(idle());
    }
    return Infinity;
  }
  /** The driver stays where they are. */
  const still = (): void => void Object.assign(game.me, { vx: 0, vy: 0 });

  /** He is on his way up: a step over the edge of a hole is no jump. */
  const jumping = (): boolean => he.vz > 200;

  test('falls out of the sky ahead of the driver, and leaves a hole where he lands', () => {
    // he is on his way already
    until(() => !he.flying);
    expect(he.away).toBe(false);
    expect(m.boss).toBeCloseTo(1, 1);
    const { s } = he.spot;
    expect(world.course.gap(500, s)).toBeGreaterThan(60);
    const was = untouched(new Layout('catnap').ground).height(he.x, he.y);
    expect(world.height(he.x, he.y)).toBeLessThan(was - 8);
    // his own weight does nothing to him
    expect(he.strain).toBe(0);
  });

  test('jumps on whoever it is, and sees stars after', () => {
    until(() => !he.flying);
    // the driver stands still, so that is where he comes down
    expect(until(jumping, 6, still)).toBeLessThan(6);
    const [x, y] = [game.me.x, game.me.y];
    until(() => !he.flying);
    expect(far(he, x, y)).toBeLessThan(60);
    // everybody about is thrown
    expect(game.me.strain > 0 || game.me.flying).toBe(true);
    expect(until(() => m.dazed)).toBeLessThan(0.5);
    expect(m.open(he, game.me)).toBeGreaterThan(1);
  });

  test('loses his cap when half of him is gone, and jumps three times then', () => {
    until(() => m.dazed);
    const cap = he.rig.part('cap');
    expect(cap.gone).toBe(false);
    he.strain = 0.55;
    until(() => cap.gone);
    expect(said()).toContain('NOW HE STAMPS HIS FEET!');
    let jumps = 0;
    let was = false;
    const counts = (): void => {
      still();
      // nobody is left to jump at if the first one flattens them
      game.me.safe = 0.5;
      if (jumping() && !was) jumps++;
      was = jumping();
    };
    until(() => m.dazed, 40, counts);
    expect(jumps).toBe(3);
  });

  test('kicks whoever stands before his boots', () => {
    until(() => m.dazed);
    until(() => !m.dazed);
    game.news.length = 0;
    // right there, again and again, until he does
    const before = (): void => {
      if (he.flying || he.lash) return;
      const [x, y] = [he.x + Math.cos(he.a) * 74, he.y + Math.sin(he.a) * 74];
      Object.assign(game.me, { x, y, z: world.height(x, y), vx: 0, vy: 0, safe: 0 });
    };
    expect(until(() => said().includes('KICKED!'), 20, before)).toBeLessThan(20);
    expect(Math.hypot(game.me.vx, game.me.vy)).toBeGreaterThan(120);
  });

  test('comes after whoever drives off', () => {
    until(() => m.dazed);
    until(() => !m.dazed);
    // a good way round the town, and nobody shoots at them there
    stand(game, 2400);
    expect(far(he, game.me.x, game.me.y)).toBeGreaterThan(1000);
    const near = (): boolean => far(he, game.me.x, game.me.y) < 260 && !he.flying;
    expect(until(near, 14)).toBeLessThan(14);
    expect(said()).toContain('HE COMES AFTER YOU!');
  });

  test('is in the picture together with the driver', () => {
    until(() => !he.flying);
    const middle = (): number => game.camera(2.2).at[0] - game.me.x;
    Object.assign(he, { x: game.me.x + 400, y: game.me.y });
    game.me.vx = 0;
    for (let i = 0; i < 90; i++) game.view.step(1 / 30);
    expect(middle()).toBeGreaterThan(60);
    he.x = game.me.x + 4000;
    for (let i = 0; i < 90; i++) game.view.step(1 / 30);
    expect(Math.abs(middle())).toBeLessThan(5);
  });
});
