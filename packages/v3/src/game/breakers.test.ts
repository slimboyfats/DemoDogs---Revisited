import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Breakers } from './breakers';
import type { Pair } from './pair';
import type { Ship } from './ship';
import { alone, blankGame, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

const still = (): Partial<Controls> => ({});
const ahead =
  (want: number, boost = false) =>
  (): Partial<Controls> => ({ gas: 1, want, boost });

describe('the icebreakers of the frozen lake', () => {
  let stage: Stage;
  let me: Vehicle;
  let foe: Vehicle;
  let mate: Vehicle;
  beforeAll(() => {
    stage = alone('bruiser', 'lake');
  });
  beforeEach(() => {
    stage.again('bruiser');
    me = stage.game.me;
    const others = stage.game.vehicles.filter((v) => v !== me);
    foe = others.find((v) => v.team !== me.team)!;
    mate = others.find((v) => v.team === me.team)!;
  });
  const ships = (): Breakers => (stage.game.bout!.great as Pair).second as Breakers;
  const ship = (): Ship => ships().all[0]!;
  /** Up on its bridge, and off, that way. */
  const sails = (want: number, seconds = 1): Ship => {
    const is = ship();
    const [x, y] = is.at(0, 150);
    stage.put(me, x, y, is.a - Math.PI / 2, 260);
    stage.goes(0.4, ahead(is.a - Math.PI / 2));
    expect(is.does).toBe('boards');
    stage.goes(0.55, still);
    expect(is.does).toBe('sails');
    if (seconds) stage.goes(seconds, () => ({ want }));
    return is;
  };
  /** On its wheels there, whatever it did just now. */
  const stands = (v: Vehicle, x: number, y: number, a: number, speed = 0): void => {
    stage.put(v, x, y, a, speed);
    Object.assign(v, { z: 0, up: 0, flying: false, flips: 0 });
  };
  /** Somebody stands so far before its bow, and so far off to the side, until it is there. */
  const waits = (v: Vehicle, off = 0): void => {
    const is = ships().all.find((o) => o.by === me)!;
    const [x, y] = is.at(420, off);
    const want = is.a;
    stage.goes(0.6, () => {
      stands(v, x, y, want + Math.PI / 2);
      return { want };
    });
    stage.goes(0.5, () => ({ want }), false);
  };

  it('lie as far from the one dome as from the other, and nothing breaks them', () => {
    const [a, b] = ships().all;
    const far = (o: Ship): number[] =>
      stage.game.bout!.arena.homes.map((h) => Math.round(Math.hypot(o.x - h.x, o.y - h.y)));
    expect(new Set([...far(a!), ...far(b!)]).size).toBe(1);
    expect(Math.cos(a!.a - b!.a)).toBeCloseTo(-1, 6);
    const { hull } = a!;
    stage.game.blast(a!.x, a!.y + 60, 20, 24, null);
    stage.goes(2, still);
    expect([a!.does, hull.gone]).toEqual(['waits', false]);
    // its panes may burst
    expect(hull.left / hull.model.count).toBeGreaterThan(0.9);
  });

  it('are not there where nothing is to change', () => {
    const { game } = blankGame('bruiser', undefined, 'lake');
    game.changes = false;
    game.lineUp('bruiser');
    game.begin(1);
    expect(game.bout!.great).toBe(game.bout!.wonder);
    const left: string[] = [];
    game.world.near(0, 0, 1e4, (s) => left.push(s.model.name));
    expect(left.filter((n) => /breaker/.test(n))).toEqual([]);
  });

  it('go where whoever drove into one points, as fast as they do', () => {
    const is = sails(0, 0);
    expect(me.taken).toBe(is);
    expect(stage.game.deeds.of('sail')).toBe(1);
    const want = is.a - 1.2;
    stage.goes(2, () => ({ want }));
    expect(Math.cos(is.a - want)).toBeGreaterThan(0.99);
    expect(is.v).toBeCloseTo(390, 0);
    // they stand on its bridge all the while
    expect(is.sees(me.x, me.y)[0]).toBeCloseTo(-66, 0);
    expect(me.z).toBe(93);
  });

  it('are as easy to steer with keys', () => {
    const is = sails(0, 0);
    const { a } = is;
    stage.goes(1.4, () => ({ steer: -1, want: null }));
    expect(a - is.a).toBeGreaterThan(0.9);
    const { a: now } = is;
    stage.goes(1, () => ({ steer: 1, want: null }));
    expect(is.a - now).toBeGreaterThan(0.3);
  });

  it('break the ice, and that freezes over again behind them', () => {
    const { game } = stage;
    const is = sails(ship().a, 0);
    const [x, y] = is.at(100);
    expect(game.world.height(x, y)).toBeGreaterThan(-1);
    stage.goes(1.2, () => ({ want: is.a }));
    expect(game.world.wet(x, y)).toBeGreaterThan(0);
    stage.goes(20, still);
    expect(game.world.height(x, y)).toBeGreaterThan(-1);
  });

  it('go through whatever stands in their way, and that is whose they are', () => {
    // there are huts near by
    const is = ship();
    let near: { x: number; y: number } | null = null;
    stage.game.world.near(is.x, is.y, 1200, (s) => {
      if (s.model.name.startsWith('icehut')) near ??= { x: s.x, y: s.y };
    });
    const { x, y } = near!;
    sails(0, 0);
    stage.goes(3.4, () => ({ want: Math.atan2(y - is.y, x - is.x) }));
    expect(me.load!.n).toBeGreaterThan(100);
  });

  it('run down a foe who is before the bow, and shove a mate out of the way', () => {
    sails(ship().a - 1.2);
    waits(foe);
    expect(foe.alive).toBe(false);
    waits(mate, 20);
    expect(mate.alive).toBe(true);
    const is = ships().all.find((o) => o.by === me)!;
    expect(Math.abs(is.sees(mate.x, mate.y)[1])).toBeGreaterThan(60);
  });

  it('are seen to come by whoever is in their way', () => {
    const is = sails(ship().a);
    const [x, y] = is.at(174 + 390);
    stage.put(foe, x, y, 0);
    expect(ships().comes(foe)?.in).toBeCloseTo(1, 1);
    expect(ships().dodges(foe)).not.toBeNull();
    stage.put(mate, x, y, 0);
    expect(ships().comes(mate)).toBeNull();
    const [u, v] = is.at(400, 200);
    stage.put(foe, u, v, 0);
    expect(ships().comes(foe)).toBeNull();
  });

  it('take a good piece out of the others’ planet, once', () => {
    const { bout } = stage.game;
    const p = bout!.planets[1 - me.team]!;
    for (let i = 0; i < 1500; i++) p.takes(p.x + 60, p.y, 40, 3 + (i % 5), i & 255);
    const had = p.n;
    const is = sails(0, 0);
    expect(ships().urges).toBe('Steer it into their planet');
    for (let t = 0; t < 8 && p.n === had; t += 0.25)
      stage.goes(0.25, () => ({ want: Math.atan2(p.y - is.y, p.x - is.x) }));
    const took = had - p.n;
    // that was it, so nobody has to be told any more
    expect([me.taken, ships().urges]).toEqual([is, null]);
    expect(took).toBeGreaterThan(300);
    expect(took).toBeLessThan(481);
    const { a } = is;
    stage.goes(1, () => ({ want: a }));
    // it goes on through without another
    expect(had - p.n).toBeLessThan(took + 40);
    expect(me.load!.n).toBeGreaterThan(took * 0.6);
  });

  it('lose some of their coal to whoever is fast enough at their side, and to a blast', () => {
    const is = sails(ship().a);
    const { boost } = me;
    const [x, y] = is.at(-20, 190);
    const at = is.a - 1.1;
    let hits = false;
    stands(foe, x, y, at, 620);
    stage.goes(
      0.5,
      () => {
        hits ||= boost - me.boost > 0.2;
        if (!hits) Object.assign(foe, { vx: Math.cos(at) * 620, vy: Math.sin(at) * 620, a: at });
        return { want: is.a };
      },
      false,
    );
    expect(hits).toBe(true);
    expect(foe.alive).toBe(true);
    stage.put(foe, 0, 0, 0);
    stage.goes(0.6, () => ({ want: is.a }));
    const { boost: left } = me;
    const [u, v] = is.at(60, 80);
    stage.game.blast(u, v, 10, 24, foe);
    expect(left - me.boost).toBeCloseTo(0.2, 5);
    // a mate's does nothing to them
    stage.goes(0.7, () => ({ want: is.a }));
    const { boost: then } = me;
    stage.game.blast(...is.at(60, 80), 10, 24, mate);
    expect(me.boost).toBe(then);
  });

  it('lose as much to a pile thrown at them, and nobody throws theirs from up there', () => {
    const is = sails(ship().a);
    const { throws } = stage.game.bout!;
    stage.loads(me, 200);
    expect(throws.may(me)).toBe(false);
    const { boost } = me;
    const [x, y] = is.at(40, 330);
    stands(foe, x, y, is.a - Math.PI / 2);
    stage.loads(foe, 200);
    throws.lets(foe);
    expect(foe.load!.out).not.toBeNull();
    let least = 1;
    stage.goes(
      0.5,
      () => {
        least = Math.min(least, me.boost);
        return { want: is.a };
      },
      false,
    );
    // half a second of coal, and a fifth of the tank
    expect(boost - least).toBeGreaterThan(0.22);
    expect(boost - least).toBeLessThan(0.3);
    expect(me.load!.n).toBe(200);
  });

  it('fling them off over the bow once their coal is burnt, and go down', () => {
    // there is nothing for a tank on the way
    for (const p of stage.game.bout!.pads.all) p.back = 1e9;
    const { a } = ship();
    const is = sails(a + Math.PI / 2, 0);
    const home = { x: is.x, y: is.y };
    let on = 0;
    for (; on < 14 && me.taken; on += 0.1) stage.goes(0.1, () => ({ want: a + 2.4 }));
    // the game's own time goes a little faster
    expect(on * 1.15).toBeGreaterThan(8.5);
    expect(on * 1.15).toBeLessThan(9.5);
    expect(me.flying).toBe(true);
    expect(me.speed).toBeGreaterThan(400);
    expect(me.boost).toBeGreaterThanOrEqual(0.5);
    expect(is.does).toBe('sinks');
    stage.goes(2.6, still);
    expect(is.does).toBe('away');
    expect(me.alive).toBe(true);
    // and the next one comes up where it lay
    stage.goes(15, still);
    expect(is.does).toBe('waits');
    expect(Math.hypot(is.x - is.home.x, is.y - is.home.y)).toBe(0);
    expect(Math.hypot(is.x - home.x, is.y - home.y)).toBeLessThan(60);
    expect(is.hull.gone).toBe(false);
  });

  it('go on for longer with one of the great cans, but not for ever', () => {
    const { a } = ship();
    sails(a + Math.PI / 2, 0);
    let on = 0;
    for (; on < 20 && me.taken; on += 0.1) {
      stage.goes(0.1, () => ({ want: a + 2.4 }));
      if (me.taken) me.boost = 1;
    }
    expect(on * 1.15).toBeGreaterThan(12);
    expect(on * 1.15).toBeLessThan(13.5);
  });

  it('are left by whoever presses JUMP, and burn their coal faster with BOOST', () => {
    const { a } = ship();
    const is = sails(a, 0);
    const at = me.boost;
    stage.goes(1, () => ({ want: a }));
    const slow = at - me.boost;
    const then = me.boost;
    stage.goes(1, () => ({ want: a, boost: true }));
    expect((then - me.boost) / slow).toBeCloseTo(1.7, 1);
    expect(is.v).toBeGreaterThan(480);
    stage.goes(0.1, () => ({ want: a, jump: true }));
    expect(me.taken).toBeNull();
    expect(is.does).toBe('sinks');
  });

  it('go about before the boards whatever whoever steers them wants', () => {
    const { arena } = stage.game.bout!;
    const is = ship();
    const out = Math.atan2(is.y, is.x);
    sails(out, 0);
    for (let t = 0; t < 8 && me.taken; t += 0.1) {
      stage.goes(0.1, () => ({ want: out, boost: true }));
      expect(arena.inside(is.x, is.y)).toBeGreaterThan(130);
      expect(arena.inside(...is.at(174))).toBeGreaterThan(-10);
    }
  });

  it('are taken and steered into the others’ planet by those nobody drives, turn about', () => {
    const { game } = stage;
    const { bout } = game;
    const all = ships();
    stage.frees(foe);
    // not at first, and not for having touched it
    expect(all.offers(foe)).toBeNull();
    expect(all.rammed(foe, 300, all.all[0]!.hull)).toBe(false);
    stage.goes(23, still);
    expect(all.offers(foe)!.cubes).toBeGreaterThan(100);
    const mine = bout!.planets[me.team]!;
    for (let i = 0; i < 1500; i++) mine.takes(mine.x + 60, mine.y, 40, 3 + (i % 5), i & 255);
    const had = mine.n;
    const other = ship();
    stage.put(foe, other.x + 300, other.y, Math.PI);
    all.offers(foe);
    expect(all.rammed(foe, 300, other.hull)).toBe(true);
    stage.put(me, 0, 1900, 0);
    stage.goes(9, still, foe);
    expect(had - mine.n).toBeGreaterThan(100);
    // and now it is the others' turn
    stage.goes(20, still);
    const fair = (v: Vehicle): number => {
      stage.frees(v);
      return all.offers(v)?.cubes ?? 0;
    };
    expect(fair(mate)).toBeGreaterThan(fair(foe));
  });
});
