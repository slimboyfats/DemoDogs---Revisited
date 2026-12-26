import { beforeAll, describe, expect, it, test, vi } from 'vitest';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { List } from '../engine/swarm';
import { great } from '../fx/throws';
import { Coach, known } from './coach';
import { Flings } from './flings';
import { Load } from './load';
import { alone, aside, blankGame, foeOf, phones, run, type Stage } from './testing';
import { FLIES, LEAST, Throws, type Throw } from './throws';
import { idle, type Controls, type Vehicle } from './vehicle';

let stage: Stage;
beforeAll(() => {
  stage = alone();
});

/** Out on the open lawn with so many on it, on its way to the right, and nobody else about. */
function set(n: number, x = -200, y = 600, a = 0): Vehicle {
  stage.again('bruiser');
  const { me } = stage;
  stage.put(me, x, y, a, 300);
  stage.loads(me, n);
  return me;
}
const thrown = (me: Vehicle): Throw | undefined =>
  stage.game.bout!.throws.all.find((t) => t.by === me);

/** So many seconds of it, everybody else out of the way but `foe`, whom `keeps` puts where they are to be. */
function goes(seconds: number, hands: Partial<Controls>, foe?: Vehicle, keeps?: () => void): void {
  const { game } = stage;
  stage.goes(
    seconds,
    () => {
      for (const [k, v] of game.vehicles.entries()) if (v !== game.me && v !== foe) aside(v, k);
      keeps?.();
      return { gas: 1, want: game.me.a, ...hands };
    },
    false,
  );
}

/** JUMP twice, the second time with these hands. */
function flips(hands: Partial<Controls> = {}, foe?: Vehicle, keeps?: () => void): void {
  goes(0.04, { jump: true }, foe, keeps);
  goes(0.1, {}, foe, keeps);
  goes(0.04, { ...hands, jump: true }, foe, keeps);
}

describe('whoever flips with a pile on them', () => {
  it('throws all of it, and has it back', () => {
    const me = set(300);
    flips();
    expect(me.load!.on).toBe(0);
    // it is still theirs
    expect(me.load!.n).toBe(300);
    let far = 0;
    for (let i = 0; i < 300 && me.load!.out; i++) {
      goes(1 / 120, {});
      far = Math.max(far, (thrown(me)?.x ?? 0) - me.x);
    }
    expect(far).toBeGreaterThan(200);
    expect([me.load!.on, me.load!.n]).toEqual([300, 300]);
    expect(stage.game.bout!.throws.all.length).toBe(0);
  });

  test.each([
    ['to the left', 1.4],
    ['backwards', Math.PI],
  ])('throws it %s if that is where they flip', (_, want) => {
    const me = set(300);
    flips({ want });
    goes(0.2, { want: 0 });
    const { x, y } = thrown(me)!;
    const off = Math.atan2(y - me.y, x - me.x) - want;
    expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.5);
  });

  test.each([
    ['with too few on it', LEAST - 10, -200, 0],
    ['at home', 300, -2130, 0],
  ])('only flips %s', (_, n, x, y) => {
    const me = set(n, x, y);
    flips();
    expect(me.flips).toBeGreaterThan(0);
    expect(me.load!.out).toBe(null);
  });

  it('only flips where that is switched off', () => {
    const me = set(300);
    stage.game.flings = false;
    flips();
    stage.game.flings = true;
    expect(me.flips).toBeGreaterThan(0);
    expect(me.load!.on).toBe(300);
  });
});

describe('a pile on its way out', () => {
  /** Somebody with as many as that right in its way, `z` over the ground. */
  const at = (me: Vehicle, n: number, z = 0): [Vehicle, () => void] => {
    const foe = foeOf(stage.game);
    stage.loads(foe, n);
    let struck = false;
    return [
      foe,
      () => {
        struck ||= foe.reels > 0;
        if (struck) return;
        stage.put(foe, 260, 600, 1.4);
        foe.z = stage.game.world.height(foe.x, foe.y) + z;
      },
    ];
  };

  it('knocks a good part of theirs off whoever it strikes, and that is for whoever threw it', () => {
    const me = set(300);
    const [foe, keeps] = at(me, 300);
    flips({}, foe, keeps);
    // (soon after that they are among the houses, where there is more to be had)
    goes(0.7, {}, foe, keeps);
    expect(foe.load!.n).toBeLessThan(160);
    goes(0.9, {}, foe, keeps);
    expect(me.load!.n).toBeGreaterThan(400);
    expect(foe.alive).toBe(true);
  });

  it('is no more than a small one if few are in it', () => {
    const me = set(LEAST);
    const [foe, keeps] = at(me, 400);
    flips({}, foe, keeps);
    goes(1.6, {}, foe, keeps);
    expect(foe.load!.n).toBeLessThan(400);
    expect(foe.load!.n).toBeGreaterThan(280);
  });

  it('is seen coming, and goes by under whoever jumps', () => {
    const me = set(300);
    const [foe, keeps] = at(me, 300, 40);
    flips({}, foe, keeps);
    goes(0.1, {}, foe, keeps);
    expect(stage.game.arms.comes(foe)!.in).toBeLessThan(0.6);
    goes(1.5, {}, foe, keeps);
    expect(foe.load!.n).toBe(300);
  });

  it('is home if it gets there, however far off whoever threw it is', () => {
    const me = set(300, -1540, 0, Math.PI);
    const planet = stage.has(me.team, 100);
    const noise = vi.spyOn(stage.game, 'noise');
    flips();
    for (let i = 0; i < 200 && me.load!.out; i++) goes(1 / 120, { brake: true, gas: 0 });
    // whoever threw it hears the tune that all of that is worth, as if they had brought it
    const tunes = noise.mock.calls.filter(([what]) => what === 'home').map((call) => call[4]);
    expect(tunes).toEqual([300]);
    noise.mockRestore();
    // but for what it broke loose on its way
    expect([me.load!.out, me.load!.n]).toEqual([null, me.load!.on]);
    expect(me.load!.n).toBeLessThan(150);
    expect(me.x).toBeGreaterThan(-1900);
    // all of it, and what is on top for a lot at one go
    expect(planet.n).toBeGreaterThanOrEqual(400);
  });

  it('knocks pieces out of what the others have at home', () => {
    const me = set(300, 1540, 0);
    const planet = stage.has(1 - me.team, 2000);
    flips();
    // they wait there until one is out of that dome again
    goes(3.6, { brake: true, gas: 0 });
    expect(planet.n).toBeLessThan(1900);
    expect(planet.n).toBeGreaterThan(1600);
    expect(me.load!.n).toBeGreaterThan(330);
  });

  test('one with more in it flies less far', () => {
    expect(Throws.far(0)).toBe(FLIES.far);
    expect(Throws.far(FLIES.heavy * 3)).toBe(FLIES.near);
  });
});

describe('as long as it is out there', () => {
  it('what is done to whoever threw it comes off it', () => {
    const me = set(300);
    const { bout } = stage.game;
    flips();
    goes(0.2, {});
    bout!.sheds(me, 100, me.x, me.y, me.z, 100, foeOf(stage.game), 1);
    expect(thrown(me)!.n).toBe(200);
    expect(me.load!.n).toBe(200);
  });

  it('is gone with whoever is blown up', () => {
    const me = set(300);
    flips();
    goes(0.2, {});
    stage.game.wreck(me, foeOf(stage.game));
    expect(me.load?.n ?? 0).toBe(0);
    goes(0.1, {});
    expect(stage.game.bout!.throws.all.length).toBe(0);
  });

  it('what one gets meanwhile is on the vehicle, and both are one pile in the end', () => {
    const me = set(300);
    flips();
    goes(0.1, {});
    stage.loads(me, 20);
    expect([me.load!.on, me.load!.n]).toEqual([20, 320]);
    goes(2, { gas: 0, brake: true });
    expect(me.load!.on).toBe(me.load!.n);
    expect(me.load!.n).toBeGreaterThanOrEqual(320);
  });

  it('whoever is against them and gets hold of it on its way back has a part of it', () => {
    const me = set(0);
    const [foe, t] = throwsAt(me, 900);
    for (let i = 0; i < 300 && t.back < 0.2; i++) goes(1 / 120, {}, foe);
    expect(foe.load!.n).toBe(300);
    for (let i = 0; i < 40 && foe.load!.n === 300; i++) {
      stage.put(me, t.x, t.y, 0);
      goes(1 / 120, {}, foe);
    }
    goes(1, {}, foe);
    expect(foe.load!.n).toBeLessThan(200);
    expect(me.load!.n).toBeGreaterThan(100);
  });
});

test('whoever knows all the rest is told of it once somebody is about there, until they did it', () => {
  const me = set(200);
  const foe = foeOf(stage.game);
  const knows = new Set([...known(9), 'road']);
  const coach = new Coach(stage.game, knows);
  const says = (hands: Partial<Controls> = {}): string => {
    goes(0.05, hands, foe, () => stage.put(foe, me.x + 320, me.y + 40, 0, 300));
    return coach.says(false);
  };
  stage.game.twist = ['none'];
  // a trick of one's own is told of first
  stage.game.tricks = false;
  expect(says()).toBe('');
  stage.loads(foe, 200);
  expect(says()).toBe('JUMP twice: THROW your blocks, they come back');
  for (let i = 0; i < 40; i++) says();
  says({ jump: true });
  says();
  says({ jump: true });
  for (let i = 0; i < 20 && !knows.has('throw'); i++) says();
  expect(knows.has('throw')).toBe(true);
  stage.game.twist = [];
  stage.game.tricks = true;
});

/** Somebody else with 300 on them does it, on their way to the left at that height of the pitch. */
function throwsAt(me: Vehicle, y: number): [Vehicle, Throw] {
  const foe = foeOf(stage.game);
  const { game } = stage;
  const drives = game['drivers'];
  const k = game.vehicles.indexOf(foe);
  const was = drives[k]!;
  const since = game.time;
  drives[k] = {
    reset: () => undefined,
    drive: () => {
      const t = game.time - since;
      return { ...idle(), gas: 1, want: Math.PI, jump: t < 0.05 || (t > 0.17 && t < 0.3) };
    },
  } as typeof was;
  stage.put(foe, 300, y, Math.PI, 300);
  stage.loads(foe, 300);
  goes(0.35, {}, foe);
  drives[k] = was;
  return [foe, game.bout!.throws.all.find((t) => t.by === foe)!];
}

test('a pile keeps count of what is on it and what is out there', () => {
  const me = set(100);
  const load = new Load(me);
  for (let i = 0; i < 10; i++) load.takes(me, 3, i, me.x, me.y, me.z);
  const m = new Uint8Array(10);
  const own = new Uint8Array(10);
  load.lets({ n: 0, m, own, x: 0, y: 0, z: 0, r: 5, at: (k) => [k, 0, 0] });
  load.takes(me, 4, 99, me.x, me.y, me.z);
  expect([load.n, load.on]).toEqual([11, 1]);
  // the first is on it, the others are out there, where the last one closes the gap
  expect(load.loses(3)).toEqual({ m: 3, own: 2 });
  expect(load.loses(3)).toEqual({ m: 3, own: 9 });
  expect(load.loses(0)).toEqual({ m: 4, own: 99 });
  expect([load.n, load.on]).toEqual([8, 0]);
  load.lands(me);
  expect([load.n, load.on, load.out]).toEqual([8, 8, null]);
});

test('it is drawn where it is, but for what is hidden inside', () => {
  const me = set(200);
  flips();
  goes(0.2, {});
  const t = thrown(me)!;
  const seen: Vec3[] = [];
  const takes = ({ n, floats }: List): void => {
    for (let o = 0; o < n * 8; o += 8) seen.push([floats[o]!, floats[o + 1]!, floats[o + 2]!]);
  };
  great({ cubes: { takes }, halos: { add: () => 0 } } as unknown as Renderer, t, 0, 0, 1, 0);
  const all = Array.from({ length: t.n }, (_, k) => t.at(k));
  expect(seen.length).toBeGreaterThan(100);
  // (the chip gets them with fewer digits)
  const off = ([x, y, z]: Vec3): number =>
    Math.min(...all.map((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z)));
  expect(Math.max(...seen.map(off))).toBeLessThan(0.001);
});

describe('one that nobody drives', () => {
  it('does it as well, with the same button', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    game.begin(1);
    const { throws } = game.bout!;
    let n = 0;
    const lets = throws.lets.bind(throws);
    throws.lets = (v): void => {
      if (v !== game.me && v.load!.on >= LEAST) n++;
      lets(v);
    };
    while (!game.race.running) game.step(idle());
    for (const v of game.vehicles)
      for (let i = 0; i < 200; i++) v.load!.takes(v, 3, i, v.x, v.y, v.z + 20);
    for (let i = 0; i < 9 && !n; i++) run(game, 10, { brake: true });
    expect(n).toBeGreaterThan(0);
  });

  it('does not press again up there for another reason, or all it has would go', () => {
    set(0);
    const foe = foeOf(stage.game);
    const { game } = stage;
    const flings = new Flings(game, game.bout!, 1);
    const up = (n: number): boolean => {
      stage.loads(foe, n);
      goes(0.03, {}, foe, () => {
        stage.put(foe, 900, 600, 0, 300);
        foe.z = game.world.height(900, 600) + 40;
      });
      expect(foe.flying).toBe(true);
      const c = { ...idle(), jump: true };
      flings.hands(foe, c, 1 / 40);
      return c.jump;
    };
    // with nothing on it a flip is only a flip
    expect(up(0)).toBe(true);
    expect(up(300)).toBe(false);
  });

  it('sees where one comes by on its way back, and in how many seconds', () => {
    const me = set(300);
    const foe = foeOf(stage.game);
    const { throws } = stage.game.bout!;
    flips();
    stage.put(foe, me.x + 300, me.y - 120, 1.2, 0);
    const pass = throws.passes(foe, 380)!;
    expect(pass.t).toBe(thrown(me));
    expect(Math.hypot(pass.at[0] - foe.x, pass.at[1] - foe.y)).toBeLessThan(380 * pass.in + 40);
    // for whoever is on the same side it is nothing to have
    expect(
      throws.passes(
        stage.game.vehicles.find((v) => v !== me && v.team === me.team)!,
        380,
      ),
    ).toBe(null);
    for (let i = 0; i < pass.in * 120; i++) goes(1 / 120, {});
    const { x, y } = thrown(me)!;
    expect(Math.hypot(x - pass.at[0], y - pass.at[1])).toBeLessThan(120);
  });

  it.each([false, true])('is seen to mean whoever drives, who can jump it: %s', (jumps) => {
    const me = set(300);
    const { game } = stage;
    // one that is as fast as STREAK strikes up there itself, and that is another blow
    const slow = (v: Vehicle): boolean => v.name !== 'puffer' && v.name !== 'streak';
    const foe = game.vehicles.find((v) => game.foes(me, v) && slow(v))!;
    const drives = game['drivers'];
    const k = game.vehicles.indexOf(foe);
    const was = drives[k]!;
    const flings = new Flings(game, game.bout!, 1);
    drives[k] = {
      reset: () => undefined,
      drive: () => {
        const c = { ...idle(), gas: 1, want: Math.PI };
        flings.hands(foe, c, 1 / 40);
        return c;
      },
    } as typeof was;
    stage.loads(foe, 300);
    const comes = (): number | undefined => game.arms.comes(me)?.in;
    // until it has made up its mind, out in the open however long that takes
    for (let i = 0; i < 900 && comes() === undefined; i++)
      goes(1 / 120, {}, foe, () => {
        stage.put(me, -200, 600, 0, 300);
        stage.put(foe, 500, 600, Math.PI, 300);
      });
    expect(comes()).toBeGreaterThan(0.6);
    // a third of a second until one has seen it and pressed
    goes(0.33, {}, foe);
    expect(foe.load!.out).toBe(null);
    let out = false;
    let least = 300;
    for (let i = 0; i < 100; i++) {
      goes(1 / 120, { jump: jumps && i < 6 }, foe);
      out ||= foe.load!.out !== null;
      least = Math.min(least, me.load!.n);
    }
    drives[k] = was;
    expect(out).toBe(true);
    if (jumps) expect(least).toBe(300);
    // whoever drives is spared a part of it until their side is well ahead
    else expect(least).toBeLessThan(230);
  });

  it('leaves whoever drives alone for a while after it', () => {
    const me = set(0);
    const { throws } = stage.game.bout!;
    expect(throws.spares(me)).toBe(true);
    const [, t] = throwsAt(me, 600);
    expect(t.on).toBe(me);
    expect(throws.spares(me)).toBe(false);
  });

  it('blows nobody up right after it, as whoever drives does', () => {
    const me = set(300, 0, 600, Math.PI);
    const { smash } = stage.game.bout!;
    const [foe] = throwsAt(me, 600);
    expect([foe.flips > 0, smash.hot(foe)]).toEqual([true, false]);
    set(300);
    flips();
    const { game } = stage;
    expect([game.me.flips > 0, game.me.load!.on, smash.hot(game.me)]).toEqual([true, 0, true]);
  });
});

test('all of it is the same on every phone', () => {
  let n = 0;
  const [one, two, three] = phones('arena', ['bruiser', 'mule', 'mech'], 6, (game) => {
    const { throws } = game.bout!;
    // with tricks of their own they would let those go first, and one after another before whoever drives
    game.tricks = false;
    game.bout!.stage.may = (): boolean => true;
    for (const v of game.vehicles)
      for (let i = 0; i < 260; i++) v.load!.takes(v, 3, i & 255, v.x, v.y, v.z + 20);
    const lets = throws.lets.bind(throws);
    throws.lets = (v): void => {
      n++;
      lets(v);
    };
    // everybody has somebody right before them
    for (const [k, v] of game.vehicles.entries())
      Object.assign(v, { x: (k % 3) * 160 - 160, y: k < 3 ? 300 : 760, a: k < 3 ? 1.57 : -1.57 });
  });
  expect(n).toBeGreaterThan(2);
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});
