import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ALL, EVERYTHING, NEWS, UNPACKED } from '../game/unpacks';
import { Firsts } from './firsts';
import { Guest } from './guest';
import { read } from './keep';

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());
const stored = (): unknown => JSON.parse(kept.get('demodogs.v3') ?? 'null');

test('one more is open after each round, and that is kept', () => {
  const set = read(null);
  const firsts = new Firsts(set, new URLSearchParams());
  expect(firsts.fresh).toBe(true);
  for (let k = 0; k < UNPACKED; k++) {
    expect(firsts.on).toBe(true);
    expect(firsts.box.whole).toBe(false);
    firsts.passes();
  }
  expect(firsts.on).toBe(false);
  expect(firsts.box).toBe(EVERYTHING);
  firsts.passes();
  // also of what the game gets one day
  expect(stored()).toMatchObject({ opened: ALL });
});

test('whoever has played before there was anything to unpack has all of it', () => {
  expect(new Firsts(read('{"rounds":4}'), new URLSearchParams()).on).toBe(false);
  expect(new Firsts(read('{"rounds":0}'), new URLSearchParams()).on).toBe(true);
  // and whoever was through with it while it took seven rounds
  expect(new Firsts(read('{"rounds":40,"opened":7}'), new URLSearchParams()).on).toBe(false);
  for (const opened of [2, 7]) {
    const set = read(`{"rounds":${opened},"opened":${opened}}`);
    expect(new Firsts(set, new URLSearchParams()).rounds).toBe(opened);
  }
});

test('a script that opens the page has all of it, or it says that it is new', () => {
  vi.stubGlobal('navigator', { webdriver: true });
  expect(new Firsts(read(null), new URLSearchParams()).on).toBe(false);
  expect(new Firsts(read(null), new URLSearchParams('new')).fresh).toBe(true);
});

test('one can ask for any of these rounds, or for none of it, and nothing of that is kept', () => {
  const set = read('{"rounds":40}');
  const asked = new Firsts(set, new URLSearchParams('new=2'));
  expect(asked.box.wraps).toBe(NEWS[1]);
  asked.passes();
  expect(asked.box.wraps).toBe(NEWS[2]);
  expect(new Firsts(set, new URLSearchParams('new')).fresh).toBe(true);
  expect(new Firsts(read(null), new URLSearchParams('presents=none')).on).toBe(false);
  expect(stored()).toBeNull();
  // or all of it at once
  const all = new Firsts(set, new URLSearchParams('new'));
  all.skips();
  expect(all.on).toBe(false);
});

test('one who plays as somebody new has nothing, and then all of theirs again', () => {
  const mine = {
    ...{ make: 'tank', zoom: 120, name: 'REX', rounds: 40, opened: ALL, knows: ['drive'] },
    ...{ bests: { arena: 9000 }, been: { arena: 3 }, won: { solo: 2 } },
    stash: { has: ['duck'], fresh: [], far: { tiger: 12 }, wears: '0007', chose: '0001' },
    feuds: { rival: 'wasp', stands: { wasp: [1, 2] }, beaten: ['tank'], hard: 1, wears: null },
  };
  const set = read(JSON.stringify(mine));
  const before = structuredClone(set);
  // others hold on to these
  const { stash, feuds, bests, been } = set;
  const guest = new Guest(set);
  const firsts = new Firsts(set, new URLSearchParams());

  guest.comes();
  expect(guest.here).toBe(true);
  expect(firsts.fresh).toBe(true);
  expect(set).toMatchObject({ make: 'bruiser', rounds: 0, knows: [], bests: {}, been: {} });
  expect(stash).toEqual(read(null).stash);
  expect(feuds.rival).toBeNull();
  // how the phone is set stays
  expect(set).toMatchObject({ zoom: 120, name: 'REX' });
  // what they do meanwhile is theirs for as long as they are here
  Object.assign(bests, { moon: 5 });
  stash.has.push('air' as never);
  for (let k = 0; k < UNPACKED; k++) firsts.passes();
  expect(stored()).toBeNull();

  guest.leaves();
  expect(guest.here).toBe(false);
  expect(set).toEqual(before);
  expect(set.stash).toBe(stash);
  expect(set.been).toBe(been);
  expect(set.bests).toBe(bests);
  expect(stored()).toMatchObject({ make: 'tank', rounds: 40, opened: ALL });
});
