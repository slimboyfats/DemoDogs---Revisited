import { beforeAll, describe, expect, it } from 'vitest';
import type { Leash } from './leash';
import { alone, aside, blankGame, foeOf, party, type Stage } from './testing';
import { idle, type Vehicle } from './vehicle';

let stage: Stage;
beforeAll(() => {
  stage = alone();
});

const on = (v: Vehicle = stage.me): Leash | null => stage.game.bout!.leashes!.of(v);
/** The one of the driver's side that keeps by them. */
function wing(): Vehicle {
  const { game, me } = stage;
  const is = (): Vehicle | undefined => game.vehicles.find((_, i) => game.bout!.wings.of(i) === me);
  // (nobody has been sent there yet as the lights go green)
  for (let i = 0; i < 4 && !is(); i++) game.step(idle());
  return is()!;
}

/** So many seconds on, whoever drives standing on the open lawn, or at that place, and the mate so far beside them,
 * both of them going on that fast; all others are aside but whoever is named. */
function goes(
  seconds: number,
  off = 200,
  fast = 0,
  others: readonly Vehicle[] = [],
  [x0, y0]: readonly [number, number] = [-600, 700],
): void {
  const { game, me } = stage;
  const mate = wing() ?? game.vehicles.find((v) => v.team === me.team && v !== me)!;
  const from = game.time;
  for (const till = from + seconds - 1e-6; game.time < till;) {
    for (const [k, v] of game.vehicles.entries()) {
      if (v === me || v === mate || others.includes(v)) continue;
      aside(v, k);
      game.bout!.tricks.gives(v, 0);
    }
    const x = x0 + (game.time - from) * fast;
    for (const [v, y] of [
      [me, y0],
      [mate, y0 + off],
    ] as const) {
      Object.assign(v, { x, y, a: 0, vx: fast, vy: 0, spin: 0, ahead: fast, special: null });
      // (one that gets nowhere hops, and the line holds only so high up)
      if (v === mate) Object.assign(v, { z: game.world.surface(x, y), vz: 0 });
      game.bout!.tricks.gives(v, 0);
    }
    game.step(idle());
  }
}

/** The two are on one leash. */
function tied(): Vehicle {
  stage.again('bruiser');
  goes(0.6);
  expect(on()).toMatchObject({ by: stage.me, mate: wing() });
  return wing();
}

describe('the leash between whoever drives and a mate', () => {
  it('is there as soon as one is near, and off once they are too far from one another', () => {
    const mate = tied();
    expect(on(mate)).toBe(on());
    goes(0.2, 640);
    expect(on()).toBeNull();
    // and there it is again a moment after they are together
    goes(0.6);
    expect(on()).toBeNull();
    goes(1.2);
    expect(on()?.mate).toBe(mate);
  });

  it('comes off for a mate that goes and fetches the golden bone, and that is for whoever drives', () => {
    const mate = tied();
    const { game, me } = stage;
    const foe = foeOf(game);
    const bone = game.bout!.bone!;
    const has = (v: Vehicle): boolean => {
      Object.assign(bone, { state: 'held', holder: v, t: 9, age: 1 });
      return bone.holder === v;
    };
    Object.assign(foe, { x: me.x + 150, y: me.y + 640, a: 1.5, vx: 0, vy: 0, safe: 0 });
    has(foe);
    for (let i = 0; i < 4 * 120 && bone.holder !== me; i++) {
      for (const [k, v] of game.vehicles.entries()) {
        if (v !== me && v !== mate && v !== foe) aside(v, k);
        if (v === me) Object.assign(v, { vx: 0, vy: 0 });
        if (v === foe) Object.assign(v, { vx: 0, vy: 0, special: null });
        game.bout!.tricks.gives(v, 0);
      }
      game.step(idle());
    }
    expect(bone.holder).toBe(me);
    expect(on()).toBeNull();
  });

  it('lets go of whoever drives up on a road of their own blocks', () => {
    tied();
    const { me, game } = stage;
    const { x, y } = me;
    me.road = { x, y, z: 60, c: 1, s: 0, way: 0, lifts: 0, high: 60, on: true };
    game.bout!.leashes!.step(1 / 120);
    expect(on()).toBeNull();
    me.road = null;
  });

  it('has all that the mate gets run along it to whoever drives', () => {
    const mate = tied();
    const { me } = stage;
    const had = me.load!.n + mate.load!.n;
    stage.loads(mate, 90);
    goes(1);
    expect(me.load!.n).toBeGreaterThan(20);
    goes(4);
    expect(mate.load!.n).toBeLessThan(6);
    expect(me.load!.n + mate.load!.n).toBe(had + 90);
  });

  it('has no click for what a mate sends, only for what whoever drives gets hold of themselves', () => {
    const mate = tied();
    const { game, me } = stage;
    const clicks = (): number => game.noises.filter(({ what }) => what === 'stick').length;
    stage.loads(mate, 60);
    const had = me.load!.n;
    game.noises.length = 0;
    goes(2);
    expect(me.load!.n).toBeGreaterThan(had + 40);
    expect(clicks()).toBe(0);
    game.bout!.got(me, game.who(me), -1);
    expect(clicks()).toBe(1);
  });

  it('has somebody of the others go head over heels who drives into it, and lose what flies to one', () => {
    tied();
    const { me, game } = stage;
    const foe = foeOf(game);
    while (foe.load!.n) foe.load!.loses(foe.load!.n - 1);
    stage.loads(foe, 300);
    const had = me.load!.n;
    stage.put(foe, me.x + 160, me.y + 100, Math.PI, 420);
    foe.a = Math.PI;
    let up = 0;
    for (let i = 0; i < 12; i++) {
      goes(0.05, 200, 0, [foe]);
      up = Math.max(up, foe.up);
    }
    expect(foe.load!.n).toBeLessThan(240);
    expect(up).toBeGreaterThan(20);
    // not twice in a row
    expect(game.bout!.leashes!.spares(foe)).toBe(true);
    goes(1.6);
    expect(me.load!.n).toBeGreaterThan(had + 60);
  });

  it('is gone over by whoever is up in the air, and by those who are with one', () => {
    tied();
    const { me, game } = stage;
    const foe = foeOf(game);
    stage.loads(foe, 200);
    const n = foe.load!.n;
    stage.put(foe, me.x + 120, me.y + 100, Math.PI, 420);
    for (let i = 0; i < 10; i++) {
      foe.z = 150;
      foe.vz = 0;
      goes(0.05, 200, 0, [foe]);
    }
    expect(foe.x).toBeLessThan(me.x);
    expect(foe.load!.n).toBe(n);
    const other = game.vehicles.find((v) => v.team === me.team && v !== me && v !== wing())!;
    stage.put(other, me.x + 120, me.y + 100, Math.PI, 420);
    goes(0.5, 200, 0, [other]);
    expect(game.bout!.leashes!.spares(other)).toBe(false);
  });

  it('sweeps up what lies and stands between the two', () => {
    tied();
    const { me, game } = stage;
    const { scrap } = game.bout!;
    // a row of loose blocks across the way
    for (let i = 0; i < 40; i++) scrap.add(-300, 760 + (i % 10) * 6, 20, 0, 0, 0, 3, i, 0);
    goes(1.2, 200, 0);
    const had = me.load!.n;
    goes(1.6, 200, 420);
    goes(1, 200, 0);
    expect(me.load!.n).toBeGreaterThan(had + 20);
  });

  it('saws a slice out of what the others have brought home, and that comes along', () => {
    tied();
    const { me } = stage;
    const planet = stage.has(1 - me.team, 1500);
    // (what sets off for it is there after a moment)
    goes(1.6);
    const [n, had] = [planet.n, me.load!.n];
    // it goes by on one side and the mate on the other, neither of them into it
    const at = [planet.x - 200, planet.y - planet.r - 40] as const;
    goes(0.8, 2 * planet.r + 80, 480, [], at);
    const out = n - planet.n;
    expect(out).toBeGreaterThan(40);
    expect(out).toBeLessThan(500);
    // out of their dome with it
    goes(1.5, 200, 0, [], [planet.x - Math.sign(planet.x) * 700, planet.y]);
    expect(me.load!.n).toBeGreaterThan(had + out / 2);
  });

  it('is between two friends too, and each has what it gets hold of nearer to them', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    game.lineUp(party(['bruiser', 'wasp']));
    game.begin(1);
    game.race.clock = -0.01;
    const [me, friend] = game.people as [Vehicle, Vehicle];
    const { leashes } = game.bout!;
    const foe = game.vehicles.find((v) => v.team !== me.team && v.name !== 'puffer')!;
    const steps = (n: number, comes = false): void => {
      for (let i = 0; i < n; i++) {
        for (const [k, v] of game.vehicles.entries()) if (!comes || v !== foe) aside(v, k);
        for (const [v, y] of [
          [me, 700],
          [friend, 940],
        ] as const)
          Object.assign(v, { x: -600, y, a: 0, vx: 0, vy: 0, spin: 0, ahead: 0, safe: 0 });
        game.step([idle(), idle()]);
      }
    };
    steps(120);
    expect(leashes!.all.some((l) => l.by === me && l.mate === friend)).toBe(true);
    const had = [me.load!.n, friend.load!.n] as const;
    // one of the others goes over it, nearer to the friend
    stage.loads(foe, 200);
    const go = { x: -500, y: 860, z: me.z, a: Math.PI, vx: -420, vy: 0, vz: 0, ahead: 420 };
    Object.assign(foe, { ...go, safe: 0 });
    steps(50, true);
    steps(120);
    // (a few come to lie on the lawn, and are anybody's)
    const got = (v: Vehicle, k: 0 | 1): number => v.load!.n - had[k]!;
    expect(got(friend, 1)).toBeGreaterThan(got(me, 0) * 4 + 20);
  });

  it('is there for none who play each for themselves, nor with `?leash=none`, and always among friends', () => {
    const { game } = stage;
    game.leash = false;
    stage.again('bruiser');
    expect(game.bout!.leashes).toBeNull();
    goes(0.6);
    expect(wing()).toBeUndefined();
    game.lineUp(party(['bruiser', 'wasp']));
    expect(game.bout!.leashes).not.toBeNull();
    game.leash = true;
    expect(alone('bruiser', 'solo').game.bout!.leashes).toBeNull();
  });
});

describe('where one jumps over half of the arena', () => {
  it('goes up with the two and down on whoever is under it', () => {
    const was = stage;
    stage = alone('bruiser', 'moon');
    try {
      const { game, me } = stage;
      const mate = wing();
      const foe = foeOf(game);
      const from = { x: -700, y: 300 };
      stage.put(me, from.x, from.y, 0, 300);
      stage.put(mate, from.x + 60, from.y + 205, 0, 300);
      let [up, off, line, least] = [0, 0, 0, Infinity];
      let tripped = false;
      for (let i = 0; i < 120 * 5; i++) {
        for (const [k, v] of game.vehicles.entries()) {
          if (v === me || v === mate) continue;
          aside(v, k);
          game.bout!.tricks.gives(v, 0);
        }
        for (const v of [me, mate]) Object.assign(v, { special: null, safe: 0 });
        // whoever is to have it come down on them goes along under it, where neither of the two is led to them
        if (i > 200) {
          const [x, y] = [me.x + (mate.x - me.x) * 0.66, me.y + (mate.y - me.y) * 0.66];
          const over = { a: 0, vx: me.vx, vy: me.vy, vz: 0, safe: 0 };
          if (!tripped) Object.assign(foe, { x, y, z: game.world.surface(x, y), ...over });
        }
        const jump = i === 60 || i === 240;
        const had = game.bout!.leashes!.spares(foe);
        game.step({ ...idle(), gas: 1, want: 0, jump });
        tripped ||= !had && game.bout!.leashes!.spares(foe);
        if (i > 80 && i < 240) {
          up = Math.max(up, mate.up);
          off = Math.max(off, Math.abs(mate.z - me.z));
          if (on()) line++;
        }
        if (i > 245) least = Math.min(least, Math.max(mate.up, me.up));
      }
      expect(up).toBeGreaterThan(110);
      expect(off).toBeLessThan(30);
      expect(line).toBeGreaterThan(150);
      expect(least).toBeLessThan(2);
      expect(tripped).toBe(true);
    } finally {
      stage = was;
    }
  });
});

describe('who keeps by whoever drives', () => {
  it('is one of them, and both while the golden bone is on the roof', () => {
    tied();
    const { game, me } = stage;
    const { bone, wings } = game.bout!;
    const by = (): number => game.vehicles.filter((_, i) => wings.of(i) === me).length;
    expect(by()).toBe(1);
    Object.assign(bone!, { state: 'held', holder: me });
    game.step(idle());
    game.step(idle());
    expect(by()).toBe(2);
    Object.assign(bone!, { state: 'gone', holder: null });
    game.step(idle());
    game.step(idle());
    expect(by()).toBe(1);
  });

  it('gets there from anywhere, and is beside them as they set off', () => {
    stage.again('bruiser');
    const { game, me } = stage;
    const mate = wing();
    stage.put(me, -900, 500, 0);
    stage.put(mate, -900, 1100, 0);
    let near = 0;
    for (let i = 0; i < 120 * 6; i++) {
      for (const [k, v] of game.vehicles.entries()) if (v !== me && v !== mate) aside(v, k);
      game.step({ ...idle(), gas: 1, want: 0 });
      if (i > 240 && on()) near++;
    }
    expect(near / (120 * 6 - 240)).toBeGreaterThan(0.75);
  });
});
