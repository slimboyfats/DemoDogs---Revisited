import { TUNE_MAX } from '@demodogs/shared';
import { Rng, type Content, type Entrant, type Setup, type Tune, type World } from '@demodogs/sim';
import { parseCup, type CupRun } from './cups';

/**
 * The career: start in the cheapest car with a little cash and drive one path of tournaments
 * (game/cups.ts), each opened by a place in the top three of the one before, spending what they
 * pay on repairs, upgrades, add-ons and better cars, until the Top Dog races you one on one at the
 * end of it. Pure rules over a plain state object, so the whole thing can be tested and saved as
 * JSON; the screens only call these functions.
 */
/** The one race of the career that is not a tournament round: the Top Dog, at the end. */
export type RaceId = 'final';
/** Upgrades beyond the three the sim tunes: they change how the car comes to the grid (`Setup`). */
export type GearId = 'nitro' | 'guns' | 'ram';
export type Gear = Record<GearId, number>;
export type Part = keyof Tune | GearId;
export const GEAR: Readonly<Record<GearId, { name: string; blurb: string; step: number }>> = {
  nitro: { name: 'NITRO', blurb: 'Boost pushes harder.', step: 0.05 },
  guns: { name: 'GUNS', blurb: 'Half as many rounds again in the bonnet gun.', step: 0.5 },
  ram: { name: 'RAM BAR', blurb: 'Your rams hurt a fifth more.', step: 0.2 },
};
const NO_GEAR: Gear = { nitro: 0, guns: 0, ram: 0 };
const isGear = (p: Part): p is GearId => p in GEAR;
/** The level of any upgrade on the car. */
export const levelOf = (k: Career, part: Part): number =>
  isGear(part) ? k.gear[part] : k.tune[part];

export interface Driver {
  name: string;
  paint: string;
}

export interface Career {
  v: 1;
  seed: number;
  /** Races entered so far. */
  day: number;
  cash: number;
  car: string;
  tune: Tune;
  /** Nitro, guns and ram bar levels, 0 to TUNE_MAX: they go with the car like the tune. */
  gear: Gear;
  /** The car's health between races, 1 to 100. */
  hp: number;
  /** Add-ons (pickup ids) bolted to the car for good: they go when the car is traded in. */
  addons: string[];
  wins: number;
  /** The twelve rivals, strongest first: four to a tier. */
  drivers: Driver[];
  champion: boolean;
  /** The tournament being run, between its rounds (game/cups.ts). */
  cup: CupRun | null;
  /** Tournaments placed in, by id: the best finish, 1 to 3. */
  trophies: Record<string, number>;
}

export const FINAL_PRIZE = 12000;
const START_CASH = 500;
const TOP_DOG: Driver = { name: 'OLD IRONJAW', paint: '#d8dce4' };

const NAMES = [
  'DUCHESS',
  'FANG',
  'GNASHER',
  'TANK',
  'DOZER',
  'REX',
  'BONES',
  'SCRAPS',
  'BISCUIT',
  'PATCH',
  'WHISKERS',
  'NIBBLES',
] as const;
const PAINTS = [
  '#9b5bd6',
  '#d3323e',
  '#34b6c2',
  '#5a6cf0',
  '#f08c2a',
  '#4fbf6a',
  '#e45fa8',
  '#c9d23a',
  '#8a8f99',
  '#b5793a',
  '#6fd0a8',
  '#d9a0c8',
] as const;

/** The car shop, cheapest first. */
export function shop(c: Content): { id: string; name: string; blurb: string; price: number }[] {
  return [...c.car.values()]
    .map((m) => ({ id: m.id, name: m.meta.name, blurb: m.meta.description, price: m.price }))
    .sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1));
}

export function newCareer(c: Content, seed: number): Career {
  return {
    v: 1,
    seed,
    day: 0,
    cash: START_CASH,
    car: shop(c)[0]!.id,
    tune: { engine: 0, tyres: 0, armor: 0 },
    gear: { ...NO_GEAR },
    hp: 100,
    addons: [],
    wins: 0,
    drivers: NAMES.map((name, i) => ({ name, paint: PAINTS[i]! })),
    champion: false,
    cup: null,
    trophies: {},
  };
}

const priceOf = (c: Content, car: string): number => c.car.get(car)?.price ?? 0;

/** What the next level of an upgrade costs on this car, or null at the top level. */
export function upgradeCost(c: Content, k: Career, part: Part): number | null {
  const lv = levelOf(k, part);
  if (lv >= TUNE_MAX) return null;
  return Math.round(((400 + priceOf(c, k.car) * 0.06) * (lv + 1)) / 50) * 50;
}

function spentOnTune(c: Content, k: Career): number {
  let sum = 0;
  const at = (part: Part, lv: number): Career =>
    isGear(part)
      ? { ...k, gear: { ...k.gear, [part]: lv } }
      : { ...k, tune: { ...k.tune, [part]: lv } };
  for (const part of ['engine', 'tyres', 'armor', 'nitro', 'guns', 'ram'] as const)
    for (let lv = 0; lv < levelOf(k, part); lv++) sum += upgradeCost(c, at(part, lv), part)!;
  return sum;
}

export interface AddOn {
  id: string;
  name: string;
  blurb: string;
  price: number;
}

/** The add-ons for sale in the garage: bolted on and kept until the car is traded in. */
export function addOns(c: Content): AddOn[] {
  return [...c.pickup.values()]
    .filter((m) => m.price !== undefined)
    .map((m) => ({ id: m.id, name: m.meta.name, blurb: m.meta.description, price: m.price! }))
    .sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1));
}

const spentOnAddons = (c: Content, k: Career): number =>
  k.addons.reduce((s, id) => s + (c.pickup.get(id)?.price ?? 0), 0);

/** What the dealer gives for the car you have: less for its age, its upgrades and its dents. */
export function tradeIn(c: Content, k: Career): number {
  const worth = priceOf(c, k.car) * 0.6 + (spentOnTune(c, k) + spentOnAddons(c, k)) * 0.5;
  return Math.round((worth * (0.6 + 0.4 * (k.hp / 100))) / 50) * 50;
}

/** What a full repair costs. */
export function repairCost(c: Content, k: Career): number {
  return Math.ceil((100 - k.hp) * (4 + priceOf(c, k.car) / 1500));
}

export type Buy = { ok: true; career: Career } | { ok: false; why: string };
const no = (why: string): Buy => ({ ok: false, why });
const yes = (career: Career): Buy => ({ ok: true, career });

export function buyUpgrade(c: Content, k: Career, part: Part): Buy {
  const cost = upgradeCost(c, k, part);
  if (cost === null) return no('Already at the top level.');
  if (cost > k.cash) return no('Not enough cash.');
  const paid = { ...k, cash: k.cash - cost };
  return yes(
    isGear(part)
      ? { ...paid, gear: { ...k.gear, [part]: k.gear[part] + 1 } }
      : { ...paid, tune: { ...k.tune, [part]: k.tune[part] + 1 } },
  );
}

export function repair(c: Content, k: Career): Buy {
  if (k.cup?.sealed) return no('No repairs until this tournament is over.');
  const cost = repairCost(c, k);
  if (cost === 0) return no('Nothing to fix.');
  if (cost <= k.cash) return yes({ ...k, cash: k.cash - cost, hp: 100 });
  // not enough for all of it: fix what the cash covers
  const per = cost / (100 - k.hp);
  const fixed = Math.floor(k.cash / per);
  if (fixed < 1) return no('Not enough cash.');
  return yes({ ...k, cash: k.cash - Math.ceil(fixed * per), hp: k.hp + fixed });
}

/** Swap cars: the old one is traded in, the new one arrives stock and whole. */
export function buyCar(c: Content, k: Career, car: string): Buy {
  if (car === k.car) return no('You already drive it.');
  if (!c.car.has(car)) return no('No such car.');
  if (k.cup) return no('Finish the tournament in the car you entered.');
  const cost = priceOf(c, car) - tradeIn(c, k);
  if (cost > k.cash) return no('Not enough cash.');
  return yes({
    ...k,
    cash: k.cash - cost,
    car,
    tune: { engine: 0, tyres: 0, armor: 0 },
    gear: { ...NO_GEAR },
    addons: [],
    hp: 100,
  });
}

/** Buy an add-on: bolted on for good, until the car is traded in. */
export function buyAddon(c: Content, k: Career, id: string): Buy {
  const m = c.pickup.get(id);
  if (!m || m.price === undefined) return no('Not for sale.');
  if (k.addons.includes(id)) return no('Already fitted.');
  if (m.price > k.cash) return no('Not enough cash.');
  return yes({ ...k, cash: k.cash - m.price, addons: [...k.addons, id] });
}

export interface RaceSetup {
  race: RaceId;
  venue: string;
  seed: number;
  field: Entrant[];
  player: Setup;
}

/** The add-ons a rival has bolted on: none in the backyard, more the higher the tier and seat. */
function rivalAddons(c: Content, tier: number, seat: number, i: number): string[] {
  const all = addOns(c);
  const n = Math.min(all.length, Math.max(0, tier + (seat > 1 ? 1 : 0) - 1));
  return Array.from({ length: n }, (_, j) => all[(i * 3 + j * 2 + 1) % all.length]!.id).filter(
    (id, j, list) => list.indexOf(id) === j,
  );
}

/** The car a rival brings: better cars and more upgrades the higher their tier and seat. */
export function rivalEntry(c: Content, d: Driver, i: number): Entrant {
  const cars = shop(c);
  const tier = 2 - Math.floor(i / 4);
  const seat = 3 - (i % 4);
  // six steps up the price list, from the cheapest car to the dearest, however long the list is
  const car = cars[Math.round(((tier * 2 + (seat > 1 ? 1 : 0)) / 5) * (cars.length - 1))]!;
  const lv = Math.min(TUNE_MAX, Math.floor((tier + seat) / 2));
  return {
    car: car.id,
    name: d.name,
    paint: d.paint,
    tune: { engine: lv, tyres: lv, armor: Math.max(0, lv - 1) },
    skill: 0.84 + tier * 0.06 + seat * 0.015,
    fit: rivalAddons(c, tier, seat, i),
  };
}

/** The Top Dog's race: one on one, in the dearest car with everything on it, and your car. */
export function raceSetup(c: Content, k: Career): RaceSetup {
  const rng = new Rng(k.seed + k.day * 7919 + 1);
  const venues = [...c.venue.values()]
    .filter((v) => c.mode.get(v.mode)?.kind === 'race')
    .map((v) => v.id)
    .sort();
  const venue = venues[(k.day + 3) % venues.length]!;
  const best = shop(c).at(-1)!;
  const field: Entrant[] = [
    {
      car: best.id,
      name: TOP_DOG.name,
      paint: TOP_DOG.paint,
      tune: { engine: TUNE_MAX, tyres: TUNE_MAX, armor: TUNE_MAX },
      skill: 1.04,
      fit: addOns(c).map((a) => a.id),
    },
  ];
  return { race: 'final', venue, seed: rng.int(2 ** 31), field, player: playerSetup(c, k) };
}

/** Your car as it comes to the grid: its tune, its dents, its gear and its add-ons. */
export function playerSetup(c: Content, k: Career): Setup {
  const byId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : 1);
  const gun = [...c.weapon.values()].sort(byId).find((w) => w.kind === 'gun');
  const ram = 1 + GEAR.ram.step * k.gear.ram;
  const fuel = 1 + GEAR.nitro.step * k.gear.nitro;
  return {
    tune: { ...k.tune },
    hp: k.hp,
    ...(ram !== 1 ? { ram } : {}),
    ...(fuel !== 1 ? { fuel } : {}),
    ...(k.gear.guns && gun?.ammo
      ? { rounds: Math.round(gun.ammo * (1 + GEAR.guns.step * k.gear.guns)) }
      : {}),
    fit: k.addons.filter((id) => c.pickup.has(id)),
  };
}

/** How a race came out, read off the finished world. */
export interface Outcome {
  /** Finishing order by name, the player as 'YOU'. */
  order: string[];
  /** The player's car was wrecked: no pay, and it is towed home a write-off short of scrap. */
  wrecked: boolean;
  /** Health left at the flag. */
  hp: number;
  /** Health lost during the race. */
  damage: number;
  /** Rivals the player wrecked, and whether none was left running. */
  wrecks: number;
  cleared: boolean;
  /** Money picked up off the track. It is kept wherever the car finished, unless it was wrecked. */
  cash?: number;
  /** The player's time at the flag, if the car got there (s). */
  time?: number;
  /** Wrecks by each rival, by name. */
  wrecksOf?: Record<string, number>;
}

export interface Payout {
  place: number;
  lines: { label: string; cash: number }[];
  total: number;
  champion: boolean;
}

/** Settle the Top Dog's race: the prize and the title for a win, and the damage carried home. */
export function settle(k: Career, o: Outcome): { career: Career; payout: Payout } {
  const place = o.order.indexOf('YOU') + 1;
  const won = !o.wrecked && place === 1;
  const lines: Payout['lines'] = won ? [{ label: 'BEAT THE TOP DOG', cash: FINAL_PRIZE }] : [];
  if (!o.wrecked && (o.cash ?? 0) > 0) lines.push({ label: 'PICKED UP', cash: o.cash! });
  const total = lines.reduce((s, l) => s + l.cash, 0);
  return {
    career: {
      ...k,
      day: k.day + 1,
      cash: k.cash + total,
      hp: o.wrecked ? 10 : Math.max(1, Math.round(o.hp)),
      wins: k.wins + (won ? 1 : 0),
      champion: k.champion || won,
    },
    payout: { place, lines, total, champion: won && !k.champion },
  };
}

/** Read a saved career back; anything that is not one gives null. */
export function parseCareer(c: Content, json: string | null): Career | null {
  if (!json) return null;
  try {
    const k = JSON.parse(json) as Career;
    if (k.v !== 1 || !c.car.has(k.car) || !Array.isArray(k.drivers) || k.drivers.length !== 12)
      return null;
    if (![k.cash, k.hp, k.day, k.seed].every(Number.isFinite)) return null;
    // a career saved before there were add-ons has none; one that names an add-on since gone loses it
    const ids = (v: unknown): string[] =>
      Array.isArray(v)
        ? v.filter((id): id is string => typeof id === 'string' && c.pickup.has(id))
        : [];
    const lv = (n: unknown): number =>
      typeof n === 'number' && Number.isFinite(n)
        ? Math.max(0, Math.min(TUNE_MAX, Math.floor(n)))
        : 0;
    const g = (k.gear ?? {}) as Partial<Gear>;
    const trophies: Record<string, number> = {};
    for (const [id, place] of Object.entries(k.trophies ?? {}))
      if (place === 1 || place === 2 || place === 3) trophies[id] = place;
    // a career from before the path of tournaments keeps its car, cash and trophies; the
    // ladder's points, the loan shark's debt and the one-race kit are gone with the screens
    const t = (k.tune ?? {}) as Partial<Tune>;
    return {
      v: 1,
      seed: k.seed,
      day: k.day,
      cash: k.cash,
      car: k.car,
      tune: { engine: lv(t.engine), tyres: lv(t.tyres), armor: lv(t.armor) },
      gear: { nitro: lv(g.nitro), guns: lv(g.guns), ram: lv(g.ram) },
      hp: Math.max(1, Math.min(100, k.hp)),
      addons: ids(k.addons),
      wins: Number.isFinite(k.wins) ? k.wins : 0,
      drivers: k.drivers.map((d) => ({ name: String(d.name), paint: String(d.paint) })),
      champion: k.champion === true,
      // a tournament saved half run is kept only if it still makes sense (cups.ts checks it)
      cup: parseCup(k, k.cup),
      trophies,
    };
  } catch {
    return null;
  }
}

/** Read a finished race off its world. */
export function readOutcome(w: World): Outcome {
  const P = w.player;
  const rivals = w.cars.filter((c) => c !== P);
  return {
    order: w.standings().map((c) => (c === P ? 'YOU' : c.name)),
    wrecked: P.wrecked,
    hp: P.hp,
    damage: P.hp0 - P.hp,
    wrecks: P.wrecks,
    cleared: rivals.length > 0 && rivals.every((c) => c.wrecked),
    cash: P.cash,
    ...(P.finished && !P.wrecked ? { time: P.finishTime } : {}),
    wrecksOf: Object.fromEntries(rivals.map((c) => [c.name, c.wrecks])),
  };
}

/** Giving up a race: last place, no pay, and the car comes home as it is. */
export function forfeit(w: World): Outcome {
  const P = w.player;
  return {
    order: [...w.cars.filter((c) => c !== P).map((c) => c.name), 'YOU'],
    wrecked: P.wrecked,
    hp: P.hp,
    damage: P.hp0 - P.hp,
    wrecks: 0,
    cleared: false,
  };
}
