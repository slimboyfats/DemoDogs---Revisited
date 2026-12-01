import { describe, expect, it } from 'vitest';
import { loadContent } from '@demodogs/content';
import { World } from '@demodogs/sim';
import {
  LEVEL_COST,
  PLACE_PAY,
  START_MONEY,
  TOUR_FIELD,
  addSeat,
  buy,
  cashLeft,
  dropSeat,
  kitCost,
  kitSetup,
  newTour,
  parseTour,
  readTourRace,
  refund,
  settleTour,
  standing,
  stockKit,
  tourAddons,
  tourEntrants,
  tourOver,
  tourTable,
  withKit,
  type Tour,
  type TourResult,
} from './tour';

const C = loadContent();
const car = [...C.car.keys()].sort()[0]!;
const me = { name: 'YOU', paint: '#ffffff', car };
const solo = (races = 3): Tour => newTour(C, { races, seed: 7, humans: [me], draw: true });
/** A race with the humans in `places` (seat → 1-based place) and the rivals in list order. */
function race(t: Tour, places: Record<number, number> = {}): TourResult {
  const { field } = tourEntrants(C, t);
  const order: TourResult['order'] = field.map((e) => ({ seat: -1, name: e.name, wrecks: 0 }));
  const seats = Object.entries(places).sort((a, b) => a[1] - b[1]);
  for (const [seat, place] of seats)
    order.splice(place - 1, 0, { seat: Number(seat), name: 'x', wrecks: 0 });
  return { order };
}

describe('a tournament from the RACE screen', () => {
  it('fills the grid with rivals and draws a track for every race', () => {
    const t = solo(4);
    expect(t.drivers).toHaveLength(TOUR_FIELD);
    expect(t.drivers.filter((d) => d.seat === 0)).toHaveLength(1);
    expect(new Set(t.drivers.map((d) => d.name)).size).toBe(TOUR_FIELD);
    expect(t.venues).toHaveLength(4);
    expect(new Set(t.venues).size).toBe(4);
    for (const v of t.venues) expect(C.mode.get(C.venue.get(v)!.mode)!.kind).toBe('race');
    // the same seed is the same tournament
    expect(newTour(C, { races: 4, seed: 7, humans: [me], draw: true })).toEqual(t);
  });

  it('starts everyone at nothing: stock cars and no cash', () => {
    const t = solo();
    expect(START_MONEY).toBe(0);
    for (const d of t.drivers) {
      expect(cashLeft(C, d)).toBe(0);
      expect(kitCost(C, d.kit)).toBe(0);
      expect(d.kit).toEqual(stockKit());
    }
  });

  it('has the rivals spend what they win', () => {
    let t = solo();
    t = settleTour(C, t, race(t, { 0: 1 }));
    for (const d of t.drivers.filter((x) => x.seat < 0)) {
      expect(kitCost(C, d.kit)).toBeGreaterThan(0);
      expect(cashLeft(C, d)).toBeGreaterThanOrEqual(0);
    }
  });

  it('sells levels and add-ons for what the player has, and takes them back for all they cost', () => {
    const broke = solo().drivers.find((d) => d.seat === 0)!;
    expect(buy(C, broke, 'engine')).toBe('Not enough cash.');
    const you = { ...broke, earned: 600 };
    const a = buy(C, you, 'engine');
    if (typeof a === 'string') throw new Error(a);
    expect(a.kit.engine).toBe(1);
    expect(cashLeft(C, a)).toBe(600 - LEVEL_COST[0]!);
    expect(buy(C, a, 'engine')).toBe('Not enough cash.');
    expect(cashLeft(C, refund(a, 'engine'))).toBe(600);
    const rich = { ...you, earned: 99999 };
    const add = tourAddons(C)[0]!;
    const b = buy(C, rich, add.id);
    if (typeof b === 'string') throw new Error(b);
    expect(b.kit.addons).toEqual([add.id]);
    expect(buy(C, b, add.id)).toBe('Already fitted.');
    expect(refund(b, add.id).kit.addons).toEqual([]);
    let top = rich;
    for (let i = 0; i < 3; i++) top = buy(C, top, 'tyres') as typeof top;
    expect(buy(C, top, 'tyres')).toBe('Already at the top level.');
  });

  it('turns away a kit that cannot be had (what a host checks a guest’s kit with)', () => {
    const you = { ...solo().drivers.find((d) => d.seat === 0)!, earned: 600 };
    expect(withKit(C, you, { ...stockKit(), engine: 4 })).toBe('No such level.');
    expect(withKit(C, you, { ...stockKit(), addons: ['pickup.nope'] })).toBe('Not for sale.');
    expect(withKit(C, you, { ...stockKit(), engine: 3, tyres: 3 })).toBe('Not enough cash.');
    expect(typeof withKit(C, you, { ...stockKit(), guns: 1 })).toBe('object');
  });

  it('builds the car the sim races from the kit', () => {
    const s = kitSetup(C, { ...stockKit(), engine: 2, nitro: 1, guns: 2, ram: 3 });
    expect(s.tune).toEqual({ engine: 2, tyres: 0, armor: 0 });
    expect(s.fuel).toBeGreaterThan(1);
    expect(s.ram).toBeGreaterThan(1);
    expect(s.rounds).toBeGreaterThan(0);
    expect(kitSetup(C, stockKit())).toEqual({ tune: { engine: 0, tyres: 0, armor: 0 } });
  });

  it('scores and pays every place, and closes after the last race', () => {
    let t = solo(3);
    t = settleTour(C, t, race(t, { 0: 1 }));
    const you = t.drivers.find((d) => d.seat === 0)!;
    expect(you.place).toBe(1);
    expect(you.points).toBe(10);
    expect(you.paid).toBe(PLACE_PAY[0]);
    expect(cashLeft(C, you)).toBe(START_MONEY + PLACE_PAY[0]!);
    expect(standing(t, 0)).toBe(1);
    expect(t.round).toBe(1);
    t = settleTour(C, t, race(t, { 0: 8 }));
    t = settleTour(C, t, race(t, { 0: 8 }));
    expect(tourOver(t)).toBe(true);
    const table = tourTable(t);
    expect(table[0]!.points).toBeGreaterThanOrEqual(table[1]!.points);
    // every rival was paid and spent at least some of it
    for (const d of t.drivers) expect(d.earned).toBeGreaterThan(START_MONEY);
  });

  it('pays for wrecks on top of the place', () => {
    const t = solo();
    const r = race(t, { 0: 2 });
    r.order[1]!.wrecks = 2;
    const you = settleTour(C, t, r).drivers.find((d) => d.seat === 0)!;
    expect(you.paid).toBe(PLACE_PAY[1]! + 300);
  });

  it('reads a finished world: humans by seat, rivals by name', () => {
    const t = solo();
    const { humans, field } = tourEntrants(C, t);
    const w = new World({
      content: C,
      venue: [...C.venue.values()].find((v) => C.mode.get(v.mode)?.kind === 'race')!.id,
      car: humans[0]!.car,
      seed: 3,
      player: humans[0]!,
      field,
    });
    const r = readTourRace(w);
    expect(r.order).toHaveLength(TOUR_FIELD);
    const next = settleTour(C, t, r);
    expect(next.drivers.every((d) => d.place > 0)).toBe(true);
    expect(next.drivers.map((d) => d.place).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
  });

  it('is saved and read back, and a broken save is dropped', () => {
    const t = solo();
    expect(parseTour(C, JSON.stringify(t))).toEqual(t);
    expect(parseTour(C, '{"races":3}')).toBeNull();
    expect(parseTour(C, 'nope')).toBeNull();
    expect(parseTour(C, JSON.stringify({ ...t, round: 3 }))).toBeNull();
  });
});

describe('a tournament online', () => {
  const two = () =>
    newTour(C, {
      races: 3,
      seed: 9,
      humans: [me, { name: 'REX', paint: '#3fa9f5', car }],
    });
  it('leaves the grid to the humans first and names the rivals apart from them', () => {
    const t = two();
    expect(t.venues).toEqual([]);
    const { humans, field } = tourEntrants(C, t);
    expect(humans.map((h) => h.name)).toEqual(['YOU', 'REX']);
    expect(field).toHaveLength(TOUR_FIELD - 2);
    expect(field.some((e) => e.name === 'REX')).toBe(false);
  });

  it('follows the seats when a driver leaves or joins between races', () => {
    let t = settleTour(C, two(), race(two(), { 0: 1, 1: 2 }));
    t = dropSeat(t, 0);
    expect(t.drivers.find((d) => d.seat === 0)!.name).toBe('REX');
    const poorest = t.drivers.find((d) => d.seat === 0)!.earned;
    t = addSeat(t, 1, { name: 'REX', paint: '#ff5a4f', car });
    const late = t.drivers.find((d) => d.seat === 1)!;
    expect(late.points).toBe(0);
    expect(late.earned).toBe(poorest);
    expect(late.name).not.toBe('REX');
    expect(tourEntrants(C, t).field).toHaveLength(TOUR_FIELD - 2);
  });
});
