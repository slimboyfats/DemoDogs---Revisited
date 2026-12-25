/**
 * The four shapes a tone can have, as waves of our own. A browser has the same four, but works them out
 * anew for each tape something is taken down on: that is most of a megabyte for every shape, and it lies
 * about until all of the page's memory is swept. The thirty tapes that are made while one looks at the
 * menu (takes.ts) left seventy megabytes behind like that. These are worked out once, for all of them.
 */

export type Shape = Exclude<OscillatorType, 'custom'>;

/** As many overtones as a browser puts in. */
const TONES = 2048;

/** How much there is of the tone that is `n` times as high. */
const PARTS: Readonly<Record<Shape, (n: number) => number>> = {
  sine: (n) => (n === 1 ? 1 : 0),
  square: (n) => (n & 1 ? 4 / (n * Math.PI) : 0),
  sawtooth: (n) => ((n & 1 ? 1 : -1) * 2) / (n * Math.PI),
  triangle: (n) => (n & 1 ? ((n & 2 ? -1 : 1) * 8) / (n * n * Math.PI * Math.PI) : 0),
};

export class Waves {
  private readonly all = new Map<Shape, PeriodicWave>();

  /** Something that hums in one of those shapes. */
  hums(ac: BaseAudioContext, shape: Shape): OscillatorNode {
    let wave = this.all.get(shape);
    if (!wave) {
      const parts = Float32Array.from({ length: TONES }, (_, n) => (n ? PARTS[shape](n) : 0));
      wave = ac.createPeriodicWave(new Float32Array(TONES), parts);
      this.all.set(shape, wave);
    }
    return new OscillatorNode(ac, { type: 'custom', periodicWave: wave });
  }
}
