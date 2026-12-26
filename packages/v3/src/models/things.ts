import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { below, bomb, dish, flameTanks, plane, propeller, sawBlade, target } from './arms';
import {
  CAMPED,
  cross,
  fish,
  fishCrate,
  gate,
  hq,
  pillar,
  post,
  shed,
  sign,
  silo,
  tent,
  wall,
} from './camp';
import {
  arch,
  boulder,
  cactus,
  cliff,
  derrick,
  fuel,
  HEWN,
  mesa,
  spire,
  tnt,
  waterTower,
} from './canyon';
import {
  bench,
  BUILT,
  bunting,
  clock,
  crane,
  fountain,
  hall,
  hedge,
  house,
  HOUSES,
  hydrant,
  LENGTHS,
  lampPost,
  parked,
  stall,
} from './town';
import { dairy, logs, stump } from './dairy';
import { FAIR, FAIRGROUND } from './fair';
import { FROST_BOUND, TIMBER } from './breaker';
import { HEIST, ROBBED } from './heist';
import { bird, FLOCKS, POSES, type Bird } from './birds';
import { BEACH, SEASIDE } from './beach';
import {
  cart,
  CARTS,
  digging,
  dino,
  RUSH,
  shack,
  SHACKED,
  wagon,
  western,
  WESTERNS,
} from './gulch';
import { LOOSE, PONIED } from './horses';
import { MUSHING, TEAM } from './huskies';
import { WORN } from './hats';
import { bluff, BLUFFS, giant, hoodoo, HOODOOS, ledge, RED } from './hoodoo';
import { ANGLING, HOOKED } from './catfish';
import { FROZEN, LAKE } from './lake';
import { BARK, BARKS } from './cannon';
import { bush, GROWN, lily, pine, reeds, rock, ruin, tree, TREES } from './nature';
import { LUNAR, MOON } from './moon';
import { parachute } from './parachute';
import { drum, ironBall, laser, missile, rail } from './arsenal';
import { claw, hoof, horns, plate, plough, shell, spike, sting, wand } from './gear';
import { gift, GIFTS } from './gift';
import { bigGlove, bigMagnet, cell, goldenBone, PRIZED, rack, rackTip, whirler } from './gadgets';
import { DRESSED, dressed, LEGS } from './crowd';
import { CARGO, cargo, LAMPS, mine, tower } from './pickups';
import { PODIUM } from './podium';
import { PUPS } from './pups';
import { BURGLARS, BURGLED } from './saucer';
import { FRAMED, FRAMES } from './screens';
import { SIGNED } from './signs';
import { bombe, hairball, slug, tracer, yarn } from './shots';
import { HUGE, STADIUM } from './stadium';
import { TIFO, TIFOS } from './tifo';
import { engine, STEAM, steamPuff, tender, truck, TRUCKS } from './steam';
import { banner, cage } from './taken';
import {
  arrows,
  barrel,
  barrier,
  crate,
  fan,
  fence,
  flag,
  kerb,
  rocket,
  stand,
  tyres,
} from './trackside';
import {
  cord,
  balloon,
  BALLOONS,
  gondola,
  GONDOLAS,
  OWNED,
  tyre,
  way,
  wheel,
  WHEELED,
  wheelStand,
} from './wheel';

/** How many looks flags have, those of the two homes come after them; and how many pictures a flag's
 * wave takes. */
export const FLAGS = 3;
export const WAVES = 6;

const COLOURS: readonly (readonly [paint: number, other: number, boned?: boolean])[] = [
  [M.black, M.white],
  [M.yellow, M.navy],
  [M.kerbRed, M.white],
  [M.blue, M.white, true],
  [M.orange, M.white, true],
];
export const BANNERS = COLOURS.length;

/** One lamp of the towers at the start, its corners taken off. */
function lamp(m: number): Volume {
  const n = LAMPS.size;
  return new Volume(n, 2, n).shape((x, _, z) =>
    Math.min(x, n - x) + Math.min(z, n - z) < 1.6 ? 0 : m,
  );
}
const block = (m: number): Volume => new Volume(1, 1, 1).shape(() => m);

/** A few of a kind, called by its name and their number. */
const several = (
  name: string,
  n: number,
  make: (i: number) => Volume,
): Record<string, () => Volume> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`${name}${i}`, () => make(i)]));

/** Everything there is but vehicles, by name, so that a builder can be asked for it. */
export const THINGS: Readonly<Record<string, () => Volume>> = {
  stand,
  tower,
  'lamp-red': () => lamp(M.signalRed),
  'lamp-green': () => lamp(M.signalGo),
  'kerb-red': () => kerb(M.kerbRed),
  'kerb-white': () => kerb(M.kerbWhite),
  'wall-red': () => barrier(M.kerbRed, M.redDark),
  'wall-grey': () => barrier(M.stoneLight, M.stone),
  'tyres-2': () => tyres(2),
  'tyres-2-white': () => tyres(2, M.white),
  'tyres-2-red': () => tyres(2, M.kerbRed),
  'tyres-3': () => tyres(3),
  'tyres-3-white': () => tyres(3, M.white),
  crate,
  'barrel-red': () => barrel(M.kerbRed, M.white),
  'barrel-green': () => barrel(M.green, M.oliveDark),
  arrows: () => arrows(true),
  ...several('fence', 3, fence),
  ...several('tree', TREES.all, tree),
  ...several('pine', 4, (i) => pine(i + 1, 0.85 + i * 0.1)),
  ...several('bush', 6, bush),
  ...several('rock', 3, (i) => rock(i, 18 + i * 7, 11 + i * 6)),
  ...several('reeds', 4, reeds),
  ...several('lily', 5, lily),
  ...Object.fromEntries(
    (Object.keys(FLOCKS) as Bird[]).flatMap((b) =>
      POSES.map((p) => [`bird-${b}-${p}`, () => bird(b, p)]),
    ),
  ),
  ...several('ruin', 3, (i) => ruin(i + 1)),
  ...several('stump', 3, stump),
  logs,
  ...several('fan-down', DRESSED, (i) => fan(...dressed(i), false, LEGS)),
  ...several('fan-up', DRESSED, (i) => fan(...dressed(i), true, LEGS)),
  ...Object.assign(
    {},
    ...COLOURS.map(([a, b, boned], k) =>
      several(`flag${k}-`, WAVES, (i) => flag(a, b, i, WAVES, boned)),
    ),
  ),
  ...several('cliff', 6, cliff),
  ...several('mesa', 3, mesa),
  ...several('spire', 3, spire),
  ...several('arch', 2, arch),
  ...several('boulder', 3, boulder),
  ...several('cactus', 4, cactus),
  derrick,
  fuel,
  tnt,
  'water-tower': waterTower,
  ...several('house', HOUSES, house),
  ...several('hall', LENGTHS.length - 1, hall),
  clock,
  crane,
  fountain,
  ...several('hedge', 3, hedge),
  ...several('stall', 4, stall),
  ...several('parked', 6, parked),
  'street-lamp': lampPost,
  bunting,
  hydrant,
  bench,
  'camp-gate': gate,
  'camp-pillar': pillar,
  'camp-wall': wall,
  'camp-hq': hq,
  'camp-shed': shed,
  'camp-dairy': dairy,
  'camp-silo': silo,
  'camp-fish': fish,
  'camp-tent': tent,
  'camp-post': post,
  'camp-sign': sign,
  'camp-cross': cross,
  'camp-crate': fishCrate,
  'camp-cage': cage,
  'camp-banner': banner,
  ...Object.fromEntries(CARGO.map((c) => [`cargo-${c}`, () => cargo(c)])),
  ...STADIUM,
  ...TIFOS,
  ...BARK,
  ...FRAMES,
  ...MOON,
  ...FAIR,
  ...SEASIDE,
  ...LAKE,
  ...ANGLING,
  ...TEAM,
  wheel,
  'wheel-stand': wheelStand,
  ...several('wheel-tyre', OWNED, tyre),
  ...several('wheel-way', OWNED, way),
  'wheel-string': cord,
  ...several('gondola', GONDOLAS, gondola),
  ...several('balloon', BALLOONS, balloon),
  ...several('hoodoo', HOODOOS, hoodoo),
  'hoodoo-giant': giant,
  ...several('bluff', BLUFFS, bluff),
  ...several('ledge', 2, ledge),
  ...several('western', WESTERNS, western),
  digging,
  ...several('cart', CARTS, cart),
  wagon,
  ...several('shack', SHACKED, shack),
  dino,
  'steam-engine': engine,
  'steam-tender': tender,
  ...several('steam-truck', TRUCKS, truck),
  'steam-puff': steamPuff,
  ...ROBBED,
  ...BURGLED,
  ...LOOSE,
  ...FROST_BOUND,
  mine,
  'mine-lamp': () => block(M.tail),
  round: tracer,
  'round-slug': slug,
  'round-hairball': hairball,
  'round-wool': yarn,
  'round-bomb': bombe,
  rocket,
  parachute,
  'arms-saw': sawBlade,
  'arms-flame': flameTanks,
  'arms-strike': dish,
  'arms-plane': plane,
  'arms-propeller': propeller,
  'arms-bomb': bomb,
  'arms-target': target,
  'arms-below': below,
  'arms-twister': whirler,
  'arms-salvo': rack,
  'arms-salvo-tip': rackTip,
  'arms-glove': bigGlove,
  'arms-missile': missile,
  'arms-rail': rail,
  'arms-hook': bigMagnet,
  'arms-wave': drum,
  'arms-laser': laser,
  'arms-ball': ironBall,
  'arms-horns': horns,
  'arms-hoof': hoof,
  'arms-shell': shell,
  'arms-plate': plate,
  'arms-wand': wand,
  'arms-sting': sting,
  'arms-plough': plough,
  'arms-claw': claw,
  'arms-spike': spike,
  'cell-small': () => cell(false),
  'cell-big': () => cell(true),
  'prize-bone': goldenBone,
  gift,
  ...PODIUM,
  ...PUPS,
  ...WORN,
  ...SIGNED,
};

const BIG: Readonly<Record<string, number>> = {
  ...GROWN,
  ...HEWN,
  ...BUILT,
  ...CAMPED,
  ...HUGE,
  ...Object.fromEntries(Object.keys(TIFOS).map((n) => [n, TIFO.size])),
  ...BARKS,
  ...FRAMED,
  ...LUNAR,
  ...PRIZED,
  ...GIFTS,
  ...WHEELED,
  ...FAIRGROUND,
  ...BEACH,
  ...RED,
  ...RUSH,
  ...HEIST,
  ...BURGLARS,
  ...PONIED,
  icebreaker: TIMBER,
  'breaker-ice': TIMBER,
  ...FROZEN,
  ...HOOKED,
  ...MUSHING,
  'steam-engine': STEAM,
  'steam-tender': STEAM,
  'steam-truck': STEAM,
};
/** How big the blocks of a thing are beside the usual ones, by its name. */
export const sizeOf = (name: string): number => BIG[name.replace(/\d+$/, '')] ?? 1;
