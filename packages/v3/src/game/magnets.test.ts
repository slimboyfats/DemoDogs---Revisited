import { describe, expect, it } from 'vitest';
import { cut } from '../engine/breaking';
import type { Renderer } from '../engine/renderer';
import { DT, STEP, type Game } from './game';
import { MAKES, type Make } from './garage';
import { NOTHING } from './prizes';
import { Pool } from '../work/pool';
import { painted } from '../work/shelf';
import { blankGame, Slow, type Blank } from './testing';
import type { ArenaName } from '../world/worlds';
import { idle } from './vehicle';

/** An arena on a phone that has builders, or on one that has none. */
function opened(make: Make, world: ArenaName, many = true): { game: Game; r: Blank } {
  const { game, r } = blankGame(make, undefined, world);
  if (many) Object.defineProperty(game.pool, 'many', { get: () => true });
  game.lineUp(make);
  return { game, r };
}
const steps = (game: Game, seconds: number, each?: (t: number) => void): void => {
  for (let i = 1; i <= Math.round(seconds / STEP); i++) {
    game.step(idle());
    game.news.length = game.noises.length = 0;
    each?.(i * STEP);
  }
};
/** How long somebody is still in blocks, in seconds from now on. */
function whole(game: Game, who = game.vehicles, most = 4): number {
  let last = 0;
  steps(game, most, (t) => {
    if (who.some((v) => game.magnets.holds(v))) last = t;
  });
  return last;
}
/** The first and the second of the lights, and the last one, in seconds after a round is begun. */
const LIGHTS = [0.7, 1.39, 2.96];

describe('cutting a thing up', () => {
  it('loses no block of it, and every piece is about as big as was asked for', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    const { vol } = game.me.rig.part('body').model;
    const bits = cut(vol, 9);
    expect(bits.reduce((n, b) => n + b.count, 0)).toBe(vol.count());
    expect(bits.length).toBeGreaterThan(20);
    for (const { size, at } of bits) {
      expect(Math.max(...size)).toBeLessThan(14);
      expect(Math.min(...at)).toBeGreaterThanOrEqual(0);
    }
    // all of a small thing is one piece
    expect(cut(vol, Infinity)).toHaveLength(1);
  });
});

describe('a round begins with everybody in blocks', () => {
  it("one's own is whole while the second light is on, in every make, and all are before the last", () => {
    const { game } = opened('bruiser', 'arena');
    for (const make of MAKES) {
      game.lineUp(make);
      game.begin(1);
      expect(game.magnets.holds(game.me)).toBe(true);
      expect(whole(game, [game.me], 1.8)).toBeLessThan(LIGHTS[1]! + 0.3);
      expect(whole(game, game.vehicles, LIGHTS[2]! - 1.8)).toBeLessThan(0.9);
      expect(game.vehicles.some((v) => game.magnets.holds(v))).toBe(false);
    }
  });

  it('goes the same way on a phone that has none of it', () => {
    const [a, b] = [opened('tank', 'solo').game, opened('tank', 'solo', false).game];
    for (const game of [a, b]) game.begin(1);
    expect(a.magnets.holds(a.me)).toBe(true);
    expect(b.magnets.holds(b.me)).toBe(false);
    for (let k = 0; k < 8; k++) {
      steps(a, 1);
      steps(b, 1);
      expect(a.print).toBe(b.print);
    }
  });

  it('stands in its place all the while, with nothing on it that hangs in the air', () => {
    const { game } = opened('mech', 'moon');
    game.begin(1);
    const { me } = game;
    const at = [me.x, me.y];
    steps(game, 0.5, () => {
      expect(game.flickers(me)).toBe(true);
      expect([me.x, me.y]).toEqual(at);
      expect(me.flying).toBe(false);
    });
  });
});

describe('another vehicle is picked', () => {
  it('flies together in about a second, and nothing is left of the last one', () => {
    const { game, r } = opened('bruiser', 'arena');
    const { magnets } = game;
    steps(game, 1);
    game.draw(game.camera(2.2));
    const { drawn } = r;
    magnets.swaps(() => game.lineUp('wasp'));
    expect(game.me.name).toBe('wasp');
    expect(magnets.holds(game.me)).toBe(true);
    expect(whole(game, [game.me], 1.5)).toBeLessThan(1.1);
    expect(magnets['left']).toHaveLength(0);
    expect(magnets['makes']).toHaveLength(0);
    game.draw(game.camera(2.2));
    expect(r.drawn).toBeLessThanOrEqual(drawn + 12);
  });

  it('tapped through in a hurry, each of them is to be seen at once, and the last one is there', () => {
    const { game, r } = opened('bruiser', 'lake');
    const { magnets } = game;
    steps(game, 1.5);
    for (const make of ['wasp', 'tank', 'mule', 'mech'] as const) {
      magnets.swaps(() => game.lineUp(make));
      steps(game, 0.12);
      if (make === 'wasp') continue;
      const { drawn } = r;
      expect(magnets.draws(r as unknown as Renderer, game.me)).toBe(true);
      expect(r.drawn - drawn).toBeGreaterThan(magnets['makes'][0]!.all.length / 2);
    }
    expect(game.me.name).toBe('mech');
    expect(whole(game, [game.me], 1.5)).toBeLessThan(0.5);
  });

  it('those that sit out are ready to be picked too', () => {
    const { game } = opened('bruiser', 'arena');
    for (const make of MAKES) game.stocks.readies(make);
    const out = MAKES.filter((m) => game.vehicles.every((v) => v.name !== m));
    expect(out).toHaveLength(2);
    steps(game, 1.2);
    for (const make of out) {
      game.magnets.swaps(() => game.lineUp(make));
      expect(game.magnets['makes']).toHaveLength(1);
      steps(game, 1.2);
    }
  });

  it('keeps no more of them cut up than it needs, and gives back the rest', () => {
    const { game, r } = opened('bruiser', 'arena');
    const { cuts } = game.magnets as unknown as { cuts: Map<unknown, Map<unknown, unknown[]>> };
    const kept = (): unknown[] =>
      [...cuts.values()].flatMap((c) => [...c.values()].flat().map((o) => (o as { h: unknown }).h));
    const [seen, given] = [new Set(kept()), new Set<unknown>()];
    r.release = (h?: unknown): void => void given.add(h);
    // all of them again in a coat of paint, so that there are many
    for (const [k, make] of [...MAKES, ...MAKES.slice(0, 7)].entries()) {
      const paint = k < MAKES.length ? null : 'gold';
      if (paint) painted(make, paint);
      game.finery.mine = { ...NOTHING, paint };
      game.lineUp(make);
      expect(cuts.size).toBeLessThanOrEqual(14);
      for (const h of kept()) seen.add(h);
    }
    const now = new Set(kept());
    expect(seen.size).toBeGreaterThan(now.size);
    for (const h of seen) expect(given.has(h)).toBe(!now.has(h));
  });

  it('leaves the vehicles themselves whole, though a builder keeps what it is sent', () => {
    const slow = new Slow();
    const builders = new Pool([slow] as unknown as Worker[]);
    const { game } = blankGame('bruiser', undefined, 'arena', builders);
    const had = game.vehicles.map((v) => v.rig.parts.map((p) => p.model.vol.count()));
    game.lineUp('bruiser');
    for (let i = 0; i < 400; i++) slow.works();
    game.begin(1);
    expect(game.magnets.holds(game.me)).toBe(true);
    steps(game, 3);
    expect(game.vehicles.map((v) => v.rig.parts.map((p) => p.model.vol.count()))).toEqual(had);
    expect(Math.min(...had.flat())).toBeGreaterThan(0);
  });

  it('one that is not cut up yet is waited for, but not for long', () => {
    const slow = new Slow();
    const { game } = blankGame(
      'bruiser',
      undefined,
      'arena',
      new Pool([slow] as unknown as Worker[]),
    );
    const { magnets } = game;
    const picks = (make: Make): void => magnets.swaps(() => game.lineUp(make));
    steps(game, 1.2);
    picks('wasp');
    expect(magnets.holds(game.me)).toBe(true);
    steps(game, 0.5);
    expect(magnets.holds(game.me)).toBe(false);
    // nor is it at all by somebody in a hurry
    picks('tank');
    expect(magnets.holds(game.me)).toBe(false);
    steps(game, 1.2);
    picks('mule');
    for (let i = 0; i < 400 && !magnets['of'](game.me); i++) slow.works();
    steps(game, 0.1);
    expect(magnets['makes']).toHaveLength(1);
    expect(whole(game, [game.me], 1.5)).toBeLessThan(1.1);
  });
});

it('the lights are as far apart as is said here', () => {
  expect(LIGHTS[2]! / STEP).toBeCloseTo(3.4 / DT, -1);
});
