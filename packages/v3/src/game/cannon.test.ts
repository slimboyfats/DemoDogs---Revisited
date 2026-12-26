import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { turn } from '../world/course';
import type { Cannon } from './cannon';
import { alone, aside, blankGame, party, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

const still = (): Partial<Controls> => ({});
/** With the thumb that way. */
const points = (want: number) => (): Partial<Controls> => ({ gas: 1, want });

describe('the great cannon in the middle of the stadium', () => {
  let stage: Stage;
  let me: Vehicle;
  let foe: Vehicle;
  beforeAll(() => {
    stage = alone('bruiser', 'arena');
  });
  beforeEach(() => {
    stage.again('bruiser');
    me = stage.game.me;
    foe = stage.game.vehicles.find((v) => v.team !== me.team)!;
  });
  const cannon = (): Cannon => stage.game.bout!.wonder as Cannon;
  const bases = (): number => {
    let n = 0;
    stage.game.world.near(0, 0, 60, (s) => {
      if (s.model.name === 'cannon-base') n++;
    });
    return n;
  };
  /** The way to the planet of the others, out of the middle. */
  const theirs = (): number => {
    const { x, y } = stage.game.bout!.planets[1 - me.team]!;
    return Math.atan2(y, x);
  };
  /** Into its mouth, from the south, and on until that has shut behind them. */
  const goesIn = (want: number): void => {
    stage.put(me, 0, 190, -Math.PI / 2, 420);
    stage.goes(0.25, points(-Math.PI / 2));
    expect(me.taken).toBe(cannon());
    stage.goes(0.45, points(want));
  };
  /** And on until they are out of it, and how many seconds that took. */
  const fired = (hands: (v: Vehicle) => Partial<Controls>): number => {
    let t = 0;
    for (; t < 3 && !cannon().shot; t += 0.05) stage.goes(0.05, hands);
    expect(cannon().shot?.v).toBe(me);
    return t;
  };
  /** Until they are down. */
  const lands = (hands: (v: Vehicle) => Partial<Controls>): number => {
    let high = 0;
    for (let t = 0; t < 4 && me.taken; t += 0.05) {
      stage.goes(0.05, hands);
      high = Math.max(high, me.z);
    }
    expect(me.taken).toBeNull();
    return high;
  };

  it('opens its mouth for whoever comes, and leaves alone who only drives by', () => {
    stage.put(me, 0, 300, -Math.PI / 2, 260);
    stage.goes(0.35, points(-Math.PI / 2));
    expect(cannon().open).toBeGreaterThan(0.9);
    // it looks at them
    expect(Math.abs(turn(cannon().a, Math.PI / 2))).toBeLessThan(0.3);
    stage.put(me, 180, 0, Math.PI / 2, 260);
    stage.goes(0.5, points(Math.PI / 2));
    expect(me.taken).toBeNull();
    expect(cannon().does).toBe('waits');
  });

  it('swallows them, and nothing of them is to be seen, nor gets hurt, in there', () => {
    goesIn(theirs());
    expect(cannon().does).toBe('holds');
    expect(cannon().hides).toBe(true);
    expect(Math.hypot(me.x, me.y)).toBeLessThan(1);
    expect(me.safe).toBeGreaterThan(0);
  });

  it('fires them into the planet of the others, and a good piece of that is theirs', () => {
    const planet = stage.has(1 - me.team, 3000);
    goesIn(theirs());
    const t = fired(points(theirs()));
    expect(t).toBeGreaterThan(0.6);
    expect(t).toBeLessThan(1.3);
    expect(cannon().shot!.goal.is).toBe('planet');
    // high over the pitch
    expect(lands(points(theirs()))).toBeGreaterThan(250);
    expect(Math.hypot(me.x - planet.x, me.y - planet.y)).toBeLessThan(planet.r + 40);
    stage.goes(1.2, points(theirs()));
    const took = 3000 - planet.n;
    expect(took).toBeGreaterThan(300);
    expect(took).toBeLessThan(800);
    expect(me.load!.n).toBeGreaterThan(took * 0.7);
  });

  it('fires at once if they ask for it, but not for a button they still held as they came', () => {
    const at = theirs();
    stage.put(me, 0, 190, -Math.PI / 2, 420);
    const holds = (): Partial<Controls> => ({ gas: 1, want: at, boost: true });
    stage.goes(0.25, () => ({ gas: 1, want: -Math.PI / 2, boost: true }));
    stage.goes(0.6, holds);
    expect(cannon().shot).toBeNull();
    stage.goes(0.05, points(at));
    stage.goes(0.05, () => ({ gas: 1, want: at, jump: true }));
    expect(cannon().shot?.v).toBe(me);
  });

  it('is the end of a trick one was at, and gives them no hands for one in there', () => {
    const { tricks } = stage.game.bout!;
    const at = -Math.PI / 2;
    stage.put(me, 0, 420, at, 420);
    tricks.gives(me, 1);
    stage.goes(0.05, () => ({ gas: 1, want: at, big: true }));
    expect(tricks.on(me)).toBe(true);
    for (let t = 0; t < 1 && !me.taken; t += 0.05) stage.goes(0.05, points(at));
    expect(me.taken).toBe(cannon());
    stage.goes(0.05, points(at));
    tricks.gives(me, 1);
    expect([tricks.on(me), tricks.ready(me)]).toEqual([false, false]);
    // so JUMP fires them, whatever they were at
    stage.goes(0.5, points(at));
    stage.goes(0.05, () => ({ gas: 1, want: at, jump: true }));
    expect(cannon().shot?.v).toBe(me);
  });

  it('goes by keys as well, that only say which way round', () => {
    goesIn(-Math.PI / 2);
    const { a } = cannon();
    stage.goes(0.5, () => ({ gas: 1, want: null, steer: 1 }));
    expect(turn(a, cannon().a)).toBeGreaterThan(0.4);
  });

  it('takes them far out over the lawn if there is nothing there', () => {
    // straight down the middle line there is nothing but lawn
    goesIn(-Math.PI / 2);
    fired(points(-Math.PI / 2));
    lands(points(-Math.PI / 2));
    expect(Math.abs(me.x)).toBeLessThan(260);
    expect(me.y).toBeLessThan(-1200);
    // and on they go
    expect(me.speed).toBeGreaterThan(200);
    expect(stage.game.bout!.arena.inside(me.x, me.y)).toBeGreaterThan(60);
  });

  it('lets them steer in the air', () => {
    const at = -Math.PI / 2;
    const down = (hands: (v: Vehicle) => Partial<Controls>): number => {
      stage.again('bruiser');
      me = stage.game.me;
      goesIn(at);
      fired(points(at));
      lands(hands);
      return me.x;
    };
    const straight = down(points(at));
    const right = down(points(at + 1.2));
    const left = down(points(at - 1.2));
    expect(right - straight).toBeGreaterThan(300);
    expect(straight - left).toBeGreaterThan(300);
  });

  it('brings them down on somebody, who is blown to bits, and shakes who is near by', () => {
    const { game } = stage;
    const mate = game.vehicles.find((v) => v !== foe && v.team === foe.team)!;
    const spot = { x: 60, y: -1500 };
    const stays = (seconds: number, hands: (v: Vehicle) => Partial<Controls>): void => {
      for (let t = 0; t < seconds; t += 0.05) {
        for (const [k, o] of game.vehicles.entries())
          if ((o === foe && o.alive) || o === mate) {
            stage.put(o, spot.x + (o === mate ? 110 : 0), spot.y, 0);
            // on its wheels, whatever it was about to do
            Object.assign(o, { z: 0, up: 0, flying: false, flips: 0 });
          } else if (o !== me) aside(o, k);
        stage.goes(0.05, hands, false);
      }
    };
    stage.loads(foe, 300);
    stage.loads(mate, 300);
    const at = Math.atan2(spot.y, spot.x);
    goesIn(at);
    const had = mate.load!.n;
    stays(1.2, points(at));
    expect(cannon().shot!.goal.v).toBe(foe);
    // whoever is under it sees it come
    expect(cannon().comes(foe)!.in).toBeGreaterThan(0.5);
    expect(cannon().dodges(foe)!.knows).toBe(true);
    while (me.taken) stays(0.05, points(at));
    expect(foe.alive).toBe(false);
    expect(mate.alive).toBe(true);
    expect(mate.load!.n).toBeLessThan(had);
    stage.goes(1.5, points(at));
    expect(me.load!.n).toBeGreaterThan(200);
  });

  it('brings home at once whoever has something on them and points there', () => {
    stage.loads(me, 300);
    const home = stage.game.bout!.home(me)!;
    const at = Math.atan2(home.y, home.x);
    goesIn(at);
    fired(points(at));
    expect(cannon().shot!.goal.is).toBe('home');
    lands(points(at));
    expect(Math.hypot(me.x - home.x, me.y - home.y)).toBeLessThan(120);
  });

  it('sinks into the ground after that, and the next one comes up where nobody is any more', () => {
    goesIn(-Math.PI / 2);
    fired(points(-Math.PI / 2));
    stage.goes(2.4, still);
    expect(cannon().does).toBe('away');
    expect(bases()).toBe(0);
    // somebody dug a hole there meanwhile, and somebody else stands in it
    stage.game.digs(10, 5, 0, 30);
    const { game } = stage;
    let least = Infinity;
    for (let t = 0; t < 12 && cannon().does !== 'waits'; t += 0.05) {
      if (cannon().does === 'away') stage.put(me, 30, 0, 0);
      stage.goes(0.05, still);
      if (cannon().does === 'rises') least = Math.min(least, Math.hypot(me.x, me.y));
    }
    expect(cannon().does).toBe('waits');
    expect(least).toBeGreaterThan(80);
    expect(bases()).toBe(1);
    expect(Math.abs(game.world.land.height(10, 5))).toBeLessThan(1);
  });

  it('is used by those nobody drives if they mean to, in its turn, not at first nor by mistake', () => {
    const { game } = stage;
    stage.has(1 - foe.team, 4000);
    stage.frees(foe);
    expect(cannon().offers(foe)).toBeNull();
    const into = (): void => {
      for (const [k, o] of game.vehicles.entries()) if (o !== foe) aside(o, k);
      stage.goes(0.05, still, false);
    };
    stage.put(foe, 0, 190, -Math.PI / 2, 420);
    for (let t = 0; t < 0.4; t += 0.05) into();
    expect(foe.taken).toBeNull();
    game.race.clock = 30;
    expect(cannon().offers(foe)!.cubes).toBeGreaterThan(100);
    const yields = vi.spyOn(game.bout!.stage, 'yields');
    for (const turn of [false, true]) {
      yields.mockReturnValue(turn);
      stage.put(foe, 0, 190, -Math.PI / 2, 420);
      for (let t = 0; t < 0.4 && !foe.taken; t += 0.05) into();
      expect(foe.taken).toBe(turn ? cannon() : null);
    }
    yields.mockRestore();
    // and the others of that side leave it alone for a good while
    for (let t = 0; t < 3 && !cannon().shot; t += 0.05) into();
    cannon().does = 'waits';
    const mate = game.vehicles.find((v) => v !== foe && v.team === foe.team)!;
    game.race.clock += 12;
    stage.frees(mate);
    expect(cannon().offers(mate)).toBeNull();
    game.race.clock += 20;
    expect(cannon().offers(mate)).not.toBeNull();
  });

  it('takes nobody any more once the round is over', () => {
    stage.game.bout!.over = true;
    stage.put(me, 0, 190, -Math.PI / 2, 420);
    stage.goes(0.4, points(-Math.PI / 2));
    expect(me.taken).toBeNull();
  });
});

it('is not there if nothing is to change in the middle of a round, but for friends it is', () => {
  const { game } = blankGame('bruiser', undefined, 'arena');
  game.changes = false;
  const there = (): number => {
    let n = 0;
    game.world.near(0, 0, 90, () => n++);
    return n;
  };
  game.lineUp('bruiser');
  expect([game.bout!.wonder, there()]).toEqual([null, 0]);
  // they all have to have the same round, whatever the address on one of their phones says
  game.lineUp(party(['bruiser', 'mule']));
  expect([(game.bout!.wonder as Cannon).does, there()]).toEqual(['waits', 1]);
});
