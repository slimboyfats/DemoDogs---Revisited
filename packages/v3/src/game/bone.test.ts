import { beforeAll, describe, expect, it, test, vi } from 'vitest';
import type { Bone } from './bone';
import { COMES, WORTH } from './bone';
import type { Catfish } from './catfish';
import { alone, aside, blankGame, phones, type Stage } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';

let stage: Stage;
beforeAll(() => {
  stage = alone();
});
const bone = (): Bone => stage.game.bout!.bone!;
const foe = (): Vehicle => stage.game.vehicles.find((v) => v.team !== stage.me.team)!;
const mate = (): Vehicle =>
  stage.game.vehicles.find((v) => v !== stage.me && v.team === stage.me.team)!;
const still = (): Partial<Controls> => ({});

/** So many seconds, however slowly they go by just then, everybody aside but the one here and whoever else is
 * named. */
function goes(
  seconds: number,
  hands: Partial<Controls> = {},
  others: readonly Vehicle[] = [],
  each?: () => void,
): void {
  const { game } = stage;
  for (const till = game.time + seconds - 1e-6; game.time < till;) {
    for (const [k, v] of game.vehicles.entries()) {
      if (v === game.me) continue;
      if (!others.includes(v)) aside(v, k);
      // nor has any of them a trick to let go
      game.bout!.tricks.gives(v, 0);
    }
    each?.();
    game.step({ ...idle(), ...hands });
  }
}

/** One lies there on the open lawn, and the driver stands beside it, or somewhere else. */
function lies(at = { x: 0, y: 700 }, x = -300, y = 700): void {
  stage.again('bruiser');
  const { me, game } = stage;
  const b = bone();
  stage.put(me, x, y, 0);
  b.next = game.bout!.left;
  goes(0.05);
  expect(b.state).toBe('comes');
  Object.assign(b, at);
  goes(COMES.takes + 0.05);
  expect([b.state, b.free, b.out]).toEqual(['lies', true, true]);
}

/** The driver has it on the roof, out on the lawn, with so many cubes under it. */
function held(n = 0): Vehicle {
  lies();
  const { me } = stage;
  stage.put(me, 0, 700, 0);
  goes(0.05);
  expect([bone().state, bone().holder]).toEqual(['held', me]);
  // it cannot be had off them at once
  goes(1.4);
  stage.put(me, 0, 700, 0);
  stage.loads(me, n);
  stage.game.news.length = 0;
  return me;
}

/** Somebody comes at the driver from behind, that fast. */
function smashes(by: Vehicle, fast: number): void {
  const { me } = stage;
  stage.put(by, me.x - 120, me.y, 0, fast);
  by.boost = 1;
  goes(0.8, {}, [by]);
}

describe('the golden bone', () => {
  it('comes down near the middle some seconds after the lights, for all to see', () => {
    stage.again('bruiser');
    const { game } = stage;
    const b = bone();
    goes(COMES.first - 0.5);
    expect(b.out).toBe(false);
    game.news.length = 0;
    goes(1);
    expect([b.state, b.holder]).toEqual(['comes', null]);
    expect(game.news.some((n) => n.text === 'GOLDEN BONE!')).toBe(true);
    // about as far for the one side as for the other
    expect(Math.abs(b.x)).toBeLessThan(600);
    expect(game.bout!.stage.on).toBe('bone');
    const { x, y } = b;
    // whoever stands there does not have it while it is up there
    stage.put(stage.me, x, y, 0);
    goes(1);
    expect(b.state).toBe('comes');
    goes(COMES.takes);
    expect([b.state, b.holder]).toEqual(['held', stage.me]);
  });

  it('is worth a lot at home, and then there is none for a while', () => {
    const me = held(40);
    const { bout } = stage.game;
    const p = bout!.planets[me.team]!;
    const before = p.n;
    stage.put(me, p.x, p.y, 0);
    goes(0.1);
    expect(p.n - before).toBeGreaterThanOrEqual(WORTH.teams);
    expect([bone().state, bone().out]).toEqual(['none', false]);
    expect(bone().home[me.team]).toBe(1);
    // (all else has its turn before the next one: stage.ts)
    vi.spyOn(bout!.twists, 'later', 'get').mockReturnValue(false);
    const flies = vi.spyOn(bout!.great!, 'going', 'get').mockReturnValue(true);
    goes(0.1);
    flies.mockReturnValue(false);
    goes(COMES.rests - 1);
    expect(bone().out).toBe(false);
    goes(3);
    expect(bone().out).toBe(true);
    // the first one was told of in words, and by now everybody knows it
    expect(stage.game.news.some((n) => n.text === 'GOLDEN BONE!')).toBe(false);
    vi.restoreAllMocks();
  });

  it('is on the roof of whoever smashes the one who has it, and stays on in a small bump', () => {
    const me = held(200);
    smashes(foe(), 150);
    expect(bone().holder).toBe(me);
    smashes(foe(), 900);
    expect(bone().holder).toBe(foe());
    // whoever has just lost it does not have it back at once by touching it
    expect(bone().state).toBe('held');
  });

  it('leaps at people who go by it, and at nobody else', () => {
    lies();
    const { me } = stage;
    const b = bone();
    // beside it, so far from the side of whoever that is
    const by = (v: Vehicle, off: number): void =>
      stage.put(v, b.x, b.y - v.spec.hull.wide - off, 0, 200);
    const one = foe();
    by(one, 60);
    goes(0.05, {}, [one]);
    expect(b.free).toBe(true);
    stage.put(me, b.x, b.y - me.spec.hull.wide - 110, 0);
    goes(0.05);
    expect(b.free).toBe(true);
    // of two it is the nearer one's
    by(me, 60);
    goes(0.05);
    expect(b.holder).toBe(me);
  });

  it('has whoever just got it left alone for a moment, and shine instead of coming and going', () => {
    lies();
    const { me, game } = stage;
    stage.put(me, 0, 700, 0);
    goes(0.05);
    const b = bone();
    expect(b.holder).toBe(me);
    const seen: number[] = [];
    let gone = 0;
    goes(1.8, {}, [], () => {
      if (game.flickers(me)) gone++;
      seen.push(b.shines(me));
    });
    expect(gone).toBe(0);
    expect(Math.min(...seen)).toBeGreaterThan(0);
    expect(Math.max(...seen)).toBeGreaterThan(0.4);
    goes(0.4);
    expect([me.safe > 0, b.shines(me), b.shines(foe())]).toEqual([false, 0, 0]);
    // anybody else comes and goes in the picture as long as nothing can be done to them
    const o = foe();
    o.safe = 2;
    gone = 0;
    goes(1, {}, [], () => {
      if (game.flickers(o)) gone++;
    });
    expect(gone).toBeGreaterThan(20);
  });

  it('has whoever has it told who comes at them, in time to jump over that one', () => {
    const me = held(200);
    const f = foe();
    const comes = (): number | null => bone().comes(me)?.in ?? null;
    stage.put(f, me.x - 420, me.y, 0, 100);
    expect(comes()).toBe(null);
    stage.put(f, me.x - 420, me.y, Math.PI, 450);
    expect(comes()).toBe(null);
    stage.put(f, me.x - 420, me.y, 0, 450);
    expect(comes()).toBeGreaterThan(0.6);
    expect(comes()).toBeLessThan(1);
    expect(bone().comes(mate())).toBe(null);
    // nothing is done to them for a moment once they have got it
    me.safe = 1.5;
    expect(comes()).toBe(null);
    me.safe = 0;
    f.boost = 1;
    while (comes()! > 0.35) goes(0.02, {}, [f]);
    goes(0.05, { jump: true }, [f]);
    goes(0.8, {}, [f]);
    expect([bone().holder, me.load!.n]).toEqual([me, 200]);
    // nobody of their own side is told of
    stage.put(f, me.x - 1900, me.y, 0);
    stage.put(mate(), me.x - 420, me.y, 0, 450);
    expect(comes()).toBe(null);
  });

  it('is not to be had off somebody by one of their own side', () => {
    const me = held(200);
    smashes(mate(), 900);
    expect(bone().holder).toBe(me);
  });

  it('lies there once somebody is shot from afar or blown up, for whoever comes by first', () => {
    const me = held(200);
    const { game } = stage;
    stage.put(foe(), 900, 700, 0);
    game.bout!.hits(me, foe(), { part: 0.4, least: 20, hard: 200, spoils: 0 }, me.x, me.y, 20);
    expect([bone().state, bone().holder]).toEqual(['flies', null]);
    goes(1.2);
    expect(bone().state).toBe('lies');
    const { x, y } = bone();
    expect(Math.hypot(x - me.x, y - me.y)).toBeGreaterThan(60);
    stage.put(mate(), x, y, 0);
    mate().z = 0;
    goes(0.05, {}, [mate()]);
    expect(bone().holder).toBe(mate());
    game.wreck(mate(), foe());
    goes(0.1);
    expect(bone().holder).toBe(null);
    goes(1.5);
    expect(bone().state).toBe('lies');
  });

  it('goes along with all that somebody throws, and is home if that is', () => {
    const me = held(200);
    const { game } = stage;
    const home = game.bout!.home(me)!;
    // from the white line about the dome, flipping at it
    const side = Math.sign(home.x);
    stage.put(me, home.x - side * (home.r + 260), 0, side > 0 ? 0 : Math.PI, 330);
    const want = side > 0 ? 0 : Math.PI;
    goes(0.04, { jump: true, gas: 1, want });
    goes(0.1, { gas: 1, want });
    goes(0.04, { jump: true, gas: 1, want });
    expect(me.load!.out).toBeTruthy();
    goes(0.05, { gas: 1, want });
    expect([bone().state, bone().holder]).toEqual(['flies', me]);
    goes(0.6, { gas: 1, want });
    expect(bone().home[me.team]).toBe(1);
  });

  it('goes to pieces if nobody gets it home for long', () => {
    const me = held();
    const { game } = stage;
    game.bout!.left = 100;
    bone().age = 39.9;
    goes(0.3, {}, [], () => stage.put(me, 0, 700, 0));
    expect([bone().state, bone().told.burst]).toEqual(['none', 1]);
  });

  it('waits while something else goes on that is great, and never comes too late', () => {
    stage.again('bruiser');
    const { bout } = stage.game;
    bone().next = bout!.left;
    bout!.twists.on = 'boost';
    goes(0.5);
    expect(bone().out).toBe(false);
    bout!.twists.on = null;
    goes(5);
    expect(bone().out).toBe(false);
    goes(2);
    expect(bone().out).toBe(true);
    stage.again('bruiser');
    stage.game.bout!.left = COMES.last - 0.1;
    bone().next = 50;
    goes(3);
    expect(bone().out).toBe(false);
  });

  it('has a last run go on for whoever is on the way home with it', () => {
    const me = held();
    const { bout } = stage.game;
    stage.has(1 - me.team, 700);
    const home = bout!.home(me)!;
    stage.put(me, home.x * 0.6, 300, home.x > 0 ? 0 : Math.PI, 300);
    bout!.left = 0.05;
    goes(0.2);
    expect(bout!.finish.run).toBeGreaterThan(0);
    expect(bout!.over).toBe(false);
  });

  it('is not there if it is not asked for', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    game.bones = false;
    game.lineUp('bruiser');
    game.begin(1);
    expect(game.bout!.bone).toBe(null);
  });
});

test('whoever drives is sent after one of the others with it only while they can stop them', () => {
  lies();
  const [{ me, game }, f] = [stage, foe()];
  stage.put(f, 0, 700, 0);
  goes(0.05, {}, [f]);
  expect(bone().holder).toBe(f);
  const home = game.bout!.home(f)!;
  const way = Math.sign(home.x);
  const calls = (x: number, y: number): boolean => {
    stage.put(me, way * x, y, 0);
    return bone().calls;
  };
  // right behind them, or somewhere on their way
  expect([calls(-300, 700), calls(900, 0)]).toEqual([true, true]);
  expect(calls(-900, 700)).toBe(false);
  // as good as home
  stage.put(f, home.x - way * 500, 0, 0);
  expect(calls(0, 0)).toBe(false);
  expect(calls(home.x * way - 700, 0)).toBe(true);
});

describe('those that nobody drives', () => {
  it('bring it straight home', () => {
    lies();
    const { game } = stage;
    const f = foe();
    stage.put(f, 0, 700, 0);
    const home = game.bout!.home(f)!;
    goes(0.1, {}, [f]);
    expect(bone().holder).toBe(f);
    const far = (): number => Math.hypot(home.x - f.x, home.y - f.y);
    const was = far();
    goes(3, {}, [f]);
    expect(far()).toBeLessThan(was - 500);
    goes(7, {}, [f]);
    expect(bone().home[f.team]).toBe(1);
  });

  it('go for it as it comes down, but leave it to whoever drives on their side', () => {
    lies({ x: 0, y: 700 }, -300, 700);
    const [f, m] = [foe(), mate()];
    stage.put(f, 100, 700, 0);
    stage.put(m, -400, 700, 0);
    stage.put(stage.me, -500, 700, 0, 300);
    // those of the others let whoever drives have a moment, but no more than that
    expect(bone().offers(f)).toBe(null);
    goes(0.8, {}, [], () => stage.put(stage.me, -500, 700, 0, 300));
    stage.put(f, 400, 700, 0);
    stage.put(m, -400, 700, 0);
    expect(bone().offers(f)).toMatchObject({ x: 0, y: 700 });
    expect(bone().offers(m)).toBe(null);
    // one of the others is a good deal nearer: then it would be gone
    stage.put(f, 250, 700, 0);
    expect(bone().offers(m)).toEqual(bone().offers(f));
    stage.put(f, 400, 700, 0);
    // it is theirs if whoever drives is far off, or on the way to somewhere else
    stage.put(stage.me, -500, 700, Math.PI, 300);
    expect(bone().offers(m)).toEqual(bone().offers(f));
    stage.put(stage.me, -1900, 700, 0, 300);
    expect(bone().offers(m)).toEqual(bone().offers(f));
  });

  it('see to whoever of the others is about to get it, while whoever drives goes for it', () => {
    lies({ x: 0, y: 700 }, -300, 700);
    const f = foe();
    stage.put(stage.me, -300, 700, 0, 300);
    stage.put(f, 300, 700, Math.PI, 0);
    expect(bone().seeks(stage.me)).toBe(true);
    // nobody who is far off, or on the way to somewhere else
    stage.put(stage.me, -1500, 700, 0, 300);
    expect(bone().seeks(stage.me)).toBe(false);
    stage.put(stage.me, -400, 700, Math.PI, 300);
    expect(bone().seeks(stage.me)).toBe(false);
    goes(2.5, {}, [f], () => stage.put(stage.me, -500, 700, 0, 300));
    expect(bone().seeks(f) || bone().holder === f).toBe(true);
  });

  it('are after whoever has it, once they have something to stop them with', () => {
    lies();
    const [f, m] = [foe(), mate()];
    stage.put(m, 0, 700, 0);
    goes(0.05, {}, [m]);
    expect(bone().holder).toBe(m);
    const home = stage.game.bout!.home(m)!;
    const [x, y] = [home.x * 0.5, 0];
    stage.put(m, x, y, home.x > 0 ? 0 : Math.PI, 200);
    stage.put(f, x * 0.7, y, m.a, 200);
    stage.game.arms.give(f, 'missile', 1);
    let after = false;
    goes(1.5, {}, [f, m], () => {
      if (stage.game.bout!.thieves.after(-1, m)) after = true;
    });
    expect(after).toBe(true);
  });
});

test('where nobody has a home it pays as long as somebody holds on to it', () => {
  const on = alone('bruiser', 'solo');
  const { game } = on;
  const b = game.bout!.bone!;
  on.put(on.me, 0, 700, 0);
  b.next = game.bout!.left;
  on.goes(0.05, still);
  Object.assign(b, { x: 0, y: 700 });
  on.goes(COMES.takes + 0.1, still);
  expect(b.holder).toBe(on.me);
  const was = on.me.load!.n;
  on.goes(4, still);
  const got = on.me.load!.n - was;
  expect(got).toBeGreaterThan(WORTH.each * 2.5);
  expect(got).toBeLessThan(WORTH.each * 5);
  // until there is nothing left in it
  on.goes(WORTH.solo / WORTH.each - 3, still);
  expect(b.out).toBe(false);
});

test('on the lake the catfish is after whoever has it, and lets go of a place with none', () => {
  const on = alone('bruiser', 'lake');
  const { game } = on;
  const b = game.bout!.bone!;
  const fish = game.bout!.wonder as Catfish;
  const { me } = on;
  expect(fish.does).toBe('waits');
  on.put(me, -300, 900, 0);
  b.next = game.bout!.left;
  on.goes(0.05, still);
  Object.assign(b, { x: -300, y: 900 });
  on.goes(COMES.takes + 0.1, still);
  expect([b.holder, fish.holder]).toEqual([me, me]);
  expect(fish.does).toBe('hunts');
  // the map has one mark for both
  expect([...fish.marks()].map((m) => m.told)).toEqual([true]);
  // whoever stays where they are is swallowed, and there it lies
  for (let i = 0; i < 60 && me.alive; i++) on.goes(0.2, still);
  expect(me.alive).toBe(false);
  on.goes(1.5, still);
  expect([b.state, fish.holder]).toEqual(['lies', null]);
  // it is home with somebody else, and all is quiet again
  b.next = 0;
  Object.assign(b, { age: 60 });
  on.goes(0.1, still);
  expect(b.out).toBe(false);
  for (let i = 0; i < 20 && fish.does !== 'waits'; i++) on.goes(1, still);
  expect(fish.does).toBe('waits');
});

test('and it is where it is on every phone', () => {
  const [one, two, three] = phones('arena', ['bruiser', 'mule', 'mech'], 12, (game) => {
    const { bout } = game;
    bout!.bone!.next = bout!.left - 1;
  });
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});
