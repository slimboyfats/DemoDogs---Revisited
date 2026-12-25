import { Plug, slowly } from './plug';

/**
 * The roar of the stands: the breath of some hundreds of open mouths. It is noise through the
 * shapes a mouth makes of it, its level fluttering at a few beats that never fall together, and it
 * swells when something happens in front of them.
 */
const MOUTH = [
  { f: 560, q: 1.6, v: 1 },
  { f: 1080, q: 2.2, v: 0.8 },
  { f: 2450, q: 2.6, v: 0.34 },
] as const;
/** Beats a second, and how deep each goes. */
const FLUTTER = [
  [0.43, 0.16],
  [1.7, 0.12],
  [5.3, 0.1],
  [8.9, 0.06],
] as const;

export class Crowd {
  private readonly all: GainNode;
  private readonly pan: StereoPannerNode;
  private readonly mouths: BiquadFilterNode[];
  private readonly wire: Plug;

  constructor(ac: BaseAudioContext, to: AudioNode, noise: AudioBuffer) {
    this.all = ac.createGain();
    this.all.gain.value = 0;
    this.pan = ac.createStereoPanner();
    this.all.connect(this.pan);
    // it takes its time to calm down
    this.wire = new Plug(this.pan, to, 6);
    const level = ac.createGain();
    level.gain.value = 0.6;
    level.connect(this.all);
    for (const [f, deep] of FLUTTER) {
      const o = ac.createOscillator();
      o.frequency.value = f;
      const g = ac.createGain();
      g.gain.value = deep;
      o.connect(g).connect(level.gain);
      o.start();
    }
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    // slower than it was made, so that it does not hiss, and not in step with the engines' breath
    src.playbackRate.value = 0.61;
    src.start();
    this.mouths = MOUTH.map(({ f, q, v }) => {
      const b = ac.createBiquadFilter();
      b.type = 'bandpass';
      b.frequency.value = f;
      b.Q.value = q;
      const g = ac.createGain();
      g.gain.value = v;
      src.connect(b).connect(g).connect(level);
      return b;
    });
    slowly(this.pan.pan, ...this.mouths.map((b) => b.frequency));
  }

  /** `near`: how near the closest stand is, 0 to 1, and `side` where; `wild`: how much is on. */
  run(near: number, side: number, wild: number, t: number): void {
    if (!this.wire.heard(near > 0, t)) return;
    // up it goes at once, and dies away slowly
    this.all.gain.setTargetAtTime(near * (0.12 + wild * 0.5), t, wild > 0.6 ? 0.12 : 0.7);
    this.pan.pan.setTargetAtTime(side, t, 0.1);
    this.mouths.forEach((b, i) => {
      b.frequency.setTargetAtTime(MOUTH[i]!.f * (1 + wild * 0.22), t, 0.25);
    });
  }

  quiet(t: number): void {
    if (this.wire.heard(false, t)) this.all.gain.setTargetAtTime(0, t, 0.1);
  }
}
