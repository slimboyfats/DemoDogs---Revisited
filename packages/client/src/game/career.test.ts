import { describe, expect, it } from 'vitest';
import { loadContent } from '@demodogs/content';
import { World } from '@demodogs/sim';
import {
  FINAL_PRIZE,
  addOns,
  buyAddon,
  buyCar,
  buyUpgrade,
  newCareer,
  parseCareer,
  raceSetup,
  readOutcome,
  repair,
  repairCost,
  settle,
  shop,
  tradeIn,
  upgradeCost,
  type Career,
  type Outcome,
} from './career';
import {
  CUPS,
  STREET,
  barred,
  cupRound,
  enterCup,
  finalOpen,
  nextStep,
  opened,
  settleCup,
} from './cups';

const C = loadContent();
const fresh = (over: Partial<Career> = {}): Career => ({ ...newCareer(C, 11), ...over });
const win: Outcome = {
  order: ['YOU', 'A'],
  wrecked: false,
  hp: 80,
  damage: 20,
  wrecks: 0,
  cleared: false,
};
const ok = <T extends { ok: boolean }>(r: T) => {
  if (!r.ok) throw new Error('expected the purchase to go through');
  return (r as T & { career: Career }).career;
};
const allTrophies = (): Record<string, number> => Object.fromEntries(CUPS.map((d) => [d.id, 1]));

describe('career', () => {
  it('starts in the cheapest of the eleven cars, at the start of the path', () => {
    const k = fresh();
    const cars = shop(C);
    expect(cars).toHaveLength(11);
    expect(k.car).toBe(cars[0]!.id);
    expect(cars[0]!.price).toBe(0);
    expect(nextStep(k)).toBe(CUPS[0]);
    expect(finalOpen(k)).toBe(false);
  });

  it('opens each tournament on the path with a trophy in the one before', () => {
    const k = fresh({ cash: 1e6 });
    expect(opened(k, CUPS[0]!)).toBe(true);
    expect(opened(k, CUPS[1]!)).toBe(false);
    expect(barred(k, CUPS[1]!)).toMatch(/top three/);
    const on = fresh({ cash: 1e6, trophies: { [CUPS[0]!.id]: 3 } });
    expect(opened(on, CUPS[1]!)).toBe(true);
    expect(barred(on, CUPS[1]!)).toBeNull();
    expect(nextStep(on)).toBe(CUPS[1]);
    expect(barred(fresh({ cash: 0 }), CUPS[0]!)).toMatch(/cash/);
  });

  it('always has a free race, so a career with no cash left can still earn', () => {
    const broke = fresh({ cash: 0, trophies: { [CUPS[0]!.id]: 1 } });
    expect(barred(broke, CUPS[1]!)).toMatch(/cash/);
    expect(barred(broke, STREET)).toBeNull();
    const k = ok(enterCup(broke, STREET.id));
    expect(k.cash).toBe(0);
    const names = cupRound(C, k)!.field.map((e) => e.name);
    const r = settleCup(C, k, { ...win, order: ['YOU', ...names] })!;
    expect(r.career.cash).toBe(STREET.round);
    expect(r.career.cup).toBeNull();
    // it wins no trophy and opens nothing on the path
    expect(r.career.trophies).toEqual(broke.trophies);
  });

  it('sells repairs and upgrades up to the top level', () => {
    let k = fresh({ cash: 100000, hp: 40 });
    const fix = repairCost(C, k);
    expect(fix).toBeGreaterThan(0);
    k = ok(repair(C, k));
    expect(k.hp).toBe(100);
    expect(k.cash).toBe(100000 - fix);
    expect(repair(C, k).ok).toBe(false);
    const first = upgradeCost(C, k, 'engine')!;
    k = ok(buyUpgrade(C, k, 'engine'));
    expect(upgradeCost(C, k, 'engine')).toBeGreaterThan(first);
    k = ok(buyUpgrade(C, ok(buyUpgrade(C, k, 'engine')), 'engine'));
    expect(upgradeCost(C, k, 'engine')).toBeNull();
    expect(buyUpgrade(C, k, 'engine').ok).toBe(false);
    k = ok(buyUpgrade(C, k, 'ram'));
    const s = raceSetup(C, k);
    expect(s.player.ram).toBeGreaterThan(1);
    expect(s.player.tune?.engine).toBe(3);
  });

  it('repairs as much as the cash covers', () => {
    const k = fresh({ cash: 40, hp: 50 });
    const r = ok(repair(C, k));
    expect(r.hp).toBeGreaterThan(50);
    expect(r.hp).toBeLessThan(100);
    expect(r.cash).toBeGreaterThanOrEqual(0);
  });

  it('trades the old car in against a new one', () => {
    const cars = shop(C);
    const poor = fresh();
    expect(buyCar(C, poor, cars[1]!.id).ok).toBe(false);
    let k = fresh({ cash: cars[1]!.price });
    k = ok(buyUpgrade(C, k, 'tyres'));
    expect(tradeIn(C, k)).toBeGreaterThan(0);
    k = ok(buyCar(C, { ...k, cash: cars[1]!.price }, cars[1]!.id));
    expect(k.car).toBe(cars[1]!.id);
    expect(k.tune.tyres).toBe(0);
    expect(k.cash).toBeGreaterThan(0);
    expect(tradeIn(C, k)).toBeLessThan(cars[1]!.price);
    expect(tradeIn(C, { ...k, hp: 30 })).toBeLessThan(tradeIn(C, k));
  });

  it('opens the Top Dog at the end of the path, and beating it ends the career', () => {
    const k = fresh({ trophies: allTrophies() });
    expect(nextStep(k)).toBe('final');
    expect(finalOpen(k)).toBe(true);
    const s = raceSetup(C, k);
    expect(s.field).toHaveLength(1);
    expect(s.field[0]!.car).toBe(shop(C).at(-1)!.id);
    expect(s.field[0]!.fit!.length).toBeGreaterThan(3);
    const lost = settle(k, { ...win, order: [s.field[0]!.name, 'YOU'] });
    expect(lost.career.champion).toBe(false);
    expect(lost.payout.total).toBe(0);
    expect(lost.career.hp).toBe(80);
    const dead = settle(k, { ...win, wrecked: true, hp: 0 });
    expect(dead.career.hp).toBe(10);
    const won = settle(k, win);
    expect(won.payout.total).toBe(FINAL_PRIZE);
    expect(won.payout.champion).toBe(true);
    expect(finalOpen(won.career)).toBe(false);
    expect(nextStep(won.career)).toBeNull();
  });

  it('saves and loads, and refuses anything that is not a career', () => {
    const k = fresh({ cash: 1234 });
    expect(parseCareer(C, JSON.stringify(k))).toEqual(k);
    expect(parseCareer(C, null)).toBeNull();
    expect(parseCareer(C, '{nope')).toBeNull();
    expect(parseCareer(C, JSON.stringify({ ...k, car: 'car.gone' }))).toBeNull();
    expect(parseCareer(C, JSON.stringify({ ...k, v: 2 }))).toBeNull();
  });

  it('reads a career saved before the path, keeping its car, cash and trophies', () => {
    const old = {
      ...fresh({ cash: 777, trophies: { puppy: 2 } }),
      debt: 3500,
      points: 40,
      streak: 2,
      kit: { mines: true },
      extras: ['pickup.zoomies'],
      drivers: fresh().drivers.map((d, i) => ({ ...d, points: 70 - i })),
    };
    const k = parseCareer(C, JSON.stringify(old))!;
    expect(k).toEqual(fresh({ cash: 777, trophies: { puppy: 2 } }));
    expect(parseCareer(C, JSON.stringify({ ...old, addons: ['pickup.gone'] }))!.addons).toEqual([]);
  });

  it('sells every add-on in the garage, and they stay on the car', () => {
    const all = addOns(C);
    expect(all.length).toBeGreaterThanOrEqual(7);
    expect(buyAddon(C, fresh({ cash: 0 }), all[0]!.id).ok).toBe(false);
    expect(buyAddon(C, fresh({ cash: 1e6 }), 'pickup.repair').ok).toBe(false);
    let k = fresh({ cash: 50000 });
    const before = tradeIn(C, k);
    k = ok(buyAddon(C, k, all[0]!.id));
    k = ok(buyAddon(C, k, all[1]!.id));
    expect(k.cash).toBe(50000 - all[0]!.price - all[1]!.price);
    expect(buyAddon(C, k, all[0]!.id).ok).toBe(false);
    expect(raceSetup(C, k).player.fit).toEqual([all[0]!.id, all[1]!.id]);
    // the dealer pays for what is bolted on, and it goes with the car
    expect(tradeIn(C, k)).toBeGreaterThan(before);
    expect(settle(k, win).career.addons).toEqual([all[0]!.id, all[1]!.id]);
    expect(ok(buyCar(C, k, shop(C)[1]!.id)).addons).toEqual([]);
  });

  it('runs the Top Dog race from its setup and reads the result', () => {
    const k = fresh({ trophies: allTrophies() });
    const s = raceSetup(C, k);
    const w = new World({
      content: C,
      venue: s.venue,
      car: k.car,
      seed: s.seed,
      autopilot: true,
      field: s.field,
      player: s.player,
      knockout: true,
    });
    expect(w.cars).toHaveLength(2);
    for (let i = 0; i < 60 * 240 && w.phase !== 'over'; i++) w.step();
    expect(w.phase).toBe('over');
    const o = readOutcome(w);
    expect(o.order).toHaveLength(2);
    expect(o.order).toContain('YOU');
    const r = settle(k, o);
    expect(r.career.day).toBe(1);
    expect(r.career.cash).toBeGreaterThanOrEqual(k.cash);
  }, 60000);
});
