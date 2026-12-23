import { expect, test } from 'vitest';
import { M } from '../engine/materials';
import { LEAFY } from '../fx/effects';
import { ARMS } from '../models/pickups';
import type { Solid } from '../world/solid';
import { HOLDS } from './arms';
import { DT, type Game, type Noise } from './game';
import { blankGame, onTheRoad } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';

const run = (g: Game, seconds: number, c: Partial<Controls> = {}): void => {
  for (let i = 0; i < seconds / DT; i++) g.step({ ...idle(), ...c });
};
/** Another one parked so far ahead of the driver. */
const parked = (g: Game, ahead: number): Vehicle =>
  Object.assign(g.vehicles[0]!, { x: g.me.x + ahead, y: 0, vx: 0, vy: 0 });
/** The nearest thing of a kind to the middle of the straight, and the driver before it, facing it. */
function facing(game: Game, name: string, off: number): Solid {
  let near: Solid | null = null;
  let least = Infinity;
  const { world, me } = game;
  world.near(0, 0, 900, (s) => {
    const far = Math.hypot(s.x, s.y);
    if (s.model.name.startsWith(name) && far < least) [near, least] = [s, far];
  });
  const { x, y } = near!;
  world.near(x, y - off / 2, off, (s) => {
    if (s !== near) world.remove(s);
  });
  const at = { x, y: y - off, a: Math.PI / 2, vx: 0, vy: 0, spin: 0 };
  Object.assign(me, at, { z: world.height(at.x, at.y) });
  return near!;
}
const count = (s: Solid, is: (m: number) => boolean): number => s.vol.cells.filter(is).length;
/** Which noises were made, taken off the list. */
const heard = (game: Game): Noise['what'][] => game.noises.splice(0).map((n) => n.what);

test('in every row of crates one is a weapon, never in the same lane twice running', () => {
  const { all } = onTheRoad().game.crates;
  const lanes: number[] = [];
  for (let i = 0; i < all.length; i += 4) {
    const rare = all.slice(i, i + 4).filter((c) => (ARMS as readonly string[]).includes(c.what));
    expect(rare.length).toBe(1);
    lanes.push(rare[0]!.d);
  }
  lanes.slice(1).forEach((d, i) => expect(d).not.toBe(lanes[i]));
});

test('it takes the place of the rockets until it is spent and the button is let go', () => {
  const { game } = onTheRoad();
  const { me } = game;
  const { rockets } = me;
  game.give(me, 'saw');
  run(game, HOLDS.saw * 0.6, { big: true });
  expect(me.special).toBeNull();
  // the thumb is still on it
  run(game, 1, { big: true });
  expect(me.rockets).toBe(rockets);
  run(game, DT);
  run(game, 0.2, { big: true });
  expect(me.rockets).toBe(rockets - 1);
});

test('fire sets the one ahead alight, who burns on until a repair puts it out', () => {
  const { game } = onTheRoad('bruiser', ['mule']);
  const o = parked(game, 100);
  game.give(game.me, 'flame');
  run(game, 0.5, { big: true });
  const { strain } = o;
  expect(strain).toBeGreaterThan(0.1);
  expect(game.me.strain).toBe(0);
  run(game, 0.6);
  expect(o.strain).toBeGreaterThan(strain + 0.03);
  game.give(o, 'repair');
  run(game, 0.2);
  expect(o.ablaze).toBe(0);
  // it is a tank of so many seconds, and no more
  run(game, HOLDS.flame, { big: true });
  expect(game.me.special).toBeNull();
});

test('a tree in the fire loses its leaves and stands there black', () => {
  const { game } = onTheRoad();
  const tree = facing(game, 'tree', 95);
  const leaves = count(tree, (m) => LEAFY.has(m));
  game.give(game.me, 'flame');
  run(game, 1, { big: true, want: Math.PI / 2 });
  run(game, 4);
  expect(count(tree, (m) => LEAFY.has(m))).toBeLessThan(leaves * 0.6);
  expect(count(tree, (m) => m === M.char)).toBeGreaterThan(60);
});

test('what bursts goes up in the fire', () => {
  const { game } = onTheRoad();
  const barrel = facing(game, 'barrel-red', 90);
  game.give(game.me, 'flame');
  run(game, 1, { big: true, want: Math.PI / 2 });
  expect(barrel.gone).toBe(true);
  expect(heard(game)).toContain('blast');
});

test('a blade goes through a tree, which comes down', () => {
  const { game } = onTheRoad();
  const tree = facing(game, 'tree', 120);
  const { left } = tree;
  game.arms.give(game.me, 'saw');
  run(game, 0.3, { big: true, want: Math.PI / 2 });
  run(game, 1.5);
  // hardly more than the stump is left of it, and the rest lies there
  expect(tree.left).toBeLessThan(left * 0.4);
  expect(game.pieces.all.some((p) => p.model.vol !== tree.vol && p.left > left * 0.3)).toBe(true);
});

test('it takes something off a vehicle, glances off, and never hurts whoever threw it', () => {
  const { game } = onTheRoad('bruiser', ['wasp']);
  const o = parked(game, 160);
  game.give(game.me, 'saw');
  run(game, HOLDS.saw * 0.6, { big: true });
  run(game, 3);
  expect(o.strain).toBeGreaterThan(0.2);
  expect(o.rig.parts.some((p) => p.gone || p.left < p.model.count * 0.95)).toBe(true);
  expect(game.me.strain).toBe(0);
  for (const p of game.me.rig.parts) expect(p.left, p.part.name).toBe(p.model.count);
});

test('rock throws it back', () => {
  const { game } = blankGame('bruiser', [], 'canyon');
  game.begin(9);
  game.race.clock = -0.001;
  const mesa = facing(game, 'mesa', 230);
  const { left } = mesa;
  game.arms.give(game.me, 'saw');
  heard(game);
  run(game, 0.3, { big: true, want: Math.PI / 2 });
  run(game, 1.2);
  expect(heard(game)).toContain('clang');
  expect(mesa.left).toBeGreaterThan(left * 0.9);
});

test('the plane comes for those who are ahead, and says where its bombs will fall', () => {
  const { game } = onTheRoad('bruiser', ['mule', 'hauler']);
  const { me } = game;
  game.give(me, 'strike');
  me.vx = 250;
  const worst = [0, 0];
  for (let i = 0; i < 4 / DT; i++) {
    // both of them stay ahead, whatever comes down on them
    game.vehicles.slice(0, 2).forEach((v, n) => {
      if (v.alive) Object.assign(v, { x: me.x + 190 + n * 140, y: 0, vx: me.vx, vy: 0 });
      worst[n] = Math.max(worst[n]!, v.alive ? v.strain : 1);
    });
    run(game, DT, { big: i < 40, want: 0, gas: 1 });
  }
  expect(me.special).toBeNull();
  const all = heard(game);
  const order = (['flare', 'plane', 'whistle', 'blast'] as const).map((what) => all.indexOf(what));
  expect(order).not.toContain(-1);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  for (const w of worst) expect(w).toBeGreaterThan(0.1);
  expect(me.strain).toBe(0);
});
