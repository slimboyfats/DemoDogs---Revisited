import { clip } from './engine';
import { Plug, slowly } from './plug';

/**
 * A dog that hears something come: it growls, on the side that comes from, and the more of it the nearer
 * that is. A growl is deep, and a phone's own speaker lets nothing that deep through: what one hears of
 * it there is how it rattles. So its throat is all edge, and the mouth that goes through opens bit by bit.
 */

/** How deep it is for a voice of 1, and how much higher by the time what comes is there. */
const PITCH = 88;
const RISES = 0.45;
/** How often a second its throat shuts, and how much oftener by then. No two of the two fall together. */
const RATTLES = [25, 34.7] as const;
const FASTER = 0.35;
/** What the mouth lets through: so high, so narrow, so much of it; and how much higher once it is open. */
const MOUTH = [
  { f: 610, q: 2.4, v: 1 },
  { f: 1420, q: 2.8, v: 0.9 },
  { f: 2650, q: 3, v: 0.55 },
] as const;
const OPENS = 0.3;

export class Growl {
  private readonly all: GainNode;
  private readonly pan: StereoPannerNode;
  private readonly throat: { o: OscillatorNode; k: number }[] = [];
  private readonly rattle: OscillatorNode[] = [];
  private readonly mouth: BiquadFilterNode[];
  private readonly wire: Plug;

  constructor(ac: BaseAudioContext, to: AudioNode, noise: AudioBuffer) {
    const gain = (v: number): GainNode => {
      const g = ac.createGain();
      g.gain.value = v;
      return g;
    };
    const hums = (type: OscillatorType, f: number): OscillatorNode => {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.start();
      return o;
    };
    this.all = gain(0);
    this.pan = ac.createStereoPanner();
    this.all.connect(this.pan);
    this.wire = new Plug(this.pan, to);
    // two cords a hair apart, and the breath that goes by them, pushed against a wall
    const push = gain(1);
    for (const [k, v] of [
      [1, 0.8],
      [1.017, 0.6],
      [0.5, 0.35],
    ] as const) {
      const o = hums('sawtooth', PITCH * k);
      o.connect(gain(v)).connect(push);
      this.throat.push({ o, k });
    }
    const breath = ac.createBufferSource();
    breath.buffer = noise;
    breath.loop = true;
    breath.start();
    breath.connect(gain(0.5)).connect(push);
    const wall = ac.createWaveShaper();
    wall.curve = clip(4);
    // open and shut, open and shut
    const shuts = gain(0.45);
    RATTLES.forEach((f, i) => {
      const o = hums('sine', f);
      o.connect(gain(i ? 0.22 : 0.42)).connect(shuts.gain);
      this.rattle.push(o);
    });
    push.connect(wall).connect(shuts);
    this.mouth = MOUTH.map(({ f, q, v }) => {
      const b = ac.createBiquadFilter();
      b.type = 'bandpass';
      b.frequency.value = f;
      b.Q.value = q;
      shuts.connect(b).connect(gain(v)).connect(this.all);
      return b;
    });
    slowly(this.pan.pan, ...this.mouth.map((b) => b.frequency));
    slowly(...[...this.throat.map(({ o }) => o), ...this.rattle].map((o) => o.frequency));
  }

  /** `near`: how near to being there it is, 0 to 1, and `side` where; `voice`: how high this dog's is. */
  run(near: number, side: number, voice: number, loud: number, t: number): void {
    this.wire.heard(true, t);
    const f = PITCH * voice ** 0.5 * (1 + RISES * near);
    for (const { o, k } of this.throat) o.frequency.setTargetAtTime(f * k, t, 0.08);
    this.rattle.forEach((o, i) =>
      o.frequency.setTargetAtTime(RATTLES[i]! * (1 + FASTER * near), t, 0.08),
    );
    this.mouth.forEach((b, i) =>
      b.frequency.setTargetAtTime(MOUTH[i]!.f * voice ** 0.25 * (1 + OPENS * near), t, 0.08),
    );
    this.all.gain.setTargetAtTime(loud, t, 0.05);
    this.pan.pan.setTargetAtTime(side, t, 0.05);
  }

  quiet(t: number): void {
    if (this.wire.heard(false, t)) this.all.gain.setTargetAtTime(0, t, 0.05);
  }
}
