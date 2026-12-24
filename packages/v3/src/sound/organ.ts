/**
 * A fairground organ that plays a waltz of its own for as long as its ride goes round: pipes for the
 * tune, a drum and chords under it, and a small flute high over it all. It is blown by the ride, so
 * when that comes to grief the tune runs down with it.
 */

/** Seconds a beat; three of them are a bar. */
const BEAT = 0.335;
/** The tune, bar after bar: half steps over the C below it, and how many beats each lasts. */
const TUNE: readonly (readonly (readonly [half: number, beats: number])[])[] = [
  [
    [16, 1],
    [19, 1],
    [24, 1],
  ],
  [
    [23, 2],
    [21, 1],
  ],
  [
    [19, 1],
    [17, 1],
    [14, 1],
  ],
  [[17, 3]],
  [
    [14, 1],
    [17, 1],
    [23, 1],
  ],
  [
    [21, 2],
    [19, 1],
  ],
  [
    [16, 0.5],
    [17, 0.5],
    [19, 1],
    [21, 1],
  ],
  [[19, 3]],
  [
    [16, 1],
    [19, 1],
    [24, 1],
  ],
  [
    [22, 2],
    [24, 1],
  ],
  [
    [21, 1],
    [24, 1],
    [29, 1],
  ],
  [
    [28, 1],
    [26, 1],
    [21, 1],
  ],
  [
    [26, 0.5],
    [24, 0.5],
    [21, 1],
    [17, 1],
  ],
  [
    [23, 1],
    [26, 1],
    [19, 1],
  ],
  [
    [24, 1],
    [19, 1],
    [16, 1],
  ],
  [[12, 2]],
];
/** What is under each bar: the lowest note of its chord, and the others over that. */
const C = [0, 4, 7] as const;
const G = [-5, -1, 5] as const;
const C7 = [0, 4, 10] as const;
const F = [5, 9, 12] as const;
const DM = [2, 5, 9] as const;
const UNDER = [C, C, G, G, G, G, C, C, C, C7, F, F, DM, G, C, C] as const;
/** Middle C. */
const HOME = 261.63;
const hertz = (half: number): number => HOME * 2 ** (half / 12);
/** How many seconds ahead it is laid out, and how long it takes to run down. */
const AHEAD = 0.22;
const DIES = 1.5;

/** What it plays for: it is over once that is hurt. */
export interface Ride {
  readonly own: unknown;
}

export class Organ {
  private readonly all: GainNode;
  private readonly pan: StereoPannerNode;
  /** How much every pipe is out of tune, in hundredths of a half step: all of them together. */
  private readonly breath: ConstantSourceNode;
  private of: Ride | null = null;
  /** The beat that comes next, and when. */
  private beat = 0;
  private next = 0;
  /** Until when it runs down. */
  private until = 0;

  constructor(
    private readonly ac: BaseAudioContext,
    to: AudioNode,
  ) {
    this.all = ac.createGain();
    this.all.gain.value = 0;
    this.pan = ac.createStereoPanner();
    // pipes in a wooden box
    const box = ac.createBiquadFilter();
    box.type = 'lowpass';
    box.frequency.value = 3100;
    this.all.connect(box).connect(this.pan).connect(to);
    this.breath = ac.createConstantSource();
    this.breath.offset.value = 0;
    this.breath.start();
  }

  /** The ride that is the nearest, or none; `near`: how near, 0 to 1, and `side` where. */
  run(ride: Ride | null, near: number, side: number, t: number): void {
    if (t < this.until) return;
    const { all, breath } = this;
    if (this.of?.own && near > 0.02 && all.gain.value > 0.004) {
      // it was playing: slower and lower, and out
      this.of = null;
      this.until = t + DIES + 0.3;
      breath.offset.setValueAtTime(0, t);
      breath.offset.linearRampToValueAtTime(-2300, t + DIES);
      all.gain.cancelScheduledValues(t);
      all.gain.setTargetAtTime(0, t + DIES * 0.6, 0.22);
      for (let k = 0; k < 4; k++) this.plays(t + 0.1 + k * BEAT * (1 + k * 0.22), 1 + k * 0.3);
      return;
    }
    if (ride !== this.of) {
      breath.offset.cancelScheduledValues(t);
      breath.offset.setValueAtTime(0, t);
      this.of = ride;
    }
    all.gain.setTargetAtTime(ride ? near * 0.8 : 0, t, 0.25);
    this.pan.pan.setTargetAtTime(side, t, 0.1);
    if (!ride || near < 0.03) {
      this.next = Math.max(this.next, t);
      return;
    }
    if (this.next < t) this.next = t + 0.02;
    while (this.next < t + AHEAD) {
      this.plays(this.next, 1);
      this.next += BEAT;
    }
  }

  quiet(t: number): void {
    this.all.gain.setTargetAtTime(0, t, 0.08);
    this.of = null;
  }

  /** The next beat of it, `slow` times as long as it is written. */
  private plays(at: number, slow: number): void {
    const bar = Math.floor(this.beat / 3) % TUNE.length;
    const on = this.beat % 3;
    this.beat++;
    const [low, ...over] = UNDER[bar]!;
    if (on === 0) {
      this.pipe(at, hertz(low - 12), BEAT * 0.95 * slow, 0.3, 'triangle');
      this.drum(at, 0.5);
    } else {
      for (const h of [low, ...over]) this.pipe(at, hertz(h), BEAT * 0.42 * slow, 0.07, 'square');
      this.drum(at, 0.14);
    }
    let from = 0;
    for (const [half, beats] of TUNE[bar]!) {
      if (from >= on && from < on + 1) {
        const long = beats * BEAT * 0.92 * slow;
        const when = at + (from - on) * BEAT * slow;
        this.pipe(when, hertz(half), long, 0.13, 'square', 1.004);
        this.pipe(when, hertz(half + 12), long * 0.6, 0.06, 'triangle');
      }
      from += beats;
    }
    // the flute runs up over the long notes
    if (bar % 4 === 3 && on > 0)
      for (let i = 0; i < 2; i++)
        this.pipe(
          at + (i * BEAT * slow) / 2,
          hertz([low, ...over][(on * 2 + i) % 3]! + 24 + i * 12),
          BEAT * 0.4,
          0.05,
          'triangle',
        );
  }

  private pipe(
    at: number,
    f: number,
    long: number,
    vol: number,
    type: OscillatorType,
    /** Another beside it, so much out of tune: the two beat against each other. */
    beside = 0,
  ): void {
    const { ac } = this;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.02);
    g.gain.setValueAtTime(vol, at + Math.max(0.03, long - 0.05));
    g.gain.linearRampToValueAtTime(0.0001, at + long);
    g.connect(this.all);
    for (const k of beside ? [1, beside] : [1]) {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = f * k;
      this.breath.connect(o.detune);
      o.connect(g);
      o.start(at);
      o.stop(at + long + 0.02);
      o.onended = () => {
        this.breath.disconnect(o.detune);
        g.disconnect();
      };
    }
  }

  /** A stick on a small drum, or on a big one. */
  private drum(at: number, vol: number): void {
    const o = this.ac.createOscillator();
    const g = this.ac.createGain();
    const big = vol > 0.3;
    o.type = 'triangle';
    o.frequency.setValueAtTime(big ? 130 : 420, at);
    o.frequency.exponentialRampToValueAtTime(big ? 58 : 230, at + 0.07);
    g.gain.setValueAtTime(vol * 0.6, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + (big ? 0.16 : 0.07));
    o.connect(g).connect(this.all);
    o.start(at);
    o.stop(at + 0.18);
    o.onended = () => g.disconnect();
  }
}
