/**
 * What is heard of the page itself: a finger on it, and what flies by on the way from one screen to
 * another. All of it is wood on wood, as what is played for, and quiet, as one hears it often.
 */
export type Tap = 'tap' | 'go' | 'step' | 'comes' | 'leaves' | 'snaps';

/** The two bricks everything is built of (sound.ts). */
export interface Bricks {
  tone(f: number, long: number, v: number, type?: OscillatorType, bend?: number, at?: number): void;
  puff(
    long: number,
    f: number,
    q: number,
    v: number,
    type?: BiquadFilterType,
    bend?: number,
    at?: number,
  ): void;
}

/** One block on another, so high and so loud. */
const clack = ({ tone, puff }: Bricks, f: number, v: number, at = 0): void => {
  tone(f, 0.05, 0.3 * v, 'triangle', 0.7, at);
  puff(0.02, f * 5, 1.8, 0.9 * v, 'bandpass', 1, at);
};

export const TAPS: Readonly<Record<Tap, (b: Bricks) => void>> = {
  tap: (b) => clack(b, 420, 0.8),
  /** Off one goes: three of them, each on top of the last. */
  go: (b) => {
    [392, 523, 784].forEach((f, i) => {
      clack(b, f, 0.7, i * 0.055);
      b.tone(f, i === 2 ? 0.28 : 0.07, 0.09, 'square', 1, i * 0.055);
    });
  },
  step: (b) => clack(b, 560, 0.6),
  /** A gust, and a wall stands there. */
  comes: (b) => {
    b.puff(0.26, 500, 0.9, 0.5, 'bandpass', 3.2);
    [0.11, 0.15, 0.19, 0.22].forEach((at, i) => clack(b, 300 - i * 30, 0.5 + i * 0.12, at));
    b.tone(92, 0.16, 0.5, 'sine', 0.6, 0.22);
  },
  leaves: (b) => b.puff(0.24, 1700, 0.9, 0.42, 'bandpass', 0.35),
  /** A handful of them that come together, one after another, until it is whole. */
  snaps: (b) => {
    for (let i = 0; i < 7; i++) clack(b, 330 + i * 55, 0.35 + i * 0.05, i * 0.04);
    b.tone(120, 0.12, 0.45, 'sine', 0.6, 0.29);
  },
};
