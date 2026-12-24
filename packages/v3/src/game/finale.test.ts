import { describe, expect, it } from 'vitest';
import { alone, type Stage } from './testing';
import { idle } from './vehicle';

/** Whoever drives stands at home with 300 on them, so many seconds before the end: what that comes to. */
function brings(left: number): { side: number; own: number; says: string[] } {
  const stage = alone('bruiser');
  const { game, me } = stage;
  const bout = game.bout!;
  const home = bout.home(me)!;
  bout.left = left;
  stage.put(me, home.x, home.y, 0);
  stage.loads(me, 300);
  const says: string[] = [];
  for (let i = 0; i < 3 * 120; i++) {
    game.step(idle());
    says.push(...game.news.splice(0).map((n) => n.text));
    game.noises.length = 0;
    if (!me.load!.n) break;
  }
  expect(me.load!.n).toBe(0);
  const own = bout.share(game.vehicles.indexOf(me));
  return { side: bout.planets[me.team]!.n, own, says };
}

describe('the last twenty seconds', () => {
  it('has whatever is brought home count double, and says so as it begins', () => {
    const before = brings(100);
    expect(before.own).toBe(300);
    expect(before.side).toBeLessThanOrEqual(300);
    const after = brings(19);
    expect(after.own).toBe(600);
    // a rival may have had a few out of it by then
    expect(after.side).toBeGreaterThan(500);
    expect(before.says).not.toContain('HOME COUNTS DOUBLE!');
    expect(brings(20.01).says).toContain('HOME COUNTS DOUBLE!');
  });

  it('counts what is smashed double where nobody has a home, and never what was somebody’s', () => {
    const { bout } = alone('bruiser', 'solo').game;
    bout!.left = 60;
    expect([bout!.smashed(-1), bout!.smashed(2)]).toEqual([1, 1]);
    bout!.left = 15;
    expect([bout!.smashed(-1), bout!.smashed(2)]).toEqual([2, 1]);
  });
});

describe('what comes down again', () => {
  /** Everything is gone, and whoever drives stands there with nothing to do: how far from them the
   * first few things come down. */
  const comes = (stage: Stage, x: number, y: number): number[] => {
    const { game, me } = stage;
    const { drops, scrap } = game.bout!;
    for (const p of drops.all) game.world.remove(p.s);
    scrap.clear();
    const far: number[] = [];
    const seen = new Set<object>();
    stage.goes(14, () => {
      stage.put(me, x, y, 0);
      for (const f of drops.falling) {
        if (seen.has(f)) continue;
        seen.add(f);
        far.push(Math.hypot(f.s.x - x, f.s.y - y));
      }
      return {};
    });
    return far;
  };

  it('comes first of all where somebody has nothing to do', () => {
    const far = comes(alone('bruiser'), 980, 760);
    expect(far.length).toBeGreaterThan(5);
    const near = far.slice(0, 6).filter((d) => d < 700).length;
    expect(near).toBeGreaterThan(3);
    // and never on their head
    expect(Math.min(...far)).toBeGreaterThan(40);
  });
});
