import { pow } from './exact';

/**
 * What blocks are made of: a colour as it is painted (sRGB hex), how rough and how metallic it is,
 * whether it gives light off, and how much its blocks differ from one another (`grain`), so that a
 * wall of one material still reads as many blocks. A block holds a material's number; 0 is nothing.
 */
export interface Material {
  readonly color: string;
  readonly rough?: number;
  readonly metal?: number;
  /** Light given off, in times the colour. */
  readonly glow?: number;
  /** How far a block's brightness may be from its neighbour's, 0 to 1. */
  readonly grain?: number;
  /** How clearly the groove between two blocks shows, 1 unless said. */
  readonly groove?: number;
  /** How well it holds against a blow: 1 is wood or a car's skin, more breaks off less. */
  readonly tough?: number;
  /** One sees through it: how much of what is behind it it hides, 0 to 1. */
  readonly clear?: number;
  /** It flies out of its frame when something goes up nearby. */
  readonly shatters?: boolean;
  /** Leaves: its blocks look as if some stood out and some lay deeper, and the sun comes through. */
  readonly leafy?: boolean;
}

const LIST = {
  red: { color: '#c02a24', rough: 0.36, grain: 0.09 },
  redDark: { color: '#861d1e', rough: 0.4, grain: 0.1 },
  orange: { color: '#f07a12', rough: 0.34, grain: 0.09 },
  orangeDark: { color: '#b9520c', rough: 0.42, grain: 0.1 },
  teal: { color: '#0fa39a', rough: 0.34, grain: 0.09 },
  tealDark: { color: '#0b6f6c', rough: 0.42, grain: 0.1 },
  yellow: { color: '#f8bd13', rough: 0.34, grain: 0.09 },
  yellowDark: { color: '#c3860a', rough: 0.42, grain: 0.1 },
  white: { color: '#f1f0ea', rough: 0.4, grain: 0.06 },
  black: { color: '#25262b', rough: 0.45, grain: 0.2 },
  coal: { color: '#33353a', rough: 0.8, grain: 0.22 },
  seam: { color: '#141416', rough: 0.95, grain: 0.05 },
  steel: { color: '#9aa0a8', rough: 0.42, metal: 0.75, grain: 0.14, tough: 1.5 },
  steelDark: { color: '#666b73', rough: 0.5, metal: 0.7, grain: 0.18, tough: 1.5 },
  gun: { color: '#4a4e55', rough: 0.45, metal: 0.65, grain: 0.18, tough: 1.4 },
  chrome: { color: '#d5dade', rough: 0.18, metal: 0.95, grain: 0.06, tough: 1.3 },
  rust: { color: '#74492f', rough: 0.9, metal: 0.1, grain: 0.25 },
  brass: { color: '#d6a03a', rough: 0.35, metal: 0.8, grain: 0.12 },
  tyre: { color: '#2c2d31', rough: 0.95, grain: 0.18, tough: 1.25 },
  tread: { color: '#1f2023', rough: 1, grain: 0.15, tough: 1.25 },
  glass: { color: '#27404f', rough: 0.08, metal: 0.25, grain: 0.05, tough: 0.8, shatters: true },
  glassHi: { color: '#7fb2c9', rough: 0.08, metal: 0.25, grain: 0.05, tough: 0.8, shatters: true },
  lamp: { color: '#fff3c4', rough: 0.3, glow: 0.35, grain: 0.02 },
  tail: { color: '#ff2a1e', rough: 0.3, glow: 0.25, grain: 0.06 },
  go: { color: '#2dff5a', rough: 0.3, glow: 0.4, grain: 0.05 },
  signalRed: { color: '#ff2a1e', rough: 0.8, glow: 0.85, grain: 0.04 },
  signalGo: { color: '#2dff5a', rough: 0.8, glow: 1, grain: 0.04 },
  tongue: { color: '#e2767a', rough: 0.6, grain: 0.05 },
  amber: { color: '#ffa51e', rough: 0.3, glow: 0.7, grain: 0.05 },
  leather: { color: '#5b3a26', rough: 0.9, grain: 0.15 },
  olive: { color: '#6b7146', rough: 0.72, grain: 0.13, tough: 1.45 },
  oliveDark: { color: '#3f462e', rough: 0.76, grain: 0.14, tough: 1.45 },
  oliveLight: { color: '#8c8a62', rough: 0.7, grain: 0.12, tough: 1.45 },
  mud: { color: '#6a4f35', rough: 1, grain: 0.22 },
  oliveBrown: { color: '#6b5236', rough: 0.76, grain: 0.14, tough: 1.45 },
  canvas: { color: '#8d7a53', rough: 1, grain: 0.14 },
  plate: { color: '#a9aaa6', rough: 0.5, metal: 0.25, grain: 0.1, tough: 1.5 },
  plateDark: { color: '#6c6f72', rough: 0.55, metal: 0.3, grain: 0.13, tough: 1.5 },
  bone: { color: '#d9d3c4', rough: 0.55, grain: 0.09, tough: 1.4 },
  boneDark: { color: '#a29c8f', rough: 0.6, grain: 0.12, tough: 1.4 },
  asphalt: { color: '#696562', rough: 0.95, grain: 0.26, groove: 0.22 },
  asphaltDark: { color: '#5a5755', rough: 0.95, grain: 0.24, groove: 0.22 },
  rubber: { color: '#4a4745', rough: 0.9, grain: 0.22, groove: 0.22 },
  asphaltLight: { color: '#726e6b', rough: 0.95, grain: 0.24, groove: 0.22 },
  line: { color: '#eceae2', rough: 0.8, grain: 0.07 },
  kerbRed: { color: '#d02a22', rough: 0.8, grain: 0.2 },
  kerbWhite: { color: '#e9e7e0', rough: 0.8, grain: 0.15 },
  grass: { color: '#62883a', rough: 1, grain: 0.32 },
  grassLight: { color: '#7c9f45', rough: 1, grain: 0.3 },
  grassDark: { color: '#4f7433', rough: 1, grain: 0.2 },
  dirt: { color: '#8a6238', rough: 1, grain: 0.2 },
  dirtDark: { color: '#664526', rough: 1, grain: 0.2 },
  stone: { color: '#a4a49e', rough: 0.9, grain: 0.16, tough: 1.5 },
  stoneDark: { color: '#7c7d7a', rough: 0.92, grain: 0.16, tough: 1.5 },
  wood: { color: '#a8743f', rough: 0.85, grain: 0.14 },
  woodDark: { color: '#75492a', rough: 0.9, grain: 0.15 },
  woodLight: { color: '#c89858', rough: 0.85, grain: 0.12 },
  leaf: { color: '#4a7a33', rough: 0.95, grain: 0.4, tough: 0.6, leafy: true },
  leafLight: { color: '#6c9443', rough: 0.95, grain: 0.34, tough: 0.6, leafy: true },
  leafPale: { color: '#92ac50', rough: 0.95, grain: 0.3, tough: 0.6, leafy: true },
  blossom: { color: '#f3b6cf', rough: 0.9, grain: 0.14, tough: 0.6, leafy: true },
  leafDark: { color: '#365b29', rough: 0.95, grain: 0.42, tough: 0.6, leafy: true },
  pine: { color: '#376840', rough: 0.95, grain: 0.38, tough: 0.6, leafy: true },
  pineLight: { color: '#4f814d', rough: 0.95, grain: 0.34, tough: 0.6, leafy: true },
  pineDark: { color: '#284c33', rough: 0.95, grain: 0.4, tough: 0.6, leafy: true },
  bark: { color: '#6f4a2e', rough: 1, grain: 0.18, tough: 1.15 },
  barkDark: { color: '#4f3320', rough: 1, grain: 0.18, tough: 1.15 },
  moss: { color: '#7f9a3c', rough: 1, grain: 0.18 },
  petalRed: { color: '#ec4b52', rough: 0.8, grain: 0.06 },
  petalWhite: { color: '#fdf6ec', rough: 0.8, grain: 0.04 },
  petalYellow: { color: '#ffce2e', rough: 0.8, grain: 0.06 },
  stoneLight: { color: '#c3c2bb', rough: 0.9, grain: 0.13, tough: 1.45 },
  sand: { color: '#d9ba82', rough: 1, grain: 0.2 },
  sandDark: { color: '#c4a068', rough: 1, grain: 0.2 },
  desert: { color: '#d69a58', rough: 1, grain: 0.36 },
  desertLight: { color: '#e6b574', rough: 1, grain: 0.36 },
  desertDark: { color: '#bf7f43', rough: 1, grain: 0.32 },
  claret: { color: '#d58d70', rough: 1, grain: 0.34 },
  claretLight: { color: '#e8ad8d', rough: 1, grain: 0.32 },
  claretDark: { color: '#ad6650', rough: 1, grain: 0.36 },
  mauve: { color: '#cda49f', rough: 1, grain: 0.32 },
  mauveLight: { color: '#e4c3b7', rough: 1, grain: 0.3 },
  mauveDark: { color: '#a27c80', rough: 1, grain: 0.34 },
  chalk: { color: '#eccb92', rough: 1, grain: 0.3 },
  chalkLight: { color: '#fae4b6', rough: 1, grain: 0.2 },
  chalkDark: { color: '#d5a769', rough: 1, grain: 0.34 },
  rust1: { color: '#a8483a', rough: 0.95, grain: 0.13, tough: 1.15 },
  rust2: { color: '#c1614c', rough: 0.95, grain: 0.13, tough: 1.15 },
  rust3: { color: '#d98f74', rough: 0.95, grain: 0.12, tough: 1.15 },
  rust4: { color: '#f0d0b2', rough: 0.95, grain: 0.1, tough: 1.15 },
  rustDark: { color: '#7d2f2a', rough: 0.95, grain: 0.15, tough: 1.15 },
  dryGrass: { color: '#d8b552', rough: 1, grain: 0.16, tough: 0.6 },
  cactus: { color: '#4f9440', rough: 0.9, grain: 0.14, tough: 0.8 },
  cactusDark: { color: '#357030', rough: 0.9, grain: 0.14, tough: 0.8 },
  pitch: { color: '#585254', rough: 0.95, grain: 0.26, groove: 0.22 },
  pitchDark: { color: '#4a4547', rough: 0.95, grain: 0.24, groove: 0.22 },
  pitchWorn: { color: '#3b3638', rough: 0.9, grain: 0.22, groove: 0.22 },
  lineYellow: { color: '#f3c22b', rough: 0.8, grain: 0.07 },
  pane: { color: '#a5dcec', rough: 0.05, grain: 0.03, tough: 0.45, clear: 0.2, shatters: true },
  pool: { color: '#2fc4ea', rough: 0.06, grain: 0.08, tough: 0.5, clear: 0.55 },
  cream: { color: '#f3e0b8', rough: 0.85, grain: 0.07, tough: 1.1 },
  coral: { color: '#ee7d5e', rough: 0.85, grain: 0.08, tough: 1.1 },
  mint: { color: '#8ed2aa', rough: 0.85, grain: 0.07, tough: 1.1 },
  sky: { color: '#83bfeb', rough: 0.85, grain: 0.07, tough: 1.1 },
  butter: { color: '#f8cf58', rough: 0.85, grain: 0.07, tough: 1.1 },
  brick: { color: '#b84c31', rough: 0.9, grain: 0.16, tough: 1.15 },
  brickDark: { color: '#933a26', rough: 0.9, grain: 0.16, tough: 1.15 },
  tile: { color: '#d44c2c', rough: 0.75, grain: 0.13 },
  tileDark: { color: '#ab3a22', rough: 0.75, grain: 0.13 },
  slate: { color: '#5f7387', rough: 0.7, grain: 0.13 },
  slateDark: { color: '#4b5c6e', rough: 0.7, grain: 0.13 },
  paving: { color: '#d3ccbf', rough: 0.95, grain: 0.08, groove: 0.3 },
  pavingDark: { color: '#bdb5a6', rough: 0.95, grain: 0.1, groove: 0.3 },
  cobble: { color: '#a59d8f', rough: 0.95, grain: 0.18, groove: 0.6 },
  cobbleDark: { color: '#857d70', rough: 0.95, grain: 0.18, groove: 0.6 },
  tar: { color: '#686c72', rough: 0.95, grain: 0.24, groove: 0.22 },
  tarDark: { color: '#5a5e64', rough: 0.95, grain: 0.22, groove: 0.22 },
  tarWorn: { color: '#484b51', rough: 0.9, grain: 0.2, groove: 0.22 },
  water: { color: '#6fcdf6', rough: 0.4, grain: 0.1 },
  waterDark: { color: '#2f9ad6', rough: 0.4, grain: 0.1 },
  foam: { color: '#eaf8ff', rough: 0.6, grain: 0.04, groove: 0, glow: 0.1 },
  bed: { color: '#d8c79a', rough: 1, grain: 0.2 },
  bedDark: { color: '#8fa08a', rough: 1, grain: 0.2 },
  shard: { color: '#d4f3ff', rough: 0.15, glow: 0.12, grain: 0.12 },
  navy: { color: '#1c3f8f', rough: 0.5, grain: 0.08 },
  blue: { color: '#2f7fe0', rough: 0.45, grain: 0.08 },
  /** The shirt of somebody in the crowd who holds with the home they sit behind, in a picture of many
   * of them (engine/cheers.ts): which colour that is, is said as it is drawn. */
  jersey: { color: '#2f7fe0', rough: 0.45, grain: 0.08 },
  /** And the seats in between them, in such a picture: as those are on that side. */
  bench: { color: '#0fa39a', rough: 0.45, grain: 0.08 },
  green: { color: '#2fae55', rough: 0.5, grain: 0.08 },
  greenDark: { color: '#1f7d3c', rough: 0.55, grain: 0.09 },
  purple: { color: '#8a4bd0', rough: 0.5, grain: 0.08 },
  pink: { color: '#f27bb0', rough: 0.5, grain: 0.07 },
  pinkDark: { color: '#c2447f', rough: 0.5, grain: 0.09 },
  cat: { color: '#7646d2', rough: 0.5, grain: 0.11, tough: 1.2 },
  catDark: { color: '#3d2085', rough: 0.55, grain: 0.14, tough: 1.2 },
  catLight: { color: '#a07aec', rough: 0.5, grain: 0.1, tough: 1.2 },
  catPink: { color: '#ff5fae', rough: 0.5, grain: 0.06 },
  catEye: { color: '#e6ff2a', rough: 0.3, glow: 0.8, grain: 0.03 },
  catShot: { color: '#ff3fc8', rough: 0.4, glow: 1.1, grain: 0.05 },
  lime: { color: '#76c71f', rough: 0.36, grain: 0.08 },
  limeDark: { color: '#478a12', rough: 0.42, grain: 0.1 },
  denim: { color: '#3b5a86', rough: 0.9, grain: 0.12 },
  puff: { color: '#e4e2dd', rough: 1, grain: 0.04, groove: 0, glow: 0.1 },
  puffDark: { color: '#c9c6bf', rough: 1, grain: 0.04, groove: 0, glow: 0.08 },
  char: { color: '#2b2a2b', rough: 1, grain: 0.3 },
  ash: { color: '#45423f', rough: 1, grain: 0.25 },
  ember: { color: '#ff5608', rough: 1, glow: 0.45, grain: 0.1 },
  smoke: { color: '#96908a', rough: 1, grain: 0.04, groove: 0 },
  /** Dust off a lawn. */
  chaff: { color: '#b9bd90', rough: 1, grain: 0.1, groove: 0 },
  flame: { color: '#ff8a10', rough: 1, glow: 0.6, grain: 0.05 },
  fire: { color: '#ffbe1e', rough: 1, glow: 0.8, grain: 0.05 },
  fireHot: { color: '#fff0b4', rough: 1, glow: 1.4, grain: 0.02 },
  fireGold: { color: '#ffd04a', rough: 1, glow: 1.05, grain: 0.02 },
  cinder: { color: '#8e2c12', rough: 1, glow: 0.22, grain: 0.1 },
  fur: { color: '#c98a4b', rough: 0.95, grain: 0.14 },
  furLight: { color: '#f0dcb8', rough: 0.95, grain: 0.1 },
  furDark: { color: '#5d3b22', rough: 0.95, grain: 0.14 },
  gold: { color: '#ffc21a', rough: 0.24, metal: 0.3, glow: 0.14, grain: 0.05, groove: 0.6 },
  goldLight: { color: '#fff0a0', rough: 0.2, metal: 0.2, glow: 0.2, grain: 0.03, groove: 0.6 },
  cupBlue: { color: '#1b49d8', rough: 0.35, glow: 0.2, grain: 0.05 },
  cupSky: { color: '#2f7df0', rough: 0.35, glow: 0.2, grain: 0.05 },
  cupOrange: { color: '#ff7a12', rough: 0.35, glow: 0.12, grain: 0.05 },
  carpet: { color: '#d81f1c', rough: 1, glow: 0.14, grain: 0.05, groove: 0.4 },
  moon: { color: '#c3bab8', rough: 1, grain: 0.2 },
  moonLight: { color: '#dcd3cb', rough: 1, grain: 0.16 },
  moonPale: { color: '#f2ebe1', rough: 1, grain: 0.14 },
  moonSea: { color: '#a0979f', rough: 1, grain: 0.26 },
  moonDark: { color: '#766f86', rough: 1, grain: 0.36 },
  moonDeep: { color: '#494661', rough: 1, grain: 0.46 },
  mare: { color: '#9396bf', rough: 1, grain: 0.24 },
  mareLight: { color: '#b6b9d8', rough: 1, grain: 0.2 },
  mareDark: { color: '#6f739e', rough: 1, grain: 0.32 },
  mareDeep: { color: '#494c76', rough: 1, grain: 0.44 },
  crag: { color: '#a19aa6', rough: 0.95, grain: 0.13, tough: 1.1 },
  cragLight: { color: '#c4bbbd', rough: 0.95, grain: 0.12, tough: 1.1 },
  cragPale: { color: '#e2dad3', rough: 0.95, grain: 0.1, tough: 1.1 },
  cragDark: { color: '#696380', rough: 0.95, grain: 0.15, tough: 1.1 },
  solar: { color: '#1c6b66', rough: 0.14, metal: 0.35, grain: 0.1, tough: 0.7 },
  solarLight: { color: '#35a093', rough: 0.14, metal: 0.3, grain: 0.08, tough: 0.7 },
  foil: { color: '#f2d06a', rough: 0.32, metal: 0.55, grain: 0.2, tough: 0.7 },
  foilDark: { color: '#cfa644', rough: 0.36, metal: 0.55, grain: 0.2, tough: 0.7 },
  hull: { color: '#f4f4f2', rough: 0.35, grain: 0.05, tough: 1.1 },
  hullDark: { color: '#c9ccd3', rough: 0.4, grain: 0.07, tough: 1.1 },
  beach: { color: '#efd096', rough: 1, grain: 0.34 },
  beachLight: { color: '#fae7ba', rough: 1, grain: 0.24 },
  beachDark: { color: '#dcb676', rough: 1, grain: 0.28 },
  beachDeep: { color: '#b98b4f', rough: 1, grain: 0.34 },
  plank: { color: '#c08a52', rough: 0.9, grain: 0.12 },
  plankLight: { color: '#d6a56b', rough: 0.9, grain: 0.11 },
  plankDark: { color: '#96653a', rough: 0.9, grain: 0.13 },
  ice: { color: '#55d2c8', rough: 0.2, grain: 0.1, tough: 0.8 },
  iceDeep: { color: '#27acb0', rough: 0.2, grain: 0.12, tough: 0.8 },
  iceLight: { color: '#9fece0', rough: 0.3, grain: 0.08, tough: 0.8 },
  iceWhite: { color: '#effcf8', rough: 0.5, grain: 0.05, tough: 0.8 },
  iceDark: { color: '#0f6a74', rough: 0.3, grain: 0.14, tough: 0.8 },
  frost: { color: '#8cf0de', rough: 0.12, glow: 0.1, grain: 0.1, tough: 0.5, shatters: true },
  frostDark: { color: '#2fbcb0', rough: 0.12, glow: 0.08, grain: 0.1, tough: 0.5, shatters: true },
  snow: { color: '#f3f8ff', rough: 1, grain: 0.05, groove: 0.8 },
  snowShade: { color: '#d6e4f5', rough: 1, grain: 0.07, groove: 0.8 },
  snowDeep: { color: '#bfd3ec', rough: 1, grain: 0.09 },
  drift: { color: '#e9f1fd', rough: 1, grain: 0.3 },
  driftShade: { color: '#cbdcf3', rough: 1, grain: 0.18 },
  driftDeep: { color: '#9fbbdf', rough: 1, grain: 0.26 },
  salt: { color: '#f8eedb', rough: 1, grain: 0.28 },
  saltShade: { color: '#e6d5b4', rough: 1, grain: 0.2 },
  saltDark: { color: '#c4a980', rough: 1, grain: 0.3 },
  rinkRed: { color: '#e0646c', rough: 0.4, grain: 0.07 },
  rinkBlue: { color: '#46b3a0', rough: 0.4, grain: 0.07 },
  cod: { color: '#633c93', rough: 0.4, grain: 0.13, tough: 1.4 },
  codDark: { color: '#38225c', rough: 0.45, grain: 0.15, tough: 1.4 },
  codLight: { color: '#a073d2', rough: 0.4, grain: 0.11, tough: 1.4 },
  codBelly: { color: '#efc3cf', rough: 0.5, grain: 0.08, tough: 1.4 },
  codSpot: { color: '#2ff0d2', rough: 0.4, glow: 0.7, grain: 0.05 },
  /** What the vehicles of the two sides are painted in, and nothing else (models/liveries.ts). Some of
   * it is light of its own, so that one tells it in the shade as well. */
  sideBlue: { color: '#2f7df0', rough: 0.34, glow: 0.16, grain: 0.07 },
  sideBlueDark: { color: '#1b46a8', rough: 0.42, glow: 0.12, grain: 0.08 },
  sideBlueLight: { color: '#7db6ff', rough: 0.34, glow: 0.12, grain: 0.06 },
  sideOrange: { color: '#ff8a1c', rough: 0.34, glow: 0.12, grain: 0.07 },
  sideOrangeDark: { color: '#c2560a', rough: 0.42, glow: 0.1, grain: 0.08 },
  sideOrangeLight: { color: '#ffb766', rough: 0.34, glow: 0.1, grain: 0.06 },
  /** Stripes: black ones and white ones, which a side has in a colour of its own. */
  stripe: { color: '#25262b', rough: 0.45, grain: 0.2 },
  stripeLight: { color: '#f1f0ea', rough: 0.4, grain: 0.06 },
  // the floor of a home, so pale that whoever is of its side stands out on it
  homeWhite: { color: '#f6f9ff', rough: 1, grain: 0.05 },
  homeBlue: { color: '#c3daf9', rough: 1, grain: 0.05 },
  homeBlueDeep: { color: '#93bdf4', rough: 1, grain: 0.05 },
  homeOrange: { color: '#ffdfbf', rough: 1, grain: 0.05 },
  homeOrangeDeep: { color: '#ffb877', rough: 1, grain: 0.05 },
  /** What lies about to be had (fx/loot.ts). */
  sweetPink: { color: '#ff6fb8', rough: 0.8, grain: 0.05 },
  sweetAqua: { color: '#3fe0d8', rough: 0.8, grain: 0.05 },
  sweetLime: { color: '#b6f03a', rough: 0.8, grain: 0.05 },
  /** What fills the tank (models/gadgets.ts): yellow in the shade as well. */
  charge: { color: '#ffd01c', rough: 0.6, glow: 0.15, grain: 0.05 },
  /** The golden bone: it is gold from wherever one looks, so nothing white lies over it as over polished gold, and
   * some of it is light of its own. */
  prize: { color: '#ffcb12', rough: 0.6, metal: 0.1, glow: 0.26, grain: 0.05, groove: 0.6 },
  prizeLight: { color: '#fff09a', rough: 0.6, metal: 0.1, glow: 0.3, grain: 0.03, groove: 0.6 },
  /** The coat of a brown dog in an arena: like toffee, as whatever is orange there is of a side. */
  pupTan: { color: '#b98e66', rough: 0.95, grain: 0.1 },
} satisfies Record<string, Material>;

export type MaterialName = keyof typeof LIST;

const names = Object.keys(LIST) as MaterialName[];

/** A material's number by its name: `M.red`. */
export const M = Object.fromEntries(names.map((n, i) => [n, i + 1])) as Record<
  MaterialName,
  number
>;

export const materialOf = (n: number): Material => LIST[names[n - 1]!];
/** How many materials there are. */
export const MATERIALS = names.length;

const clears = Uint8Array.from([0, ...names.map((n) => ((LIST[n] as Material).clear ? 1 : 0))]);
/** Whether one sees through a material. */
export const clear = (n: number): boolean => clears[n] === 1;

/** Which of them go to shards, for whoever goes through many blocks. */
export const panes = Uint8Array.from([
  0,
  ...names.map((n) => ((LIST[n] as Material).shatters ? 1 : 0)),
]);
export const shatters = (n: number): boolean => panes[n] === 1;

const leaves = Uint8Array.from([0, ...names.map((n) => ((LIST[n] as Material).leafy ? 1 : 0))]);
export const leafy = (n: number): boolean => leaves[n] === 1;

/** On which of them blades of grass may stand (engine/blades.ts), by their number: those grow where the ground
 * is green as it is painted, by the same sum, and it is never painted much greener than what lies there. */
export const greens = Uint8Array.from([
  0,
  ...names.map((name) => {
    const n = parseInt((LIST[name] as Material).color.slice(1), 16);
    const green = ((n >> 8) & 255) - Math.max(n >> 16, (n & 255) * 1.25);
    return green > -5 ? 1 : 0;
  }),
]);

const toughness = Float32Array.from([1, ...names.map((n) => (LIST[n] as Material).tough ?? 1)]);
/** How well a material holds against a blow. */
export const tough = (n: number): number => toughness[n]!;

/** A painted colour as light: sRGB to linear. */
export function linear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number): number => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : pow((s + 0.055) / 1.055, 2.4);
  };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}

/** How the ground's painter (engine/painter.ts) lays a material: block by block, as grass, or as one
 * smooth sheet with a grain to it. */
const LAYS: Partial<Record<MaterialName, 'grass' | 'smooth'>> = {
  grass: 'grass',
  grassLight: 'grass',
  grassDark: 'grass',
  asphalt: 'smooth',
  asphaltDark: 'smooth',
  asphaltLight: 'smooth',
  rubber: 'smooth',
  pitch: 'smooth',
  pitchDark: 'smooth',
  pitchWorn: 'smooth',
  tar: 'smooth',
  tarDark: 'smooth',
  tarWorn: 'smooth',
  sand: 'smooth',
  sandDark: 'smooth',
  desert: 'smooth',
  desertLight: 'smooth',
  desertDark: 'smooth',
  claret: 'smooth',
  claretLight: 'smooth',
  claretDark: 'smooth',
  mauve: 'smooth',
  mauveLight: 'smooth',
  mauveDark: 'smooth',
  chalk: 'smooth',
  chalkLight: 'smooth',
  chalkDark: 'smooth',
  bed: 'smooth',
  bedDark: 'smooth',
  moon: 'smooth',
  moonLight: 'smooth',
  moonPale: 'smooth',
  moonSea: 'smooth',
  moonDark: 'smooth',
  moonDeep: 'smooth',
  mare: 'smooth',
  mareLight: 'smooth',
  mareDark: 'smooth',
  mareDeep: 'smooth',
  beach: 'smooth',
  beachLight: 'smooth',
  beachDark: 'smooth',
  beachDeep: 'smooth',
  ice: 'smooth',
  iceDeep: 'smooth',
  iceLight: 'smooth',
  iceWhite: 'smooth',
  iceDark: 'smooth',
  snow: 'smooth',
  snowShade: 'smooth',
  snowDeep: 'smooth',
  drift: 'smooth',
  driftShade: 'smooth',
  driftDeep: 'smooth',
  salt: 'smooth',
  saltShade: 'smooth',
  saltDark: 'smooth',
  rinkRed: 'smooth',
  rinkBlue: 'smooth',
};

const spreads = Uint8Array.from([0, ...names.map((n) => (LAYS[n] ? 1 : 0))]);
/** Whether a material goes on and on over the ground, no block of it to be told from the next. */
export const goesOn = (n: number): boolean => spreads[n] === 1;

/** How many rows the table of materials has: colours, finishes, how the ground is laid in them, and
 * for each of the sixteen steps a block may be lighter or darker its colour once more. */
export const MATERIAL_ROWS = 19;

/**
 * Every material as the shader reads it, eight bits a number: a row of colours, their roots taken
 * so that the dark ones keep their steps, with half the glow; a row of finishes; how the ground is
 * laid in it; and the colour of a block by how light or dark it is among its kind, with how deep
 * the groove about it is: over a half in all, it shines or glows.
 */
export const materialTable = (): Uint8Array => (table ??= tabled());
/** Worked out once: a blast asks for it as well, and there is one every moment. */
let table: Uint8Array | undefined;

function tabled(): Uint8Array {
  const t = new Uint8Array(256 * MATERIAL_ROWS * 4);
  let at = 0;
  const put = (v: number): void => {
    t[at++] = Math.round(Math.min(1, v) * 255);
  };
  for (let i = 0; i < names.length; i++) {
    const m: Material = LIST[names[i]!];
    const [r, g, b] = linear(m.color);
    const { rough = 0.8, grain = 0.1, groove = 1, glow = 0 } = m;
    const lay = LAYS[names[i]!];
    const shines = rough <= 0.75 || glow > 0;
    for (let row = 0; row < MATERIAL_ROWS; row++) {
      at = (row * 256 + i + 1) * 4;
      if (row === 1) {
        // glass is no metal: how much it hides has that place
        put(rough);
        put(m.clear ?? m.metal ?? 0);
        put(grain);
        put(groove);
      } else if (row === 2) {
        put(lay === 'grass' ? 1 : lay === 'smooth' ? 0.5 : 0);
        put(grain);
        put(groove);
        put(m.leafy ? 1 : 0);
      } else {
        const k = row ? 1 + ((row - 3) / 7.5 - 1) * grain : 1;
        put(Math.sqrt(r * k));
        put(Math.sqrt(g * k));
        put(Math.sqrt(b * k));
        put(row ? groove * 0.45 + (shines ? 0.55 : 0) : glow / 2);
      }
    }
  }
  return t;
}
