import type { Horn } from '../game/prizes';

/**
 * The horns there are to be won (game/prizes.ts), each a few notes that are held as long as somebody
 * leans on it, and all of them over in less than two seconds.
 */

/** What one is blown with: where it is heard, some noise to put breath into it, and when. */
export interface Lungs {
  readonly ac: BaseAudioContext;
  readonly to: AudioNode;
  readonly hiss: AudioBuffer;
  readonly at: number;
  /** How loud. */
  readonly v: number;
}

/** Where a pitch is after what part of a note, as so much of what it is called. */
type Bends = readonly (readonly [part: number, by: number])[];

interface Note {
  readonly f: number;
  readonly after: number;
  readonly long: number;
  readonly vol: number;
  readonly type?: OscillatorType;
  readonly bends?: Bends;
  /** Seconds until it is there, and until it is gone once it is let go of. */
  readonly in?: number;
  readonly out?: number;
}

/** A note that is there at once, stays, and is let go of. */
function blow({ ac, to, at, v }: Lungs, n: Note): void {
  const { f, after, long, vol, type = 'sawtooth', bends = [[0, 1]] } = n;
  const t = at + after;
  const o = ac.createOscillator();
  o.type = type;
  bends.forEach(([part, by], i) => {
    if (i) o.frequency.exponentialRampToValueAtTime(f * by, t + part * long);
    else o.frequency.setValueAtTime(f * by, t);
  });
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol * v, t + (n.in ?? 0.012));
  g.gain.setValueAtTime(vol * v, t + long - (n.out ?? 0.05));
  g.gain.linearRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(to);
  o.start(t);
  o.stop(t + long + 0.01);
}

/** Breath in it, for as long. */
function breath(
  { ac, to, hiss, at, v }: Lungs,
  after: number,
  long: number,
  f: number,
  q: number,
  vol: number,
): void {
  const t = at + after;
  const s = ac.createBufferSource();
  s.buffer = hiss;
  s.loop = true;
  const b = ac.createBiquadFilter();
  b.type = 'bandpass';
  b.Q.value = q;
  b.frequency.value = f;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol * v, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + long);
  s.connect(b).connect(g).connect(to);
  s.start(t);
  s.stop(t + long + 0.01);
}

/** The bell it is blown through: what it lets out is loudest about `f`. */
function bell(l: Lungs, type: BiquadFilterType, f: number, q: number): Lungs {
  const b = l.ac.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  b.connect(l.to);
  return { ...l, to: b };
}

/** A press of the horn of a truck: it finds its pitch, and drops off it at the end. */
const LEANS: Bends = [
  [0, 0.95],
  [0.12, 1],
  [0.9, 1],
  [1, 0.93],
];

const HORN: Readonly<Record<Horn, (l: Lungs) => void>> = {
  // what they have in the stands: short, short, and as long as there is air in it
  air: (l) => {
    const b = bell(l, 'lowpass', 3200, 1.2);
    for (const [after, long] of [
      [0, 0.13],
      [0.18, 0.13],
      [0.36, 0.95],
    ] as const)
      for (const f of [311, 370, 466, 469])
        blow(b, { f, after, long, vol: 0.17, bends: long > 0.5 ? LEANS : [[0, 1]] });
  },
  // three of them, and one that goes on until it is out
  laser: (l) => {
    for (const [after, long, f] of [
      [0, 0.13, 2500],
      [0.13, 0.13, 2500],
      [0.26, 0.13, 2500],
      [0.42, 0.55, 1900],
    ] as const) {
      const bends: Bends = [
        [0, 1],
        [0.7, 0.16],
        [1, 0.09],
      ];
      blow(l, { f, after, long, vol: 0.16, type: 'square', bends, in: 0.002 });
      blow(l, { f: f * 1.5, after, long, vol: 0.12, type: 'sawtooth', bends, in: 0.002 });
      breath(l, after, 0.05, 4200, 1, 0.5);
    }
  },
  // a rubber ball with a trumpet on it: pressed, and let go of
  clown: (l) => {
    const b = bell(l, 'bandpass', 980, 1.1);
    for (const [after, long, f] of [
      [0, 0.17, 349],
      [0.24, 0.42, 233],
      [0.86, 0.17, 349],
      [1.1, 0.5, 233],
    ] as const) {
      const bends: Bends = [
        [0, 0.8],
        [0.16, 1.06],
        [0.6, 1],
        [1, 0.7],
      ];
      blow(b, { f, after, long, vol: 0.62, bends, in: 0.02 });
      blow(b, { f: f * 2.01, after, long, vol: 0.3, type: 'square', bends, in: 0.02 });
      breath(l, after, 0.07, 1500, 1.2, 0.5);
    }
  },
  // four pipes and a lot of steam: one tug at the cord, and a long one
  whistle: (l) => {
    for (const [after, long] of [
      [0, 0.26],
      [0.36, 1.1],
    ] as const) {
      const bends: Bends = [
        [0, 0.88],
        [0.14, 1],
        [0.78, 1.01],
        [1, 0.84],
      ];
      for (const f of [466, 554, 698, 831]) {
        blow(l, { f, after, long, vol: 0.13, type: 'triangle', bends, in: 0.05, out: 0.16 });
        blow(l, { f: f * 2, after, long, vol: 0.05, type: 'sine', bends, in: 0.05, out: 0.16 });
      }
      breath(l, after, long * 1.15, 2600, 0.7, 0.5);
      breath(l, after, long, 5400, 0.8, 0.3);
    }
  },
  // a horse is off with it, and the whole harness rings
  bells: (l) => {
    for (const [i, after] of [0, 0.19, 0.38, 0.76, 0.95, 1.14].entries()) {
      const loud = i % 3 === 2 ? 1.25 : 1;
      for (let k = 0; k < 6; k++) {
        const f = 2900 + ((k * 787 + i * 311) % 3900);
        const long = 0.16 + (k % 3) * 0.05;
        blow(l, { f, after, long, vol: 0.06 * loud, type: 'sine', in: 0.002, out: long * 0.9 });
      }
      const note = { after, long: 0.42, in: 0.002, out: 0.41 };
      blow(l, { ...note, f: 1319, vol: 0.2 * loud, type: 'sine' });
      blow(l, { ...note, f: 2637, vol: 0.08 * loud, type: 'sine' });
      breath(l, after, 0.05, 6800, 1, 0.7 * loud);
    }
  },
  // three trumpets have waited all day for this
  fanfare: (l) => {
    const b = bell(l, 'lowpass', 2700, 1.5);
    const all: readonly (readonly [half: number, after: number, long: number])[] = [
      [-2, 0, 0.1],
      [-2, 0.12, 0.1],
      [-2, 0.24, 0.1],
      [3, 0.36, 0.2],
      [7, 0.58, 0.2],
      [10, 0.8, 0.95],
    ];
    for (const [half, after, long] of all)
      for (const [by, vol] of [
        [1, 0.24],
        [1.006, 0.16],
        [0.7492, 0.15],
        [0.5, 0.14],
      ] as const)
        blow(b, { f: 440 * 2 ** (half / 12) * by, after, long, vol, in: 0.018 });
  },
  // squeezed twice, and once more because it is so nice
  duck: (l) => {
    for (const [after, long, f] of [
      [0, 0.12, 1500],
      [0.16, 0.09, 1900],
      [0.38, 0.12, 1500],
      [0.54, 0.09, 1900],
      [0.78, 0.3, 1400],
    ] as const) {
      const bends: Bends = [
        [0, 0.55],
        [0.3, 1.25],
        [0.65, 1],
        [1, 0.62],
      ];
      blow(l, { f, after, long, vol: 0.3, type: 'triangle', bends, in: 0.008 });
      blow(l, { f: f * 0.5, after, long, vol: 0.16, type: 'square', bends, in: 0.008 });
      breath(l, after, long, 3300, 1.4, 0.35);
    }
  },
};

/** One is blown. */
export function honk(horn: Horn, lungs: Lungs): void {
  HORN[horn](lungs);
}
