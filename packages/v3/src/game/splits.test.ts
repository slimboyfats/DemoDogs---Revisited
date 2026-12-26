import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Solid } from '../world/solid';
import { blankGame, Stage } from './testing';

/** A house of the stadium, and nothing near it unless that is to stay. */
function house({ game }: Stage, among = false): Solid {
  const all: Solid[] = [];
  game.world.near(0, 0, 4000, (s) => {
    if (s.model.kind.hollow && s.model.name.startsWith('house')) all.push(s);
  });
  const h = all.sort((a, b) => a.x - b.x || a.y - b.y)[0]!;
  if (!among)
    game.world.near(h.x, h.y, 420, (s) => {
      if (s !== h) game.world.remove(s);
    });
  return h;
}

/** Flat out through it, so far beside its middle, for so many seconds, `each` being told of each step. */
function through(stage: Stage, h: Solid, seconds: number, each: () => void, beside = 0): void {
  const a = Math.atan2(h.m[5]!, h.m[4]!);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const far = h.reach + 40;
  stage.put(stage.me, h.x - c * far + s * beside, h.y - s * far - c * beside, a, 480);
  stage.goes(seconds, () => {
    each();
    return { gas: 1, boost: true, want: a };
  });
}

describe('a house one drives through', () => {
  const { game, r } = blankGame('bigpaw', undefined, 'arena');
  const stage = new Stage(game, 'bigpaw');
  beforeEach(() => stage.again('bigpaw'));

  it('is open to both sides while one is in it, and all of it is gone soon after', () => {
    const h = house(stage);
    const { held } = r;
    let within = false;
    let halves = 0;
    let unseen = 0;
    through(stage, h, 4, () => {
      if (!h.open) return;
      within ||= h.over(stage.me.x, stage.me.y);
      halves = Math.max(halves, r.held - held);
      unseen = Math.max(unseen, game.pieces.all.filter((p) => p.unseen).length);
    });
    expect(within).toBe(true);
    expect(halves).toBeGreaterThanOrEqual(2);
    // what came down for the rules was never seen as well
    expect(unseen).toBeGreaterThan(0);
    expect(game.pieces.all.some((p) => p.unseen)).toBe(false);
    // and one can drive where it stood
    expect(h.open).toBe(0);
    expect(h.left).toBeLessThan(h.model.count * 0.2);
  });

  /** Only a corner of it is clipped, so many blocks deep: whether it ever fell open. */
  const clips = (h: Solid, deep: number): boolean => {
    let open = false;
    const half = (h.model.vol.sx * h.model.scale) / 2;
    const beside = half + stage.me.spec.hull.wide - deep;
    through(stage, h, 3, () => (open ||= h.open > 0), beside);
    // the rules have it stand
    expect(h.left).toBeLessThan(h.model.count);
    expect(h.left).toBeGreaterThan(h.model.count * 0.8);
    return open;
  };

  it('stands on if one only clips a corner of it', () => {
    expect(clips(house(stage), 2)).toBe(false);
  });

  it('is there again if it fell open and stands after all', () => {
    const h = house(stage);
    const looks = vi.spyOn(game.mender, 'opens');
    expect(clips(h, 5)).toBe(true);
    expect(h.open).toBe(0);
    const [stump, all] = looks.mock.calls.map(([, , { mesh }]) => mesh!.quadCount);
    expect(all).toBeGreaterThan(stump! * 2);
    looks.mockRestore();
  });
});

it('is looks alone: a round is the same with it and without', () => {
  const plays = (on: boolean): number[] => {
    const { game } = blankGame('bigpaw', undefined, 'arena');
    game.splits.on = game.bursts.on = on;
    const stage = new Stage(game, 'bigpaw');
    const out: number[] = [];
    let n = 0;
    through(stage, house(stage, true), 5, () => {
      if (n++ % 60 === 59) out.push(game.print);
    });
    return out;
  };
  const without = plays(false);
  expect(without).toHaveLength(10);
  expect(plays(true)).toEqual(without);
});
