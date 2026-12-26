import { describe, expect, it, vi } from 'vitest';
import type { Mat4 } from '../engine/math';
import type { Handle, Renderer } from '../engine/renderer';
import type { Piece } from '../models/pups';
import { painted } from '../work/shelf';
import type { ArenaName } from '../world/worlds';
import type { Chase } from './chase';
import { STEP, type Game } from './game';
import { MAKES, type Kin, type Make } from './garage';
import { NOTHING } from './prizes';
import { spotsOf } from './spots';
import { blankGame, type Blank } from './testing';
import { idle, type Vehicle } from './vehicle';

/** Somebody who has a hat on looks at what there is to drive. */
function picking(make: Make, world: ArenaName = 'arena'): { game: Game; r: Blank } {
  const made = blankGame(make, undefined, world);
  const { game, r } = made;
  game.finery.mine = { ...NOTHING, hat: 'tophat' };
  game.view.near = true;
  game.lineUp(make);
  steps(game, 0.5);
  // the eye is near by, as it is there
  Object.assign(r, { from: [game.me.x, game.me.y + 100, 60] });
  return made;
}
function steps(game: Game, seconds: number, each?: (t: number) => void): void {
  for (let i = 1; i <= Math.round(seconds / STEP); i++) {
    game.step(idle());
    game.news.length = game.noises.length = 0;
    each?.(i * STEP);
  }
}
const high = (game: Game, v: Vehicle): number => v.z - game.world.height(v.x, v.y);

/** All that one picture has of vehicles and what they have on: what it is, and where. */
function drawn(game: Game): Map<Handle, Mat4[]> {
  const all = new Map<Handle, Mat4[]>();
  const spy = vi.spyOn(game.r as Renderer, 'draw').mockImplementation((h, m) => {
    all.set(h, [...(all.get(h) ?? []), Float32Array.from(m)]);
  });
  game.draw(game.view.camera(2.5));
  spy.mockRestore();
  return all;
}
/** Whatever each of its parts may look like: a track that runs has several looks. Its dog is the big one, in
 * the colours of whoever is not on a side yet (pups.ts). */
function looks({ pups }: Game, v: Vehicle): Handle[][] {
  const { litter } = pups as unknown as { litter(name: Kin): Readonly<Record<Piece, Handle>> };
  const { head, jaw, ear, body, tail } = litter.call(pups, v.name);
  return [
    ...v.rig.parts
      .filter((p) => !p.gone && p.part.name !== 'dog')
      .map((p) => [p.model.h, ...p.frames]),
    ...[head, jaw, ear, body, tail].map((h) => [h]),
  ];
}
/** How many of them are in a picture. */
const seenOf = (parts: Handle[][], seen: ReadonlyMap<Handle, unknown>): number =>
  parts.filter((of) => of.some((h) => seen.has(h))).length;

/** The hats there are where one picks a vehicle. */
function hatsBy(game: Game, seen: ReadonlyMap<Handle, Mat4[]>): Mat4[] {
  const { x, y } = game.me;
  const looks = (game.finery.hats as unknown as { looks: Map<string, Handle> })['looks'];
  const all = seen.get(looks.get('hat-tophat')!) ?? [];
  return all.filter((m) => Math.hypot(m[12]! - x, m[13]! - y) < 60);
}

describe('another vehicle is picked', () => {
  it('and comes down whole, with all it has on, on to the one that stands there', () => {
    const { game } = picking('bruiser');
    const last = game.me;
    const was = looks(game, last);
    expect(seenOf(was, drawn(game))).toBe(was.length);
    game.picks('bigpaw');
    const { me } = game;
    const all = looks(game, me);
    expect(me.name).toBe('bigpaw');
    expect(high(game, me)).toBeGreaterThan(last.high);
    let bursts = 0;
    let before = Infinity;
    for (let t = 0; t < 0.3; t += STEP) {
      const seen = drawn(game);
      // every part of it is there in every picture, its dog and its four spikes as well
      expect(seenOf(all, seen)).toBe(all.length);
      const stands = seenOf(was, seen);
      expect([0, was.length]).toContain(stands);
      if (!stands && !bursts) bursts = t;
      if (bursts) expect(stands).toBe(0);
      // one hat on each of the two that are there, and on the head of the new one from the start
      const [hats, mouth] = [hatsBy(game, seen), game.pups.mouth(me)!];
      expect(hats).toHaveLength(stands ? 2 : 1);
      const off = hats.map((m) => Math.hypot(m[12]! - mouth[12]!, m[14]! - mouth[14]!));
      expect(Math.min(...off)).toBeLessThan(32);
      expect(high(game, me)).toBeLessThanOrEqual(before);
      before = high(game, me) + 1e-6;
      steps(game, STEP);
      if (t > 0.24) before = Infinity;
    }
    expect(bursts).toBeGreaterThan(0.1);
    expect(bursts).toBeLessThan(0.24);
  });

  it.each(['arena', 'moon'] as const)('is down at once in %s, and stands still soon', (world) => {
    const { game } = picking('mule', world);
    for (const make of ['mech', 'streak', 'puffer', 'tank'] as const) {
      game.picks(make);
      let lands = 0;
      steps(game, 0.3, () => (lands += Number(!game.swaps.on)));
      expect(lands).toBeGreaterThan(0);
      let hops = 0;
      steps(game, 0.6, () => (hops = Math.max(hops, high(game, game.me))));
      expect(hops).toBeLessThan(5);
      expect(game.swaps.stays).toBeNull();
    }
  });

  it('by a thumb in a hurry: there is always one that stands there, and the last one stays', () => {
    const { game } = picking('bruiser', 'lake');
    let gone: Vehicle | null = null;
    for (const [k, make] of (['wasp', 'tank', 'mule', 'mech', 'puffer'] as const).entries()) {
      gone = game.me;
      game.picks(make);
      steps(game, 0.04 + k * 0.045);
      const all = looks(game, game.me);
      expect(seenOf(all, drawn(game))).toBe(all.length);
    }
    steps(game, 0.4);
    expect(game.me.name).toBe('puffer');
    expect(high(game, game.me)).toBeLessThan(6);
    expect(game.swaps.stays).toBeNull();
    // a mech is not among the others: nothing is left of the one that was there
    const mech = looks(game, game.vehicles.find((v) => v.name === 'mech') ?? gone!);
    const others = game.vehicles.some((v) => v.name === 'mech');
    expect(seenOf(mech, drawn(game))).toBe(others ? mech.length : 0);
  });

  it('and a round goes as it would have gone without, whatever one looked at before', () => {
    const rounds = [true, false].map((falls) => {
      const { game } = picking('tank', 'solo');
      for (const [make, t] of [
        ['wasp', 0.1],
        ['bigpaw', 0.2],
        ['mech', 0.05],
      ] as const) {
        if (falls) game.picks(make);
        else game.lineUp(make);
        steps(game, t);
      }
      return game;
    });
    for (const game of rounds) game.begin(1);
    expect(rounds[0]!.swaps.on).toBe(false);
    for (let k = 0; k < 6; k++) {
      for (const game of rounds) steps(game, 1);
      expect(rounds[0]!.print).toBe(rounds[1]!.print);
    }
  });

  it('keeps the paint of the last one until that is gone, and gives it back then', () => {
    const { game, r } = picking('bruiser');
    for (const make of ['bruiser', 'wasp', 'mule'] as const) painted(make, 'gold');
    game.finery.mine = { ...NOTHING, paint: 'gold' };
    game.lineUp('bruiser');
    const given = new Set<unknown>();
    r.release = (h?: unknown): void => void given.add(h);
    const last = looks(game, game.me);
    const lost = (): boolean => last.flat().some((h) => given.has(h));
    game.picks('wasp');
    expect(lost()).toBe(false);
    steps(game, 0.1);
    expect(seenOf(last, drawn(game))).toBe(last.length);
    expect(lost()).toBe(false);
    steps(game, 0.4);
    game.picks('mule');
    expect(lost()).toBe(true);
  });
});

describe('the picture of whoever stands there', () => {
  it('goes over from one to the other softly, and is there at once for a new screen', () => {
    const { game } = picking('mech');
    const { chase } = game.view as unknown as { chase: Chase };
    const away = (): number => chase.shows(2.5).away;
    const from = away();
    game.picks('wasp');
    expect(away()).toBeCloseTo(from, 6);
    const all = [from];
    steps(game, 0.5, () => all.push(away()));
    const steepest = Math.max(...all.slice(1).map((a, i) => Math.abs(a - all[i]!)));
    expect(all.at(-1)!).toBeLessThan(from * 0.8);
    expect(steepest).toBeLessThan((from - all.at(-1)!) * 0.05);
    const there = all.at(-1)!;
    game.picks('mech');
    expect(away()).toBeCloseTo(there, 6);
    chase.jump();
    expect(away()).toBeCloseTo(from, 6);
  });

  it.each(MAKES)('has all of %s in it, with all it has on', (make) => {
    const { game } = picking(make);
    const { me, juts } = game;
    const { hull } = me.spec;
    const [c, s] = [Math.cos(me.a), Math.sin(me.a)];
    const at = spotsOf(game.view.camera(750 / 290), 750 / 290);
    const sees = (on: number, up: number): [number, number] => at(me.x + c * on, me.y + s * on, up);
    // the point of what is ahead of its nose: beside the button there, or under it and not beyond
    expect(sees(hull.long + juts.ahead, 12)[0]).toBeGreaterThan(0.03);
    // what is behind its tail is left of the card
    expect(sees(-hull.long - juts.behind, 12)[0]).toBeLessThan(0.5);
    // its hat is under the name of the game
    expect(sees(0, juts.hat)[1]).toBeGreaterThan(0.13);
    if (juts.up) expect(sees(-hull.long, juts.up)[1]).toBeGreaterThan(0);
  });
});
