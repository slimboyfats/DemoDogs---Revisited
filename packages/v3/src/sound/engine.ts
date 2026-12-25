import type { Kin } from '../game/garage';
import { Plug, slowly } from './plug';

/**
 * A vehicle's engine and its tyres, built from oscillators and noise. The engine has gears: the
 * revs climb through each one and drop back on the change, which is most of what makes it a car.
 */

/** The share of top speed each gear runs out at. */
export const GEARS = [0.22, 0.4, 0.58, 0.78, 1.5] as const;
/** How far below a gear's start the speed must fall before it changes down. */
const SLACK = 0.05;

/** The gear to be in at `frac` of top speed, coming from `gear`. */
export function gearFor(frac: number, gear: number): number {
  let g = Math.max(0, Math.min(GEARS.length - 1, gear));
  while (g < GEARS.length - 1 && frac > GEARS[g]!) g++;
  while (g > 0 && frac < GEARS[g - 1]! - SLACK) g--;
  return g;
}

/** The revs in `gear` at `frac` of top speed: 0 ticking over, 1 flat out. */
export function revs(frac: number, gear: number): number {
  const lo = gear > 0 ? GEARS[gear - 1]! - SLACK : 0;
  const hi = Math.min(1.05, GEARS[gear]!);
  const k = Math.max(0, Math.min(1.15, (frac - lo) / (hi - lo)));
  return gear > 0 ? 0.4 + 0.6 * k : 0.12 + 0.88 * k;
}

/** What sets one engine apart from another. Every part runs 0 to 1 but the pitch. */
export interface Note {
  /** How high it sings: 1 is a big car. */
  readonly pitch: number;
  /** How lumpy it idles: a smooth four at 0, a burbling eight at 1. */
  readonly lump: number;
  /** How hard its edge is: a dull thrum at 0, a tearing rasp at 1. */
  readonly rasp: number;
  /** A blower, or the motors in a leg, singing on top. */
  readonly whine: number;
  /** How much of it is down an octave. */
  readonly weight: number;
  /** The clatter of its tracks. */
  readonly tracks: number;
}

const note = (
  pitch: number,
  lump: number,
  rasp: number,
  whine: number,
  weight: number,
  tracks = 0,
): Note => ({ pitch, lump, rasp, whine, weight, tracks });

const FIRST = note(0.95, 0.75, 0.55, 0, 0.45);
/** Whatever drives has one; what stands where it was built does not. */
export const NOTES: Readonly<Partial<Record<Kin, Note>>> = {
  bruiser: FIRST,
  wasp: note(1.12, 0.5, 0.65, 0, 0.3),
  skitter: note(1.38, 0.3, 0.75, 0.15, 0.15),
  mule: note(0.86, 0.8, 0.4, 0, 0.55),
  streak: note(1.5, 0.1, 0.9, 0.55, 0.12),
  hauler: note(0.68, 0.9, 0.35, 0.25, 0.75),
  tank: note(0.6, 0.85, 0.3, 0.1, 0.85, 1),
  mech: note(0.74, 0.4, 0.25, 0.85, 0.6),
  bigpaw: note(0.8, 1, 0.7, 0.4, 0.8),
  puffer: note(1.22, 0.05, 0.2, 0.75, 0.5),
  'cat-tank': note(0.66, 0.7, 0.45, 0.5, 0.7, 0.9),
  'cat-mech': note(0.82, 0.3, 0.3, 1, 0.5),
  'cat-buggy': note(1.62, 0.2, 0.85, 0.4, 0.1),
  'cat-truck': note(0.72, 0.95, 0.3, 0.1, 0.7),
  'cat-mouse': note(2.3, 0, 0.6, 1, 0),
  'cat-king': note(0.42, 1, 0.6, 0.6, 1, 1),
  'cat-rig': note(0.5, 1, 0.8, 0.5, 1),
  'cat-boots': note(0.52, 0.5, 0.3, 1, 0.9),
};

/** A soft wall: what is pushed into it gets fuller, not louder. */
export function clip(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(n);
  const top = Math.tanh(drive);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * drive) / top;
  return curve;
}

/** What an engine is doing now. */
export interface Running {
  /** Of its top speed, 0 to 1 and over. */
  readonly frac: number;
  /** How far down the foot is, 0 to 1. */
  readonly gas: number;
  readonly boost: boolean;
  /** How much its tyres slide, 0 to 1, and whether on something loose, or on ice. */
  readonly slide: number;
  readonly loose: boolean;
  readonly ice: boolean;
  /** How loud it is here, and on which side, -1 to 1. */
  readonly loud: number;
  readonly side: number;
}

export class Engine {
  private readonly oscs: { o: OscillatorNode; ratio: number }[] = [];
  private readonly lump: OscillatorNode;
  private readonly lumps: GainNode;
  private readonly drive: GainNode;
  private readonly tone: BiquadFilterNode;
  private readonly breath: GainNode;
  private readonly breathTone: BiquadFilterNode;
  private readonly sub: GainNode;
  private readonly edge: GainNode;
  private readonly blower: OscillatorNode;
  private readonly blow: GainNode;
  private readonly squeal: GainNode;
  private readonly squeals: BiquadFilterNode[];
  private readonly grit: GainNode;
  private readonly hiss: GainNode;
  private readonly hisses: BiquadFilterNode;
  private readonly links: OscillatorNode;
  private readonly clatter: GainNode;
  private readonly out: GainNode;
  private readonly all: GainNode;
  private readonly pan: StereoPannerNode;
  /** What is heard of it now and then, and all of it. */
  private readonly wires: Readonly<Record<'blow' | 'squeal' | 'grit' | 'hiss' | 'clatter', Plug>>;
  private readonly wire: Plug;
  private note = FIRST;
  private gear = 0;

  /** `off` sets two engines of one kind apart. */
  constructor(
    ac: BaseAudioContext,
    to: AudioNode,
    noise: AudioBuffer,
    private readonly off = 1,
  ) {
    const gain = (v: number): GainNode => {
      const g = ac.createGain();
      g.gain.value = v;
      return g;
    };
    const filter = (type: BiquadFilterType, f: number, q: number): BiquadFilterNode => {
      const b = ac.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    const osc = (type: OscillatorType, f: number): OscillatorNode => {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.start();
      return o;
    };
    this.pan = ac.createStereoPanner();
    this.all = gain(1);
    this.all.connect(this.pan);
    this.wire = new Plug(this.pan, to);
    this.drive = gain(1);
    const wall = ac.createWaveShaper();
    wall.curve = clip(3);
    this.tone = filter('lowpass', 500, 2.5);
    this.out = gain(0);
    // the firing strokes: the level beats at half the note, which is the lumpiness of an idle
    const beat = gain(1);
    this.lump = osc('sine', 20);
    this.lumps = gain(0.3);
    this.lump.connect(this.lumps).connect(beat.gain);
    this.drive.connect(wall).connect(this.tone).connect(beat).connect(this.out).connect(this.all);
    // three saws a hair apart, a square an octave down, and a rasp an octave up
    const voice = (type: OscillatorType, ratio: number, v: number): GainNode => {
      const o = osc(type, 40 * ratio);
      const g = gain(v);
      o.connect(g).connect(this.drive);
      this.oscs.push({ o, ratio });
      return g;
    };
    voice('sawtooth', 1, 0.3);
    voice('sawtooth', 1.011, 0.24);
    voice('sawtooth', 0.991, 0.24);
    this.sub = voice('square', 0.5, 0.14);
    this.edge = voice('sawtooth', 2.006, 0.16);
    // a thin whine far above the note, past the wall so that it stays clean
    this.blower = osc('triangle', 900);
    this.blow = gain(0);
    this.blower.connect(this.blow);

    const src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.start();
    // the breath of the exhaust: noise that opens with the throttle
    this.breathTone = filter('bandpass', 300, 0.8);
    this.breath = gain(0);
    src.connect(this.breathTone).connect(this.breath).connect(this.drive);
    // tyres letting go: a squeal on a hard road, a wash of grit on a loose one
    this.squeal = gain(0);
    this.squeals = [950, 1420].map((f) => filter('bandpass', f, 22));
    for (const f of this.squeals) src.connect(f).connect(this.squeal);
    this.grit = gain(0);
    src.connect(filter('bandpass', 900, 0.5)).connect(this.grit);
    // on ice they hiss, as skates do
    this.hiss = gain(0);
    this.hisses = filter('bandpass', 3600, 0.9);
    src.connect(this.hisses).connect(this.hiss);
    // tracks: a plate laid down for every link that comes round
    this.links = osc('sawtooth', 10);
    const link = gain(0);
    this.links.connect(link.gain);
    this.clatter = gain(0);
    src
      .connect(filter('bandpass', 1500, 1.4))
      .connect(link)
      .connect(this.clatter);
    const { blow, squeal, grit, hiss, clatter, all } = this;
    this.wires = {
      blow: new Plug(blow, this.out),
      squeal: new Plug(squeal, all),
      grit: new Plug(grit, all),
      hiss: new Plug(hiss, all),
      clatter: new Plug(clatter, all),
    };
    const moves = [this.tone, this.breathTone, this.hisses, ...this.squeals];
    slowly(this.pan.pan, this.lump.frequency, this.blower.frequency, this.links.frequency);
    slowly(...this.oscs.map(({ o }) => o.frequency), ...moves.map((f) => f.frequency));
  }

  /** Whose engine this is from now on. */
  tune(make: Kin, t: number): void {
    const n = NOTES[make];
    if (!n || n === this.note) return;
    this.note = n;
    this.sub.gain.setTargetAtTime(0.05 + n.weight * 0.25, t, 0.05);
    this.edge.gain.setTargetAtTime(0.06 + n.rasp * 0.22, t, 0.05);
  }

  run({ frac, gas, boost, slide, loose, ice, loud, side }: Running, t: number): void {
    const n = this.note;
    const was = this.gear;
    this.gear = gearFor(frac, was);
    // standing with a foot down it revs, too
    const r = Math.max(revs(frac, this.gear), frac < 0.06 ? gas * 0.75 : 0) * (boost ? 1.12 : 1);
    const f = (52 + r * 130) * (1 + this.gear * 0.025) * n.pitch * this.off;
    // a change of gear is quick; inside a gear the revs follow the car
    const lag = this.gear !== was ? 0.035 : 0.07;
    for (const { o, ratio } of this.oscs) o.frequency.setTargetAtTime(f * ratio, t, lag);
    this.lump.frequency.setTargetAtTime(f / 2, t, lag);
    const depth = Math.max(0, 0.145 + n.lump * 0.55 - r * (0.1 + n.lump * 0.4));
    this.lumps.gain.setTargetAtTime(depth, t, 0.1);
    const { wires } = this;
    this.wire.heard(true, t);
    if (wires.blow.heard(n.whine > 0, t)) {
      this.blower.frequency.setTargetAtTime(f * 7.3, t, 0.12);
      this.blow.gain.setTargetAtTime(n.whine * (0.03 + r * 0.12 + gas * 0.06), t, 0.1);
    }
    this.drive.gain.setTargetAtTime(0.8 + gas * 1.8 + (boost ? 0.8 : 0), t, 0.06);
    this.tone.frequency.setTargetAtTime(
      (600 + r * 1700 + gas * 1000 + (boost ? 1200 : 0)) * (0.75 + n.rasp * 0.55),
      t,
      0.07,
    );
    this.breathTone.frequency.setTargetAtTime(f * 4, t, 0.1);
    this.breath.gain.setTargetAtTime(0.05 + gas * 0.22 + (boost ? 0.3 : 0), t, 0.08);
    const level = 0.5 + gas * 0.3 + r * 0.2;
    if (this.gear !== was) {
      // the drive lets go for a moment while the gear goes in
      this.out.gain.setTargetAtTime(level * 0.35, t, 0.012);
      this.out.gain.setTargetAtTime(level, t + 0.07, 0.04);
    } else this.out.gain.setTargetAtTime(level, t, 0.09);
    const rolls = n.tracks ? 0 : slide;
    const hard = !loose && !ice;
    if (wires.squeal.heard(hard && rolls > 0, t)) {
      this.squeals.forEach((q, i) =>
        q.frequency.setTargetAtTime((950 + slide * 520) * (i ? 1.49 : 1), t, 0.06),
      );
      this.squeal.gain.setTargetAtTime(hard ? rolls * 1.1 : 0, t, rolls > 0 ? 0.04 : 0.09);
    }
    if (wires.grit.heard(loose || rolls > 0, t))
      this.grit.gain.setTargetAtTime(loose ? 0.12 + slide * 0.5 : rolls * 0.06, t, 0.07);
    if (wires.hiss.heard(ice, t)) {
      this.hisses.frequency.setTargetAtTime(2900 + slide * 1900, t, 0.05);
      this.hiss.gain.setTargetAtTime(ice ? 0.05 + slide * 0.85 : 0, t, slide > 0.1 ? 0.03 : 0.12);
    }
    if (wires.clatter.heard(n.tracks > 0, t)) {
      this.links.frequency.setTargetAtTime(3 + frac * 26, t, 0.1);
      this.clatter.gain.setTargetAtTime(n.tracks * Math.min(1, frac * 3) * 0.6, t, 0.1);
    }
    this.all.gain.setTargetAtTime(loud, t, 0.06);
    this.pan.pan.setTargetAtTime(side, t, 0.06);
  }

  quiet(t: number): void {
    if (this.wire.heard(false, t)) this.all.gain.setTargetAtTime(0, t, 0.05);
  }
}
