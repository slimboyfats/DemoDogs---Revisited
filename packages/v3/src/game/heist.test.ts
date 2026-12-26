import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Heist } from './heist';
import type { Pair } from './pair';
import type { Car, Train } from './rails';
import { alone, blankGame, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

const still = (): Partial<Controls> => ({});
const ahead =
  (want: number, boost = false) =>
  (): Partial<Controls> => ({ gas: 1, want, boost });

describe('the gold trains of the canyon', () => {
  let stage: Stage;
  let me: Vehicle;
  let foe: Vehicle;
  beforeAll(() => {
    stage = alone('bruiser', 'gulch');
  });
  beforeEach(() => {
    stage.again('bruiser');
    me = stage.game.me;
    foe = stage.game.vehicles.find((v) => v.team !== me.team)!;
  });
  const heist = (): Heist => (stage.game.bout!.great as Pair).second as Heist;
  /** The one that runs down the map, east of the middle. */
  const train = (): Train => heist().all.find((t) => t.dy > 0)!;
  const wagons = (): Car[] => train().cars.filter((c) => c.kind === 'wagon');
  const engine = (): Car => train().cars[0]!;
  /** Right into the side of one of them, from the east. */
  const rams = (c: Car, speed: number, boost = false): void => {
    stage.put(me, c.x + 105, c.y, Math.PI, speed);
    if (boost) me.boost = 1;
    stage.goes(0.3, ahead(Math.PI, boost));
  };
  /** Somebody else stands before it, so far on, until it is there. */
  const waits = (v: Vehicle, far: number): void => {
    const e = engine();
    const y = e.y + e.half + far;
    stage.goes((far - 80) / 290, () => {
      stage.put(v, e.x, y, 0);
      return {};
    });
    stage.goes(0.6, still, false);
  };
  /** Off it goes, and is as fast as it gets. */
  const runs = (): void => {
    rams(train().cars[1]!, 200);
    expect(train().does).toBe('runs');
    stage.put(me, 0, 1500, 0);
    stage.goes(1.8, still);
    expect(train().v).toBe(290);
  };

  it('stand in each half with their gold, one turned the other way round, and stay there', () => {
    const [a, b] = heist().all;
    expect(a!.cars.map((c) => c.kind)).toEqual(['engine', 'tender', ...Array(5).fill('wagon')]);
    stage.goes(3, still);
    for (const [i, c] of a!.cars.entries())
      expect([c.x, c.y]).toEqual([-b!.cars[i]!.x, -b!.cars[i]!.y]);
    expect([a!.does, b!.does]).toEqual(['waits', 'waits']);
    // two of the wagons are out of the tunnel
    expect(wagons().filter((c) => c.s - c.half > 0).length).toBe(2);
  });

  it('goes to pieces wagon by wagon, and the gold is whoever rammed it', () => {
    const [first] = wagons();
    rams(first!, 330);
    expect(train().does).toBe('runs');
    expect(train().whose).toBe(stage.game.vehicles.indexOf(me));
    expect(wagons().length).toBe(4);
    expect(stage.game.deeds.of('rob')).toBe(1);
    stage.goes(1.5, still);
    expect(me.load!.n).toBeGreaterThan(200);
    expect(me.load!.n).toBeLessThan(420);
  });

  it('is not robbed by whoever only leans on it', () => {
    const [first] = wagons();
    stage.put(me, first!.x + 80, first!.y, Math.PI, 20);
    stage.goes(0.8, () => ({ gas: 0.15, want: Math.PI }));
    expect(wagons().length).toBe(5);
  });

  it('is a rock to those nobody drives, and to what they let go, as long as it is not its turn', () => {
    const yields = vi.spyOn(stage.game.bout!.stage, 'yields').mockReturnValue(false);
    const [first] = wagons();
    const rammed = (): void => {
      stage.put(foe, first!.x + 105, first!.y, Math.PI, 330);
      stage.goes(0.3, still, false);
    };
    rammed();
    heist().blown(first!.x, first!.y, 10, 40, foe);
    expect([train().does, wagons().length]).toEqual(['waits', 5]);
    yields.mockReturnValue(true);
    rammed();
    expect([train().does, wagons().length]).toEqual(['runs', 4]);
    yields.mockRestore();
  });

  it('closes up behind a wagon that is gone', () => {
    runs();
    const [, second, third] = wagons();
    const gap = second!.s - third!.s;
    rams(second!, 420);
    expect(wagons().length).toBe(4);
    expect(third!.late).toBe(true);
    stage.goes(1.5, still);
    expect(third!.late).toBe(false);
    expect(wagons()[0]!.s - third!.s).toBeCloseTo(gap, 1);
  });

  it('is no faster than one drives beside it, and gone in the tunnel at the other end', () => {
    runs();
    expect(train().v).toBeLessThan(me.spec.top);
    let clock = 0;
    for (; clock < 30 && train().does === 'runs'; clock += 0.5) stage.goes(0.5, still);
    expect(clock).toBeGreaterThan(12);
    expect(clock).toBeLessThan(22);
    expect(train().does).toBe('away');
  });

  it('runs over a foe of whoever set it off, and shoves their own mates out of its way', () => {
    runs();
    waits(foe, 260);
    expect(foe.alive).toBe(false);
    const mate = stage.game.vehicles.find((v) => v !== me && v.team === me.team)!;
    waits(mate, 260);
    expect(mate.alive).toBe(true);
    expect(Math.abs(mate.x - engine().x)).toBeGreaterThan(40);
  });

  it('is seen to come by whoever is in its way, and by nobody else', () => {
    runs();
    const e = engine();
    stage.put(foe, e.x + 10, e.y + e.half + 290, 0);
    expect(heist().comes(foe)?.in).toBeCloseTo(1, 1);
    expect(heist().dodges(foe)).not.toBeNull();
    // it leaves alone who set it off
    stage.put(me, e.x + 10, e.y + e.half + 290, 0);
    expect(heist().comes(me)).toBeNull();
    stage.put(foe, e.x + 200, e.y + e.half + 290, 0);
    expect(heist().comes(foe)).toBeNull();
  });

  it('comes off the rails when it is hit flat out in its side, and all behind it goes to pieces', () => {
    runs();
    const e = engine();
    stage.put(me, e.x + 200, e.y + 95, Math.PI, 500);
    me.boost = 1;
    stage.goes(0.45, ahead(Math.PI, true));
    expect(train().does).toBe('leaps');
    expect(Math.abs(e.x - 672)).toBeGreaterThan(4);
    let most = me.load!.n;
    for (let t = 0; t < 8 && train().does === 'leaps'; t += 0.5) {
      stage.goes(0.5, still);
      most = Math.max(most, me.load!.n);
    }
    expect(train().does).toBe('away');
    expect(train().cars).toEqual([]);
    stage.goes(1, still);
    // five wagons of it
    expect(me.load!.n).toBeGreaterThan(900);
  });

  it('comes off them by a blast as well, or goes up wagon by wagon', () => {
    const { game } = stage;
    const [first] = wagons();
    game.blast(first!.x + 40, first!.y, 10, 26, me);
    expect(wagons().length).toBe(4);
    expect(train().does).toBe('runs');
    stage.goes(2, still);
    game.blast(engine().x + 30, engine().y, 10, 26, me);
    expect(train().does).toBe('leaps');
  });

  it('is robbed by a pile thrown at it, from where one is', () => {
    const [, second] = wagons();
    const presses = (jump: boolean, seconds: number): void =>
      stage.goes(seconds, () => ({ gas: 1, want: Math.PI, jump }));
    stage.put(me, second!.x + 420, second!.y, Math.PI, 260);
    stage.loads(me, 240);
    presses(true, 0.04);
    presses(false, 0.1);
    presses(true, 0.04);
    presses(false, 0.4);
    expect(wagons().length).toBe(4);
    expect(train().does).toBe('runs');
    expect(me.x).toBeGreaterThan(second!.x + 120);
    stage.goes(2, still);
    // all of it is back, with what was in the wagon
    expect(me.load!.on).toBeGreaterThan(400);
  });

  it('comes again some time after it is gone, slowly, and stands where the last one stood', () => {
    const stood = engine().s;
    runs();
    for (let i = 0; i < 60 && train().does !== 'comes'; i++) stage.goes(0.5, still);
    expect(engine().s).toBeLessThan(0);
    for (let i = 0; i < 20 && train().does !== 'waits'; i++) stage.goes(0.5, still);
    expect(train().does).toBe('waits');
    expect(engine().s).toBeCloseTo(stood, 3);
    expect(wagons().length).toBe(5);
  });

  it('is as it was when a round begins anew', () => {
    runs();
    stage.again('mule');
    expect(heist().all.map((t) => [t.does, t.cars.length])).toEqual([
      ['waits', 7],
      ['waits', 7],
    ]);
  });

  it('stays in its shed if nothing is to change', () => {
    const { game } = blankGame('bruiser', undefined, 'gulch');
    game.changes = false;
    game.lineUp('bruiser');
    expect(game.bout!.great).toBe(game.bout!.wonder);
  });
});
