import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Horse, Horses } from './horses';
import type { Pair } from './pair';
import { alone, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';
import type { Wheel } from './wheel';

const still = (): Partial<Controls> => ({});

describe('the horses of the fair’s carousels', () => {
  let stage: Stage;
  let me: Vehicle;
  beforeAll(() => {
    stage = alone('bruiser', 'fair');
  });
  beforeEach(() => {
    stage.again('bruiser');
    me = stage.game.me;
  });
  const all = (): Horses => (stage.game.bout!.great as Pair).second as Horses;
  /** Somebody drives into the first of them. */
  const rams = (v: Vehicle = me, speed = 320): Horses['rides'][number] => {
    const ride = all().rides[0]!;
    const { x, y } = ride.s;
    const from = Math.sign(x) * 260;
    stage.put(v, x - from, y, from < 0 ? Math.PI : 0, speed);
    for (let t = 0; t < 2 && ride.does === 'stands'; t += 1 / 60)
      stage.goes(1 / 60, () => (v === me ? { gas: 1, want: me.a } : {}), v);
    return ride;
  };
  /** One is right before somebody who drives at it. */
  const runs = (h: Horse, v: Vehicle = me): void => {
    const a = h.heads;
    stage.put(v, h.x - Math.cos(a) * 70, h.y - Math.sin(a) * 70, a, 460);
    stage.goes(0.4, () => (v === me ? { gas: 1, want: a } : {}), v);
  };

  it('leap out of it to all sides, eight of them, as somebody drives into it', () => {
    const n = me.load!.n;
    const { s, horses, does } = rams();
    expect(does).toBe('runs');
    expect(s.gone).toBe(true);
    expect(horses).toHaveLength(8);
    expect(horses.filter((h) => h.gilt)).toHaveLength(1);
    expect(all().hoard?.n).toBe(140);
    const [x, y] = [s.x, s.y];
    stage.goes(0.8, still);
    // far apart, and away from where it stood
    const ways = horses.map((h) => Math.atan2(h.y - y, h.x - x)).sort((a, b) => a - b);
    for (let i = 1; i < ways.length; i++) expect(ways[i]! - ways[i - 1]!).toBeGreaterThan(0.2);
    for (const h of horses) expect(Math.hypot(h.x - x, h.y - y)).toBeGreaterThan(150);
    // and what it was made of itself flies to whoever did that
    stage.goes(2, still);
    expect(me.load!.n).toBeGreaterThan(n + 60);
    expect(all().going).toBe(true);
  });

  it('leap right over whoever comes as fast as they can: nobody gets at one before all are out', () => {
    const { horses, s } = rams(me, 760);
    all().blown(s.x, s.y, 40, 60, me);
    stage.goes(0.45, () => ({ gas: 1, want: me.a, boost: true }));
    expect(horses).toHaveLength(8);
    expect(stage.game.deeds.of('catch')).toBe(0);
  });

  it('stays whole when somebody only leans on it', () => {
    const ride = all().rides[0]!;
    const { x, y } = ride.s;
    stage.put(me, x + (x < 0 ? 150 : -150), y, x < 0 ? Math.PI : 0, 40);
    stage.goes(1.5, () => ({ gas: 0.1, want: me.a }));
    expect(ride.does).toBe('stands');
    expect(ride.horses).toHaveLength(0);
  });

  it('are let out by those nobody drives only when it is the turn of that', () => {
    const { bout, vehicles } = stage.game;
    const foe = vehicles.find((v) => !v.driven)!;
    const opens = vi.spyOn(bout!.stage, 'opens', 'get').mockReturnValue(false);
    const [one, other] = all().rides;
    expect(all().rammed(foe, 500, one!.s)).toBe(false);
    all().hit(foe, one!.s);
    expect(one!.does).toBe('stands');
    // whoever drives has it fly apart whenever they like
    expect(all().rammed(me, 500, one!.s)).toBe(true);
    expect(one!.does).toBe('runs');
    opens.mockReturnValue(true);
    expect(all().rammed(foe, 500, other!.s)).toBe(true);
    opens.mockRestore();
  });

  it('run from whoever comes, and never off the pitch, into a home or into a thing', () => {
    const { arena } = stage.game.bout!;
    const { horses } = rams();
    const been = new Map(horses.map((h) => [h, 0]));
    const at = new Map(horses.map((h) => [h, [h.x, h.y] as const]));
    let inside = 0;
    for (let t = 0; t < 12; t += 0.1) {
      stage.goes(0.1, () => {
        const h = horses.at(-1);
        return h ? { gas: 0.25, want: Math.atan2(h.y - me.y, h.x - me.x) } : {};
      });
      for (const h of horses) {
        const [x, y] = at.get(h)!;
        been.set(h, been.get(h)! + Math.hypot(h.x - x, h.y - y));
        at.set(h, [h.x, h.y]);
        expect(arena.inside(h.x, h.y)).toBeGreaterThan(30);
        for (const d of arena.homes) expect(Math.hypot(h.x - d.x, h.y - d.y)).toBeGreaterThan(d.r);
        stage.game.world.near(h.x, h.y, 200, (s) => {
          const { x0, x1, y0, y1 } = s.floor;
          const over = h.x > x0 && h.x < x1 && h.y > y0 && h.y < y1;
          if (over && s.model.kind.hold === 'fixed' && h.z < s.top - 20) inside++;
        });
      }
    }
    for (const [h, far] of been) if (horses.includes(h)) expect(far).toBeGreaterThan(900);
    expect(inside).toBeLessThan(12);
  });

  it('come together again when nobody is near', () => {
    const { horses } = rams();
    stage.goes(1.2, () => ({ gas: 1, want: 0 }));
    // whoever that was is gone
    stage.put(me, 0, -1200, 0);
    const n = horses.length;
    const wide = (): number => {
      const [x, y] = [0, 1].map((k) => horses.reduce((m, h) => m + (k ? h.y : h.x), 0) / n);
      return Math.max(...horses.map((h) => Math.hypot(h.x - x!, h.y - y!)));
    };
    const was = wide();
    stage.goes(7, still);
    expect(horses).toHaveLength(n);
    expect(wide()).toBeLessThan(was * 0.8);
  });

  it('are whoever’s runs them down, and one after another is worth more', () => {
    const { game } = stage;
    const { horses } = rams();
    stage.goes(3.4, still);
    while (me.load!.n) me.load!.loses(me.load!.n - 1);
    // three of them, all others far off, or one rolls into the next one on the way, and none in a leap
    const some = horses.filter((h) => !h.gilt).slice(0, 3);
    const got: number[] = [];
    for (const [k, h] of some.entries()) {
      for (const o of horses) Object.assign(o, { x: 0, y: 1100 });
      Object.assign(h, { x: k * 500 - 500, y: -900 });
      h.hops(h.heads, 60, 30, 0.5, 0);
      const n = game.bout!.gets[game.who(me)]!;
      runs(h);
      expect(horses).not.toContain(h);
      stage.goes(1.2, still);
      got.push(game.bout!.gets[game.who(me)]! - n);
    }
    expect(got[0]).toBeGreaterThan(some[0]!.worth * 0.7);
    expect(got[2]).toBeGreaterThan(some[2]!.worth * 2.5);
    expect(game.deeds.of('catch')).toBe(3);
  });

  it('are run down in the middle of a hop too, but not of a leap', () => {
    const { horses } = rams();
    stage.goes(1.4, still);
    const [low, high] = [horses[0]!, horses[1]!];
    for (const [h, up] of [
      [low, 30],
      [high, 120],
    ] as const) {
      stage.put(me, 0, -1200, 0);
      h.hops(h.heads, 0, up, 0.5, 0);
      stage.goes(0.2, still);
      expect(h.z).toBeGreaterThan(up * 0.8);
      stage.put(me, h.x, h.y, 0, 300);
      stage.goes(1 / 60, still);
    }
    expect(horses).not.toContain(low);
    expect(horses).toContain(high);
  });

  it('burst in a blast, and are theirs who set that off', () => {
    const { horses } = rams();
    stage.goes(1.4, still);
    const { deeds } = stage.game;
    const [h, n] = [horses[0]!, deeds.of('catch')];
    all().blown(h.x + 10, h.y, h.z + 20, 30, me);
    expect(horses).not.toContain(h);
    expect(deeds.of('catch')).toBe(n + 1);
  });

  it('burst under the giant wheel, and are theirs who pushed that', () => {
    const { game } = stage;
    const { horses } = rams();
    const wheel = (game.bout!.great as Pair).first as Wheel;
    // (that one was not told of what happened to the carousel)
    expect(wheel.going).toBe(false);
    stage.put(me, wheel.x - 60, wheel.y, 0, 560);
    expect(wheel.rammed(me, 560, wheel.s)).toBe(true);
    stage.goes(0.3, still);
    const h = horses[0]!;
    const n = game.deeds.of('catch');
    stage.put(me, 0, -1200, 0);
    // it is right in its way
    const { x, y, vx, vy } = wheel;
    Object.assign(h, { x: x + vx * 0.2, y: y + vy * 0.2, vx: 0, vy: 0 });
    stage.goes(0.3, still);
    expect(horses).not.toContain(h);
    expect(game.deeds.of('catch')).toBeGreaterThan(n);
  });

  it('are tired after a while and anybody’s, and later the next carousel comes down', () => {
    const { world } = stage.game;
    const ride = rams();
    const was = ride.s;
    stage.goes(19, still);
    expect(ride.horses).toHaveLength(0);
    expect(ride.does).toBe('away');
    expect(all().hoard).toBeNull();
    // (it comes down on nobody)
    for (let t = 0; t < 18; t += 0.5) {
      stage.put(me, was.x, was.y, 0);
      stage.goes(0.5, still);
    }
    expect(ride.does).toBe('away');
    stage.put(me, 0, 1200, 0);
    stage.goes(5, still);
    expect(ride.does).toBe('stands');
    expect(ride.s).not.toBe(was);
    expect([ride.s.x, ride.s.y]).toEqual([was.x, was.y]);
    expect(world.rides).toContain(ride.s);
    // and that one goes the same way
    expect(rams().horses).toHaveLength(8);
  });

  it('are run after by those nobody drives, no more than two of a side and none by two of them', () => {
    const { game } = stage;
    rams();
    stage.goes(1.2, still);
    const it = all();
    const [x, y] = [it.rides[0]!.s.x, it.rides[0]!.s.y];
    for (const team of [0, 1]) {
      const side = game.vehicles.filter((v) => v.team === team && !v.driven);
      const offers = side.map((v, k) => {
        stage.put(v, x * 0.8 + k * 30, y * 0.8, 0);
        return it.offers(v);
      });
      expect(offers.filter(Boolean)).toHaveLength(2);
      const [a, b] = offers.filter((o) => o !== null);
      expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeGreaterThan(20);
    }
  });

  it('are let out by those nobody drives too, but not at first', () => {
    const { game } = stage;
    const wants = (): boolean =>
      game.vehicles.some((v) => !v.driven && v.team !== me.team && all().offers(v) !== null);
    let clock = 0;
    for (; clock < 70 && !wants(); clock += 0.5) {
      stage.put(me, 0, 0, 0);
      stage.goes(0.5, still);
    }
    // (this clock is slower than that of the game)
    expect(clock).toBeGreaterThan(20);
    expect(clock).toBeLessThan(70);
  });
});
