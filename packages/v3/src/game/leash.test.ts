import { beforeAll, describe, expect, it } from 'vitest';
import type { Leash } from './leash';
import { alone, aside, foeOf, party, type Stage } from './testing';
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

/** So many seconds on, whoever drives standing on the open lawn and the mate so far beside them, both of them going on
 * that fast; all others are aside but whoever is named. */
function goes(seconds: number, off = 200, fast = 0, others: readonly Vehicle[] = []): void {
  const { game, me } = stage;
  const mate = wing() ?? game.vehicles.find((v) => v.team === me.team && v !== me)!;
  const from = game.time;
  for (const till = from + seconds - 1e-6; game.time < till;) {
    for (const [k, v] of game.vehicles.entries()) {
      if (v === me || v === mate || others.includes(v)) continue;
      aside(v, k);
      game.bout!.tricks.gives(v, 0);
    }
    const x = -600 + (game.time - from) * fast;
    for (const [v, y] of [
      [me, 700],
      [mate, 700 + off],
    ] as const) {
      Object.assign(v, { x, y, a: 0, vx: fast, vy: 0, spin: 0, ahead: fast, special: null });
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
