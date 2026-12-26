import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Burglar } from './burglar';
import { PRIZE } from './drops';
import type { Pair } from './pair';
import { alone, blankGame, type Stage } from './testing';
import { AT } from './twists';
import type { Controls, Vehicle } from './vehicle';

const still = (): Partial<Controls> => ({});

describe('the cat burglar of the moon base', () => {
  let stage: Stage;
  let me: Vehicle;
  beforeAll(() => {
    stage = alone('bruiser', 'moon');
    // (it waits until no golden bone is out)
    stage.game.bones = false;
  });
  beforeEach(() => {
    stage.again('bruiser');
    me = stage.game.me;
  });
  const burglar = (): Burglar => (stage.game.bout!.great as Pair).second as Burglar;
  /** Until it does that, or so many seconds have gone by. */
  const until = (does: Burglar['does'], most = 30): number => {
    let clock = 0;
    for (; clock < most && burglar().does !== does; clock += 0.1) stage.goes(0.1, still);
    return clock;
  };
  /** It hangs over the open ground, and stays there. */
  const hangs = (cubes = 600): Burglar => {
    until('robs');
    const it = burglar();
    Object.assign(it, { cubes, scared: 9 });
    it.saucer.puts(0, 1200, 80, 0);
    return it;
  };
  /** One leaps at it from so far off as soon as the button says so. */
  const leaps = (it: Burglar, far = 420, fast = 320): void => {
    it.saucer.puts(0, 1200, 80, 0);
    stage.put(me, -far, 1200, 0, fast);
    const { lives } = it;
    for (let t = 0; t < 3 && it.lives === lives; t += 1 / 60) {
      it.saucer.puts(0, 1200, 80, 0);
      stage.goes(1 / 60, (v) => ({ gas: 1, want: 0, jump: it.overhead(v) }));
    }
  };

  it('comes in over the rim, takes what lies under it, and makes off with that', () => {
    const it = burglar();
    expect(it.does).toBe('away');
    const { all } = stage.game.bout!.drops;
    const before = all.filter((p) => p.s.gone).length;
    expect(until('robs')).toBeLessThan(28);
    expect(it.cubes).toBeGreaterThanOrEqual(300);
    until('flees', 30);
    expect(it.cubes).toBeGreaterThan(500);
    expect(all.filter((p) => p.s.gone).length).toBeGreaterThan(before + 2);
    expect(it.hoard!.n).toBe(Math.round(it.cubes));
    until('away', 9);
    expect(it.hoard).toBeNull();
    expect(stage.game.bout!.great!.movers).toEqual([]);
  });

  it('takes whole houses, but none out of a home and nothing about the middle', () => {
    const { game } = stage;
    const takes = vi.spyOn(game.world, 'remove');
    until('robs');
    until('flees', 40);
    const took = takes.mock.calls.map(([s]) => s);
    takes.mockRestore();
    expect(new Set(took.map((s) => s.model.kind.hold))).toEqual(new Set(['fixed', 'loose']));
    for (const s of took) {
      expect(Math.hypot(s.x, s.y)).toBeGreaterThan(260);
      for (const h of game.bout!.arena.homes)
        expect(Math.hypot(s.x - h.x, s.y - h.y)).toBeGreaterThan(h.r);
    }
  });

  it('is struck by whoever leaps when the button says so, and they have half of it', () => {
    const it = hangs(600);
    leaps(it);
    expect(it.lives).toBe(1);
    expect(it.cubes).toBe(300);
    expect(stage.game.deeds.of('burgle')).toBe(1);
    stage.goes(2.5, still);
    expect(me.load!.n).toBeGreaterThan(220);
  });

  it('is got at from near and from far, however fast one goes', () => {
    for (const [far, fast] of [
      [180, 200],
      [260, 500],
      [420, 200],
      [560, 320],
      [700, 500],
    ] as const) {
      const it = hangs();
      leaps(it, far, fast);
      expect([far, fast, it.lives]).toEqual([far, fast, 1]);
      stage.again('bruiser');
      me = stage.game.me;
    }
  });

  it('does not say so to one who is too far off, goes another way or stands there', () => {
    const it = hangs();
    const { saucer } = it;
    stage.put(me, saucer.x - 420, saucer.y, 0, 320);
    expect(it.overhead(me)).toBe(true);
    stage.put(me, saucer.x - 420, saucer.y, 1.2, 320);
    expect(it.overhead(me)).toBe(false);
    stage.put(me, saucer.x - 1100, saucer.y, 0, 320);
    expect(it.overhead(me)).toBe(false);
    stage.put(me, saucer.x - 420, saucer.y, 0, 20);
    expect(it.overhead(me)).toBe(false);
  });

  it('draws whoever drives into its light up to itself, and they strike it', () => {
    const it = hangs();
    Object.assign(it, { scared: 0, next: 1e9 });
    stage.put(me, it.saucer.x + 20, it.saucer.y, 0);
    stage.goes(0.2, still);
    expect(me.taken).not.toBeNull();
    expect(me.z).toBeGreaterThan(10);
    stage.goes(0.8, still);
    expect(me.taken).toBeNull();
    expect(it.lives).toBe(1);
  });

  it('is down at once if somebody slams down on it out of the sky', () => {
    const it = hangs(600);
    stage.put(me, 60, 1200, 0);
    Object.assign(me, { z: 230, up: 230, flying: true, slams: 1, vz: -600 });
    stage.goes(0.3, still);
    expect(it.does).toBe('falls');
    // off it like off a trampoline
    expect(me.vz).toBeGreaterThan(-60);
    expect(me.slams).toBe(0);
  });

  it('comes down at the second blow, and all that was in it lies there', () => {
    const it = hangs(600);
    for (let i = 0; i < 2; i++) {
      // whoever strikes it is thrown off it, and has to be down again first
      while (me.flying) stage.goes(0.1, still);
      leaps(it);
    }
    expect(it.does).toBe('falls');
    expect(it.hoard).toBeNull();
    until('away', 4);
    expect(it.rain).not.toBeNull();
    expect(stage.game.bout!.gold).not.toBeNull();
    expect(stage.game.deeds.of('burgle')).toBe(2);
    // and it is not back at once
    stage.goes(12, still);
    expect(it.does).toBe('away');
    expect(it.rain).toBeNull();
  });

  it('is struck by a blast as well, but not by one that is nobody’s', () => {
    const it = hangs();
    const { x, y, z } = it.saucer;
    stage.game.blast(x, y, z + 20, 14, null);
    expect(it.lives).toBe(2);
    stage.game.blast(x, y, z + 20, 14, me);
    expect(it.lives).toBe(1);
    // two at once are one blow
    stage.game.blast(x, y, z + 20, 14, me);
    expect(it.lives).toBe(1);
  });

  it('comes once, while nothing else calls them, and never when there is no time left for it', () => {
    for (const world of ['moon', 'moon-solo'] as const) {
      const other = alone('bruiser', world);
      other.game.bones = false;
      other.again('bruiser');
      const { drops, great, twists } = other.game.bout!;
      const it = (great as Pair).second as Burglar;
      let times = 0;
      let was = it.does;
      while (!other.game.bout!.over) {
        other.goes(0.1, still);
        if (it.does === 'comes' && was === 'away') times++;
        if (it.calls) expect([drops.prize, twists.on]).toEqual([null, null]);
        if (it.going) expect(other.game.bout!.left).toBeGreaterThan(25);
        was = it.does;
      }
      expect(times).toBe(1);
    }
  });

  it('comes twice where there is more to follow, but not as something else is told', () => {
    for (const world of ['moon', 'moon-solo'] as const) {
      const other = alone('bruiser', world);
      other.game.calm = false;
      const { bout } = other.game;
      const it = (bout!.great as Pair).second as Burglar;
      const comes: number[] = [];
      let was = it.does;
      while (!bout!.over) {
        other.goes(0.1, still);
        if (it.does === 'comes' && was === 'away') comes.push(bout!.left);
        if (it.does !== 'away') expect(bout!.left).toBeGreaterThan(25);
        was = it.does;
      }
      expect(comes.length).toBeGreaterThan(0);
      expect(comes.length).toBeLessThan(3);
      const { rules } = bout!;
      for (const at of [...AT[rules], ...PRIZE.at[rules]])
        for (const c of comes) expect(c > at + 4 || c < at - 5).toBe(true);
    }
  });

  it('is not there at all if the arenas are to be as they were', () => {
    const { game } = blankGame('bruiser', undefined, 'moon');
    game.changes = false;
    game.lineUp('bruiser');
    game.begin(1);
    expect((game.bout!.great as Partial<Pair>).second).toBeUndefined();
  });
});
