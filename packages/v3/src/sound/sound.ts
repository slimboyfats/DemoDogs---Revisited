import type { Game, Noise } from '../game/game';
import type { Vehicle } from '../game/vehicle';
import { Crowd } from './crowd';
import { clip, Engine } from './engine';

/** How far off a thing is half as loud, and how far off nothing is heard. */
const HALF = 230;
const FAR = 950;
/** The driver's own engine, and those of the two that are nearest. */
const OTHERS = 2;
/** Seconds between two of a kind: closer together they are one sound. */
const APART: Partial<Record<Noise['what'], number>> = {
  gun: 0.028,
  thump: 0.05,
  crash: 0.07,
  hit: 0.05,
  blast: 0.05,
  step: 0.12,
  land: 0.1,
  leaves: 0.12,
  glass: 0.09,
  crack: 0.15,
  fall: 0.09,
  flame: 0.08,
  cut: 0.07,
  clang: 0.06,
  whistle: 0.12,
};
/** What is heard through the wall, and comes back from afar. */
const GREAT: ReadonlySet<Noise['what']> = new Set([
  'blast',
  'crash',
  'land',
  'rocket',
  'crack',
  'fall',
  'plane',
]);
/** For how many seconds one is heard that goes on longer than others do. */
const LONG: Partial<Record<Noise['what'], number>> = { gun: 0.5, thump: 0.5, plane: 4.5 };
/** How fast sound goes, in blocks a second: a blast further off is seen first. */
const LAG = 2400;

/** What ears hear up to, and what gets through while time all but stands still. */
const OPEN = 19000;
const SHUT = 620;

/** Where in the scale a note is, in half steps from the A above the middle C. */
const hertz = (half: number): number => 440 * 2 ** (half / 12);

/**
 * Everything the game is heard by, made on the spot out of oscillators and noise: no recordings.
 * The rules only say what happened and where (`game.noises`); here it gets its sound, its side and
 * how far off it is.
 */
export class Sound {
  private readonly out: GainNode;
  private readonly dry: GainNode;
  /** Where the great noises go: through a wall, and out into the forest and back. */
  private readonly big: GainNode;
  private readonly guns: GainNode;
  private readonly hiss: AudioBuffer;
  private readonly own: Engine;
  private readonly others: Engine[];
  private readonly crowd: Crowd;
  /** What all of it goes through: shut to a dull roar while time stands still. */
  private readonly ears: BiquadFilterNode;
  private readonly last = new Map<string, number>();
  /** The clock of a tape; null when it is heard as it happens. */
  private tape: number | null = null;

  constructor(
    private readonly ac: BaseAudioContext,
    loud = 0.7,
  ) {
    // everything meets in a compressor, so that a blast and eight engines share the room they have
    const squash = ac.createDynamicsCompressor();
    squash.threshold.value = -13;
    squash.knee.value = 10;
    squash.ratio.value = 4;
    squash.attack.value = 0.004;
    squash.release.value = 0.22;
    this.out = ac.createGain();
    this.ears = ac.createBiquadFilter();
    this.ears.type = 'lowpass';
    this.ears.Q.value = 0.8;
    this.ears.frequency.value = OPEN;
    squash.connect(this.ears).connect(this.out).connect(ac.destination);
    this.dry = ac.createGain();
    this.dry.gain.value = 0.5;
    this.dry.connect(squash);
    this.hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = this.hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const echo = ac.createConvolver();
    echo.buffer = this.forest();
    const wall = (drive: number, send: number): GainNode => {
      const g = ac.createGain();
      const w = ac.createWaveShaper();
      w.curve = clip(drive);
      const wet = ac.createGain();
      wet.gain.value = send;
      g.connect(w).connect(this.dry);
      w.connect(wet).connect(echo);
      return g;
    };
    echo.connect(this.dry);
    this.big = wall(2.2, 0.36);
    this.guns = wall(4, 0.09);
    this.own = new Engine(ac, this.dry, this.hiss);
    this.others = Array.from(
      { length: OTHERS },
      (_, i) => new Engine(ac, this.dry, this.hiss, 1.03 + i * 0.03),
    );
    this.crowd = new Crowd(ac, this.dry, this.hiss);
    this.loud = loud;
  }

  /** What comes back from between the trees: a second and a half of dying noise, ever duller. */
  private forest(): AudioBuffer {
    const { ac } = this;
    const n = Math.floor(ac.sampleRate * 1.5);
    const b = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let last = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        last += (Math.random() * 2 - 1 - last) * (0.75 - 0.6 * k);
        d[i] = last * (1 - k) ** 2.4;
      }
    }
    return b;
  }

  /** 0 to 1, as the slider stands. */
  set loud(v: number) {
    this.out.gain.setTargetAtTime(v ** 1.6 * 1.6, this.now, 0.02);
  }

  private get now(): number {
    return this.tape ?? this.ac.currentTime;
  }

  /** For a film: what comes next is heard at this second of the tape. */
  at(t: number): void {
    this.tape = t;
  }

  // ---- the two bricks everything is built of

  private tone(
    to: AudioNode,
    f: number,
    long: number,
    vol: number,
    type: OscillatorType = 'sine',
    /** What the note has become of itself when it is over. */
    bend = 1,
    after = 0,
  ): void {
    const t = this.now + after;
    const o = this.ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, t + long);
    const g = this.ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + long);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + long + 0.02);
  }

  private puff(
    to: AudioNode,
    long: number,
    f: number,
    q: number,
    vol: number,
    type: BiquadFilterType = 'bandpass',
    bend = 1,
    after = 0,
  ): void {
    const t = this.now + after;
    const s = this.ac.createBufferSource();
    s.buffer = this.hiss;
    s.loop = true;
    const b = this.ac.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, t);
    if (bend !== 1) b.frequency.exponentialRampToValueAtTime(f * bend, t + long);
    const g = this.ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + long);
    s.connect(b).connect(g).connect(to);
    s.start(t, Math.random() * 0.8);
    s.stop(t + long + 0.02);
  }

  /** Something that comes, is there for a moment, and is gone: a gain that rises to `vol` after
   * `peak` seconds and has died away after `long`. */
  private swell(to: AudioNode, vol: number, peak: number, long: number, after = 0): GainNode {
    const t = this.now + after;
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + peak);
    g.gain.exponentialRampToValueAtTime(0.001, t + long);
    g.connect(to);
    return g;
  }

  /** A note on its own for `long` seconds, from one pitch to another, as loud as what it is put
   * through lets it be. */
  private hum(
    to: AudioNode,
    from: number,
    until: number,
    long: number,
    much: number,
    type: OscillatorType,
  ): void {
    const t = this.now;
    const o = this.ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(until, t + long);
    const g = this.ac.createGain();
    g.gain.value = much;
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + long + 0.02);
  }

  // ---- what there is to hear

  /** How loud a place is heard, and on which side. */
  private from(
    x: number,
    y: number,
    ear: { x: number; y: number },
  ): { near: number; side: number; far: number } {
    const [dx, dy] = [x - ear.x, y - ear.y];
    const far = Math.hypot(dx, dy);
    const near = far > FAR ? 0 : (1 / (1 + (far / HALF) ** 2)) * Math.min(1, (FAR - far) / 200);
    return { near, side: Math.max(-0.8, Math.min(0.8, dx / 420)), far };
  }

  /** All that happened since the last time. It is taken off the list. */
  hear(noises: Noise[], ear: { x: number; y: number }): void {
    const t = this.now;
    for (const { what, x, y, loud, voice = 1 } of noises.splice(0)) {
      const { near, side, far } = this.from(x, y, ear);
      const v = near * loud;
      const since = t - (this.last.get(what) ?? -9);
      if (v < 0.02 || since < (APART[what] ?? 0)) continue;
      this.last.set(what, t);
      const pan = this.ac.createStereoPanner();
      pan.pan.value = side;
      const to =
        what === 'gun' || what === 'thump' ? this.guns : GREAT.has(what) ? this.big : this.dry;
      const level = this.ac.createGain();
      level.gain.value = to === this.guns ? 0.6 : to === this.big ? 1.35 : 1;
      if (far < 160) pan.connect(level);
      else {
        // from further off it comes later, and duller
        const air = this.ac.createBiquadFilter();
        air.type = 'lowpass';
        air.frequency.value = 900 + 14000 * near;
        const lag = this.ac.createDelay(0.5);
        lag.delayTime.value = Math.min(0.45, (far - 160) / LAG);
        pan.connect(air).connect(lag).connect(level);
      }
      level.connect(to);
      this.make(what, pan, v, voice, since);
      // it is let go of when the last of it has died away
      const long = LONG[what] ?? (to === this.big ? 2 : 1.4);
      if (this.ac instanceof AudioContext) setTimeout(() => level.disconnect(), long * 1000 + 600);
    }
  }

  /** `since` is how many seconds ago the last one of the kind was. */
  private make(what: Noise['what'], to: AudioNode, v: number, voice: number, since: number): void {
    const jit = 0.94 + Math.random() * 0.12;
    const { tone, puff } = {
      tone: this.tone.bind(this, to),
      puff: this.puff.bind(this, to),
    };
    switch (what) {
      case 'gun':
        // the bark of the barrel, the crack, and a short report after it
        tone(230 * jit, 0.085, 0.36 * v, 'square', 0.3);
        puff(0.06, 5200 * jit, 0.7, 1.2 * v, 'lowpass', 0.18);
        puff(0.08, 1300 * jit, 1.2, 1.7 * v, 'bandpass', 0.5);
        puff(0.2, 1600, 0.5, 0.2 * v, 'lowpass', 0.25, 0.03);
        break;
      case 'thump':
        tone(150 * jit, 0.16, 0.6 * v, 'square', 0.28);
        puff(0.09, 3600 * jit, 0.7, 1.4 * v, 'lowpass', 0.15);
        puff(0.14, 700 * jit, 1, 2 * v, 'bandpass', 0.5);
        puff(0.4, 900, 0.5, 0.35 * v, 'lowpass', 0.25, 0.04);
        break;
      case 'rocket':
        tone(120, 0.18, 0.6 * v, 'sine', 0.45);
        puff(0.12, 1500, 0.7, 0.9 * v, 'lowpass', 0.4);
        puff(0.9, 900, 0.6, 0.7 * v, 'bandpass', 2.6, 0.02);
        puff(0.7, 3200, 0.5, 0.22 * v, 'highpass', 1, 0.05);
        break;
      case 'blast':
        // the crack, the body of it falling, the thump under it that is felt more than heard, and the
        // long tail that rolls off through the wood
        puff(0.05, 3400, 0.7, 1.2 * v, 'highpass');
        puff(0.13, 1500 * jit, 0.9, 1.5 * v, 'bandpass', 0.45);
        puff(0.75, 2600, 0.5, 1.5 * v, 'lowpass', 0.08);
        puff(0.55, 620 * jit, 0.6, 1 * v, 'bandpass', 0.35, 0.012);
        tone(118 * jit, 0.55, 0.8 * v, 'sine', 0.26);
        tone(62 * jit, 0.95, 0.75 * v, 'sine', 0.5, 0.02);
        tone(190, 0.22, 0.3 * v, 'triangle', 0.35, 0.005);
        puff(1.3, 240, 0.5, 0.75 * v, 'lowpass', 0.5, 0.06);
        puff(2, 460, 0.4, 0.5 * v, 'bandpass', 0.45, 0.16);
        // and the blocks coming down
        for (let i = 0; i < 9; i++) {
          const after = 0.3 + Math.random() * 1.1;
          const f = 380 + Math.random() * 900;
          tone(f, 0.045, 0.16 * v, 'triangle', 0.7, after);
          puff(0.04, f * 3, 2, 0.16 * v, 'bandpass', 1, after);
        }
        break;
      case 'crash':
        puff(0.25, 900, 0.8, 1.1 * v);
        puff(0.12, 2600, 2, 0.6 * v);
        puff(0.2, 300, 0.8, 0.9 * v, 'lowpass');
        tone(100 * jit, 0.16, 0.5 * v, 'sine', 0.5);
        tone(410 * jit, 0.09, 0.14 * v, 'square', 0.8);
        tone(861 * jit, 0.25, 0.07 * v, 'triangle', 0.99);
        break;
      case 'glass':
        // panes burst, and the pieces ring on the ground
        puff(0.12, 5200 * jit, 0.9, 1 * v, 'highpass');
        puff(0.3, 3800 * jit, 1.6, 0.6 * v, 'bandpass', 0.8, 0.02);
        for (let i = 0; i < 12; i++) {
          const after = 0.03 + Math.random() ** 1.6 * 0.7;
          tone(
            2300 + Math.random() * 4200,
            0.05 + Math.random() * 0.09,
            0.09 * v,
            'sine',
            1,
            after,
          );
        }
        break;
      case 'crack':
        // something huge gives way: a few sharp cracks, then it groans as it leans over
        for (let i = 0; i < 5; i++) {
          const after = i * 0.07 + Math.random() * 0.05;
          puff(0.05, 2600 * jit, 1.4, 1.1 * v, 'bandpass', 0.6, after);
          tone(210 + Math.random() * 160, 0.05, 0.3 * v, 'square', 0.5, after);
        }
        tone(74 * jit, 0.9, 0.4 * v, 'sawtooth', 0.55, 0.12);
        puff(0.9, 320, 0.8, 0.7 * v, 'lowpass', 0.6, 0.1);
        break;
      case 'fall':
        // and comes down: a blow that is felt, and rubble rolling for a while
        tone(58 * jit, 0.8, 0.95 * v, 'sine', 0.45);
        puff(0.5, 420, 0.6, 1.7 * v, 'lowpass', 0.3);
        puff(0.12, 1700 * jit, 0.8, 0.9 * v, 'bandpass', 0.5);
        puff(1.7, 230, 0.6, 1 * v, 'lowpass', 0.55, 0.05);
        for (let i = 0; i < 14 * v; i++) {
          const after = 0.08 + Math.random() * 1.2;
          const f = 170 + Math.random() * 520;
          puff(0.06, f * 2.4, 1.6, 0.5 * v * (1.3 - after), 'bandpass', 0.7, after);
          tone(f, 0.05, 0.16 * v, 'triangle', 0.6, after);
        }
        break;
      case 'hit':
        // a round through plate
        tone(1240 * jit, 0.07, 0.11 * v, 'square', 0.7);
        tone(520 * jit, 0.09, 0.2 * v, 'triangle', 0.6);
        puff(0.05, 3400, 1.2, 0.6 * v);
        break;
      case 'crate':
        puff(0.09, 520, 2.2, 1.1 * v);
        puff(0.035, 1900, 1.4, 0.9 * v);
        [0, 4, 7, 12].forEach((h, i) =>
          tone(hertz(h - 2), 0.11, 0.17 * v, 'square', 1, 0.03 + i * 0.055),
        );
        break;
      case 'mend':
        // block after block clicks home, higher and higher
        for (let i = 0; i < 16; i++) {
          const f = hertz(-12 + i * 1.6);
          tone(f, 0.05, 0.14 * v, 'triangle', 1.04, i * 0.05);
          puff(0.018, 2600, 2, 0.4 * v, 'bandpass', 1, i * 0.05);
        }
        for (const h of [3, 7, 10, 15]) tone(hertz(h), 0.6, 0.09 * v, 'triangle', 1, 0.82);
        break;
      case 'mine':
        tone(180, 0.09, 0.4 * v, 'triangle', 0.5);
        puff(0.06, 1200, 1.5, 0.7 * v);
        tone(1500, 0.05, 0.1 * v, 'square', 1, 0.16);
        tone(1500, 0.05, 0.1 * v, 'square', 1, 0.28);
        break;
      case 'jump':
        puff(0.55, 700, 0.6, 0.8 * v, 'bandpass', 2.4);
        tone(95, 0.5, 0.25 * v, 'sawtooth', 2.2);
        break;
      case 'land':
        puff(0.28, 210, 0.7, 1.4 * v, 'lowpass');
        tone(64, 0.22, 0.8 * v, 'sine', 0.6);
        puff(0.14, 1500, 1, 0.4 * v, 'bandpass', 1, 0.01);
        break;
      case 'leaves':
        // a gust through the wood: it rises, rustles, and dies away
        for (let i = 0; i < 5; i++) {
          const f = 2600 + Math.random() * 3200;
          puff(0.16 + Math.random() * 0.3, f, 1.1, 0.26 * v, 'bandpass', 0.7, 0.05 + i * 0.09);
        }
        puff(0.8, 5200, 0.5, 0.14 * v, 'highpass', 0.6, 0.08);
        break;
      case 'flame':
        // it catches with a thump, then roars on, a bit of it at a time
        if (since > 0.3) {
          tone(70, 0.4, 1.3 * v, 'sine', 0.6);
          puff(0.45, 1500, 0.5, 2.6 * v, 'lowpass', 0.3);
        }
        puff(0.34, 420 * jit, 0.6, 3 * v, 'lowpass', 1.5);
        puff(0.26, 1250 * jit, 0.7, 1.5 * v, 'bandpass', 0.7);
        puff(0.2, 3600 * jit, 0.6, 0.4 * v, 'highpass');
        for (let i = 0; i < 2; i++)
          puff(0.02, 2200 * jit, 3, 1.4 * v, 'bandpass', 1, i * 0.05 * jit);
        break;
      case 'saw':
        // let go: a clank, and a whine that winds up as it flies off
        puff(0.05, 2100, 1.4, 1.9 * v);
        tone(260, 0.1, 0.7 * v, 'square', 0.6);
        for (const f of [430, 437, 868])
          tone(f, 0.75, (f > 800 ? 0.12 : 0.22) * v, 'sawtooth', 2.1, 0.02);
        puff(0.6, 2600, 1.6, 1 * v, 'bandpass', 1.9, 0.02);
        break;
      case 'cut':
        // teeth in something: it screams, never twice the same
        for (const f of [700, 1130, 1790])
          tone(f * (0.86 + Math.random() * 0.3), 0.13, 0.085 * v, 'sawtooth', 0.8);
        puff(0.12, 2700 * jit, 2.4, 0.9 * v, 'bandpass', 0.75);
        puff(0.09, 900 * jit, 1, 0.6 * v);
        break;
      case 'clang':
        // a disc of steel off a wall: it rings on in notes that do not belong together
        puff(0.03, 3400, 1, 1 * v, 'highpass');
        [820, 1290, 2070, 2960, 4110].forEach((f, i) =>
          tone(f * jit, 0.7 - i * 0.1, (0.2 - i * 0.03) * v, i ? 'sine' : 'triangle', 0.995),
        );
        break;
      case 'flare':
        tone(170, 0.12, 0.5 * v, 'sine', 0.5);
        puff(0.1, 1300, 0.7, 1 * v, 'lowpass', 0.4);
        puff(0.9, 2300, 1.1, 0.5 * v, 'bandpass', 1.7, 0.03);
        tone(560, 0.8, 0.07 * v, 'sine', 2.4, 0.03);
        break;
      case 'whistle': {
        // a bomb on its way down: lower and lower, louder and louder, until it is there
        const g = this.swell(to, 0.34 * v, 0.84, 0.9);
        for (const [f, much] of [
          [1750, 1],
          [3520, 0.18],
        ] as const)
          this.hum(g, f * jit, f * 0.44, 0.9, much, 'sine');
        break;
      }
      case 'plane': {
        // two engines that come up from behind, are over one, and fall in pitch as they go
        const g = this.swell(to, 0.62 * v, 0.75, 3.6);
        const dull = this.ac.createBiquadFilter();
        dull.type = 'lowpass';
        dull.frequency.value = 1500;
        dull.connect(g);
        for (const [f, much] of [
          [88, 0.6],
          [90.5, 0.6],
          [177, 0.35],
          [265, 0.16],
        ] as const)
          this.hum(dull, f * 1.16, f * 0.84, 3.6, much, 'sawtooth');
        this.puff(g, 3.4, 640, 0.6, 1.1, 'bandpass', 0.55);
        break;
      }
      case 'step':
        puff(0.1, 260, 0.8, 1.2 * v, 'lowpass');
        tone(82 * jit, 0.1, 0.5 * v, 'sine', 0.6);
        tone(640 * jit, 0.05, 0.07 * v, 'square', 0.8);
        break;
      case 'lamp':
        tone(392, 0.22, 0.2 * v, 'square');
        tone(392 * 1.006, 0.22, 0.12 * v, 'square');
        break;
      case 'go':
        for (const f of [784, 789, 1175]) tone(f, 0.6, 0.15 * v, 'square');
        break;
      case 'lap':
        [7, 12, 19].forEach((h, i) => tone(hertz(h - 5), 0.3, 0.16 * v, 'square', 1, i * 0.09));
        break;
      case 'bark': {
        // a throat that opens and shuts, twice; after a blast it waits until one can hear it again
        const throat = this.ac.createBiquadFilter();
        throat.type = 'bandpass';
        throat.frequency.value = 860 * voice ** 0.7;
        throat.Q.value = 0.8;
        throat.connect(to);
        const from = this.now - (this.last.get('blast') ?? -9) < 0.2 ? 0.55 : 0.18;
        for (const at of [from, from + 0.23]) {
          const f = 250 * voice * jit;
          this.tone(throat, f, 0.05, 0.6 * v, 'sawtooth', 2, at);
          this.tone(throat, f * 1.95, 0.15, 1.5 * v, 'sawtooth', 0.4, at + 0.03);
          this.tone(throat, f * 1.93, 0.13, 0.8 * v, 'square', 0.42, at + 0.035);
          this.puff(throat, 0.11, 1300 * voice, 0.7, 1.1 * v, 'bandpass', 0.6, at + 0.02);
        }
        break;
      }
      case 'finish':
        for (const [h, at, long] of FANFARE) {
          tone(hertz(h), long, 0.15 * v, 'square', 1, at);
          tone(hertz(h) * 1.006, long, 0.09 * v, 'square', 1, at);
          tone(hertz(h - 12), long, 0.2 * v, 'triangle', 1, at);
        }
        // and the stand goes up
        puff(2.6, 1100, 0.7, 0.5 * v, 'bandpass', 1.3, 0.1);
        puff(2.2, 2300, 1.2, 0.2 * v, 'bandpass', 0.8, 0.3);
        break;
    }
  }

  /** What goes on all the time, once a picture: the engines of the driver and of the nearest
   * others, and the crowd. */
  engines(game: Game, ear: { x: number; y: number }): void {
    const t = this.now;
    const { me, tempo } = game;
    // while time all but stands still it is as if one were under water
    this.ears.frequency.setTargetAtTime(tempo < 1 ? SHUT : OPEN, t, tempo < 1 ? 0.03 : 0.16);
    const seat = game.world.stand(ear.x, ear.y);
    if (seat) {
      const { near, side } = this.from(seat.x, seat.y, ear);
      this.crowd.run(near, side, game.cheer, t);
    }
    const others = game.vehicles
      .filter((v) => v !== me && v.alive && !v.asleep && v.spec.kind !== 'post')
      .map((v) => ({ v, ...this.from(v.x, v.y, ear) }))
      .sort((a, b) => b.near - a.near);
    const run = (e: Engine, v: Vehicle, loud: number, side: number): void => {
      e.tune(v.name, t);
      const loose = !v.paved;
      const slip = Math.abs(v.aside);
      const slide = v.flying ? 0 : Math.min(1, Math.max(0, (slip - 24) / 130));
      const skids = v.braking && v.ahead > 70 && !v.flying ? 0.35 : 0;
      e.run(
        {
          frac: v.speed / v.spec.top,
          gas: v.gas,
          boost: v.boosting,
          slide: v.spec.kind === 'car' ? Math.max(slide, skids) : 0,
          loose: loose && v.speed > 40 && !v.flying,
          loud,
          side,
        },
        t,
      );
    };
    if (me.alive) run(this.own, me, 0.2, 0);
    else this.own.quiet(t);
    this.others.forEach((e, i) => {
      const o = others[i];
      if (o && o.near > 0.03) run(e, o.v, o.near * 0.13, o.side);
      else e.quiet(t);
    });
  }

  /** Nothing runs: a menu, a pause. */
  quiet(): void {
    for (const e of [this.own, ...this.others, this.crowd]) e.quiet(this.now);
  }
}

/** Half steps, when and how long: home at last. */
const FANFARE: readonly (readonly [number, number, number])[] = [
  [-2, 0, 0.16],
  [-2, 0.17, 0.1],
  [-2, 0.28, 0.1],
  [3, 0.4, 0.28],
  [-2, 0.7, 0.14],
  [3, 0.85, 0.14],
  [7, 1, 0.9],
];
