import { TUNE_MAX, TourSchema, type Tour, type TourDriver, type TourKit } from '@demodogs/shared';
import { Rng, type Content, type Entrant, type Setup } from '@demodogs/sim';
import { GEAR } from './career';

/**
 * A tournament for the RACE and ONLINE screens: a few races in a row, points for every place,
 * and money for every place to spend on the car in the pit between them. What is bought lasts
 * only as long as the tournament: the next one starts every car stock again. Rivals spend their
 * winnings by the same prices, so upgrades keep a field close rather than leaving it behind.
 * Pure rules over a plain object (shared `Tour`), so the host of an online room can send it whole
 * and every screen builds the same upgraded field from it.
 */
export type { Tour, TourDriver, TourKit };
export type TourPart = Exclude<keyof TourKit, 'addons'>;

export const TOUR_RACES = [3, 4, 5] as const;
/** Cars on the grid, rivals filling the seats the humans leave. */
export const TOUR_FIELD = 8;
/** What every car has to spend before the first race. */
export const START_MONEY = 600;
/** What each place pays, first to eighth (and anything further back). */
export const PLACE_PAY: readonly number[] = [1000, 850, 700, 600, 500, 400, 350, 300];
/** And on top, for each car wrecked. */
export const WRECK_PAY = 150;
export const TOUR_POINTS: readonly number[] = [10, 8, 6, 5, 4, 3, 2, 1];
/** What the first, second and third level of an upgrade cost. */
export const LEVEL_COST: readonly number[] = [300, 600, 900];

export const PARTS: readonly { part: TourPart; name: string; blurb: string }[] = [
  { part: 'engine', name: 'ENGINE', blurb: 'Top speed and pull.' },
  { part: 'tyres', name: 'TYRES', blurb: 'Grip in the bends.' },
  { part: 'armor', name: 'ARMOUR', blurb: 'Takes more before it breaks.' },
  { part: 'nitro', name: GEAR.nitro.name, blurb: GEAR.nitro.blurb },
  { part: 'guns', name: GEAR.guns.name, blurb: GEAR.guns.blurb },
  { part: 'ram', name: GEAR.ram.name, blurb: GEAR.ram.blurb },
];
const PART_IDS = PARTS.map((p) => p.part);

const RIVALS = [
  ['REX', '#4fbf6a'],
  ['BISCUIT', '#9b5bd6'],
  ['FANG', '#e45fa8'],
  ['DOZER', '#f08c2a'],
  ['GNASHER', '#34b6c2'],
  ['SCRAPS', '#c9d23a'],
  ['BONES', '#d3323e'],
  ['TANK', '#5a6cf0'],
  ['DUCHESS', '#b5793a'],
  ['PATCH', '#6fd0a8'],
] as const;

export const stockKit = (): TourKit => ({
  engine: 0,
  tyres: 0,
  armor: 0,
  nitro: 0,
  guns: 0,
  ram: 0,
  addons: [],
});

/** The add-ons the pit sells, cheapest first, at half the career's price. */
export function tourAddons(
  c: Content,
): { id: string; name: string; blurb: string; price: number }[] {
  return [...c.pickup.values()]
    .filter((m) => m.price !== undefined)
    .map((m) => ({
      id: m.id,
      name: m.meta.name,
      blurb: m.meta.description,
      price: Math.round(m.price! / 2 / 50) * 50,
    }))
    .sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1));
}

/** The next level of a part, or null at the top. */
export const partCost = (kit: TourKit, part: TourPart): number | null =>
  kit[part] >= TUNE_MAX ? null : LEVEL_COST[kit[part]]!;

/** What a kit cost altogether. */
export function kitCost(c: Content, kit: TourKit): number {
  let sum = 0;
  for (const p of PART_IDS) for (let lv = 0; lv < kit[p]; lv++) sum += LEVEL_COST[lv]!;
  const prices = new Map(tourAddons(c).map((a) => [a.id, a.price]));
  for (const id of kit.addons) sum += prices.get(id) ?? 0;
  return sum;
}

export const cashLeft = (c: Content, d: TourDriver): number => d.earned - kitCost(c, d.kit);

/**
 * A driver with a new kit, if the kit is one that can be had: levels in range, add-ons that are
 * for sale and fitted once, and no more spent than was won. Otherwise why not. Online, the host
 * runs every guest's kit through this.
 */
export function withKit(c: Content, d: TourDriver, kit: TourKit): TourDriver | string {
  if (PART_IDS.some((p) => !Number.isInteger(kit[p]) || kit[p] < 0 || kit[p] > TUNE_MAX))
    return 'No such level.';
  const sold = new Set(tourAddons(c).map((a) => a.id));
  if (kit.addons.some((id, i) => !sold.has(id) || kit.addons.indexOf(id) !== i))
    return 'Not for sale.';
  if (kitCost(c, kit) > d.earned) return 'Not enough cash.';
  return { ...d, kit: { ...kit, addons: [...kit.addons] } };
}

/** Buy the next level of a part, or an add-on (by its pickup id). */
export function buy(c: Content, d: TourDriver, what: TourPart | string): TourDriver | string {
  if ((PART_IDS as string[]).includes(what)) {
    const part = what as TourPart;
    if (partCost(d.kit, part) === null) return 'Already at the top level.';
    return withKit(c, d, { ...d.kit, [part]: d.kit[part] + 1 });
  }
  if (d.kit.addons.includes(what)) return 'Already fitted.';
  return withKit(c, d, { ...d.kit, addons: [...d.kit.addons, what] });
}

/** Take back the last level of a part, or an add-on, for all it cost: the pit is not a shop. */
export function refund(d: TourDriver, what: TourPart | string): TourDriver {
  if ((PART_IDS as string[]).includes(what)) {
    const part = what as TourPart;
    return d.kit[part] > 0 ? { ...d, kit: { ...d.kit, [part]: d.kit[part] - 1 } } : d;
  }
  return { ...d, kit: { ...d.kit, addons: d.kit.addons.filter((id) => id !== what) } };
}

/** A kit as the sim takes it: the tune, the gear's multipliers and the add-ons bolted on. */
export function kitSetup(c: Content, kit: TourKit): Setup {
  const gun = [...c.weapon.values()]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .find((w) => w.kind === 'gun');
  const ram = 1 + GEAR.ram.step * kit.ram;
  const fuel = 1 + GEAR.nitro.step * kit.nitro;
  return {
    tune: { engine: kit.engine, tyres: kit.tyres, armor: kit.armor },
    ...(ram !== 1 ? { ram } : {}),
    ...(fuel !== 1 ? { fuel } : {}),
    ...(kit.guns && gun?.ammo
      ? { rounds: Math.round(gun.ammo * (1 + GEAR.guns.step * kit.guns)) }
      : {}),
    ...(kit.addons.length ? { fit: kit.addons.filter((id) => c.pickup.has(id)) } : {}),
  };
}

/**
 * How a rival spends: a level at a time in its own order of parts, the cheapest first, and
 * add-ons once every part is two levels up. Worked out from its place in the list alone.
 */
export function rivalSpend(c: Content, d: TourDriver, i: number): TourDriver {
  const order = PART_IDS.map((_, j) => PART_IDS[(i + j) % PART_IDS.length]!);
  const addons = tourAddons(c);
  let at = d;
  for (;;) {
    const parts = order
      .filter((p) => partCost(at.kit, p) !== null)
      .sort((a, b) => partCost(at.kit, a)! - partCost(at.kit, b)!);
    let next: TourDriver | string = 'none';
    for (const p of parts) {
      next = buy(c, at, p);
      if (typeof next !== 'string') break;
    }
    if (typeof next === 'string' && PART_IDS.every((p) => at.kit[p] >= 2))
      for (let j = 0; j < addons.length; j++) {
        const a = addons[(i * 3 + j) % addons.length]!;
        if (at.kit.addons.includes(a.id)) continue;
        next = buy(c, at, a.id);
        if (typeof next !== 'string') break;
      }
    if (typeof next === 'string') return at;
    at = next;
  }
}

export interface TourHuman {
  name: string;
  paint: string;
  car: string;
}

const raceVenues = (c: Content): string[] =>
  [...c.venue.values()]
    .filter((v) => c.mode.get(v.mode)?.kind === 'race')
    .map((v) => v.id)
    .sort();

/**
 * A new tournament: the humans by seat, rivals to fill the grid (named apart from the humans,
 * in cars round the list), and the tracks drawn from the seed when `draw` is set.
 */
export function newTour(
  c: Content,
  o: { races: number; seed: number; humans: TourHuman[]; draw?: boolean },
): Tour {
  const rng = new Rng(o.seed);
  const cars = [...c.car.keys()].sort();
  const taken = new Set(o.humans.map((h) => h.name));
  const names = rng.shuffle(RIVALS.filter(([n]) => !taken.has(n)));
  const blank = { points: 0, earned: START_MONEY, kit: stockKit(), place: 0, paid: 0 };
  const drivers: TourDriver[] = o.humans.map((h, seat) => ({ ...h, seat, ...blank }));
  const first = rng.int(cars.length);
  for (let i = 0; drivers.length < TOUR_FIELD && i < names.length; i++) {
    const [name, paint] = names[i]!;
    drivers.push({ name, paint, car: cars[(first + i) % cars.length]!, seat: -1, ...blank });
  }
  const pool = raceVenues(c);
  const venues: string[] = [];
  if (o.draw && pool.length)
    for (let i = 0, bag: string[] = []; i < o.races; i++) {
      if (!bag.length) bag = rng.shuffle(pool);
      venues.push(bag.pop()!);
    }
  return shopRivals(c, { races: o.races, round: 0, seed: o.seed, venues, drivers });
}

function shopRivals(c: Content, t: Tour): Tour {
  return {
    ...t,
    drivers: t.drivers.map((d, i) => (d.seat < 0 ? rivalSpend(c, d, i) : d)),
  };
}

export const tourOver = (t: Tour): boolean => t.round >= t.races;
export const nextVenue = (t: Tour): string | undefined => t.venues[t.round];
export const humansOf = (t: Tour): TourDriver[] =>
  t.drivers.filter((d) => d.seat >= 0).sort((a, b) => a.seat - b.seat);

/** The cars on the grid for the next race: the humans by seat, and the rivals that fit. */
export function tourEntrants(c: Content, t: Tour): { humans: Entrant[]; field: Entrant[] } {
  const entrant = (d: TourDriver): Entrant => ({
    car: d.car,
    name: d.name,
    paint: d.paint,
    ...kitSetup(c, d.kit),
  });
  const humans = humansOf(t);
  const rivals = t.drivers
    .filter((d) => d.seat < 0)
    .slice(0, Math.max(0, TOUR_FIELD - humans.length));
  return { humans: humans.map(entrant), field: rivals.map(entrant) };
}

/** A finished race as the tournament needs it: each car's seat (or -1), name and wrecks, in order. */
export interface TourResult {
  order: { seat: number; name: string; wrecks: number }[];
}

/** Read a finished world: humans by their seat, rivals by name. */
export function readTourRace(w: {
  standings(): { seat: number; name: string; wrecks: number }[];
}): TourResult {
  return { order: w.standings().map((c) => ({ seat: c.seat, name: c.name, wrecks: c.wrecks })) };
}

/** Score a race, pay every car for its place and its wrecks, and let the rivals shop. */
export function settleTour(c: Content, t: Tour, r: TourResult): Tour {
  const drivers = t.drivers.map((d): TourDriver => {
    const at = r.order.findIndex((x) =>
      d.seat >= 0 ? x.seat === d.seat : x.seat < 0 && x.name === d.name,
    );
    if (at < 0) return { ...d, place: 0, paid: 0 };
    const paid = (PLACE_PAY[at] ?? PLACE_PAY.at(-1)!) + WRECK_PAY * r.order[at]!.wrecks;
    return {
      ...d,
      place: at + 1,
      paid,
      earned: d.earned + paid,
      points: d.points + (TOUR_POINTS[at] ?? 0),
    };
  });
  return shopRivals(c, { ...t, round: t.round + 1, drivers });
}

/** The table, best first: points, then the last race's place. */
export function tourTable(t: Tour): TourDriver[] {
  const last = (d: TourDriver) => (d.place === 0 ? 99 : d.place);
  return [...t.drivers].sort((a, b) => b.points - a.points || last(a) - last(b));
}

/** Where a driver stands in the table, from 1. */
export const standing = (t: Tour, seat: number): number =>
  tourTable(t).findIndex((d) => d.seat === seat) + 1;

/**
 * Online, the seats change between races: one leaves (`drop`, the seats after it move up) or a
 * new one joins mid-way (`add`, with as much money as the poorest human has won, and no points).
 */
export function dropSeat(t: Tour, seat: number): Tour {
  return {
    ...t,
    drivers: t.drivers
      .filter((d) => d.seat !== seat)
      .map((d) => (d.seat > seat ? { ...d, seat: d.seat - 1 } : d)),
  };
}

export function addSeat(t: Tour, seat: number, h: TourHuman): Tour {
  if (t.drivers.some((d) => d.seat === seat)) return t;
  const humans = humansOf(t);
  const earned = humans.length ? Math.min(...humans.map((d) => d.earned)) : START_MONEY;
  const name = t.drivers.some((d) => d.name === h.name) ? `${h.name.slice(0, 10)}${seat}` : h.name;
  const d: TourDriver = { ...h, name, seat, points: 0, earned, kit: stockKit(), place: 0, paid: 0 };
  return { ...t, drivers: [...t.drivers, d] };
}

/** A human's car or name changed in the lobby: the tournament follows (a new car starts stock). */
export function reseat(t: Tour, seat: number, h: TourHuman): Tour {
  return {
    ...t,
    drivers: t.drivers.map((d) =>
      d.seat !== seat
        ? d
        : {
            ...d,
            name: h.name,
            paint: h.paint,
            ...(d.car !== h.car ? { car: h.car, kit: stockKit() } : {}),
          },
    ),
  };
}

/** A tournament read back from storage, or null. */
export function parseTour(c: Content, json: string | null): Tour | null {
  if (!json) return null;
  try {
    const r = TourSchema.safeParse(JSON.parse(json));
    if (!r.success || tourOver(r.data)) return null;
    const t = r.data;
    if (t.drivers.some((d) => !c.car.has(d.car)) || t.venues.some((v) => !c.venue.has(v)))
      return null;
    // an add-on since gone from the game is handed back
    return {
      ...t,
      drivers: t.drivers.map((d) => ({
        ...d,
        kit: { ...d.kit, addons: d.kit.addons.filter((id) => c.pickup.has(id)) },
      })),
    };
  } catch {
    return null;
  }
}
