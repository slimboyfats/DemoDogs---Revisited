import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { apply, type Mat4, type Vec3 } from '../engine/math';
import type { Handle } from '../engine/renderer';
import { SEAT, TAIL } from '../models/pups';
import { turn } from '../world/course';
import { MAKES, type Make } from './garage';
import { NOTHING } from './prizes';
import { alone, aside, foeOf, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

/** How long each of the three ways is that something is turned: how big it is that way. */
const sizes = (m: Mat4): number[] => [0, 4, 8].map((c) => Math.hypot(m[c]!, m[c + 1]!, m[c + 2]!));
/** Which way it looks, seen from above. */
const looks = (m: Mat4): number => Math.atan2(m[1]!, m[0]!);

describe('the dogs one sees', () => {
  let stage: Stage;
  beforeAll(() => {
    stage = alone('bruiser');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    stage.game.ears.on = true;
    stage.game.pups.big = true;
  });

  /** One drives on a lawn with nobody about, near by as all of these are seen from the middle. */
  const again = (make: Make): Vehicle => {
    const { game } = stage;
    stage.again(make);
    for (const [k, v] of game.vehicles.entries()) if (v !== game.me) aside(v, k);
    stage.put(game.me, 0, 420, 0);
    return game.me;
  };

  /** All that is drawn of the one of `v` in a picture `later` seconds on, and where its hat goes. */
  const draws = (v: Vehicle, later = 1 / 60): { all: Mat4[]; crown: Mat4 } => {
    const { game } = stage;
    const all: Mat4[] = [];
    const spy = vi
      .spyOn(game.r, 'draw')
      .mockImplementation((_: Handle, m: Mat4) => void all.push(Float32Array.from(m)));
    game.time += later;
    v.unsettle();
    v.settle();
    const crown = Float32Array.from(game.pups.draw(v, v)!);
    spy.mockRestore();
    return { all, crown };
  };

  it.each(MAKES)('the one of %s stays in its seat, however that lies', (make) => {
    const me = again(make);
    /** Where a place in something is as seen from the vehicle, that lying as it does. */
    const from = (m: Mat4, place: Vec3): number[] => {
      const b = me.bolts(new Float32Array(16));
      const at = apply(m, place).map((n, i) => n - b[12 + i]!);
      return [0, 1, 2].map((k) => at.reduce((sum, n, i) => sum + n * b[k * 4 + i]!, 0));
    };
    const seen = [
      { a: 0, roll: 0, pitch: 0, z: 0 },
      { a: 2.2, roll: 0.3, pitch: 0.1, z: 2 },
      { a: -1, roll: -0.24, pitch: -0.32, z: 60 },
      { a: 0.4, roll: 1.4, pitch: 0.5, z: 90 },
    ].map((lies) => {
      Object.assign(me, lies);
      // (long after the last picture of it, so that it is at rest)
      const { all } = draws(me, 3);
      return [from(all[0]!, SEAT), from(all.at(-1)!, TAIL)];
    });
    // its body is drawn first of all, its tail last: neither ever comes off
    for (const l of seen)
      for (const k of [0, 1])
        for (const i of [0, 1, 2]) expect(Math.abs(l[k]![i]! - seen[0]![k]![i]!)).toBeLessThan(0.4);
  });

  it.each(MAKES)('the one of %s sits on top of all there is on it', (make) => {
    const me = again(make);
    const { crown } = draws(me, 3);
    for (const n of [300, 1000]) {
      stage.loads(me, n);
      stage.goes(1.5, () => ({}));
      const { crown: over } = draws(me, 3);
      const pile = me.load!.high(0, 0);
      expect(over[14]! - me.z, `${n}`).toBeGreaterThan(pile + 15);
      expect(over[14]!).toBeGreaterThan(crown[14]! - 6);
    }
  });

  it('what it wears is as big as ever, however big its head is', () => {
    const { game } = stage;
    const me = again('bigpaw');
    const { all, crown } = draws(me, 3);
    const heed = { x: me.x - 300, y: me.y, near: 0.9, barks: 1 };
    vi.spyOn(game.ears, 'heed', 'get').mockReturnValue(heed);
    let last = { all, crown };
    for (let i = 0; i < 30; i++) last = draws(me);
    // its head is the second thing drawn of it
    expect(sizes(last.all[1]!)[0]!).toBeGreaterThan(sizes(all[1]!)[0]! * 1.3);
    for (const s of sizes(last.crown)) expect(s).toBeCloseTo(1, 1);
    // and it looks round to what comes, over its shoulder, without getting out of its seat
    expect(Math.abs(turn(looks(all[1]!), looks(last.all[1]!)))).toBeGreaterThan(1.8);
    expect(last.all[0]![12]).toBeCloseTo(all[0]![12]!, 1);
  });

  it('looks at the golden bone wherever that is, and home with it in its mouth', () => {
    const { game } = stage;
    const me = again('streak');
    const { bone, arena } = game.bout!;
    for (const [x, y] of [
      [500, 620],
      [300, -100],
      [-200, 720],
    ] as const) {
      Object.assign(bone!, { state: 'lies', holder: null, x, y, z: 0 });
      const { all } = draws(me, 3);
      const off = turn(looks(all[1]!), Math.atan2(y - me.y, x - me.x));
      expect(Math.abs(off), `${x} ${y}`).toBeLessThan(0.35);
    }
    Object.assign(bone!, { state: 'held', holder: me });
    const home = arena.homes[me.team]!;
    me.a = Math.atan2(home.y - me.y, home.x - me.x) + 0.4;
    const { all } = draws(me, 3);
    expect(turn(me.a, looks(all[1]!))).toBeCloseTo(-0.4, 1);
    // where the bone goes is before its head, and that big again as it is by itself
    const mouth = game.pups.mouth(me)!;
    for (const s of sizes(mouth)) expect(s).toBeCloseTo(1, 2);
    const [dx, dy] = [mouth[12]! - all[1]![12]!, mouth[13]! - all[1]![13]!];
    expect(Math.hypot(dx, dy)).toBeGreaterThan(8);
    Object.assign(bone!, { state: 'none', holder: null });
    // nobody has anything in a mouth that was not seen for a while
    game.time += 5;
    expect(game.pups.mouth(me)).toBeNull();
  });

  it('looks at whoever it had to do with', () => {
    const { game } = stage;
    const me = again('wasp');
    const foe = foeOf(game);
    stage.put(foe, -250, 560, 0);
    draws(me, 3);
    draws(foe, 0);
    game.pups.glares(me, foe);
    let last = draws(me);
    for (let i = 0; i < 30; i++) last = draws(me);
    const to = Math.atan2(foe.y - me.y, foe.x - me.x);
    expect(Math.abs(turn(looks(last.all[1]!), to))).toBeLessThan(0.6);
  });

  it('is nothing to the rules: a round goes the same way without them', () => {
    const { game } = stage;
    const round = (big: boolean): number => {
      game.pups.big = big;
      game.finery.mine = { ...NOTHING, hat: 'party' };
      game.lineUp({ crew: ['bruiser'], mine: 0, seed: 7, rivals: 1 });
      game.begin(1);
      const hands = (): Partial<Controls> => {
        const t = game.time;
        return { want: Math.sin(t) * 2, gas: 1, boost: t % 3 < 1 };
      };
      for (let i = 0; i < 40; i++) {
        stage.goes(0.3, hands);
        game.draw(game.view.camera(2));
      }
      return game.print;
    };
    expect(round(true)).toBe(round(false));
  });
});
