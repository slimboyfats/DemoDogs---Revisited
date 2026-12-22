import type { VenueManifest } from '@demodogs/shared';
import { terrainOf } from './terrain';

type Rgb = readonly [number, number, number];

/**
 * The daylight a venue is seen in: what the plain day's light and shade are multiplied by, how
 * far round the compass its sun stands from the usual place (radians) and how long its shadows
 * are against the usual. By night every venue is under the same moon.
 *
 * Light and shade pull apart in colour (a warm sun over cool shade), and together they leave flat
 * open ground about as bright as it was: the worlds stay bright, each in a light of its own.
 */
export interface Mood {
  amb: Rgb;
  sun: Rgb;
  turn: number;
  long: number;
}

type Light = NonNullable<VenueManifest['colors']['light']>;

export const MOODS: Readonly<Record<Light, Mood>> = {
  // a clear day, the light everything was painted for
  noon: { amb: [1, 1, 1], sun: [1, 1, 1], turn: 0, long: 1 },
  // a fine morning: fresh, a little green in the shade
  morning: { amb: [0.94, 1.0, 1.04], sun: [1.16, 1.08, 0.86], turn: -0.25, long: 1.15 },
  // late in the afternoon: low, honey-coloured sun and violet shade
  golden: { amb: [0.9, 0.86, 1.06], sun: [1.46, 1.12, 0.62], turn: 0.35, long: 1.6 },
  // the seaside: a white sun straight overhead, blue shade
  tropic: { amb: [0.92, 0.97, 1.08], sun: [1.3, 1.16, 1.0], turn: 0, long: 0.7 },
  // the desert: hard, hot light
  desert: { amb: [0.92, 0.88, 0.96], sun: [1.36, 1.14, 0.8], turn: 0.15, long: 0.9 },
  // under a volcano: everything takes its red
  ember: { amb: [1.16, 0.86, 0.88], sun: [1.34, 0.96, 0.7], turn: 0.3, long: 1.3 },
  // winter: a pale low sun, blue shade
  frost: { amb: [0.9, 0.98, 1.14], sun: [1.12, 1.06, 1.0], turn: -0.35, long: 1.5 },
  // under big trees: soft and green
  forest: { amb: [0.92, 1.04, 0.96], sun: [1.14, 1.12, 0.78], turn: -0.15, long: 1.2 },
  // a works by the water: a grey, even sky
  harbour: { amb: [1.02, 1.08, 1.12], sun: [0.98, 0.94, 0.9], turn: 0.1, long: 1.1 },
  // where crystals light the air: violet and blue
  crystal: { amb: [1.02, 0.94, 1.26], sun: [0.98, 0.94, 1.2], turn: 0, long: 1 },
};

/** What a venue that says nothing is lit as, by the country it lies in. */
const COUNTRY: Readonly<Record<ReturnType<typeof terrainOf>, Light>> = {
  grass: 'morning',
  dirt: 'golden',
  sand: 'desert',
  snow: 'frost',
  gravel: 'noon',
  paved: 'harbour',
};

export function moodOf(colors: VenueManifest['colors']): Mood {
  return MOODS[colors.light ?? COUNTRY[terrainOf(colors)]];
}
