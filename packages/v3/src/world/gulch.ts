import type { Beyond } from '../engine/afar';
import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { chain, normalize, rotation, scaling, translation, type Mat4 } from '../engine/math';
import type { Floor } from '../engine/plain';
import { DIG, HOUSE, RUSH, SHACK } from '../models/gulch';
import { BLUFF, BLUFFS, LEDGE, RED } from '../models/hoodoo';
import { cloud, dice, waves } from '../models/kit';
import { BOARD } from '../models/stadium';
import { CARS, STEAM } from '../models/steam';
import { STAND } from '../models/trackside';
import type { Course } from './course';
import { LEVEL, type Ground } from './ground';
import {
  HOME,
  homely,
  HOMES,
  lap,
  lined,
  Near,
  oblong,
  of,
  outside,
  Pitch,
  plates,
  spots,
  WHOLE,
  type Arena,
  type Rules,
} from './pitch';
import type { Laid, Lie } from './yard';

/**
 * The canyon: an arena between walls of red rock. Towers of balanced rocks stand in one long line
 * from dome to dome, in two great bends, with a giant one in the middle: they are dominoes
 * (game/towers.ts). About them lies what a gold rush left: a street of wooden houses, a mine and its
 * carts, wagons round a fire, the bones of something big. A steam train goes round it all on a shelf
 * in the rock.
 */

/** Its edge: straight along both its sides, and rounder at the ends. */
const EDGE = { x: 2790, y: 2267, r: 1700 } as const;
/** The grandstands in the middle of its long sides. */
const SEATS = { n: 5, each: 209 } as const;
/** The trail the wagons take round it: how far its middle is from the edge, and half its width. */
const TRAIL = { off: 112, half: 58 } as const;
export const gulchCourse = (): Course => lap(EDGE, TRAIL.off);
const out = outside(EDGE);

// ---- where things are in one half of it; the other has the same, turned

/** The line of towers from the giant one to the dome: a part of a circle that goes through both and
 * so far aside between them. The first tower stands `from` along it, and the next ones `gap` on. */
const LINE = { aside: 560, from: 300, gap: 221, n: 10 } as const;
const ARC = (() => {
  const half = HOME.x / 2;
  const r = (half * half + LINE.aside * LINE.aside) / (2 * LINE.aside);
  return { x: half, y: LINE.aside - r, r, first: Math.atan2(r - LINE.aside, -half) };
})();
/** A place so far along that line. */
const along = (s: number): readonly [number, number] => {
  const a = ARC.first - s / ARC.r;
  return [ARC.x + Math.cos(a) * ARC.r, ARC.y + Math.sin(a) * ARC.r];
};
/** How many looks a tower may have. */
const LOOKS = 4;
/** A ring of them: whoever has one fall has it go all the way round. */
const RING = { x: 1060, y: -900, r: 300, n: 8 } as const;
/** Every tower but the giant one: where it stands. */
const TOWERS: readonly (readonly [number, number])[] = [
  ...Array.from({ length: LINE.n }, (_, i) => along(LINE.from + i * LINE.gap)),
  ...Array.from({ length: RING.n }, (_, i): readonly [number, number] => {
    const a = ((i + 0.5) / RING.n) * Math.PI * 2;
    return [RING.x + Math.cos(a) * RING.r, RING.y + Math.sin(a) * RING.r];
  }),
];
/** Under the giant one. */
const MIDDLE = 168;

/** The street: how far the fronts of its houses are apart, and how many there are on each side. */
const STREET = { x: 960, y: 1330, wide: 190, n: 3, apart: 122 } as const;
/** The mine, and the carts on the rails that come out of it. */
const MINE = { x: 2180, y: 1120, a: Math.PI + 0.42, carts: 7, gap: 62, first: 150 } as const;
/** The bones. */
const BONES = { x: 2060, y: -1160, a: 2.6 } as const;
/** Wagons in a ring, a fire in the middle of it. */
const CAMP = { x: 1130, y: -1770, r: 118, n: 6 } as const;
const TANK = { x: 1720, y: 1690 } as const;
/** Boxes of what blows a way into the rock: one sets off the next. */
const BLAST = { x: 430, y: -1500, gap: 52, half: 96 } as const;
/** Carts and crates, side by side. */
const STACKS = [
  [520, -330],
  [1560, -330],
  [1620, 850],
  [330, 860],
] as const;
/** Cactuses, three and three. */
const GREEN = [
  [420, 1500],
  [1560, 1290],
  [2420, 420],
  [2420, -420],
  [1500, -1360],
  [560, -900],
  [1730, -1760],
] as const;

const BIG_PADS = [
  [2240, 1530],
  [2240, -1530],
  [0, 2153],
] as const;
const SMALL_PADS = [
  [470, 0],
  [930, 0],
  [1170, 0],
  [STREET.x - 330, STREET.y],
  [STREET.x + 330, STREET.y],
  [RING.x - 460, RING.y],
  [RING.x + 460, RING.y],
  [BLAST.x - 330, BLAST.y - 60],
  [CAMP.x + 330, CAMP.y],
  [2360, 620],
  [2360, -620],
  [2676, 420],
  [2676, -420],
  [1180, 2150],
  [1180, -2150],
  [0, 800],
  [0, 1500],
  [1080, 280],
] as const;

export const GULCH: Arena = {
  whole: WHOLE,
  sees: 640,
  homes: HOMES,
  poses: { x: -900, y: -300, a: 2.25, round: 0.6 },
  inside: (x, y) => -4 - out(x, y),
  beyond: beyond(),
  // the towers, the train and a strip of the sky stand over the rim
  looks: { tilt: 23, lens: 59.5, climbs: 0.6 },
  crates: spots(true, [
    [0, 420],
    [1560, 0],
    [RING.x, RING.y],
    [STREET.x, STREET.y],
    [2443, 850],
    [2443, -850],
    [CAMP.x - 420, CAMP.y - 60],
  ]),
  pads: [...spots(true, BIG_PADS), ...spots(false, SMALL_PADS)],
};

/** Some time after noon: the rock is at its reddest, and all of it throws a shadow. */
export const GULCH_DAY: Light = {
  ...NOON,
  from: normalize([-0.66, -0.52, 0.8]),
  sun: [1, 0.92, 0.77],
};

// ---- the ground

/** What lies about the foot of a tower: so far broken stones, so far bare rock. */
const FOOT = { r: 62, bare: 40 } as const;
/** The feet of the towers, and what lies about them. */
const feet = new Near(
  [...TOWERS, ...TOWERS.map(([x, y]) => [-x, -y] as const)].map(([x, y]) => ({ x, y })),
  () => FOOT.r,
);

/** Sandstone, laid in flat pieces. */
function flags(x: number, y: number, roll: number, big = 26): number {
  const row = Math.floor(y / big);
  const u = x + dice(row, 5) * big * 2;
  const [a, b] = [((u % (big * 1.6)) + big * 1.6) % (big * 1.6), ((y % big) + big) % big];
  if (a < 1.3 || b < 1.3) return of(M.rust2, 0.2 + roll * 0.3);
  const own = dice(Math.floor(u / (big * 1.6)), row, 6);
  return of(own > 0.7 ? M.sand : M.rust4, 0.2 + ((own * 1.4) % 1) * 0.5 + roll * 0.16);
}

/** What was laid down where something stands: 0 where that is the canyon's own ground. */
function floors(x: number, y: number, roll: number): number {
  // the line the towers stand in, from the middle to the dome: a way of pale stone, its edges red
  const line = y > -30 ? Math.abs(Math.hypot(x - ARC.x, y - ARC.y) - ARC.r) : 99;
  const ring = Math.abs(Math.hypot(x - RING.x, y - RING.y) - RING.r);
  const off = Math.min(line, ring);
  if (off < 44) return off > 37 ? of(M.rust1, 0.3 + roll * 0.4) : flags(x, y, roll);
  // the street: trodden earth with ruts in it
  let [u, v] = [x - STREET.x, y - STREET.y];
  const long = STREET.n * STREET.apart * 0.5 + 40;
  if (Math.abs(u) < long && Math.abs(v) < STREET.wide / 2) {
    const rut = Math.min(Math.abs(Math.abs(v) - 22), Math.abs(Math.abs(v) - 52));
    const wob = waves(u / 60, v / 40, 12) * 8;
    return of(M.desertDark, (rut + wob < 9 ? 0.12 : 0.42) + roll * 0.3);
  }
  // the rails out of the mine
  [u, v] = turned(x - MINE.x, y - MINE.y, MINE.a);
  if (u > 0 && u < MINE.first + MINE.carts * MINE.gap && Math.abs(v) < 20) {
    if (Math.abs(Math.abs(v) - 10.5) < 1.6) return of(M.steel, 0.4 + roll * 0.3);
    if (((u % 12) + 12) % 12 < 5 && Math.abs(v) < 17) return of(M.woodDark, 0.3 + roll * 0.4);
    return of(M.stone, 0.2 + dice(x >> 1, y >> 1, 8) * 0.6);
  }
  // where there is a fire among the wagons: burnt ground
  const fire = Math.hypot(x - CAMP.x, y - CAMP.y) + waves(x / 12, y / 12, 4) * 12;
  if (fire < 34) return of(fire < 22 ? M.char : M.ash, 0.3 + roll * 0.4);
  // the powder: keep off
  const deep = oblong(x - BLAST.x, y - BLAST.y, BLAST.half, BLAST.half);
  if (deep > 0) {
    if (deep < 13)
      return of((Math.floor((x + y) / 13) & 1) === 0 ? M.kerbRed : M.white, 0.35 + roll * 0.3);
    return flags(x, y, roll, 20);
  }
  return 0;
}

/** A place as something sees it that is turned that way. */
function turned(x: number, y: number, a: number): readonly [number, number] {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return [x * c + y * s, y * c - x * s];
}

/** Under the giant one: a sun, as somebody painted it on a rock long ago. */
function sun(x: number, y: number, mid: number, roll: number): number {
  const tone = 0.3 + roll * 0.36;
  if (mid > MIDDLE - 6) return of(M.rust1, tone);
  const turn = (Math.atan2(y, x) / Math.PI + 1) * 9;
  const ray = Math.abs((turn % 1) - 0.5) * 2;
  if (mid > 92) return (MIDDLE - mid) / 70 > ray ? of(M.rust1, tone) : of(M.rust4, tone);
  return mid > 84 ? of(M.rust4, tone) : of(M.rustDark, tone);
}

/** Sand that water and wind have drawn long lines in, one tone of red after another. */
function sandy(x: number, y: number, roll: number, edge: number): number {
  const bent = waves(x / 340, y / 340, 21) * 5.4 + waves(x / 120, y / 90, 22) * 0.7;
  const band = (((y * 0.0052 + x * 0.0016 + bent) % 1) + 1) % 1;
  const soft = waves(x / 26, y / 14, 23) * 0.16;
  // wheels went round here, time and again
  const rut = Math.abs(Math.abs(edge + TRAIL.off) - 27);
  if (rut < 12) return of(M.desertDark, 0.5 - ((12 - rut) / 12) * 0.3 + soft + roll * 0.2);
  // a pebble here and there
  if (dice(x >> 1, y >> 1, 36) > 0.9982) return of(M.rust1, 0.5);
  if (band < 0.36) return of(M.desertLight, 0.22 + band * 0.7 + soft + roll * 0.1);
  if (band < 0.44) return of(M.rust4, 0.3 + soft + roll * 0.14);
  return of(M.desert, 0.76 - (band - 0.44) * 0.5 + soft + roll * 0.12);
}

/** About each of the domes was a lake once, and salt is what is left of it: so bright that the domes
 * and all that goes on there stand out from afar. How far it goes from the middle of a dome, how
 * uneven its edge is, and how broad the plates are that it broke into as it dried. */
const SALT = { r: 610, uneven: 190, shore: 34, plate: 46 } as const;

/** How far in from the edge of the salt a place is. */
const salted = (x: number, y: number): number =>
  SALT.r -
  Math.hypot(Math.abs(x) - HOME.x, y * 0.86) -
  (waves(x / 130, y / 130, 37) - 0.5) * SALT.uneven;

/** Plates of salt, with cracks between them. */
function salty(x: number, y: number, roll: number): number {
  const big = SALT.plate;
  const [i, j] = [Math.floor(x / big), Math.floor(y / big)];
  // how far it is to the middle of the plate it is a part of, and to that of the next one
  let [own, next, tone] = [9999, 9999, 0];
  for (let q = j - 1; q <= j + 1; q++)
    for (let p = i - 1; p <= i + 1; p++) {
      const far = Math.hypot(
        (p + 0.14 + dice(p, q, 41) * 0.72) * big - x,
        (q + 0.14 + dice(p, q, 42) * 0.72) * big - y,
      );
      if (far < own) [own, next, tone] = [far, own, dice(p, q, 43)];
      else if (far < next) next = far;
    }
  if (next - own < 2.6) return of(M.rust4, 0.1 + roll * 0.2);
  return of(tone > 0.45 ? M.petalWhite : M.cream, 0.2 + tone * 0.34 + roll * 0.14);
}

const plate = plates(GULCH.pads);

/** What the ground is made of at a place: one sum for what is near and for what is far off. */
export const gulchFloor: Floor = (px, py) => {
  const [x, y] = [Math.floor(px) + 0.5, Math.floor(py) + 0.5];
  const roll = dice(x, y);
  const pad = plate(x, y, roll);
  if (pad) return pad;
  const home = homely(x, y, roll);
  if (home) return home;
  const mid = Math.hypot(x, y);
  if (mid < MIDDLE) return sun(x, y, mid, roll);
  for (const f of feet.at(x, y) ?? []) {
    // broken stones about a tower's foot, and bare rock where it stands
    const far = Math.hypot(x - f.x, y - f.y) + (waves(x / 7, y / 7, 31) - 0.5) * 22;
    if (far < FOOT.bare) return of(M.rustDark, 0.3 + roll * 0.4);
    if (far < FOOT.r)
      return of(dice(x >> 2, y >> 2, 32) > 0.5 ? M.rust1 : M.rust2, 0.2 + roll * 0.5);
  }
  // what is the same in both halves, turned
  const made = x < 0 ? floors(-x, -y, roll) : floors(x, y, roll);
  if (made) return made;
  const salt = salted(x, y);
  if (lined(x, y)) return of(salt > 0 ? M.rust1 : M.white, 0.35 + roll * 0.25);
  if (salt > SALT.shore) return salty(x, y, roll);
  if (salt > 0) return of(M.rust4, 0.34 + (salt / SALT.shore) * 0.3 + roll * 0.16);
  return sandy(x, y, roll, out(x, y));
};

export const gulchGround = (): Ground => (x0, y0, p) => {
  const { n, top, shade } = p;
  p.height.fill(LEVEL);
  p.crust.fill(3);
  p.under.fill(M.rust2);
  p.deep.fill(M.rust1);
  p.tall.fill(0);
  p.stem = p.root = M.desert;
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const f = gulchFloor(x0 + i, y0 + j);
      top[k] = f & 255;
      shade[k] = f >> 8;
    }
};

// ---- what stands on it

export const layGulch =
  (rules: Rules) =>
  (course: Course, land: Lie): Laid =>
    new Gulch(course, land, rules).laid;

/** How far behind the edge the shelf with the railway begins, and where the wall behind it does. */
const SHELF = BOARD.deep + STAND.deep + 6;
const WALL = SHELF + LEDGE.deep * RED.ledge - 12;
/** Behind the boards where there are no grandstands: huts, one after another, and cactuses. */
const HUTS = { of: 7, n: 4, apart: SHACK.wide * RUSH.shack + 10 } as const;

class Gulch extends Pitch {
  constructor(course: Course, land: Lie, rules: Rules) {
    super(course, land);
    this.rim();
    this.towers();
    this.rush();
    this.sights();
    this.first(rules, ['cart0', 'crate', 'cart1', 'crate', 'cart2'], 'tnt');
    this.flags();
    for (const k of [-1, 1])
      this.laid.flocks.push(
        { kind: 'vulture', x: k * 1400, y: k * 1500, r: 210, n: 5, does: 'soars' },
        { kind: 'vulture', x: k * 700, y: -k * 1200, r: 170, n: 3, does: 'soars' },
      );
  }

  /** Something in a row all round, so far behind the edge, each so long. */
  private round(
    long: number,
    off: number,
    put: (i: number, x: number, y: number, a: number) => void,
  ): void {
    let k = 0;
    for (let q = 0; q < 4; q++) {
      const half = (q % 2 ? EDGE.x : EDGE.y) - EDGE.r;
      const n = Math.max(1, Math.ceil((half * 2) / long));
      for (let i = 0; i < n; i++)
        put(k++, ...this.side(EDGE, q, ((i + 0.5) / n - 0.5) * half * 2, off));
      const m = Math.ceil(((EDGE.r + off) * Math.PI) / 2 / long);
      for (let i = 0; i < m; i++) put(k++, ...this.corner(EDGE, q, (i + 0.5) / m, off));
    }
  }

  /** Boards along the edge, grandstands and huts behind them, the shelf with the railway, and the
   * wall of the canyon. */
  private rim(): void {
    this.boarded(EDGE);
    const { scenery } = this.laid;
    const { n, each } = SEATS;
    let k = 0;
    for (const side of [1, 3])
      for (let i = 0; i < n; i++)
        this.terrace(k++, ...this.side(EDGE, side, (i + 0.5 - n / 2) * each, STAND.deep / 2 + 1));
    const ledge = SHELF + (LEDGE.deep * RED.ledge) / 2;
    this.round(LEDGE.long * RED.ledge - 5, ledge, (i, x, y, a) => {
      scenery.push({ name: `ledge${i % 2}`, x, y, z: 0, a });
    });
    this.round(BLUFF.long * RED.bluff - 14, WALL + (BLUFF.deep * RED.bluff) / 2, (i, x, y, a) => {
      scenery.push({ name: `bluff${(i * 3) % BLUFFS}`, x, y, z: 0, a });
    });
    const behind = BOARD.deep + 10 + (SHACK.long * RUSH.shack) / 2;
    const seats = (n * each) / 2 + 40;
    this.round(HUTS.apart, behind, (i, x, y, a) => {
      if (Math.abs(x) < seats && Math.abs(y) > EDGE.y - 10) return;
      const own = i % HUTS.of;
      if (own < HUTS.n)
        this.put(`shack${(i + Math.floor(i / HUTS.of)) % 3}`, x, y, a - Math.PI / 2);
      else if (own === HUTS.n + 1) this.put(`cactus${i % 4}`, x, y, i);
    });
  }

  private towers(): void {
    for (const [i, [x, y]] of TOWERS.entries())
      this.both(`hoodoo${i % LOOKS}`, x, y, Math.floor(dice(i, 3) * 4) * (Math.PI / 2));
    this.put('hoodoo-giant', 0, 0);
  }

  /** The street, the mine with its carts, the camp, the powder. */
  private rush(): void {
    const { x, y, wide, n, apart } = STREET;
    const back = wide / 2 + ((HOUSE.porch + HOUSE.deep) * RUSH.western) / 2;
    for (let i = 0; i < n; i++) {
      const u = x + (i - (n - 1) / 2) * apart;
      // those on one side look at those on the other
      this.both(`western${i}`, u, y + back);
      this.both(`western${(i + 3) % 4}`, u, y - back, Math.PI);
    }
    const [c, s] = [Math.cos(MINE.a), Math.sin(MINE.a)];
    this.both('digging', MINE.x, MINE.y, MINE.a);
    for (let i = 0; i < MINE.carts; i++) {
      const far = (DIG.long * RUSH.digging) / 2 + 34 + i * MINE.gap;
      this.both(`cart${i % 3}`, MINE.x + c * far, MINE.y + s * far, MINE.a);
    }
    for (let i = 0; i < CAMP.n; i++) {
      const a = (i / CAMP.n) * Math.PI * 2;
      const [px, py] = [CAMP.x + Math.cos(a) * CAMP.r, CAMP.y + Math.sin(a) * CAMP.r];
      this.both('wagon', px, py, a + Math.PI / 2 + 0.2);
    }
    this.both('logs', CAMP.x, CAMP.y, 0.4);
    for (let i = 0; i < 9; i++) {
      const [u, v] = [(i % 3) - 1, Math.floor(i / 3) - 1];
      this.both('tnt', BLAST.x + u * BLAST.gap, BLAST.y + v * BLAST.gap, (dice(i, 6) - 0.5) * 0.5);
    }
  }

  /** The bones, the water tower, crates and carts in rows, cactuses. */
  private sights(): void {
    this.both('dino', BONES.x, BONES.y, BONES.a);
    this.both('water-tower', TANK.x, TANK.y);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const [u, v] = [TANK.x + Math.cos(a) * 104, TANK.y + Math.sin(a) * 104];
      this.both(i % 2 ? 'barrel-green' : 'barrel-red', u, v, a);
    }
    const l = ['crate', 'cart0', 'crate', 'crate', 'tnt', 'cart1'];
    for (const [k, [x, y]] of STACKS.entries())
      for (const [i, name] of l.entries()) {
        const [u, v] = [x - 46 + (i % 3) * 46, y - 22 + Math.floor(i / 3) * 44];
        this.both(name, u, v, (dice(k, i) - 0.5) * 0.5);
      }
    for (const [k, [u, v]] of GREEN.entries())
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + k;
        this.both(`cactus${(i + k) % 4}`, u + Math.cos(a) * 42, v + Math.sin(a) * 42, i * 2 + k);
      }
  }
}

// ---- the train on the shelf

/** What it is made up of behind the engine, and how fast it goes. */
const TRAIN = {
  cars: ['tender', 'truck0', 'truck1', 'truck2', 'truck0', 'truck1', 'truck0'],
  fast: 230,
} as const;
/** Puffs over the chimney: so many, one each so many seconds. */
const PUFFS = { n: 7, every: 0.42 } as const;
const RIDE = SHELF + LEDGE.line * RED.ledge;
/** The line it runs on: straight, round a corner, and so on, from the middle of its first side. */
const ROUND = (() => {
  const [x, y, r] = [EDGE.x + RIDE, EDGE.y + RIDE, EDGE.r + RIDE];
  const bend = (r * Math.PI) / 2;
  const sides = [y - r, x - r, y - r, x - r].map((h) => h * 2);
  return { x, y, r, bend, sides, all: sides.reduce((n, l) => n + l + bend, 0) };
})();

/** Where that line is after so many blocks of it, and which way it goes there. */
function rides(far: number): { x: number; y: number; a: number } {
  const { x, y, r, bend, sides, all } = ROUND;
  let s = ((far % all) + all) % all;
  for (let q = 0; q < 4; q++) {
    const way = (q * Math.PI) / 2;
    const [c, d] = [Math.round(Math.cos(way)), Math.round(Math.sin(way))];
    const reach = q % 2 ? y : x;
    const long = sides[q]!;
    if (s < long) {
      const on = s - long / 2;
      return { x: c * reach - d * on, y: d * reach + c * on, a: way + Math.PI / 2 };
    }
    s -= long;
    if (s < bend) {
      const a = way + (s / bend) * (Math.PI / 2);
      const [sx, sy] = [q === 0 || q === 3 ? 1 : -1, q < 2 ? 1 : -1];
      return {
        x: sx * (x - r) + Math.cos(a) * r,
        y: sy * (y - r) + Math.sin(a) * r,
        a: a + Math.PI / 2,
      };
    }
    s -= bend;
  }
  return { x, y: 0, a: Math.PI / 2 };
}

/** How high the rails lie. */
const RAILS = (LEDGE.high + 2) * RED.ledge;

/** What moves about out there where nobody gets to: a steam train, by the clock. */
export function gulchRuns(time: number, put: (name: string, m: Mat4) => void): void {
  const size = STEAM;
  let far = time * TRAIN.fast;
  const stands = (name: string, long: number): void => {
    const p = rides(far - (long * size) / 2);
    put(
      name,
      chain(
        translation(p.x, p.y, RAILS),
        rotation(2, p.a),
        scaling(size),
        translation(-long / 2, -12, 0),
      ),
    );
    far -= long * size + 3;
  };
  // its smoke stays where it came out, and goes up and gets bigger
  for (let i = 0; i < PUFFS.n; i++) {
    const n = Math.floor(time / PUFFS.every) - i;
    const t = time - n * PUFFS.every;
    const p = rides(n * PUFFS.every * TRAIN.fast - (CARS.engine - 47) * size);
    const k = (1.6 + t * 1.5) * Math.min(1, (PUFFS.n * PUFFS.every - t) * 1.4);
    if (k <= 0) continue;
    put(
      'steam-puff',
      chain(
        translation(p.x, p.y, RAILS + 46 * size + t * 34),
        rotation(2, n * 2),
        scaling(k),
        translation(-6, -6, -4),
      ),
    );
  }
  stands('steam-engine', CARS.engine);
  for (const c of TRAIN.cars) stands(`steam-${c}`, c === 'tender' ? CARS.tender : CARS.wagon);
}

// ---- the land about it

type Boxed = [x: number, y: number, z: number, long: number, wide: number, high: number, m: number];

/** A plain of red sand with low steps in it, and tables of rock that stand about on it, one layer on
 * the other, as high as mountains. */
function beyond(): Beyond {
  const size = 56;
  const off = (x: number, y: number): number =>
    Math.hypot(Math.max(Math.abs(x) - WHOLE.x1, 0), Math.max(Math.abs(y) - WHOLE.y1, 0));
  const land = (x: number, y: number): readonly [number, number] => {
    const far = off(x, y);
    // the canyon's own wall goes on behind what stands about the arena, and then the land falls off
    const rim = 620 + (cloud(x / 500, y / 500, 3) - 0.5) * 620;
    if (far < rim) {
      const h = far < 360 ? 2 : 2 + Math.floor(cloud(x / 330, y / 330, 4) * 2.4);
      return [h, h > 3 ? M.rust4 : h > 2 ? M.rust3 : M.rust2];
    }
    if (far < rim + 170) return [2, M.rust1];
    if (far < rim + 330) return [1, M.rust2];
    const tone = cloud(x / 900, y / 900, 6);
    const step = cloud(x / 1300, y / 1300, 7) > 0.62 ? 1 : 0;
    return [step, tone > 0.58 ? M.desertLight : tone < 0.42 ? M.rust2 : M.desert];
  };
  const at = (v: number): number => Math.floor(v / size) * size;
  const boxes: Boxed[] = [];
  /** A table of rock: broad where it lies on the plain, then straight up in its layers. */
  const table = (
    x: number,
    y: number,
    long: number,
    wide: number,
    high: number,
    n: number,
  ): void => {
    const adds = (g: number, z: number, h: number, m: number): void => {
      boxes.push([at(x) - g * size, at(y) - g * size, z, long + g * 2, wide + g * 2, h, m]);
    };
    adds(3, 0, 1, M.rust2);
    adds(2, 1, 1, M.rust1);
    adds(1, 2, 1, M.rust2);
    let z = 3;
    const layers = [M.rust1, M.rust2, M.rust4, M.rust1, M.rust3, M.rust2, M.rust4];
    for (let i = 0; z < high; i++) {
      const m = layers[(i + n) % layers.length]!;
      const h = m === M.rust4 ? 1 : 2 + Math.floor(dice(i, n, 3) * 2);
      adds(m === M.rust4 && i % 2 ? 0 : 0, z, Math.min(h, high - z), m);
      z += h;
    }
    // a thumb of rock beside some of them
    if (n % 2) {
      const [u, w] = [at(x) + (long + 3) * size, at(y) + Math.floor(wide / 2) * size];
      boxes.push([u, w, 0, 2, 2, Math.round(high * 0.5), M.rust1]);
      boxes.push([u, w, Math.round(high * 0.5), 2, 2, Math.round(high * 0.22), M.rust2]);
    }
  };
  for (const [i, [x, y, long, wide, high]] of (
    [
      [5400, -1500, 9, 8, 19],
      [6900, 1700, 13, 10, 23],
      [5200, 4100, 7, 7, 17],
      [900, 5700, 12, 8, 19],
      [-2700, 6300, 8, 8, 22],
      [-5600, 3300, 10, 9, 18],
      [-5700, -700, 8, 10, 21],
      [-7300, -3900, 14, 11, 24],
      [-1500, -6100, 11, 8, 20],
      [2300, -5600, 7, 7, 18],
      [5000, -5000, 10, 10, 22],
    ] as const
  ).entries())
    table(x, y, long, wide, high, i);
  return {
    inner: WHOLE,
    // as high as one flies, and the eye over that
    eyes: 520,
    out: 9000,
    size,
    haze: { from: 1000, over: 9000, air: [0.86, 0.83, 0.78] },
    land,
    boxes,
  };
}
