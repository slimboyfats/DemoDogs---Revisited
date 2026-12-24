import { describe, expect, it, vi } from 'vitest';
import { CARPET, STEPS } from '../models/podium';
import { PLACES, type ArenaName } from '../world/worlds';
import { heatOf, type Cup } from './cup';
import { DT, type Game } from './game';
import { MAKES, type Make } from './garage';
import { blankGame } from './testing';
import { idle } from './vehicle';

const EIGHT = MAKES.slice(0, 8);
const [first, second, third, fourth, , , , last] = EIGHT as [
  ...[Make, Make, Make, Make, Make, Make, Make, Make],
];
/** One round in which they came in like that. */
const cup = (from: ArenaName): Cup => ({
  from,
  done: [
    {
      who: '01234567',
      had: [8, 7, 6, 5, 4, 3, 2, 1],
      ...(from.endsWith('solo') ? { on: '', sides: [] } : { on: '00001111', sides: [9, 1] }),
    },
  ],
});

/** It takes a while to stand one up: each is there once. */
const games = new Map<ArenaName, Game>();
function gameIn(world: ArenaName): Game {
  const game = games.get(world) ?? blankGame(first, undefined, world).game;
  games.set(world, game);
  return game;
}

/** All there is in the arena, each thing by where it stands. */
const things = (game: Game): string[] => {
  const all: string[] = [];
  game.world.near(0, 0, 1e5, (s) =>
    all.push(`${s.model.name} ${Math.round(s.x)} ${Math.round(s.y)}`),
  );
  return all.sort();
};

/** Those are the best, and the podium is there. */
function crowned(game: Game, own: Make, best: readonly Make[], side = -1): void {
  game.lineUp(own, heatOf(cup(game.world.name as ArenaName)));
  game.crowns(best, side);
}

/** So many seconds of it, and what there was to be heard. */
function goes(game: Game, seconds: number): Set<string> {
  const heard = new Set<string>();
  for (let i = 0; i < seconds / DT; i++) {
    game.step(idle());
    for (const n of game.noises) heard.add(n.what);
    game.noises.length = 0;
  }
  return heard;
}

describe('the podium', () => {
  it('has the best let down on it one after another, and then the cup', () => {
    const game = gameIn('arena');
    crowned(game, second, [first, second, third]);
    const podium = game.podium!;
    const names = podium.steps.map(({ v }) => v.name);
    expect(names).toEqual([first, second, third]);
    expect(podium.steps.every(({ v }) => v.away)).toBe(true);
    goes(game, podium.steps[2]!.at + 1);
    expect(podium.steps.map((s) => s.there)).toEqual([false, false, true]);
    const heard = goes(game, 6);
    for (const s of podium.steps) {
      expect(s.there).toBe(true);
      // some of them hop now and then
      expect(s.v.z).toBeGreaterThan(s.top - 3);
      expect(Math.hypot(s.v.x - s.x, s.v.y - s.y)).toBeLessThan(12);
    }
    expect(podium.won).toBeGreaterThan(0);
    expect([...heard]).toEqual(expect.arrayContaining(['suspense', 'triumph']));
    // whoever has won is the highest of them, in the middle of the picture
    const [a, b, c] = podium.steps.map((s) => s.top) as [number, number, number];
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(c);
  });

  it('has a carpet that leads up to whoever has won, and no grass grows through it', () => {
    const game = gameIn('arena');
    crowned(game, first, [first, second, third]);
    const podium = game.podium!;
    const covers = vi.spyOn(game.r.blades, 'covers');
    podium.draw(game.r);
    const [x, y, a, long, wide] = covers.mock.lastCall!;
    const { x: sx, y: sy } = podium.steps[0]!;
    const far = STEPS.long / 2 + long / 2;
    expect(x - sx).toBeCloseTo(Math.cos(a) * far, 0);
    expect(y - sy).toBeCloseTo(Math.sin(a) * far, 0);
    expect([long, wide]).toEqual([CARPET.long, CARPET.wide]);
    covers.mockRestore();
  });

  it('leaves the arena as it was once it is gone', () => {
    const game = gameIn('arena');
    game.lineUp(last);
    const before = things(game);
    crowned(game, last, [first, second, third]);
    expect(things(game)).not.toEqual(before);
    goes(game, 2);
    game.lineUp(last);
    expect(game.podium).toBeNull();
    expect(things(game)).toEqual(before);
    expect(game.vehicles.every((v) => !v.away)).toBe(true);
  });

  it.each(PLACES.map((p) => p.teams))(
    'is seen whole in the %s, and one who is not on it as well, wide and upright',
    (world) => {
      const game = gameIn(world);
      for (const shape of [750 / 290, 394 / 712]) {
        // the picture has its shape before there is anything in it
        game.view.camera(shape);
        crowned(game, last, [first, second, third, fourth], 0);
        const podium = game.podium!;
        goes(game, 8);
        game.view.camera(shape);
        const seen = (x: number, y: number, z: number): void => {
          const [u, t] = game.view.spot(x, y, z);
          expect(u).toBeGreaterThan(0.02);
          expect(u).toBeLessThan(0.98);
          expect(t).toBeGreaterThan(0.02);
          expect(t).toBeLessThan(0.98);
        };
        expect(podium.steps).toHaveLength(4);
        for (const s of podium.steps) {
          seen(...podium.foot(s));
          seen(s.v.x, s.v.y, s.v.z);
        }
        const { me } = game;
        seen(me.x, me.y, me.z);
        expect(me.name).toBe(last);
        expect(game.world.height(me.x, me.y)).toBeGreaterThan(-3);
      }
    },
  );
});
