import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Solid } from '../world/solid';
import { CHARACTERS } from './characters';
import { MAKES } from './garage';
import { alone, aside, foeOf, type Stage } from './testing';
import { Thieves } from './thieves';
import { idle, type Vehicle } from './vehicle';

/** What one of those that nobody drives is at, as it keeps that to itself. */
interface Mindful {
  goal: { kind: string; s?: Solid; v?: Vehicle } | null;
  next: number;
  thinks: (v: Vehicle) => Mindful['goal'];
}

describe('those that nobody drives in an arena', () => {
  let stage: Stage;
  let foe: Vehicle;
  let mind: Mindful;
  let hut: Solid;
  beforeAll(() => {
    stage = alone('bruiser', 'lake');
    const { game } = stage;
    foe = game.vehicles.find((v) => v.team !== game.me.team && v.name !== 'mech')!;
    const { drivers } = game as unknown as { drivers: Mindful[] };
    mind = drivers[game.vehicles.indexOf(foe)]!;
    game.world.near(0, 0, 4000, (s) => {
      if (s.model.name === 'igloo' && s.x < 0) hut = s;
    });
  });
  /** So many seconds with nobody else about, and what it does in them. */
  const goes = (seconds: number, does: () => void): void => {
    const { game } = stage;
    for (let i = 0; i < seconds * 104; i++) {
      for (const [k, v] of game.vehicles.entries()) if (v !== foe) aside(v, k);
      foe.special = null;
      game.step(idle());
      does();
    }
  };
  const off = (): number => Math.hypot(foe.x - hut.x, foe.y - hut.y);

  it('drives on through what is hollow, and does not go round and round in it', () => {
    stage.put(foe, hut.x + 420, hut.y, Math.PI, 380);
    foe.z = 0;
    mind.goal = { kind: 'thing', s: hut };
    mind.next = stage.game.time + 0.3;
    let [least, inside, long] = [Infinity, 0, 0];
    goes(7, () => {
      least = Math.min(least, off());
      inside = off() < 90 ? inside + 1 / 104 : 0;
      long = Math.max(long, inside);
    });
    // it was there, and never for long
    expect(least).toBeLessThan(60);
    expect(long).toBeLessThan(2);
  });

  it('leaves alone for a while what it has got nothing out of', () => {
    const { game } = stage;
    const at = (): boolean => mind.goal?.kind === 'thing' && mind.goal.s === hut;
    let mine = 0;
    // kept right beside it, it has had enough after some seconds
    goes(3.4, () => {
      stage.put(foe, hut.x + 120, hut.y, 0);
      foe.z = 0;
      if (mine < 0.1) [mind.goal, mind.next] = [{ kind: 'thing', s: hut }, game.time + 3];
      mine += 1 / 104;
    });
    expect(at()).toBe(false);
    let again = false;
    goes(8, () => {
      again ||= at();
    });
    expect(again).toBe(false);
  });
});

describe('what those that nobody drives are like', () => {
  it('all of them have a way of their own to play', () => {
    const ways = MAKES.map((m) => JSON.stringify(CHARACTERS[m]));
    expect(ways.every(Boolean)).toBe(true);
    expect(new Set(ways).size).toBe(MAKES.length);
  });

  it('what another one of the side is on its way to is taken, and what it is after itself is not', () => {
    const thieves = new Thieves();
    thieves.goes(2, null, { x: 100, y: 50 });
    const all = (): boolean => true;
    expect(thieves.taken(1, 110, 60, all)).toBe(true);
    expect(thieves.taken(2, 110, 60, all)).toBe(false);
    expect(thieves.taken(1, 200, 60, all)).toBe(false);
    expect(thieves.taken(1, 110, 60, (k) => k !== 2)).toBe(false);
    thieves.goes(2, null);
    expect(thieves.taken(1, 110, 60, all)).toBe(false);
  });
});

describe('two of them, and whoever drives', () => {
  const stage = alone('bruiser');
  // what anybody goes for who is there for nothing in particular (jobs.ts)
  stage.game.jobs = false;
  stage.again('bruiser');
  const { game, me } = stage;
  const { drivers } = game as unknown as { drivers: Mindful[] };
  const mate = game.vehicles.find((v) => v !== me && v.team === me.team)!;
  const foe = foeOf(game);
  const mindOf = (v: Vehicle): Mindful => drivers[game.vehicles.indexOf(v)]!;
  /** Where something stands that is worth going for. */
  const places: [number, number][] = [];
  game.world.near(0, 0, 1700, (s) => {
    const near = places.some(([x, y]) => Math.hypot(s.x - x, s.y - y) < 160);
    if (!near && !game.bout!.rim(s) && game.bout!.scrap.worth(s) > 130) places.push([s.x, s.y]);
  });

  it('nose to nose and neither gets on, they let go of each other', () => {
    const mind = mindOf(foe);
    let other = false;
    for (let i = 0; i < 2.5 * 120; i++) {
      for (const [k, v] of game.vehicles.entries()) if (v !== foe && v !== mate) aside(v, k);
      stage.put(foe, 0, 900, 0);
      stage.put(mate, 50, 900, Math.PI);
      foe.special = mate.special = null;
      if (i < 60) [mind.goal, mind.next] = [{ kind: 'foe', v: mate }, game.time + 1.8];
      game.step(idle());
      other = !(mind.goal?.kind === 'foe' && mind.goal.v === mate);
    }
    expect(other).toBe(true);
  });

  it('a mate leaves what is big to whoever drives, if they are nearer to it', () => {
    const big: Solid[] = [];
    game.world.near(0, 0, 1500, (s) => {
      if (s.model.kind.hold === 'fixed' && !game.bout!.rim(s) && game.bout!.scrap.worth(s) > 90)
        big.push(s);
    });
    expect(big.length).toBeGreaterThan(3);
    /** How many of them it goes for from beside them, with whoever drives that near. */
    const goes = (near: number): number => {
      let n = 0;
      for (const s of big) {
        for (const [k, v] of game.vehicles.entries()) aside(v, k);
        stage.put(me, s.x + near, s.y, Math.PI);
        stage.put(mate, s.x, s.y - 300, Math.PI / 2, 200);
        mindOf(mate).goal = null;
        const goal = mindOf(mate).thinks(mate);
        n += Number(goal?.kind === 'thing' && goal.s === s);
      }
      return n;
    };
    const mine = goes(200);
    expect(mine).toBeLessThan(goes(900));
  });

  it('goes for somebody with something out of a crate, not because its own trick is ready', () => {
    // not the one it has just been nose to nose with: it has had enough of that one for now
    const other = game.vehicles.findLast((v) => v !== me && v !== mate && v.team === me.team)!;
    /** In what part of the pitch it leaves what stands there for somebody with a lot on. */
    const goes = (armed: boolean): number => {
      let foes = 0;
      for (const [x, y] of places) {
        for (const [k, v] of game.vehicles.entries()) aside(v, k);
        stage.put(foe, x, y - 240, Math.PI / 2, 200);
        stage.put(other, x + 150, y - 240, 0, 200);
        for (const v of [foe, other]) while (v.load!.n) v.load!.loses(0);
        stage.loads(other, 400);
        foe.boost = 0.2;
        foe.special = null;
        if (armed) game.arms.give(foe, 'missile', 1);
        game.bout!.tricks.gives(foe, 1);
        mindOf(foe).goal = null;
        foes += Number(mindOf(foe).thinks(foe)?.kind === 'foe');
      }
      foe.special = null;
      return foes / places.length;
    };
    expect(goes(true)).toBeGreaterThan(goes(false) + 0.3);
    expect(goes(false)).toBeLessThan(0.35);
  });

  it('does not go for a rocket that does not give way to it now', () => {
    const { game, put } = alone('bruiser', 'moon');
    const { scrap, stage: turns } = game.bout!;
    const { drivers } = game as unknown as { drivers: Mindful[] };
    const k = game.vehicles.findIndex((v) => !v.driven);
    const v = game.vehicles[k]!;
    put(v, -300, 0, 0);
    const asks = vi.spyOn(scrap, 'worth');
    const yields = vi.spyOn(turns, 'yields');
    /** Whether it so much as asks what that is worth. */
    const thinksOf = (may: boolean): boolean => {
      asks.mockClear();
      yields.mockReturnValue(may);
      drivers[k]!.thinks(v);
      return asks.mock.calls.some(([s]) => s.model.kind.launches === 'one');
    };
    expect([thinksOf(false), thinksOf(true)]).toEqual([false, true]);
  });

  it('one with a lot on brings it home, whatever else there is to be had', () => {
    expect(places.length).toBeGreaterThan(8);
    /** In what part of the pitch it goes home with so many on, with somebody to go for there as well. */
    const goes = (n: number): number => {
      let homes = 0;
      for (const [x, y] of places) {
        for (const [k, v] of game.vehicles.entries()) aside(v, k);
        stage.put(foe, x, y - 240, Math.PI / 2, 200);
        stage.put(mate, x + 200, y - 100, 0, 200);
        for (const v of [foe, mate]) while (v.load!.n) v.load!.loses(0);
        stage.loads(foe, n);
        stage.loads(mate, 200);
        mindOf(foe).goal = null;
        homes += Number(mindOf(foe).thinks(foe)?.kind === 'home');
      }
      return homes / places.length;
    };
    const [few, much] = [goes(150), goes(1600)];
    expect(few).toBeLessThan(0.5);
    expect(much).toBeGreaterThan(0.8);
  });
});
