import type { Game, Noise } from '../game/game';
import { GARAGE } from '../game/garage';
import { HORNS } from '../game/prizes';
import type { Vehicle } from '../game/vehicle';
import { Crowd } from './crowd';
import { clip, Engine } from './engine';
import { Growl } from './growl';
import { HOWLS, linesOf, welcomes } from './home';
import { honk } from './horns';
import { Organ } from './organ';
import { slowly } from './plug';
import type { Takes } from './takes';
import { TAPS, type Tap } from './taps';
import type { Shape, Waves } from './waves';

/** How far off a thing is half as loud, and how far off nothing is heard. */
const HALF = 230;
/** How many half tones higher each can of a row sounds than the first. */
const BELLS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31] as const;
const FAR = 950;
/** The driver's own engine, and those of the two that are nearest. */
const OTHERS = 2;
/** How loud their own is as something changes about how they drive, and what it goes down to within so
 * many seconds of the same: nobody listens to it then, and it lies over all else there is to hear. What
 * is a change: so many blocks a second more or less. */
const OWN = { fresh: 0.18, stale: 0.09, lasts: 0.9, more: 70 } as const;
/** And how loud others are close by: in an arena one is to hear who it is that comes. */
const THEIRS = { any: 0.13, foe: 0.2, mate: 0.07 } as const;
/** All else goes down by so many decibels while something comes at the driver, the more the nearer it is,
 * by so many more for the bark that says when to jump, and by so many while there is a tune at home, the
 * more the more lines of it there are: what matters is not made louder than all there is, the rest gives way
 * to it. To come home with a lot is the best there is in a round, so then everything holds its breath. */
const DIPS = { near: 5, barks: 6, tune: [3, 5, 8, 11, 13] } as const;
/** How much of all there is goes on from where it comes together. */
const LEVEL = 0.5;
/** How loud the dog at the wheel growls: as it first hears something, and by the time that is there. */
const GROWLS = [0.16, 0.62] as const;
/** Seconds between two of a kind: closer together they are one sound. */
const APART: Partial<Record<Noise['what'], number>> = {
  gun: 0.028,
  snap: 0.026,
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
  slug: 0.035,
  meow: 0.3,
  squeak: 0.06,
  roar: 0.6,
  splash: 0.1,
  wade: 0.09,
  hiss: 0.5,
  flutter: 0.4,
  boost: 0.12,
  stick: 0.045,
  stack: 0.055,
  snatch: 0.05,
  lock: 0.05,
  missile: 0.05,
  hook: 0.1,
  shock: 0.1,
  charge: 0.2,
  laser: 0.2,
  swing: 0.15,
  winds: 0.2,
  throw: 0.08,
  catch: 0.08,
  jackpot: 0.6,
  prize: 0.4,
  spill: 0.2,
  cell: 0.06,
  punch: 0.08,
  storm: 0.3,
  liftoff: 1,
  landing: 1,
  burst: 0.5,
  gong: 0.12,
  rolls: 0.4,
  pins: 0.1,
  creak: 1,
  domino: 0.08,
  drum: 0.1,
  toot: 0.4,
  chuff: 0.09,
  coins: 0.08,
  foghorn: 0.4,
  ufo: 0.3,
  neigh: 0.12,
  boing: 0.06,
  horn: 0.02,
  leash: 0.2,
  yip: 0.3,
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
  'roar',
  'rumble',
  'alarm',
  'punch',
  'missile',
  'shock',
  'laser',
  'storm',
  'liftoff',
  'landing',
  'burst',
  'gong',
  'rolls',
  'pins',
  'creak',
  'domino',
  'ice',
  'gulp',
  'woof',
  'toot',
  'foghorn',
]);
/** What is heard so many times as far off as anything else. All else is, in an arena where rounds are easy
 * to follow (`Game.calms`), only so much of that far off: what is right by whoever drives, and what they do
 * themselves. */
const CALM = 0.6;
const WIDE: Partial<Record<Noise['what'], number>> = {
  liftoff: 3.4,
  landing: 2.6,
  burst: 3.4,
  gong: 2.4,
  rolls: 1.5,
  pins: 1.8,
  creak: 2,
  domino: 2.4,
  ice: 1.8,
  gulp: 1.8,
  woof: 3,
  toot: 3,
  chuff: 1.4,
  foghorn: 3,
  ufo: 1.8,
  horn: 2,
};
/** The same for the organ of a ride: half the fair has it in the air. */
const TUNES = 2.2;
/** For how many seconds one is heard that goes on longer than others do. */
const LONG: Partial<Record<Noise['what'], number>> = {
  gun: 0.5,
  thump: 0.5,
  plane: 4.5,
  roar: 3.2,
  rumble: 3.4,
  alarm: 3,
  laser: 2.9,
  liftoff: 5.6,
  landing: 5.2,
  burst: 3.2,
  gong: 2.6,
  time: 1.8,
  finish: 2.8,
  suspense: 2.3,
  triumph: 6.4,
  horn: 2,
  home: 4.6,
};
/** How fast sound goes, in blocks a second: a blast further off is seen first. */
const LAG = 2400;
/** The engines and all else that goes on are told so many seconds after the last time what they do
 * now: each of them takes longer than that to get there. */
const TOLD = 0.03;
/** The rate the noise was made for: at another one there is as much of it in what is heard. */
const MADE_FOR = 44_100;
/** So many samples of an echo die away alike: to work that out for each by itself takes the page nine
 * times as long as all the rest of it. */
const ALIKE = 64;
/** So many seconds later an echo gets to the other ear. More: one hears two of them. Less: where both come
 * out of one speaker they hum together. */
const LATER = 0.027;

/** What ears hear up to, and what gets through while time all but stands still. */
const OPEN = 19000;
const SHUT = 620;

/** Where one hears from, and which way those ears look. */
interface Ear {
  readonly x: number;
  readonly y: number;
  readonly a: number;
}

/** Where something is after so many seconds: a pitch, or how open a mouth is. */
type Path = readonly (readonly [after: number, hertz: number])[];

/** The steps of a tune that goes up and never sounds wrong, in half steps. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28] as const;

/** Which of them a voice is: from 0, the lowest, to 1, the highest, and beyond that it stays there. */
const climbs = (voice: number): number =>
  SCALE[Math.floor(Math.max(0, Math.min(1, voice)) * (SCALE.length - 1))]!;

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
  /** What all of that goes through, which gives way to what comes by `calls`: whatever is meant for the
   * driver and may not be missed. */
  private readonly rest: GainNode;
  private readonly calls: GainNode;
  /** The tune at home: the rest gives way to that too, and it holds its breath as soon as something comes. */
  private readonly tune: GainNode;
  /** Where the great noises go: through a wall, and out into the forest and back. */
  private readonly big: GainNode;
  private readonly guns: GainNode;
  private readonly hiss: AudioBuffer;
  private readonly own: Engine;
  private readonly others: Engine[];
  private readonly crowd: Crowd;
  private readonly organ: Organ;
  private readonly growl: Growl;
  /** What all of it goes through: shut to a dull roar while time stands still. */
  private readonly ears: BiquadFilterNode;
  /** All that one of so many samples a second lets one hear, and whether that is shut now. */
  private readonly open: number;
  private shut = false;
  private readonly last = new Map<string, number>();
  /** The clock of a tape; null when it is heard as it happens. */
  private tape: number | null = null;
  private readonly waves: Waves | null = null;
  /** Until when there is something to hear; whether it is turned all the way down; and when the
   * engines were told last what they do. */
  private until = 0;
  private deaf = false;
  private told = -1;
  /** What the driver's own engine did as that changed last, and when that was. */
  private readonly does = { speed: 0, boost: false, flies: false, since: 0 };
  /** The tune that is played at home, how much of it, and until when. */
  private song: { gain: GainNode | null; lines: number; until: number } = {
    gain: null,
    lines: 0,
    until: 0,
  };

  constructor(
    private readonly ac: BaseAudioContext,
    loud = 0.7,
    /** What was taken down before; none for a tape, on which all is made on the spot. */
    private readonly takes: Takes | null = null,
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
    this.open = Math.min(OPEN, ac.sampleRate / 2);
    this.ears.frequency.value = this.open;
    slowly(this.ears.frequency);
    squash.connect(this.ears).connect(this.out).connect(ac.destination);
    this.dry = ac.createGain();
    this.dry.gain.value = LEVEL;
    this.rest = ac.createGain();
    this.dry.connect(this.rest).connect(squash);
    // past all that: no blast is to push it down
    this.calls = ac.createGain();
    this.calls.connect(this.ears);
    this.tune = ac.createGain();
    this.tune.gain.value = LEVEL;
    this.tune.connect(squash);
    this.hiss = Sound.hiss(ac);
    // it is worked out for one ear, as that is by far the dearest thing there is to hear, and gets to the
    // other one a little later: so it is all about one all the same
    const echo = ac.createConvolver();
    echo.channelCount = 1;
    echo.channelCountMode = 'explicit';
    echo.buffer = this.forest();
    const about = ac.createChannelMerger(2);
    const later = ac.createDelay(LATER);
    later.delayTime.value = LATER;
    echo.connect(about, 0, 0);
    echo.connect(later).connect(about, 0, 1);
    about.connect(this.dry);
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
    this.big = wall(2.2, 0.36);
    this.guns = wall(4, 0.09);
    this.own = new Engine(ac, this.dry, this.hiss);
    this.others = Array.from(
      { length: OTHERS },
      (_, i) => new Engine(ac, this.dry, this.hiss, 1.03 + i * 0.03),
    );
    this.crowd = new Crowd(ac, this.dry, this.hiss);
    this.organ = new Organ(ac, this.dry);
    this.growl = new Growl(ac, this.calls, this.hiss);
    this.volume(loud);
  }

  /** A second of noise, which is as loud at any rate. */
  static hiss(ac: BaseAudioContext): AudioBuffer {
    const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = b.getChannelData(0);
    const much = Math.sqrt(ac.sampleRate / MADE_FOR);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * much;
    return b;
  }

  /** One noise by itself, right at one's ear, to be taken down (takes.ts); and when it is over. */
  static once(
    what: Noise['what'],
    ac: OfflineAudioContext,
    hiss: AudioBuffer,
    waves: Waves,
  ): number {
    const s = Object.create(Sound.prototype) as Sound;
    Object.assign(s, { ac, hiss, waves, tape: 0, until: 0 });
    s.make(what, ac.destination, 1, 1, 9);
    return s.until;
  }

  /** What comes back from between the trees: a second and a half of dying noise, ever duller. */
  private forest(): AudioBuffer {
    const { ac } = this;
    const b = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.5), ac.sampleRate);
    const d = b.getChannelData(0);
    const n = d.length;
    let last = 0;
    for (let from = 0; from < n; from += ALIKE) {
      const k = from / n;
      const lets = 1 - (0.25 + 0.6 * k) ** (MADE_FOR / ac.sampleRate);
      const loud = (1 - k) ** 2.4;
      for (let i = from; i < Math.min(n, from + ALIKE); i++) {
        last += (Math.random() * 2 - 1 - last) * lets;
        d[i] = last * loud;
      }
    }
    return b;
  }

  /** 0 to 1, as the slider stands. */
  volume(v: number): void {
    this.deaf = v === 0;
    this.until = this.now;
    this.out.gain.setTargetAtTime(v ** 1.6 * 1.6, this.now, 0.02);
  }

  private get now(): number {
    return this.tape ?? this.ac.currentTime;
  }

  /** For a film: what comes next is heard at this second of the tape. */
  at(t: number): void {
    this.tape = t;
  }

  /** What is heard of the page itself, right at one's ear. */
  tap(what: Tap): void {
    const [tone, puff] = [this.tone.bind(this, this.dry), this.puff.bind(this, this.dry)];
    TAPS[what]({ tone, puff });
  }

  /** Whether there has been nothing to hear for so many seconds, or it is turned all the way down. */
  silent(seconds: number): boolean {
    return this.now > this.until + (this.deaf ? 0.3 : seconds);
  }

  /** There may be something to hear soon. */
  wakes(until = this.now): void {
    this.until = Math.max(this.until, until);
  }

  // ---- the two bricks everything is built of

  /** Something that hums, in one shape or another: on a tape by the waves that all of those share. */
  private shaped(type: Shape): OscillatorNode {
    const { ac, waves } = this;
    if (waves) return waves.hums(ac, type);
    const o = ac.createOscillator();
    o.type = type;
    return o;
  }

  private tone(
    to: AudioNode,
    f: number,
    long: number,
    vol: number,
    type: Shape = 'sine',
    /** What the note has become of itself when it is over. */
    bend = 1,
    after = 0,
  ): void {
    const t = this.now + after;
    this.wakes(t + long);
    const o = this.shaped(type);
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
    this.wakes(t + long);
    const s = this.ac.createBufferSource();
    s.buffer = this.hiss;
    s.loop = true;
    const b = this.ac.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    slowly(b.frequency);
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
    this.wakes(t + long);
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
    type: Shape,
  ): void {
    const t = this.now;
    const o = this.shaped(type);
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(until, t + long);
    const g = this.ac.createGain();
    g.gain.value = much;
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + long + 0.02);
  }

  /** So many small cracks, now here, now there over so many seconds from `after` on. */
  private crackles(to: AudioNode, n: number, after: number, long: number, vol: number): void {
    for (let i = 0; i < n; i++) {
      const at = after + Math.random() * long;
      this.puff(to, 0.035, 1500 + Math.random() * 3600, 1.6, vol, 'bandpass', 0.6, at);
    }
  }

  /** One bark: a throat that opens and shuts. */
  private barks(to: AudioNode, voice: number, v: number, at: number): void {
    const throat = this.ac.createBiquadFilter();
    throat.type = 'bandpass';
    throat.frequency.value = 860 * voice ** 0.7;
    throat.Q.value = 0.8;
    throat.connect(to);
    const f = 250 * voice;
    this.tone(throat, f, 0.05, 0.6 * v, 'sawtooth', 2, at);
    this.tone(throat, f * 1.95, 0.15, 1.5 * v, 'sawtooth', 0.4, at + 0.03);
    this.tone(throat, f * 1.93, 0.13, 0.8 * v, 'square', 0.42, at + 0.035);
    this.puff(throat, 0.11, 1300 * voice, 0.7, 1.1 * v, 'bandpass', 0.6, at + 0.02);
  }

  /** The bark that says when to jump: one, short and sharp, and most of it where even a phone's own
   * speaker is loud. */
  private heeds(to: AudioNode, voice: number, v: number): void {
    const [f, wide] = [340 * voice ** 0.45, voice ** 0.3];
    this.voice(
      to,
      [
        [0, f],
        [0.035, f * 2.1],
        [0.1, f * 1.9],
        [0.24, f * 0.8],
      ],
      [
        [0, 600 * wide],
        [0.045, 1900 * wide],
        [0.12, 1500 * wide],
        [0.24, 620 * wide],
      ],
      0.95 * v,
      { q: 0.9 },
    );
    // the snap of it, and the breath that comes out with it
    this.tone(to, f * 2.1, 0.09, 0.4 * v, 'sawtooth', 0.6, 0.012);
    this.puff(to, 0.1, 2400 * wide, 0.8, 0.9 * v, 'bandpass', 0.5, 0.008);
  }

  /** The tune at home, as much of it as so many blocks are worth, and after all of it a dog that howls
   * along. There is one at a time: a greater one takes the place of the one before. */
  private greets(to: AudioNode, blocks: number, v: number): void {
    const { song, ac } = this;
    const t = this.now;
    const lines = linesOf(blocks);
    if (t < song.until && lines <= song.lines) return;
    song.gain?.gain.setTargetAtTime(0, t, 0.03);
    const gain = ac.createGain();
    gain.connect(to);
    const long = welcomes(
      { tone: this.tone.bind(this, gain), puff: this.puff.bind(this, gain) },
      lines,
      v,
    );
    this.song = { gain, lines, until: t + long };
    if (lines < HOWLS.lines) return;
    const { at, lasts, pitch, mouth } = HOWLS;
    this.voice(
      gain,
      pitch.map(([k, f]) => [k * lasts, f]),
      mouth.map(([k, f]) => [k * lasts, f]),
      0.42 * v,
      { q: 1.3, after: at },
    );
  }

  /** A throat: a note that goes its way, through a mouth that opens and shuts, for as long as the
   * way is. `rough`: how much of a growl is in it. */
  private voice(
    to: AudioNode,
    pitch: Path,
    mouth: Path,
    vol: number,
    { rough = 0, q = 1.6, after = 0 }: { rough?: number; q?: number; after?: number } = {},
  ): void {
    const { ac } = this;
    const t = this.now + after;
    const long = pitch.at(-1)![0];
    const goes = (p: AudioParam, way: Path, k = 1): void =>
      way.forEach(([at, f], i) => {
        if (i) p.exponentialRampToValueAtTime(f * k, t + at);
        else p.setValueAtTime(f * k, t);
      });
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + long * 0.14);
    g.gain.setValueAtTime(vol, t + long * 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + long);
    g.connect(to);
    const lips = ac.createBiquadFilter();
    lips.type = 'bandpass';
    lips.Q.value = q;
    goes(lips.frequency, mouth);
    lips.connect(g);
    // a little of it goes by, or there is nothing under it
    const chest = ac.createBiquadFilter();
    chest.type = 'lowpass';
    goes(chest.frequency, mouth, 0.6);
    const body = ac.createGain();
    body.gain.value = 0.4;
    chest.connect(body).connect(g);
    for (const [k, much, type] of [
      [1, 0.8, 'sawtooth'],
      [1.007, 0.5, 'square'],
    ] as const) {
      const o = this.shaped(type);
      goes(o.frequency, pitch, k);
      const level = ac.createGain();
      level.gain.value = much;
      o.connect(level);
      level.connect(lips);
      level.connect(chest);
      if (rough) {
        // it flutters
        const f = this.shaped('sine');
        f.frequency.value = 31 * k;
        const deep = ac.createGain();
        deep.gain.value = much * rough;
        f.connect(deep).connect(level.gain);
        f.start(t);
        f.stop(t + long);
      }
      o.start(t);
      o.stop(t + long + 0.02);
    }
  }

  // ---- what there is to hear

  /** How loud a place is heard, and on which side. */
  private from(
    x: number,
    y: number,
    ear: Ear,
    wide = 1,
  ): { near: number; side: number; far: number } {
    const [dx, dy] = [x - ear.x, y - ear.y];
    const right = dx * Math.sin(ear.a) - dy * Math.cos(ear.a);
    const far = Math.hypot(dx, dy) / wide;
    const near = far > FAR ? 0 : (1 / (1 + (far / HALF) ** 2)) * Math.min(1, (FAR - far) / 200);
    return { near, side: Math.max(-0.8, Math.min(0.8, right / 420)), far };
  }

  /** All that happened since the last time. It is taken off the list. `calm`: only what is right by the
   * ear, but for what is to be heard from afar. */
  hear(noises: Noise[], ear: Ear, calm = false): void {
    const t = this.now;
    for (const { what, x, y, loud, voice = 1 } of noises.splice(0)) {
      if (this.deaf) continue;
      const { near, side, far } = this.from(x, y, ear, WIDE[what] ?? (calm ? CALM : 1));
      const v = near * loud;
      const since = t - (this.last.get(what) ?? -9);
      if (v < 0.02 || since < (APART[what] ?? 0)) continue;
      this.last.set(what, t);
      const pan = this.ac.createStereoPanner();
      pan.pan.value = side;
      const to = this.way(what);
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
      const take = this.takes?.of(what);
      if (take) this.plays(take, pan, v);
      else this.make(what, pan, v, voice, since);
      // it is let go of when the last of it has died away
      const long = LONG[what] ?? (to === this.big ? 2 : 1.4);
      this.wakes(t + long);
      if (this.ac instanceof AudioContext) setTimeout(() => level.disconnect(), long * 1000 + 600);
    }
  }

  /** Which way a noise goes. */
  private way(what: Noise['what']): GainNode {
    if (what === 'gun' || what === 'thump') return this.guns;
    if (what === 'heed') return this.calls;
    if (what === 'home') return this.tune;
    return GREAT.has(what) ? this.big : this.dry;
  }

  /** One that was taken down before: a little higher or lower each time. */
  private plays(take: AudioBuffer, to: AudioNode, v: number): void {
    const s = this.ac.createBufferSource();
    s.buffer = take;
    s.playbackRate.value = 0.95 + Math.random() * 0.1;
    const g = this.ac.createGain();
    g.gain.value = v;
    s.connect(g).connect(to);
    s.start(this.now);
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
      case 'dive':
        // it lets itself fall, and the air screams past it
        tone(330 * jit, 0.1, 0.5 * v, 'square', 1.7);
        puff(0.42, 2900, 0.7, 1.1 * v, 'bandpass', 0.28, 0.03);
        tone(1500 * jit, 0.4, 0.22 * v, 'sawtooth', 0.24, 0.03);
        break;
      case 'boost':
        // it catches with a thump, and the air is sucked along
        tone(66, 0.32, 0.9 * v, 'sine', 0.6);
        puff(0.55, 420, 0.5, 1.6 * v, 'bandpass', 3.4);
        puff(0.24, 2800, 0.6, 0.4 * v, 'highpass', 0.6);
        break;
      case 'land':
        puff(0.28, 210, 0.7, 1.4 * v, 'lowpass');
        tone(64, 0.22, 0.8 * v, 'sine', 0.6);
        puff(0.14, 1500, 1, 0.4 * v, 'bandpass', 1, 0.01);
        break;
      case 'hat':
        // felt on fur: a soft flop, and it rocks there twice
        puff(0.12, 1100 * jit, 0.8, 3 * v, 'lowpass', 0.4);
        tone(260 * jit, 0.12, 0.9 * v, 'sine', 0.5);
        for (const [i, f] of [440, 530].entries())
          tone(f * jit, 0.08, 0.42 * v, 'triangle', 0.8, 0.09 + i * 0.08);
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
      case 'slug':
        // a lump spat out of a round mouth: hollow, and higher than any dog's gun
        tone(700 * jit, 0.13, 0.62 * v, 'triangle', 0.26);
        tone(1050 * jit, 0.07, 0.15 * v, 'square', 0.35);
        tone(150, 0.1, 0.5 * v, 'sine', 0.5);
        puff(0.07, 1500 * jit, 1.1, 1.3 * v, 'bandpass', 0.4);
        break;
      case 'meow': {
        const f = 470 * voice * jit;
        const [a, b, c] = [f * 0.82, f * 1.5, f * 0.72];
        this.voice(
          to,
          [
            [0, a],
            [0.13, b],
            [0.3, b * 0.94],
            [0.58, c],
          ],
          [
            [0, 520],
            [0.15, 2300],
            [0.32, 1500],
            [0.58, 560],
          ],
          0.62 * v,
          { after: this.now - (this.last.get('blast') ?? -9) < 0.2 ? 0.4 : 0.05 },
        );
        break;
      }
      case 'squeak':
        // a spring, and a wheel that wants oil
        tone(2350 * jit, 0.06, 0.3 * v, 'sine', 1.4);
        tone(3300 * jit, 0.07, 0.26 * v, 'sine', 0.72, 0.06);
        for (let i = 0; i < 3; i++) puff(0.014, 3400, 3, 1.3 * v, 'bandpass', 1, i * 0.034);
        break;
      case 'roar':
        // a cat as big as a house
        this.voice(
          to,
          [
            [0, 92 * jit],
            [0.35, 178 * jit],
            [0.9, 150 * jit],
            [1.7, 64],
          ],
          [
            [0, 300],
            [0.35, 1150],
            [0.95, 850],
            [1.7, 260],
          ],
          1.3 * v,
          { rough: 0.75, q: 1.1 },
        );
        puff(1.5, 700, 0.7, 0.9 * v, 'bandpass', 0.5, 0.12);
        puff(1.1, 2600, 0.8, 0.22 * v, 'bandpass', 0.6, 0.2);
        tone(72, 1.5, 0.6 * v, 'sine', 0.55, 0.08);
        break;
      case 'alarm': {
        // up and down, and up and down again
        const g = this.swell(to, 0.21 * v, 0.06, 1.7);
        const horn = this.ac.createBiquadFilter();
        horn.type = 'lowpass';
        horn.frequency.value = 2100;
        horn.connect(g);
        const t = this.now;
        for (const [k, type] of [
          [1, 'sawtooth'],
          [1.011, 'square'],
        ] as const) {
          const o = this.shaped(type);
          o.frequency.setValueAtTime(330 * k, t);
          for (const [at, f] of [
            [0.4, 700],
            [0.8, 350],
            [1.2, 700],
            [1.7, 300],
          ] as const)
            o.frequency.exponentialRampToValueAtTime(f * k, t + at);
          o.connect(horn);
          o.start(t);
          o.stop(t + 1.72);
        }
        break;
      }
      case 'rumble': {
        // something under the ground: felt first, then heard
        const g = this.swell(to, 1.3 * v, 0.7, 2.2);
        this.puff(g, 2.2, 120, 0.7, 0.9, 'lowpass', 1.6);
        this.puff(g, 2.2, 300, 0.8, 1.3, 'bandpass', 0.8);
        this.puff(g, 2.2, 760, 1, 0.5, 'bandpass', 0.6);
        this.hum(g, 44, 62, 2.2, 0.35, 'sawtooth');
        for (let i = 0; i < 16; i++) {
          const after = 0.2 + Math.random() * 1.7;
          const f = 240 + Math.random() * 620;
          puff(0.05, f * 2.2, 1.8, 0.45 * v, 'bandpass', 0.7, after);
          tone(f, 0.045, 0.1 * v, 'triangle', 0.6, after);
        }
        break;
      }
      case 'liftoff': {
        // it catches, roars louder and louder, tears itself off the ground and is gone
        puff(0.3, 700, 0.6, 1.4 * v, 'lowpass', 0.4);
        const g = this.swell(to, 1.5 * v, 2.1, 5.2);
        this.puff(g, 5.2, 90, 0.7, 1.3, 'lowpass', 2.4);
        this.puff(g, 5.2, 420, 0.5, 1.2, 'bandpass', 2.2);
        this.puff(g, 5.2, 1700, 0.6, 0.35, 'bandpass', 0.8);
        this.hum(g, 38, 74, 5.2, 0.3, 'sawtooth');
        this.crackles(to, 26, 0.3, 3.4, 0.4 * v);
        break;
      }
      case 'landing': {
        // the same from high up: a hiss at first, and a roar by the time it is there
        const g = this.swell(to, 1.2 * v, 4.1, 5);
        this.puff(g, 5, 900, 0.5, 0.9, 'bandpass', 0.35);
        this.puff(g, 5, 260, 0.6, 1.2, 'lowpass', 0.5);
        this.hum(g, 96, 46, 5, 0.22, 'sawtooth');
        this.crackles(to, 14, 2, 2.3, 0.35 * v);
        break;
      }
      case 'burst':
        // a great dull boom up in the sky, sparks that crackle on their way down, and a tinkle; while
        // a fanfare plays not as loud
        if (this.now - (this.last.get('triumph') ?? -9) < 4) v *= 0.35;
        puff(0.08, 2400, 0.7, 2 * v, 'highpass');
        puff(0.9, 1500, 0.5, 2.8 * v, 'lowpass', 0.1);
        tone(92 * jit, 0.9, 1.5 * v, 'sine', 0.35);
        puff(2.6, 380, 0.4, 1.2 * v, 'bandpass', 0.5, 0.1);
        this.crackles(to, 64, 0.2, 2.3, 0.8 * v);
        for (let i = 0; i < 14; i++)
          tone(hertz(12 + [0, 4, 7, 12][i % 4]!) * jit, 0.2, 0.17 * v, 'sine', 1, 0.5 + i * 0.13);
        break;
      case 'gong':
        // a wheel of steel as high as a house is run into: a blow, and it hums for a long time
        puff(0.05, 2600, 0.9, 1.2 * v, 'highpass');
        puff(0.22, 300, 0.7, 1.7 * v, 'lowpass', 0.4);
        [98, 147.6, 233, 311, 466, 698].forEach((f, i) =>
          tone(f * jit, 2.3 - i * 0.3, (0.62 - i * 0.09) * v, i > 1 ? 'triangle' : 'sine', 0.99),
        );
        break;
      case 'rolls': {
        // so heavy that the ground hums under it, and something in it knocks as it goes round
        const g = this.swell(to, 1.1 * v, 0.22, 0.95);
        this.puff(g, 0.95, 105, 0.8, 1.5, 'lowpass', 0.9);
        this.puff(g, 0.95, 270, 1, 0.8, 'bandpass', 0.9);
        this.hum(g, 52 * jit, 46 * jit, 0.95, 0.5, 'triangle');
        for (const after of [0.05, 0.29, 0.52]) {
          puff(0.05, 780 * jit, 1.6, 0.4 * v, 'bandpass', 0.7, after);
          tone(196 * jit, 0.08, 0.13 * v, 'triangle', 0.8, after);
        }
        break;
      }
      case 'pins':
        // skittles of hollow wood that go down all together, and knock about for a while
        puff(0.09, 1500, 0.9, 1.5 * v, 'bandpass', 0.6);
        for (let i = 0; i < 17; i++) {
          const after = Math.random() ** 1.7 * 0.75;
          const f = 430 + Math.random() * 620;
          tone(f, 0.07, 0.42 * v * (1.1 - after), 'triangle', 0.92, after);
          puff(0.035, f * 2.7, 2.4, 0.6 * v * (1.1 - after), 'bandpass', 0.8, after);
        }
        break;
      case 'creak': {
        // it leans over further and further, and complains about it
        const g = this.swell(to, 0.7 * v, 0.9, 1.5);
        this.hum(g, 118 * jit, 61 * jit, 1.5, 0.5, 'sawtooth');
        this.puff(g, 1.5, 620, 5, 1.1, 'bandpass', 0.55);
        for (let i = 0; i < 9; i++) {
          const after = i * 0.13 + Math.random() * 0.06;
          tone(520 - i * 26 + Math.random() * 60, 0.07, 0.13 * v, 'square', 0.8, after);
        }
        break;
      }
      case 'domino': {
        // a rock as high as a house knocks against the next one: stone on stone, and a note that
        // climbs with each of them
        const f = hertz(climbs(voice) - 24);
        puff(0.04, 1900 * jit, 1.4, 1.5 * v, 'bandpass', 0.6);
        puff(0.3, 240, 0.8, 1.9 * v, 'lowpass', 0.4);
        tone(f, 0.5, 0.95 * v, 'triangle', 0.98);
        tone(f * 2.76, 0.16, 0.42 * v, 'sine', 0.96);
        tone(f * 5.4, 0.06, 0.2 * v, 'sine', 0.9);
        break;
      }
      case 'ice':
        // it cracks: a blow that rings, runs off through all of the lake, and splinters
        puff(0.05, 3400 * jit, 0.8, 1.5 * v, 'highpass', 0.7);
        tone(1900 * jit, 0.32, 0.5 * v, 'sine', 0.11);
        tone(2900 * jit, 0.5, 0.26 * v, 'sine', 0.07, 0.03);
        tone(64, 0.5, 0.9 * v, 'sine', 0.5);
        for (let i = 0; i < 12; i++) {
          const after = 0.05 + Math.random() ** 1.6 * 0.9;
          const f = 1500 + Math.random() * 3400;
          tone(f, 0.05 + Math.random() * 0.06, 0.2 * v * (1.1 - after), 'triangle', 0.8, after);
          puff(0.03, f * 1.4, 2, 0.5 * v * (1.1 - after), 'bandpass', 0.7, after);
        }
        break;
      case 'drum':
        // something is after one: a great skin, struck hard
        tone(104, 0.24, 1 * v, 'sine', 0.5);
        tone(208, 0.09, 0.55 * v, 'triangle', 0.5);
        puff(0.045, 850, 0.8, 0.9 * v, 'lowpass', 0.5);
        break;
      case 'woof':
        // a cannon as big as a house, and it is a dog: the bang, the bark that comes out with it, and
        // how that rolls off round the stands
        puff(0.05, 3000, 0.7, 1.3 * v, 'highpass');
        puff(0.5, 1500 * jit, 0.5, 2.2 * v, 'lowpass', 0.1);
        tone(94 * jit, 0.85, 1.5 * v, 'sine', 0.3);
        tone(47, 1.1, 1.1 * v, 'sine', 0.6, 0.02);
        this.barks(to, 0.42 * jit, 1.5 * v, 0.03);
        this.barks(to, 0.4 * jit, 0.5 * v, 0.42);
        puff(2.2, 300, 0.45, 1 * v, 'bandpass', 0.45, 0.14);
        break;
      case 'toot': {
        // a steam whistle: three notes that rub against one another, breath in all of them, once short
        // and once long
        for (const [after, long] of [
          [0, 0.24],
          [0.32, 0.95],
        ] as const) {
          const g = this.swell(to, 0.42 * v, long * 0.25, long, after);
          for (const [f, much] of [
            [466, 1],
            [554, 0.8],
            [698, 0.7],
          ] as const)
            tone(f * 0.985, long, 0.2 * v * much, 'triangle', 1.02, after);
          this.puff(g, long + after, 1500, 1.4, 0.9, 'bandpass', 1.1);
        }
        break;
      }
      case 'chuff':
        // one stroke of the engine: steam out of the chimney, and the weight of it on the rails
        puff(0.15, 760 * jit, 0.7, 1 * v, 'bandpass', 0.55);
        puff(0.05, 3200, 0.7, 0.35 * v, 'highpass');
        tone(78 * jit, 0.12, 0.5 * v, 'sine', 0.6);
        break;
      case 'foghorn': {
        // a ship, close by: two deep notes that beat against one another, `voice` of them long
        const long = 1.1 * voice;
        const g = this.swell(to, 0.9 * v, 0.09, long);
        for (const [f, much] of [
          [58, 1],
          [87.5, 0.8],
          [116, 0.4],
        ] as const)
          this.tone(g, f, long, 0.8 * much, 'sawtooth', 0.97);
        this.puff(g, long, 240, 0.6, 0.5, 'lowpass', 0.9);
        break;
      }
      case 'ufo': {
        // a saucer overhead hums to itself, up and down, and something deep in it hums along
        const [long, f] = [1.35, 330 * voice];
        const wobbles = Array.from({ length: 11 }, (_, i): Path[number] => [
          (i * long) / 10,
          f * (i % 2 ? 1.42 : 1),
        ]);
        this.voice(
          to,
          wobbles,
          [
            [0, 900],
            [long, 1500],
          ],
          0.34 * v,
          { q: 0.7 },
        );
        const g = this.swell(to, 0.5 * v, 0.25, long);
        this.hum(g, 82 * voice, 88 * voice, long, 0.5, 'sawtooth');
        this.hum(g, 123.5 * voice, 131 * voice, long, 0.4, 'triangle');
        break;
      }
      case 'neigh': {
        // a horse of wood: up it goes, shakes its head all the way down, and snorts
        const f = 760 * voice * jit;
        const shakes = Array.from({ length: 11 }, (_, i): Path[number] => [
          0.14 + i * 0.055,
          f * (1.55 - i * 0.075) * (i % 2 ? 0.86 : 1.06),
        ]);
        this.voice(
          to,
          [[0, f * 0.9], ...shakes],
          [
            [0, 900],
            [0.16, 2600],
            [0.69, 1100],
          ],
          0.5 * v,
          { q: 1.1 },
        );
        for (let i = 0; i < 4; i++)
          puff(0.03, 520, 1.6, 0.7 * v, 'bandpass', 0.8, 0.74 + i * 0.045);
        break;
      }
      case 'boing':
        // a pole with a spring at its foot
        tone(190 * jit, 0.16, 0.45 * v, 'triangle', 2.1);
        for (let i = 0; i < 3; i++)
          tone(
            400 * jit - i * 40,
            0.05,
            (0.2 - i * 0.05) * v,
            'sine',
            i % 2 ? 1.3 : 0.8,
            0.08 + i * 0.045,
          );
        break;
      case 'coins':
        // a wagon full of gold goes everywhere
        for (let i = 0; i < 20; i++) {
          const after = Math.random() ** 1.4 * 0.75;
          const f = 2100 + Math.random() * 2600;
          tone(f, 0.1 + Math.random() * 0.12, 0.13 * v * (1.2 - after), 'sine', 0.995, after);
          tone(f * 1.51, 0.05, 0.07 * v * (1.2 - after), 'triangle', 1, after);
        }
        puff(0.3, 5200, 0.8, 0.5 * v, 'highpass', 0.8);
        break;
      case 'gulp':
        // down it goes: two jaws clap together, and then a throat as wide as a street
        puff(0.05, 900, 0.8, 2 * v, 'lowpass', 0.4);
        tone(240, 0.09, 1.1 * v, 'triangle', 0.5);
        tone(170, 0.3, 1.2 * v, 'sine', 0.32, 0.12);
        tone(92, 0.26, 1 * v, 'sine', 2.3, 0.4);
        puff(0.2, 420, 1.2, 0.8 * v, 'bandpass', 0.5, 0.14);
        this.voice(
          to,
          [
            [0, 70],
            [0.25, 96],
            [0.7, 52],
          ],
          [
            [0, 240],
            [0.2, 620],
            [0.7, 180],
          ],
          0.9 * v,
          { rough: 0.9, q: 1.2, after: 0.95 },
        );
        break;
      case 'splash':
        // a tank full of milk, all at once, and then drop after drop
        puff(0.5, 2400, 0.6, 1.3 * v, 'lowpass', 0.22);
        puff(0.7, 900, 0.9, 0.7 * v, 'bandpass', 0.5, 0.05);
        tone(95, 0.3, 0.5 * v, 'sine', 0.6);
        for (let i = 0; i < 11; i++) {
          const f = 320 + Math.random() * 700;
          tone(f, 0.055, 0.17 * v, 'sine', 1.9, 0.12 + Math.random() ** 1.4 * 0.85);
        }
        break;
      case 'wade':
        // wheels through water: a hiss that falls, and a slap under it
        puff(0.34, 2600 * jit, 0.5, 1.1 * v, 'lowpass', 0.3);
        puff(0.24, 5200, 0.5, 0.34 * v, 'highpass', 0.7, 0.02);
        puff(0.12, 420 * jit, 0.8, 0.9 * v, 'bandpass', 0.6);
        break;
      case 'flutter':
        // a good many wings at once, each beat a little weaker
        for (let i = 0; i < 9; i++)
          puff(
            0.05,
            (1500 + Math.random() * 900) * jit,
            0.9,
            (0.85 - i * 0.075) * v,
            'bandpass',
            0.7,
            i * 0.062,
          );
        break;
      case 'hiss':
        puff(1.1, 4200, 0.6, 0.7 * v, 'highpass', 0.6);
        puff(0.7, 1800, 0.7, 0.5 * v, 'bandpass', 0.6, 0.03);
        break;
      case 'stick': {
        // a cube snaps on: a click, the higher the more there are already
        const f = 430 * 2 ** (voice * 2.2) * jit;
        tone(f, 0.05, 0.2 * v, 'triangle', 1.12);
        tone(f * 2.4, 0.022, 0.08 * v, 'square', 0.8);
        puff(0.016, 3100, 1.6, 0.6 * v);
        break;
      }
      case 'snap':
        // one block on to the next, and each a little higher than the last
        puff(0.022, (1500 + 1500 * voice) * jit, 2, 0.9 * v);
        tone((300 + 420 * voice) * jit, 0.05, 0.24 * v, 'triangle', 0.7);
        break;
      case 'stack': {
        // and off again, up to what there is at home: wood on wood, and a bell that climbs
        puff(0.03, 1500 * jit, 2.2, 1 * v);
        tone(330 * jit, 0.05, 0.22 * v, 'triangle', 0.7);
        tone(hertz(climbs(voice) + 3), 0.2, 0.1 * v, 'sine', 1);
        break;
      }
      case 'snatch': {
        // it was somebody else's: a coin, and the next one higher
        const f = hertz(climbs(voice) + 8);
        tone(f, 0.05, 0.1 * v, 'square');
        tone(f * 1.5, 0.13, 0.1 * v, 'square', 1, 0.035);
        puff(0.014, 4200, 1.6, 0.4 * v);
        break;
      }
      case 'lock':
        // it has got one: two notes at once, and higher the sooner it is there
        tone(1180 * 2 ** (voice * 0.7), 0.05, 0.13 * v, 'square');
        tone(1770 * 2 ** (voice * 0.7), 0.05, 0.08 * v, 'square');
        break;
      case 'missile':
        // it leaves the rail with a crack, and its roar goes off with it
        tone(130, 0.24, 1.1 * v, 'sine', 0.4);
        puff(0.07, 2600 * jit, 0.8, 1.5 * v, 'bandpass', 0.5);
        puff(1, 1000 * jit, 0.6, 1.9 * v, 'bandpass', 0.35, 0.02);
        puff(0.75, 3800, 0.5, 0.5 * v, 'highpass', 0.5, 0.03);
        tone(290 * jit, 0.6, 0.18 * v, 'sawtooth', 2.4, 0.02);
        break;
      case 'hook':
        // out it goes, and its chain rattles after it, link by link
        tone(170, 0.1, 0.7 * v, 'square', 0.6);
        puff(0.32, 1300, 0.8, 1.3 * v, 'bandpass', 2.4);
        for (let i = 0; i < 11; i++) {
          tone(1700 + Math.random() * 1100, 0.03, 0.13 * v, 'square', 0.9, i * 0.031);
          puff(0.012, 3900, 2, 0.9 * v, 'bandpass', 1, i * 0.031);
        }
        break;
      case 'shock':
        // a drum as big as a car, and the wave that goes out from it
        tone(118, 0.7, 1.9 * v, 'sine', 0.34);
        tone(58, 0.9, 1.3 * v, 'sine', 0.6, 0.02);
        puff(0.09, 900, 0.8, 2.2 * v, 'lowpass', 0.4);
        puff(0.75, 330, 0.6, 2.4 * v, 'bandpass', 4.6, 0.03);
        tone(200, 0.6, 0.28 * v, 'triangle', 3, 0.03);
        break;
      case 'charge': {
        // it winds up, and one hears that something is about to happen
        const g = this.swell(to, 0.3 * v, 0.4, 0.5);
        for (const [f, much] of [
          [190, 0.6],
          [193, 0.5],
          [570, 0.2],
        ] as const)
          this.hum(g, f, f * 6, 0.5, much, 'sawtooth');
        break;
      }
      case 'laser': {
        // a hum with an edge to it, that beats, and something that burns in it
        const long = 2.4;
        const g = this.swell(to, 0.42 * v, 0.03, long);
        for (const [f, much] of [
          [148, 0.6],
          [151, 0.55],
          [446, 0.3],
          [893, 0.16],
          [1791, 0.07],
        ] as const)
          this.hum(g, f * 1.25, f, long, much, 'sawtooth');
        this.puff(g, long, 2600, 0.8, 1.2, 'bandpass', 0.8);
        tone(1900, 0.2, 0.3 * v, 'square', 0.25);
        tone(70, 0.4, 1.1 * v, 'sine', 0.6);
        break;
      }
      case 'swing':
        // so much iron through the air, and its chain
        puff(0.34, 430 * jit, 1, 1.9 * v, 'bandpass', 1.9);
        tone(84 * jit, 0.3, 0.5 * v, 'sine', 1.4);
        for (let i = 0; i < 3; i++)
          tone(1500 + Math.random() * 900, 0.03, 0.07 * v, 'square', 0.9, i * 0.045);
        break;
      case 'winds':
        // somebody is up there and means one: it hums higher and higher until it lets go
        for (let i = 0; i < 6; i++)
          tone(330 * 2 ** (i * 0.3), 0.075, (0.16 + i * 0.05) * v, 'square', 1.15, i * 0.072);
        puff(0.45, 900, 0.9, 1.1 * v, 'bandpass', 3.2);
        break;
      case 'throw':
        // the magnet turns over: a click, and a hum that goes up and away with all of it
        tone(1100 * jit, 0.025, 0.4 * v, 'square', 0.4);
        tone(150 + 110 * voice, 0.34, 1.3 * v, 'sawtooth', 3.6);
        tone(62, 0.22, 0.9 * v, 'sine', 0.6);
        puff(0.42, 750 + 450 * voice, 0.7, 2.6 * v, 'bandpass', 3);
        break;
      case 'catch':
        // back it is: block upon block upon block, and a blow at the end of it
        for (let i = 0; i < 7; i++)
          puff(0.016, 1500 + i * 210, 2.2, (0.9 + i * 0.13) * v, 'bandpass', 1, i * 0.015);
        puff(0.08, 1700 * jit, 0.8, 2.5 * v, 'lowpass', 0.3, 0.09);
        tone(170 + 90 * voice, 0.22, 1.6 * v, 'triangle', 0.5, 0.09);
        break;
      case 'prize':
        // up a harp, and a glitter at the top of it
        for (const [i, h] of [0, 4, 7, 12, 16, 19].entries()) {
          tone(hertz(h + 3), 0.34, 0.24 * v, 'triangle', 1, i * 0.055);
          tone(hertz(h + 15), 0.22, 0.08 * v, 'sine', 1, i * 0.055);
        }
        for (const h of [15, 19, 22, 27]) tone(hertz(h), 0.8, 0.12 * v, 'triangle', 1, 0.34);
        puff(0.7, 7200, 0.9, 0.26 * v, 'highpass', 0.8, 0.32);
        break;
      case 'jackpot':
        // coin upon coin, and a chord to end on
        for (let i = 0; i < 9; i++)
          tone(hertz(SCALE[i]! + 3), 0.1, 0.16 * v, 'square', 1, 0.05 + i * 0.05);
        for (const h of [15, 19, 22, 27]) tone(hertz(h), 0.7, 0.1 * v, 'triangle', 1, 0.52);
        puff(0.6, 6200, 0.8, 0.3 * v, 'highpass', 0.8, 0.5);
        break;
      case 'spill':
        // a whole pile goes to pieces and comes down all over the place
        puff(0.35, 1100, 0.7, 1.2 * v, 'bandpass', 0.5);
        for (let i = 0; i < 26; i++) {
          const after = 0.04 + Math.random() ** 0.8 * 1.1;
          const f = 300 + Math.random() * 1100;
          tone(f, 0.045, 0.17 * v * (1.35 - after), 'triangle', 0.7, after);
          puff(0.025, f * 2.6, 1.8, 0.4 * v * (1.35 - after), 'bandpass', 1, after);
        }
        break;
      case 'cell':
        // the tank gulps it down
        tone(300, 0.2, 0.26 * v, 'square', 3.2);
        tone(620, 0.24, 0.16 * v, 'sine', 2.6, 0.03);
        puff(0.22, 1400, 0.7, 0.7 * v, 'bandpass', 3);
        break;
      case 'can': {
        // one of a row: a bell, a step higher than the last one
        const f = 523 * 2 ** (BELLS[Math.round(voice * (BELLS.length - 1))]! / 12);
        tone(f, 0.16, 0.2 * v, 'triangle');
        tone(f * 2, 0.09, 0.09 * v, 'sine', 1, 0.012);
        puff(0.05, 2600, 1, 0.35 * v);
        break;
      }
      case 'dodge':
        // it goes by right under one: a whoosh, and two notes up
        puff(0.24, 900, 1.1, 0.9 * v, 'bandpass', 2.2);
        tone(659, 0.12, 0.2 * v, 'triangle', 1, 0.05);
        tone(988, 0.22, 0.22 * v, 'triangle', 1, 0.13);
        break;
      case 'spring':
        // it winds up in no time, and wobbles after
        tone(150, 0.12, 0.6 * v, 'square', 3.4);
        for (let i = 0; i < 7; i++)
          tone(330 - i * 18, 0.07, (0.3 - i * 0.036) * v, 'triangle', i % 2 ? 1.5 : 0.7, i * 0.05);
        puff(0.12, 900, 0.8, 0.9 * v, 'bandpass', 2.2);
        break;
      case 'punch':
        // leather on plate: a slap, and a blow under it that is felt
        puff(0.06, 2300 * jit, 0.8, 1.9 * v, 'lowpass', 0.3);
        puff(0.16, 620 * jit, 0.7, 1.7 * v, 'bandpass', 0.5);
        tone(150 * jit, 0.3, 1.2 * v, 'sine', 0.3);
        tone(74, 0.42, 0.8 * v, 'sine', 0.55, 0.01);
        break;
      case 'storm': {
        // wind that howls, now higher and now lower
        const g = this.swell(to, 0.75 * v, 0.35, 1.2);
        this.puff(g, 1.2, 330 * jit, 1.6, 2.2, 'bandpass', 1.5);
        this.puff(g, 1.2, 860 * jit, 3.2, 1.4, 'bandpass', 0.7);
        this.puff(g, 1.2, 190, 0.7, 2, 'lowpass', 1.2);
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
        // after a blast it waits until one can hear it again
        const from = this.now - (this.last.get('blast') ?? -9) < 0.2 ? 0.55 : 0.18;
        this.barks(to, voice * jit, v, from);
        this.barks(to, voice * jit, v, from + 0.23);
        break;
      }
      case 'heed':
        // one bark, right at one's ear and sharper than any other there is: jump
        this.heeds(to, voice, v);
        break;
      case 'yip':
        // a mate has fetched one the bone: twice, high and glad
        for (const [i, up] of [1, 1.18].entries()) {
          const f = 760 * voice ** 0.35 * up;
          tone(f, 0.05, 0.42 * v, 'sawtooth', 1.7, 0.02 + i * 0.12);
          tone(f * 1.7, 0.07, 0.5 * v, 'triangle', 0.7, 0.06 + i * 0.12);
        }
        break;
      case 'home':
        // `voice` is how many blocks that are; never as loud as a warning
        this.greets(to, voice, 0.55 * v);
        break;
      case 'leash':
        // a line snaps tight between two of them (`voice` 0), or somebody ran into it (1)
        if (voice < 0.5) {
          puff(0.14, 900, 1.2, 1.1 * v, 'bandpass', 3.4);
          tone(392 * jit, 0.42, 0.4 * v, 'triangle', 1.02, 0.1);
          tone(1176 * jit, 0.16, 0.14 * v, 'sawtooth', 0.99, 0.1);
        } else {
          tone(147 * jit, 0.5, 0.8 * v, 'triangle', 0.96);
          tone(441 * jit, 0.2, 0.22 * v, 'sawtooth', 0.98);
          puff(0.2, 420, 0.7, 1.6 * v, 'lowpass', 0.4, 0.05);
          for (let i = 0; i < 3; i++)
            tone(620 - i * 130, 0.08, 0.3 * v, 'triangle', 0.7, 0.12 + i * 0.09);
        }
        break;
      case 'freed':
        // bars that fall on one another, and then all of them at once
        for (const [i, f] of [1310, 1730, 980, 2210, 1480].entries()) {
          const at = 0.02 + i * 0.075 * jit;
          tone(f * jit, 0.32, 0.11 * v, 'square', 0.97, at);
          tone(f * 2.76, 0.18, 0.08 * v, 'triangle', 0.98, at);
          puff(0.05, 3400, 1.2, 0.5 * v, 'bandpass', 0.7, at);
        }
        for (let i = 0; i < 13; i++) {
          const at = 0.35 + i * 0.13 + Math.random() * 0.1;
          this.barks(to, 0.7 + Math.random() * 1.1, (0.62 - i * 0.03) * v, at);
        }
        puff(2.3, 1250, 0.7, 0.42 * v, 'bandpass', 1.25, 0.4);
        break;
      case 'time':
        // the horn of a great hall: it is over, for everybody at once
        for (const f of [233, 235.4, 311, 349]) tone(f, 1.15, 0.17 * v, 'sawtooth', 0.985);
        tone(58, 0.9, 0.7 * v, 'sine', 0.7);
        puff(1.6, 1000, 0.7, 0.4 * v, 'bandpass', 1.2, 0.1);
        break;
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
      case 'horn':
        // over all else there is to be heard: that is what they have it for
        honk(HORNS[voice - 1] ?? 'air', {
          ac: this.ac,
          to,
          hiss: this.hiss,
          at: this.now,
          v: v * 1.7,
        });
        break;
      case 'suspense':
        // sticks on a drum, louder and louder, until whoever has won comes down on the block
        for (let i = 0; i < 44; i++) {
          const up = i / 43;
          const loud = (0.3 + 0.7 * up * up) * v;
          const after = i * 0.042 + Math.random() * 0.006;
          puff(0.06, 420 + Math.random() * 90, 1.2, 4.4 * loud, 'bandpass', 0.7, after);
          puff(0.045, 3400, 0.8, 1.3 * loud, 'highpass', 1, after);
          tone(176, 0.06, 0.34 * loud, 'triangle', 0.8, after);
        }
        break;
      case 'triumph':
        for (const [h, at, long] of TRIUMPH) {
          tone(hertz(h), long, 0.26 * v, 'square', 1, at);
          tone(hertz(h) * 1.006, long, 0.16 * v, 'square', 1, at);
          tone(hertz(h - 12), long, 0.32 * v, 'triangle', 1, at);
        }
        // a chord to end on, with the great drum and the cymbals under it
        for (const h of [-9, 3, 7, 10, 15]) {
          tone(hertz(h), 1.9, 0.16 * v, 'square', 1, 2.1);
          tone(hertz(h - 12) * 1.004, 2.1, 0.22 * v, 'triangle', 1, 2.1);
        }
        for (const at of [0.45, 1.4, 2.1]) {
          tone(96, 0.42, 0.5 * v, 'sine', 0.55, at);
          puff(0.09, 260, 0.8, 1 * v, 'lowpass', 0.6, at);
        }
        puff(1.7, 5200, 0.7, 0.34 * v, 'highpass', 0.8, 2.1);
        // and all of them are on their feet
        puff(4.6, 1050, 0.7, 0.5 * v, 'bandpass', 1.3, 0.15);
        puff(4, 2200, 1.2, 0.22 * v, 'bandpass', 0.8, 0.5);
        break;
    }
  }

  /** Whether what goes on is to be told again what it does. */
  private due(t: number): boolean {
    if (t >= this.told && t < this.told + TOLD) return false;
    this.told = t;
    return true;
  }

  /** What goes on all the time, once a picture: the engines of the driver and of the nearest
   * others, the crowd, and the organ of a ride that goes round. */
  engines(game: Game, ear: Ear): void {
    const t = this.now;
    if (this.deaf || !this.due(t)) return;
    this.wakes();
    const { me, stands } = game;
    // while time all but stands still it is as if one were under water
    if (stands !== this.shut)
      this.ears.frequency.setTargetAtTime(stands ? SHUT : this.open, t, stands ? 0.03 : 0.16);
    this.shut = stands;
    const seat = game.world.stand(ear.x, ear.y);
    if (seat) {
      const { near, side } = this.from(seat.x, seat.y, ear);
      this.crowd.run(near, side, game.cheer, t);
    }
    this.rides(game, ear, t);
    this.warns(game, ear, t);
    const others = game.vehicles
      .filter((v) => v !== me && v.alive && !v.asleep && v.spec.kind !== 'post')
      .map((v) => {
        const at = this.from(v.x, v.y, ear);
        const much = game.bout ? (game.foes(me, v) ? THEIRS.foe : THEIRS.mate) : THEIRS.any;
        return { v, ...at, loud: at.near * much };
      })
      .sort((a, b) => b.loud - a.loud);
    const run = (e: Engine, v: Vehicle, loud: number, side: number): void => {
      e.tune(v.name, t);
      const ice = v.holds < 1;
      const loose = !v.paved && !ice;
      const slip = Math.abs(v.aside);
      const slide = v.flying ? 0 : Math.min(1, Math.max(0, (slip - 24) / 130));
      const skids = v.braking && v.ahead > 70 && !v.flying ? 0.35 : 0;
      e.run(
        {
          frac: v.speed / v.spec.top,
          gas: v.gas,
          boost: v.boosting,
          slide: v.spec.kind === 'car' ? Math.max(slide, skids) : 0,
          loose: loose && v.speed > 40 && !v.aloof,
          ice: ice && v.speed > 40 && !v.aloof,
          loud,
          side,
        },
        t,
      );
    };
    if (me.alive) run(this.own, game.shown(), this.heard(me, t), 0);
    else this.own.quiet(t);
    this.others.forEach((e, i) => {
      const o = others[i];
      if (o && o.near > 0.03) run(e, o.v, o.loud, o.side);
      else e.quiet(t);
    });
  }

  /** How loud the driver's own engine is: less, the longer it does the same. */
  private heard({ speed, boosting, flying }: Vehicle, t: number): number {
    const { does } = this;
    const { fresh, stale, lasts, more } = OWN;
    if (
      boosting !== does.boost ||
      flying !== does.flies ||
      Math.abs(speed - does.speed) > more ||
      t < does.since
    )
      Object.assign(does, { speed, boost: boosting, flies: flying, since: t });
    return stale + (fresh - stale) * Math.exp((does.since - t) / lasts);
  }

  /** What the dog at the wheel hears before anybody sees it comes first of all there is to hear: it growls
   * on that side, and the rest gives way. */
  private warns(game: Game, { x, y, a }: Ear, t: number): void {
    const { heed } = game.ears;
    const { growl, rest, tune, song } = this;
    const dips = (by: number, soon: number): unknown =>
      rest.gain.setTargetAtTime(10 ** (-by / 20), t, soon);
    // whom it only has a look at is not worth a growl yet
    if (!heed?.near) {
      growl.quiet(t);
      const plays = t < song.until;
      dips(plays ? DIPS.tune[song.lines]! : 0, plays ? 0.06 : 0.25);
      tune.gain.setTargetAtTime(LEVEL, t, 0.3);
      return;
    }
    const { near, barks } = heed;
    const [dx, dy] = [heed.x - x, heed.y - y];
    const side = (0.9 * (dx * Math.sin(a) - dy * Math.cos(a))) / Math.max(60, Math.hypot(dx, dy));
    const [first, last] = GROWLS;
    // no dog growls and barks at once
    const loud = (first + (last - first) * near) * (1 - barks);
    growl.run(near, side, GARAGE[game.me.name].voice, loud, t);
    dips(DIPS.near * near + (barks > 0 ? DIPS.barks : 0), barks > 0 ? 0.02 : 0.1);
    tune.gain.setTargetAtTime(0, t, 0.05);
  }

  /** The organ of the ride that is the nearest of those that still go round. */
  private rides({ world }: Game, ear: Ear, t: number): void {
    let best = { near: 0, side: 0, far: 0 };
    let ride = null;
    for (const s of world.rides) {
      const at = this.from(s.x, s.y, ear, TUNES);
      if (s.own || s.gone || at.near <= best.near) continue;
      [ride, best] = [s, at];
    }
    this.organ.run(ride, best.near, best.side, t);
  }

  /** Nothing runs: a menu, a pause. */
  quiet(): void {
    const t = this.now;
    if (!this.due(t)) return;
    for (const e of [this.own, ...this.others, this.crowd, this.organ, this.growl]) e.quiet(t);
    this.rest.gain.setTargetAtTime(1, t, 0.1);
    this.tune.gain.setTargetAtTime(LEVEL, t, 0.1);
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
/** The same for a whole cup, up to its last chord. */
const TRIUMPH: typeof FANFARE = [
  [-2, 0, 0.14],
  [-2, 0.15, 0.14],
  [-2, 0.3, 0.14],
  [3, 0.45, 0.46],
  [-2, 0.93, 0.15],
  [3, 1.08, 0.15],
  [7, 1.24, 0.15],
  [10, 1.4, 0.48],
  [7, 1.92, 0.17],
];
