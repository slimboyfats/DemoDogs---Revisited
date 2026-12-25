import { spent } from '../engine/spent';
import type { Noise } from '../game/game';
import { RATE } from './plug';
import { Sound } from './sound';
import { Waves } from './waves';

/**
 * Noises that were taken down before. A blast is made out of some thirty sounds, each with a filter
 * and a volume of its own: that is a few milliseconds of the page's time in the very picture it goes
 * off in, and a phone works on all of them for as long as they last. So what is heard again and
 * again, and sounds alike each time, is made a few times while there is nothing else to do, and kept;
 * after that it is only played, a little higher or lower each time. What has not been taken down yet
 * is made on the spot, as ever.
 */

type What = Noise['what'];

/** What is heard in every arena, the dearest first. */
const ALWAYS: readonly What[] = [
  'blast',
  'fall',
  'crash',
  'boost',
  'punch',
  'missile',
  'land',
  'step',
  'glass',
  'swing',
];
/** What is taken down once it was heard: it belongs to some arenas or to some weapons. A noise with a
 * voice, or one that climbs, is not for this: it is another one each time. */
const ALSO: ReadonlySet<What> = new Set([
  'ice',
  'spill',
  'pins',
  'splash',
  'clang',
  'crack',
  'jump',
  'dive',
  'leaves',
  'hit',
  'thump',
  'gun',
  'rocket',
]);
/** How many there are of each. More: one hears the same one less often, and each is kept (a second of
 * one takes an eighth of a megabyte). */
const MANY = 3;
/** The longest of them, in seconds. */
const LONGEST = 3;
/** What is played a little higher or lower than it was made loses some of what is bright in it: so
 * each is kept as much brighter. */
const CRISP = 0.125;

export class Takes {
  private readonly all = new Map<What, AudioBuffer[]>();
  private readonly asked = new Set<What>(ALWAYS);
  private hiss: AudioBuffer | null = null;
  private readonly waves = new Waves();
  /** One is being made, or none can be. */
  private busy = false;

  /** One of those there are, each in its turn. */
  of(what: What): AudioBuffer | null {
    const kept = this.all.get(what);
    const next = kept?.shift();
    if (!kept || !next) {
      if (ALSO.has(what)) this.asked.add(what);
      return null;
    }
    kept.push(next);
    return next;
  }

  /** One more, while there is nothing else to do. */
  step(): void {
    if (this.busy) return;
    const what = this.missing();
    if (!what) return;
    this.busy = true;
    try {
      const ac = new OfflineAudioContext(1, LONGEST * RATE, RATE);
      this.hiss ??= Sound.hiss(ac);
      const long = Math.min(LONGEST, Sound.once(what, ac, this.hiss, this.waves));
      void ac.startRendering().then((b) => {
        const cut = ac.createBuffer(1, Math.ceil(long * RATE), RATE);
        const heard = b.getChannelData(0);
        crisper(heard, cut.getChannelData(0));
        spent(heard);
        this.all.set(what, [...(this.all.get(what) ?? []), cut]);
        this.busy = false;
      });
    } catch {
      // a browser that cannot: all of it is made on the spot
    }
  }

  /** One of each comes before a second one of any. */
  private missing(): What | null {
    for (let n = 0; n < MANY; n++)
      for (const what of this.asked) if ((this.all.get(what)?.length ?? 0) <= n) return what;
    return null;
  }
}

/** As much of a sound as there is room for, a little brighter. */
function crisper(from: Float32Array, to: Float32Array): void {
  let [last, now] = [0, from[0]!];
  for (let i = 0; i < to.length; i++) {
    const next = from[i + 1] ?? 0;
    to[i] = now + CRISP * (2 * now - last - next);
    last = now;
    now = next;
  }
}
