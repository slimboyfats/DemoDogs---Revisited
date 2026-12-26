import { describe, expect, it, vi } from 'vitest';
import type { Solid } from '../world/solid';
import { matters } from './matters';
import { alone, aside, type Stage } from './testing';
import type { Vehicle } from './vehicle';

const still = {};

/** Two of those that nobody drives, both before the eyes of whoever does, who stands in the middle. */
function two(): { on: Stage; one: Vehicle; other: Vehicle } {
  const on = alone();
  on.put(on.me, 0, 0, 0);
  for (const [k, v] of on.game.vehicles.entries()) if (v !== on.me) aside(v, k);
  const [one, other] = on.game.vehicles.filter((v) => v !== on.me) as [Vehicle, Vehicle];
  on.put(one, 500, 60, 0);
  on.put(other, 500, -60, 0);
  return { on, one, other };
}

describe('what may begin before the eyes of whoever drives', () => {
  it('is let go by one after another where they see it, and as they like where nobody does', () => {
    const { on, one, other } = two();
    const { game } = on;
    const { stage } = game.bout!;
    expect(stage.may(one)).toBe(true);
    stage.lets(one);
    expect(stage.may(other)).toBe(false);
    expect(stage.may(on.me)).toBe(true);
    // behind their back
    on.put(other, -700, 0, 0);
    expect(stage.may(other)).toBe(true);
    // but not at them from there: they would not know what struck them
    expect(stage.may(other, on.me)).toBe(false);
    expect(stage.may(one, on.me)).toBe(true);
    stage.lets(one, on.me);
    expect(stage.may(one, on.me)).toBe(false);
    game.time += 2.7;
    expect(stage.may(one, on.me)).toBe(true);
    on.put(other, 500, -60, 0);
    expect(stage.may(other)).toBe(false);
    game.time += 0.7;
    expect(stage.may(other)).toBe(true);
  });

  it('is all of it at once if that is asked for', () => {
    const { on, one, other } = two();
    on.game.calm = false;
    const { stage } = on.game.bout!;
    stage.lets(one, on.me);
    expect(stage.may(other, on.me)).toBe(true);
    expect(stage.may(other)).toBe(true);
    expect(stage.free).toBe(true);
  });

  it('is one great thing at a time, with a while in between', () => {
    const { on } = two();
    const { game } = on;
    const { stage, twists } = game.bout!;
    expect([stage.on, stage.free]).toEqual([null, true]);
    twists.on = 'boost';
    stage.step();
    expect([stage.on, stage.free]).toEqual(['twist', false]);
    twists.on = null;
    expect(stage.on).toBe(null);
    game.time += 5.5;
    expect(stage.free).toBe(false);
    game.time += 1;
    expect(stage.free).toBe(true);
  });

  it('is one of those too, what an arena has of its own, for as long as that calls all of them', () => {
    const { bout, news } = alone('bruiser', 'moon').game;
    const { stage, great } = bout!;
    const calls = vi.spyOn(great!, 'calls', 'get').mockReturnValue(true);
    stage.step();
    expect([stage.on, stage.free]).toEqual(['great', false]);
    calls.mockReturnValue(false);
    expect([stage.on, stage.free]).toEqual([null, false]);
    expect(news.some((n) => n.tone === 'bad')).toBe(false);
  });

  it('is not what comes back there: that comes down behind their backs, and before them if it is dull', () => {
    const on = alone();
    const { game } = on;
    const { drops } = game.bout!;
    const { world } = game;
    const { me } = on;
    // right before something, looking along all of it
    const { s: next } = drops.all.reduce((a, b) => (b.s.x < a.s.x ? b : a));
    const [x, y] = [next.x - 300, next.y];
    on.put(me, x, y, 0);
    const far = ({ x, y }: Solid): number => Math.hypot(x - me.x, y - me.y);
    const back = new Set<Solid>();
    for (const p of drops.all) world.remove(p.s);
    // it is never dull for one who gets something all the time
    const wait = (gets: number): void =>
      on.goes(20, () => {
        on.put(me, x, y, 0);
        game.bout!.gets[game.who(me)]! += gets;
        for (const f of drops.falling) back.add(f.s);
        return still;
      });
    wait(1);
    expect(back.size).toBeGreaterThan(20);
    for (const s of back) {
      const side = Math.abs(Math.atan2(s.y - me.y, s.x - me.x));
      expect(far(s) > 1500 || side > 1.15, `${Math.round(far(s))} off, ${side}`).toBe(true);
    }
    back.clear();
    wait(0);
    expect([...back].some((s) => s.x > x && far(s) < 700)).toBe(true);
  });
});

describe('how much something matters to whoever plays here', () => {
  it('is all of it if they did it, or it is right by them, and less for what is far off and not theirs', () => {
    const { game, me } = alone();
    Object.assign(me, { x: 0, y: 0 });
    const mate = game.vehicles.find((v) => v !== me && !game.foes(v, me))!;
    const foe = game.vehicles.find((v) => game.foes(v, me))!;
    expect(matters(game, 900, 0, me)).toBe(1);
    expect(matters(game, 900, 0, foe, me)).toBe(1);
    expect(matters(game, 100, 0, foe, foe)).toBe(1);
    const [ours, theirs] = [matters(game, 900, 0, mate, foe), matters(game, 900, 0, foe, foe)];
    expect(ours).toBeLessThan(0.7);
    expect(theirs).toBeLessThan(ours);
    expect(matters(game, 280, 0, foe)).toBeGreaterThan(theirs);
    game.calm = false;
    expect(matters(game, 900, 0, foe, foe)).toBe(1);
  });
});
