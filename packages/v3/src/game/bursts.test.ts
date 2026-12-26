import { beforeEach, describe, expect, it } from 'vitest';
import type { Solid } from '../world/solid';
import { blankGame, Stage } from './testing';

const { game, r } = blankGame('bruiser', undefined, 'arena');
const stage = new Stage(game, 'bruiser');

/** The first there is of some kind of thing, and whoever drives right beside it. */
function by(name: string): Solid {
  const all: Solid[] = [];
  game.world.near(0, 0, 4000, (s) => {
    if (s.model.name.startsWith(name) && !game.bout!.rim(s)) all.push(s);
  });
  const s = all[0]!;
  stage.put(stage.me, s.x - 120, s.y, 0);
  stage.goes(0.1, () => ({}));
  return s;
}

/** How many blocks of what went to pieces are in the picture now. */
function flying(): number {
  const { drawn } = r;
  game.bursts.draw(null);
  return r.drawn - drawn;
}

describe('something small that is smashed', () => {
  beforeEach(() => {
    stage.again('bruiser');
    game.bursts.on = true;
  });

  it('goes to a few big blocks, that are gone within a second', () => {
    const s = by('crate');
    expect(flying()).toBe(0);
    game.ruins.crumble(s);
    expect(s.gone).toBe(true);
    const n = flying();
    expect(n).toBeGreaterThanOrEqual(4);
    expect(n).toBeLessThanOrEqual(12);
    stage.goes(0.3, () => ({}));
    expect(flying()).toBe(n);
    stage.goes(0.7, () => ({}));
    expect(flying()).toBe(0);
  });

  it('goes to crumbs if there was little left of it, or if one wants it as it was', () => {
    const s = by('crate');
    const { cubes } = game.fx;
    const crumbs = (o: Solid): number => {
      cubes.clear();
      game.ruins.crumble(o);
      return cubes.count;
    };
    s.carve(s.x, s.y, s.z + 20, 200, () => game.chance() < 0.6);
    expect(crumbs(s)).toBeGreaterThan(0);
    expect(flying()).toBe(0);
    game.bursts.on = false;
    const o = by('crate');
    expect(crumbs(o)).toBeGreaterThan(0);
    expect(flying()).toBe(0);
  });

  it('is cut up once a kind, and given back with the arena', () => {
    game.bursts.leaves();
    const { held } = r;
    game.ruins.crumble(by('crate'));
    const lot = r.held - held;
    expect(lot).toBeGreaterThanOrEqual(4);
    game.ruins.crumble(by('crate'));
    expect(r.held - held).toBeLessThanOrEqual(lot * 2);
    game.bursts.leaves();
    expect(r.held).toBe(held);
  });

  it('is never what is hollow or cannot be broken: that has its own way to go', () => {
    for (const name of ['house', 'cannon']) {
      const s = by(name);
      expect(game.bursts.goes(s, 200, 0), name).toBe(false);
    }
  });
});
