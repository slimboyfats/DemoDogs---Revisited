/**
 * The sky over a race, as the renderer needs it: how dark it is, how wet the ground, how much snow
 * lies, how much fog lies on the ground. Client only: nothing here is in the sim, so two screens of one online race may differ.
 * Whoever knows the weather (a venue, a world modifier, the test range) sets `dark`, `wet` and
 * `snow`; the picture follows over a second or so, and `update` works out the light from them.
 *
 * Day keeps the look the art was drawn for: a flat top gets exactly its painted colour, a side
 * turned to the sun a little more, a side turned away a little less. As it darkens the sun goes
 * low and orange, then gives way to a dim blue moon; lamps come up as the light goes down.
 */

import { SUN } from './cast';
import { MOODS, type Mood } from './mood';

type Rgb = readonly [number, number, number];

/**
 * The light at three times: ambient, sun or moon, and how high the sun is (z of its direction).
 * The heights are whole fifths so a flat top lands on one of the shader's five steps of sun and
 * is not dithered between two.
 */
const KEYS: readonly { at: number; amb: Rgb; sun: Rgb; high: number; glow: number }[] = [
  { at: 0, amb: [0.64, 0.66, 0.72], sun: [0.6, 0.57, 0.48], high: 0.6, glow: 0.12 },
  { at: 0.5, amb: [0.5, 0.43, 0.52], sun: [0.7, 0.42, 0.2], high: 0.4, glow: 0.7 },
  // (a bright moon: at two thirds of this the arena, the walls and the other cars could hardly
  // be told apart on a phone, and worse in rain, which takes the moon's edge off as well)
  { at: 1, amb: [0.31, 0.37, 0.56], sun: [0.2, 0.25, 0.38], high: 0.6, glow: 1 },
];

/** How much longer than `SUN` says shadows are thrown: by day, and with the sun low at dusk. */
const REACH_DAY = 1.8;
const REACH_DUSK = 3.4;

/** How dark it must be before cars put their headlamps on. */
export const LAMPS_AT = 0.42;

const ease = (now: number, to: number, k: number): number =>
  Math.abs(to - now) < 0.002 ? to : now + (to - now) * k;

export class Atmosphere {
  /** Where the sky is heading: 0 day, 0.5 dusk, 1 night; wet and snow 0 to 1. */
  dark = 0;
  wet = 0;
  snow = 0;
  /** How much fog lies on the ground, 0 to 1 (see pixel/fog.ts). */
  fog = 0;
  /**
   * The sun moved by hand: turned this far round the compass from where the art's own sun
   * stands (radians), and shadows this many times as long as things are tall (null: as the
   * time of day says). Every cast shadow and every lit side follows.
   */
  sunTurn = 0;
  sunLong: number | null = null;
  /** The daylight of the venue being raced on (mood.ts). */
  mood: Mood = MOODS.noon;
  /** Light everything flat, as before there was a sky (weak phones, and to compare). */
  flat = false;
  /** The least darkness and wet the race itself asks for (world modifiers: night, rain). */
  readonly ask = { dark: 0, wet: 0, fog: 0 };
  /** Where it is now (these follow the three above). */
  readonly now = { dark: 0, wet: 0, snow: 0, fog: 0 };
  /** What the shaders are given. */
  readonly amb = new Float32Array([1, 1, 1]);
  readonly sun = new Float32Array(3);
  readonly dir = new Float32Array([0, 0, 1]);
  /** The light on flat open ground: ambient plus the sun on a flat top. */
  readonly ground = new Float32Array([1, 1, 1]);
  glow = 0;
  /** How strong cast shadows are, 0 to 1 (they go as the sun does). */
  shade = 1;
  /** How much passing clouds shade the ground (0..1): by a clear day only (0 under `?clouds=0`). */
  clouds = 0;
  /** Ground px a cast shadow reaches per px of height, east and south: longer as the sun sinks. */
  readonly reach = new Float32Array([SUN[0] * REACH_DAY, SUN[1] * REACH_DAY]);
  /** Seconds, for ripples. */
  time = 0;

  /** Jump to the targets at once (a new race, a capture). */
  snap(): void {
    this.now.dark = this.dark;
    this.now.wet = this.wet;
    this.now.snow = this.snow;
    this.now.fog = Math.min(1, Math.max(this.ask.fog, this.fog));
    this.update(0);
  }

  get lamps(): boolean {
    return !this.flat && this.now.dark >= LAMPS_AT;
  }

  /** Is anything other than a plain day being drawn? */
  get plain(): boolean {
    return this.flat || (this.now.dark === 0 && this.now.wet === 0 && this.now.snow === 0);
  }

  update(dt: number): void {
    const n = this.now;
    const k = Math.min(1, dt * 1.6);
    n.dark = ease(n.dark, Math.min(1, Math.max(this.ask.dark, this.dark)), k);
    n.wet = ease(n.wet, Math.min(1, Math.max(this.ask.wet, this.wet)), k);
    // snow settles slowly and goes slowly
    n.snow = ease(n.snow, Math.min(1, Math.max(0, this.snow)), Math.min(1, dt * 0.5));
    // fog comes in and lifts slowly too
    n.fog = ease(n.fog, Math.min(1, Math.max(this.ask.fog, this.fog)), Math.min(1, dt * 0.7));
    this.time += dt;
    if (this.flat) {
      this.amb.fill(1);
      this.sun.fill(0);
      this.ground.fill(1);
      this.dir.set([0, 0, 1]);
      this.glow = 0;
      this.shade = 1;
      this.clouds = 0;
      return;
    }
    const hi = n.dark <= 0.5 ? 1 : 2;
    const a = KEYS[hi - 1]!;
    const b = KEYS[hi]!;
    const f = (n.dark - a.at) / (b.at - a.at);
    const mix = (x: number, y: number) => x + (y - x) * f;
    // overcast: rain and snow take the edge off the sun and grey the light a little
    const cast = 1 - 0.45 * Math.max(n.wet, n.snow * 0.7);
    // (the venue's own daylight goes with the day: gone by dusk)
    const M = this.mood;
    const own = Math.max(0, 1 - n.dark * 2);
    for (let i = 0; i < 3; i++) {
      this.amb[i] =
        mix(a.amb[i]!, b.amb[i]!) * (1 - 0.06 * (1 - cast)) * (1 + (M.amb[i]! - 1) * own);
      this.sun[i] = mix(a.sun[i]!, b.sun[i]!) * cast * (1 + (M.sun[i]! - 1) * own);
    }
    // towards the sun: opposite to the way shadows are thrown on the ground (cast.ts), and lower
    // than the shadows' length says, so walls take the light
    const high = mix(a.high, b.high);
    const flatLen = Math.hypot(SUN[0], SUN[1]);
    const turned = this.sunTurn + M.turn * own;
    const ct = Math.cos(turned);
    const st = Math.sin(turned);
    const sx = SUN[0] * ct - SUN[1] * st;
    const sy = SUN[0] * st + SUN[1] * ct;
    const h = Math.sqrt(1 - high * high);
    this.dir[0] = (-sx / flatLen) * h;
    this.dir[1] = (-sy / flatLen) * h;
    this.dir[2] = high;
    for (let i = 0; i < 3; i++) this.ground[i] = this.amb[i]! + this.sun[i]! * high;
    this.glow = mix(a.glow, b.glow);
    // (the moon stands as high as the day's sun; between them the sun is low and shadows long)
    const long = REACH_DAY + (REACH_DUSK - REACH_DAY) * (1 - Math.abs(n.dark - 0.5) * 2);
    const mine = long * (1 + (M.long - 1) * own);
    const far = this.sunLong === null ? mine : this.sunLong / flatLen;
    this.reach[0] = sx * far;
    this.reach[1] = sy * far;
    this.shade = cast * (n.dark <= 0.5 ? 1 - n.dark * 0.4 : 0.8 - (n.dark - 0.5) * 0.9);
    // (an overcast, foggy or dark sky has no patches of sun to drift between)
    const day = Math.min(1, Math.max(0, (0.45 - n.dark) / 0.3));
    this.clouds = CLOUDS ? day * (1 - Math.max(n.wet, n.snow, n.fog)) : 0;
  }
}

/** Passing clouds' shade on a clear day; `?clouds=0` turns it off. */
const CLOUDS = !(typeof location !== 'undefined' && /[?&]clouds=0\b/.test(location.search));

/** Named skies for the test range, the address bar (`?sky=`) and captures. */
export const SKIES: Record<string, { dark: number; wet: number; snow: number; fog: number }> = {
  day: { dark: 0, wet: 0, snow: 0, fog: 0 },
  dusk: { dark: 0.5, wet: 0, snow: 0, fog: 0 },
  night: { dark: 1, wet: 0, snow: 0, fog: 0 },
  rain: { dark: 0.18, wet: 1, snow: 0, fog: 0 },
  storm: { dark: 0.72, wet: 1, snow: 0, fog: 0 },
  snow: { dark: 0.15, wet: 0, snow: 1, fog: 0 },
  'snow-night': { dark: 1, wet: 0, snow: 1, fog: 0 },
  // ground fog: a morning's mist by day, thick at first light, and under the lamps at night
  mist: { dark: 0, wet: 0, snow: 0, fog: 0.7 },
  dawn: { dark: 0.3, wet: 0, snow: 0, fog: 1 },
  'fog-night': { dark: 1, wet: 0, snow: 0, fog: 0.85 },
};

type Sky = { dark: number; wet: number; snow: number; fog: number };

/**
 * The sky inside a weather area: the area's weather laid over the sky the race has. An area
 * brings rain or snow or its own dusk, but it never takes the dark away: a night race stays a
 * night race all the way round.
 */
export function skyOver(base: Sky, area: Sky): Sky {
  return {
    dark: Math.max(base.dark, area.dark),
    wet: Math.max(base.wet, area.wet),
    snow: Math.max(base.snow, area.snow),
    fog: Math.max(base.fog, area.fog),
  };
}
