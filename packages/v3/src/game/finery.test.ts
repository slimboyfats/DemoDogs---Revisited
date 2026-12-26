import { beforeAll, describe, expect, it, vi } from 'vitest';
import { chain, translation, type Mat4 } from '../engine/math';
import type { Handle } from '../engine/renderer';
import { HEADS } from '../models/hats';
import { STEP } from './game';
import { MAKES, type Make } from './garage';
import { HATS, NOTHING, type Wear } from './prizes';
import { alone, member, type Blank, type Stage } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';

/** The two of them, and what they do: on and on round the middle. */
const CREW: readonly Make[] = ['bruiser', 'skitter'];
const hands = (n: number, k: number): Controls => ({
  ...idle(),
  want: Math.floor(n / 90) * (k ? 0.9 : -0.7),
  gas: 1,
  boost: n % 400 < 160,
  jump: n % 300 < 20,
});

describe('what everyone wears', () => {
  let stage: Stage;
  beforeAll(() => {
    stage = alone('bruiser', 'gulch');
  });

  /** A round of two who play together, so many seconds of it, in these things. */
  const round = (mine: Wear, theirs: Wear, seconds = 14): number => {
    const { game } = stage;
    game.finery.mine = mine;
    game.finery.said = new Map([['skitter', theirs]]);
    game.lineUp({ crew: CREW, mine: 0, seed: 11, rivals: 1 });
    game.begin(1);
    for (let i = 0; i < seconds / STEP; i++) {
      if (i === 700) game.wreck(member(game, 1), member(game, 0));
      game.step(CREW.map((_, k) => hands(i, k)));
      game.news.length = game.noises.length = 0;
    }
    return game.print;
  };

  it('makes no difference to how a round goes', () => {
    const plain = round(NOTHING, NOTHING);
    const dressed: Wear = { hat: 'crown', paint: 'gold', trail: 'rainbow', horn: 'fanfare' };
    const { finery } = stage.game;
    expect(round(dressed, { ...dressed, paint: 'flames' })).toBe(plain);
    expect([finery.coat('bruiser'), finery.coat('skitter')]).toEqual(['gold', 'flames']);
    expect(finery.of(member(stage.game, 0)).hat).toBe('crown');
    // off again, and all that was built for it is given back
    const { held } = stage.game.r as unknown as Blank;
    expect(round(NOTHING, NOTHING)).toBe(plain);
    expect(finery.coat('bruiser')).toBeNull();
    expect((stage.game.r as unknown as Blank).held).toBeLessThan(held);
  });

  it('has the same rivals in the same hats on every phone, and in no crown', () => {
    const { game } = stage;
    const seen = (seed: number): string[] => {
      game.lineUp({ crew: CREW, mine: 0, seed, rivals: 1 });
      return game.vehicles.slice(0, 6).map((v) => `${v.name} ${game.finery.of(v).hat}`);
    };
    const all = Array.from({ length: 12 }, (_, i) => seen(i + 1));
    expect(all).toEqual(all.map((_, i) => seen(i + 1)));
    const hats = all.flat().map((s) => s.split(' ')[1]!);
    expect(hats).not.toContain('crown');
    const some = hats.filter((h) => h !== 'null').length / hats.length;
    expect(some).toBeGreaterThan(0.2);
    expect(some).toBeLessThan(0.7);
  });

  it('is on the head of whoever wears it, whatever they do', () => {
    const { game } = stage;
    const drawn = vi.spyOn(game.r, 'draw');
    const draws = (hat: Wear['hat']): number => {
      game.finery.mine = { ...NOTHING, hat };
      drawn.mockClear();
      game.draw(game.view.camera(2));
      return drawn.mock.calls.length;
    };
    game.finery.said = new Map();
    game.lineUp('mech');
    const bare = draws(null);
    // a propeller is a part of its own
    for (const hat of HATS) expect(draws(hat) - bare).toBe(hat === 'propeller' ? 2 : 1);
  });

  it('sits on the head of its dog, also where that is behind a screen and before a fan', () => {
    const { game } = stage;
    const drawn = vi.spyOn(game.r, 'draw');
    const { looks } = game.finery.hats as unknown as { looks: Map<string, Handle> };
    const heads = new Map<Vehicle, Mat4>();
    const { draw } = game.finery;
    vi.spyOn(game.finery, 'draw').mockImplementation((v, is, crown) => {
      if (crown) heads.set(v, Float32Array.from(crown));
      draw.call(game.finery, v, is, crown);
    });
    game.finery.said = new Map();
    game.finery.mine = { ...NOTHING, hat: 'tophat' };
    for (const [make, big] of [
      ...(['puffer', 'bigpaw'] as const).map((make) => [make, false] as const),
      ...MAKES.map((make) => [make, true] as const),
    ]) {
      game.pups.big = big;
      game.lineUp(make);
      drawn.mockClear();
      game.draw(game.view.camera(2));
      const small = chain(game.me.rig.part('dog').m, translation(5.5, 6, 12.2));
      const head = big ? heads.get(game.me)! : small;
      const off = drawn.mock.calls
        .filter(([h]) => h === looks.get('hat-tophat'))
        .map(([, m]) => chain(m, translation(...HEADS.tophat)))
        .map((m) => Math.hypot(m[12]! - head[12]!, m[13]! - head[13]!, m[14]! - head[14]!));
      expect(Math.min(...off), make).toBeLessThan(0.5);
    }
  });

  it('is heard as a hat lands on a head, and not where it was on it before', () => {
    const { game } = stage;
    const wears = (hat: Wear['hat']): void => void (game.finery.mine = { ...NOTHING, hat });
    const lands = (seconds: number): number => {
      let n = 0;
      for (let t = 0; t < seconds; t += 0.05) {
        stage.goes(0.05, () => ({}));
        game.draw(game.view.camera(2));
        n += game.noises.splice(0).filter((o) => o.what === 'hat').length;
      }
      return n;
    };
    game.finery.said = new Map();
    wears('party');
    stage.again('bruiser');
    expect(lands(0.6)).toBe(0);
    wears('tophat');
    expect(lands(2)).toBe(1);
    wears(null);
    expect(lands(1)).toBe(0);
  });
});
