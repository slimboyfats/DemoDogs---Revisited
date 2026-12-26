import { describe, expect, it, vi } from 'vitest';
import type { Kind } from '../world/kinds';
import type { Solid } from '../world/solid';
import { drones, matters } from './matters';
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

  it('is let go at them only by whom the picture shows, which comes round after them', () => {
    const { on, one, other } = two();
    const { stage } = on.game.bout!;
    const may = (seconds: number): boolean[] => {
      for (let i = 0; i < seconds * 120; i++) stage.step(1 / 120);
      return [one, other].map((v) => stage.may(v, on.me));
    };
    on.put(other, -700, 0, 0);
    expect(may(0.1)).toEqual([true, false]);
    // they whip round: what is before their nose now they do not see yet
    on.put(on.me, 0, 0, Math.PI);
    expect(may(0.2)).toEqual([true, false]);
    expect(may(2)).toEqual([false, true]);
    // nor whoever is right behind them, unless they nearly touch
    for (const [x, sees] of [
      [240, false],
      [110, true],
    ] as const) {
      on.put(one, x, 0, 0);
      expect(stage.may(one, on.me)).toBe(sees);
    }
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
    stage.step(1 / 120);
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
    stage.step(1 / 120);
    expect([stage.on, stage.free]).toEqual(['great', false]);
    calls.mockReturnValue(false);
    expect([stage.on, stage.free]).toEqual([null, false]);
    expect(news.some((n) => n.tone === 'bad')).toBe(false);
  });

  it('is the golden bone again only once all else had its turn', () => {
    const { game } = alone('bruiser', 'gulch');
    const { stage, twists, bone, great } = game.bout!;
    const [towers, train] = great!.parts!;
    /** So many seconds after a bone was home. */
    const home = (seconds: number): void => {
      bone!.state = 'held';
      stage.step(1 / 120);
      bone!.state = 'none';
      game.time += seconds;
    };
    // that comes first of all
    expect([stage.free, stage.again, stage.opens]).toEqual([true, true, false]);
    home(1);
    // they set out for the train right away, as it takes them a while to get there
    expect([stage.free, stage.again, stage.opens]).toEqual([false, false, true]);
    game.time += 6;
    expect([stage.free, stage.again, stage.opens]).toEqual([true, false, true]);
    const runs = vi.spyOn(train!, 'going', 'get').mockReturnValue(true);
    stage.step(1 / 120);
    expect([stage.on, stage.opens]).toEqual(['great', false]);
    runs.mockReturnValue(false);
    game.time += 7;
    // now for the twist
    const later = vi.spyOn(twists, 'later', 'get').mockReturnValue(true);
    expect([stage.free, stage.again]).toEqual([true, false]);
    later.mockReturnValue(false);
    // and then for what stands in the middle, unless nobody sets that off
    expect(stage.again).toBe(false);
    game.time += 7;
    expect(stage.again).toBe(true);
    game.time -= 7;
    const falls = vi.spyOn(towers!, 'going', 'get').mockReturnValue(true);
    stage.step(1 / 120);
    expect(stage.again).toBe(false);
    falls.mockReturnValue(false);
    expect(stage.again).toBe(true);
    // no second train before there was another bone: nobody would get to see that
    expect(stage.opens).toBe(false);
    home(1);
    expect([stage.again, stage.opens]).toEqual([false, false]);
    game.time += 6;
    expect([stage.again, stage.opens]).toEqual([true, true]);
  });

  it('is the bone all the same if nobody sets off anything else for a while', () => {
    const { game } = alone('bruiser', 'gulch');
    const { stage, bone, twists } = game.bout!;
    bone!.state = 'held';
    stage.step(1 / 120);
    bone!.state = 'none';
    game.time += 21;
    expect([stage.free, stage.again]).toEqual([true, false]);
    game.time += 2;
    expect(stage.again).toBe(true);
    // but not right before the twist: that would come too late then
    const near = vi.spyOn(twists, 'near').mockImplementation((secs) => secs > 10);
    expect(stage.again).toBe(false);
    near.mockRestore();
    game.time -= 2;
    game.calm = false;
    expect(stage.again).toBe(true);
  });

  it('is worth more to those nobody drives while it is the turn of what the arena has of its own', () => {
    const { game } = alone('bruiser', 'gulch');
    const { stage, bone, great } = game.bout!;
    const v = game.vehicles.find((o) => !o.driven)!;
    const [towers, train] = great!.parts!;
    const at = { x: v.x + 500, y: v.y, lit: false };
    vi.spyOn(towers!, 'offers').mockReturnValue({ ...at, cubes: 150 });
    vi.spyOn(train!, 'offers').mockReturnValue({ ...at, cubes: 100 });
    expect(stage.offers(v)).toBe(null);
    bone!.state = 'held';
    stage.step(1 / 120);
    expect(stage.offers(v)).toBe(null);
    bone!.state = 'none';
    expect(stage.offers(v)!.cubes).toBeCloseTo(220);
    // and once it was there it is like anything else
    const runs = vi.spyOn(train!, 'going', 'get').mockReturnValue(true);
    stage.step(1 / 120);
    expect(stage.offers(v)!.cubes).toBe(100);
    runs.mockReturnValue(false);
    // what stands in the middle is next, right away, but for the twist
    expect(stage.offers(v)!.cubes).toBeCloseTo(330);
    game.bout!.twists.waits = 'rain';
    expect(stage.offers(v)).toBe(null);
    game.bout!.twists.waits = null;
    const falls = vi.spyOn(towers!, 'going', 'get').mockReturnValue(true);
    stage.step(1 / 120);
    falls.mockReturnValue(false);
    expect(stage.offers(v)!.cubes).toBe(150);
    vi.restoreAllMocks();
  });

  it('is set off at any time by whoever drives, and by the others only when it may begin', () => {
    const { game } = alone('bruiser', 'fair');
    const { stage, bone, great, smash } = game.bout!;
    const { me, world, ruins } = game;
    const foe = game.vehicles.find((v) => !v.driven)!;
    const horses = great!.parts![1]!;
    const stands = new Map<Kind['launches'], Solid>();
    world.near(0, 0, 3000, (s) => void stands.set(s.model.kind.launches, s));
    const [wheel, carousel] = [stands.get('one')!, stands.get('herd')!];
    const rams = (v: Vehicle, s: Solid): boolean =>
      smash.through(v, s, { x: s.x, y: s.y, z: 20, nx: 1, ny: 0, v: 600 });
    const yields = (): boolean[] => [stage.yields(foe, 'one'), stage.yields(foe, 'herd')];
    // before the first golden bone, by accident or by a shot
    expect(yields()).toEqual([false, false]);
    expect([rams(foe, wheel), rams(foe, carousel)]).toEqual([false, false]);
    ruins.batter(carousel, 1, foe);
    expect(horses.going).toBe(false);
    bone!.state = 'held';
    stage.step(1 / 120);
    expect(yields()).toEqual([false, false]);
    bone!.state = 'none';
    expect(yields()).toEqual([false, true]);
    // whoever drives does not have to wait for anything
    vi.spyOn(stage, 'opens', 'get').mockReturnValue(false);
    expect(rams(me, carousel)).toBe(true);
    expect(horses.going).toBe(true);
    vi.restoreAllMocks();
    stage.step(1 / 120);
    expect(yields()).toEqual([false, false]);
    vi.spyOn(horses, 'going', 'get').mockReturnValue(false);
    expect(yields()).toEqual([true, false]);
    vi.restoreAllMocks();
    game.calm = false;
    expect(yields()).toEqual([true, true]);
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

  it('has a mate at their side hardly heard as it drives along, and a rival as loud as ever', () => {
    const { game, me } = alone();
    const mate = game.vehicles.find((v) => v !== me && !game.foes(v, me))!;
    const foe = game.vehicles.find((v) => game.foes(v, me))!;
    expect([me, foe].map((v) => drones(game, v))).toEqual([1, 1]);
    expect(drones(game, mate)).toBeLessThan(0.5);
    game.calm = false;
    expect(drones(game, mate)).toBe(1);
  });
});
