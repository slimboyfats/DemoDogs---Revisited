import { expect, it, vi } from 'vitest';
import type { Mat4 } from '../engine/math';
import type { Handle } from '../engine/renderer';
import { MAKES } from '../game/garage';
import { NOTHING } from '../game/prizes';
import { blankGame } from '../game/testing';
import { WAND } from '../models/gear';
import { gearIn } from './gear';
import { TRICKS } from './table';

/** Where something is as seen from a part: both of them only turned and moved. */
function from(part: Mat4, m: Mat4): number[] {
  const at = [0, 1, 2].map((i) => m[12 + i]! - part[12 + i]!);
  const along = (k: number, v: readonly number[]): number =>
    v.reduce((sum, n, i) => sum + n * part[k * 4 + i]!, 0);
  const ways = [0, 1, 2].map((c) => [0, 1, 2].map((i) => m[c * 4 + i]!));
  return [at, ...ways].flatMap((v) => [0, 1, 2].map((k) => along(k, v)));
}

/** How one may lie and what it may do: stand there, lean out of a bend with its wheels turned and its gun
 * aimed, dive over its nose, lie on its side in the air. */
const LIES = [
  { a: 0, roll: 0, pitch: 0, z: 0, ran: 0, steer: 0, aim: 0, age: 0 },
  { a: 2.2, roll: 0.3, pitch: 0.1, z: 2, ran: 37, steer: 0.8, aim: 0.5, age: 1.7 },
  { a: -1, roll: -0.24, pitch: -0.32, z: 60, ran: 111, steer: -1, aim: -0.9, age: 4 },
  { a: 0.4, roll: 1.4, pitch: 0.5, z: 90, ran: 250, steer: 0.3, aim: 0.2, age: 9 },
] as const;

/** In a round, and where one picks it. */
const LOOKED = MAKES.flatMap((make) => [false, true].map((near) => ({ make, near })));
it.each(LOOKED)('all $make has on goes with the part it is on (near: $near)', ({ make, near }) => {
  const { game } = blankGame(make, undefined, 'arena');
  game.finery.mine = { ...NOTHING, hat: 'tophat' };
  const { me } = game;
  const gear = gearIn(game.r);
  const seen = LIES.map((lies) => {
    Object.assign(me, lies);
    me.unsettle();
    me.settle();
    const all: Mat4[] = [];
    const spy = vi
      .spyOn(game.r, 'draw')
      .mockImplementation((_: Handle, m: Mat4) => void all.push(Float32Array.from(m)));
    gear.wears(game.r, TRICKS[make].kind, me, 1, near);
    game.finery.hats.draw(me, me, 'tophat', 0);
    spy.mockRestore();
    const parts = me.rig.parts.filter((p) => !p.gone).map((p) => Float32Array.from(p.m));
    return all.map((m) => parts.map((p) => from(p, m)));
  });
  // there is a part for each of them from which it never moves
  for (const [i, by] of seen[0]!.entries()) {
    const holds = by.some((at, p) =>
      seen.every((s) => s[i]![p]!.every((n, j) => Math.abs(n - at[j]!) < 0.02)),
    );
    expect(holds, `${make} ${TRICKS[make].kind} ${i}`).toBe(true);
  }
});

it('holds its ring for the bubbles beside its face where one picks it, and no higher than its head', () => {
  const { game } = blankGame('puffer', undefined, 'arena');
  const { me, r } = game;
  me.settle();
  const at = (near: boolean): Mat4 => {
    let m: Mat4 | null = null;
    const spy = vi.spyOn(r, 'draw').mockImplementation((_, to) => void (m = Float32Array.from(to)));
    gearIn(r).wears(r, 'bubble', me, 0, near);
    spy.mockRestore();
    return m!;
  };
  const [round, picked] = [at(false), at(true)];
  const aside = (m: Mat4): number =>
    (m[12]! - me.x) * -Math.sin(me.a) + (m[13]! - me.y) * Math.cos(me.a) + WAND.wide / 2;
  expect(Math.abs(aside(round))).toBeLessThan(1);
  // (the eye stands on its left there: poses in world/pitch.ts)
  expect(aside(picked)).toBeLessThan(-WAND.wide / 2);
  expect(picked[14]! - me.z + WAND.high).toBeLessThan(me.high + game.pups.tall(me) / 2);
});
