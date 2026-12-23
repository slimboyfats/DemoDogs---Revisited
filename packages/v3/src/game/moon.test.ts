import { beforeEach, describe, expect, it, test } from 'vitest';
import { worldOf } from '../world/worlds';
import { DT, type Game } from './game';
import { LOT } from './scrap';
import { blankGame } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';

type Where = 'arena' | 'moon';
/** It takes a while to stand one up: each is there once. */
const games = new Map<Where, Game>();
function gameIn(world: Where): Game {
  const game = games.get(world) ?? blankGame('bruiser', undefined, world).game;
  games.set(world, game);
  return game;
}

/** A moon base (or a stadium) at the moment the lights go green. */
function round(world: Where = 'moon'): Game {
  const game = gameIn(world);
  game.lineUp('bruiser');
  game.begin(1);
  while (!game.race.running) game.step(idle());
  return game;
}

/** So many seconds of it with these hands, everybody else kept where nobody goes, but for some. */
function goes(
  game: Game,
  seconds: number,
  hands: (v: Vehicle) => Partial<Controls> = () => ({}),
  but: readonly Vehicle[] = [],
): void {
  for (let i = 0; i < seconds / DT; i++) {
    for (const [k, v] of game.vehicles.entries())
      if (v !== game.me && !but.includes(v))
        Object.assign(v, { x: -300 + k * 80, y: 2160, vx: 0, vy: 0, safe: 1 });
    game.step({ ...idle(), ...hands(game.me) });
    game.noises.length = 0;
  }
}

function put(game: Game, v: Vehicle, x: number, y: number, a: number, speed = 0): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const go = { vx: c * speed, vy: s * speed, vz: 0, ahead: speed, spin: 0, safe: 0 };
  Object.assign(v, { x, y, z: game.world.height(x, y), a, ...go });
}

/** How high one gets by a jump that is held, and how long that takes. */
function jumps(game: Game): { high: number; long: number } {
  goes(game, 1);
  put(game, game.me, -1100, 0, 0);
  let [high, long] = [0, 0];
  for (let i = 0; i < 9 / DT; i++) {
    goes(game, DT, () => ({ jump: i < 0.4 / DT }));
    if (game.me.up > 2) long += DT;
    high = Math.max(high, game.me.up);
  }
  return { high, long };
}

test('on the moon one jumps far higher, and is up there for far longer', () => {
  const [earth, moon] = [jumps(round('arena')), jumps(round())];
  expect(moon.high).toBeGreaterThan(earth.high * 2);
  expect(moon.long).toBeGreaterThan(earth.long * 2.5);
  // but not so long that there is nothing to do
  expect(moon.long).toBeLessThan(6);
});

describe('coming straight down', () => {
  let game: Game;
  let foe: Vehicle;
  let mate: Vehicle;
  beforeEach(() => {
    game = round();
    foe = game.vehicles.find((v) => game.foes(game.me, v))!;
    mate = game.vehicles.find((v) => v !== game.me && !game.foes(game.me, v))!;
    goes(game, 1);
  });

  /** Up over a place: who is aimed at from there. */
  const over = (but: readonly Vehicle[]): Vehicle | undefined => {
    const { me } = game;
    me.z += 110;
    me.vz = 0;
    goes(game, 0.1, undefined, but);
    return game.bout!.smash.below(me)?.who;
  };
  /** And down, by another tap. */
  const slams = (but: readonly Vehicle[]): void => goes(game, 1.2, () => ({ jump: true }), but);

  it('is aimed at whoever is about there, and blows them to bits', () => {
    const { me } = game;
    put(game, me, -900, 300, 0);
    put(game, foe, -860, 300, 0);
    expect(over([foe])).toBe(foe);
    const { n } = game.bout!.scrap;
    slams([foe]);
    expect(foe.alive).toBe(false);
    expect(me.alive).toBe(true);
    // what they were made of comes down again, for whoever is there first
    goes(game, 2.5, undefined, [foe]);
    expect(game.bout!.scrap.n + me.load!.n).toBeGreaterThan(n + 40);
  });

  it('does nothing to one of the same side', () => {
    const { me } = game;
    put(game, me, -900, 300, 0);
    put(game, mate, -890, 300, 0);
    expect(over([mate])).toBeUndefined();
    slams([mate]);
    expect(mate.alive).toBe(true);
  });

  it('is not there in the stadium', () => {
    const on = round('arena');
    on.me.z += 80;
    goes(on, 0.05);
    expect(on.me.up).toBeGreaterThan(40);
    expect(on.bout!.smash.below(on.me)).toBeNull();
  });
});

describe('the rocket', () => {
  let game: Game;
  beforeEach(() => {
    game = round();
    goes(game, 1);
  });
  const rocket = (): NonNullable<NonNullable<Game['bout']>['rocket']> => game.bout!.rocket!;
  /** How many cubes lie so near to a place, about. */
  const lie = (x: number, y: number, r: number): number => {
    const { scrap, arena } = game.bout!;
    let n = 0;
    for (const [i, k] of scrap.lots.entries()) {
      const u = arena.whole.x0 + ((i % scrap.lotsWide) + 0.5) * LOT;
      const v = arena.whole.y0 + (Math.floor(i / scrap.lotsWide) + 0.5) * LOT;
      if (Math.hypot(u - x, v - y) < r) n += k;
    }
    return n;
  };

  it('stands on the moon alone', () => {
    expect(rocket().ready).toBe(true);
    expect(round('arena').bout!.rocket).toBeNull();
  });

  it('bears with one who only leans on it', () => {
    put(game, game.me, -120, 0, 0, 40);
    goes(game, 1.4, () => ({ gas: 0.1 }));
    expect(rocket().ready).toBe(true);
  });

  it('goes the way it is pushed, comes down there cube after cube, and there is another', () => {
    // from the far side, towards home
    const way = Math.PI - 0.5;
    put(game, game.me, -Math.cos(way) * 150, -Math.sin(way) * 150, way, 420);
    goes(game, 0.5, () => ({ gas: 1 }));
    expect(rocket().does).toBe('burns');
    const { x, y } = rocket().rain!;
    expect(Math.atan2(y, x)).toBeCloseTo(way, 0);
    expect(Math.hypot(x, y)).toBeGreaterThan(600);
    const { homes } = game.bout!.arena;
    for (const h of homes) expect(Math.hypot(x - h.x, y - h.y)).toBeGreaterThan(h.r + 200);
    put(game, game.me, -200, -1900, 0);
    const was = lie(x, y, 700);
    goes(game, 14);
    expect(rocket().does).toBe('away');
    expect(lie(x, y, 700) - was).toBeGreaterThan(180);
    expect(lie(x, y, 330)).toBeGreaterThan(100);
    goes(game, 24);
    expect(rocket().ready).toBe(true);
  });
});

test.each(['arena', 'moon'] as const)(
  '%s: one picks in one place and sets out in another',
  (name) => {
    const game = gameIn(name);
    game.lineUp('wasp');
    const { x, y, a } = worldOf(name).arena!.poses;
    expect([game.me.x, game.me.y, game.me.a]).toEqual([x, y, a]);
    goes(game, 1);
    expect(Math.hypot(game.me.x - x, game.me.y - y)).toBeLessThan(4);
    game.begin(1);
    const own = game.bout!.starts(game.vehicles.indexOf(game.me));
    expect([game.me.x, game.me.y, game.me.a]).toEqual([own.x, own.y, own.a]);
  },
);

test('those who play together stand side by side while they pick', () => {
  const game = gameIn('moon');
  const crew = ['wasp', 'mule', 'tank', 'mech', 'skitter', 'streak', 'hauler', 'bigpaw'] as const;
  game.lineUp({ crew, mine: 2, seed: 1, rivals: 1 });
  const { poses } = worldOf('moon').arena!;
  expect([game.me.x, game.me.y]).toEqual([poses.x, poses.y]);
  const { people } = game;
  for (const [i, v] of people.entries()) {
    expect(Math.hypot(v.x - poses.x, v.y - poses.y)).toBeLessThan(260);
    for (const o of people.slice(i + 1))
      expect(Math.hypot(o.x - v.x, o.y - v.y)).toBeGreaterThan(40);
    game.world.near(v.x, v.y, 30, (s) => expect(s.model.name).toBe('nothing'));
  }
});
