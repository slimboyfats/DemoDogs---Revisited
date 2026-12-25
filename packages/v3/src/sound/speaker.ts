import { RATE } from './plug';
import { Sound } from './sound';
import type { Takes } from './takes';

/**
 * The phone's own speaker, and when it is on. One that is on has the phone at work for good, with
 * something to hear or without: a core that never gets to sleep. So it goes to sleep where nobody
 * has heard anything for a while (a menu, a pause, the sound turned all the way down), and is
 * woken by a finger, which is there before what it sets off, or by the first thing there is to hear.
 */

/** For how many seconds nothing is heard before it goes to sleep. More: it is on for longer in every
 * menu. Less: it is switched on and off while somebody reads how a round came out. */
const NAPS = 8;

export class Speaker {
  readonly sound: Sound;
  private readonly ac: AudioContext;
  /** Whether it was told to be on. */
  private on = true;

  constructor(loud: number, takes: Takes | null = null) {
    this.ac = opened();
    this.sound = new Sound(this.ac, loud, takes);
  }

  /** A finger, or the page is back. */
  wakes(): void {
    this.sound.wakes();
    this.goes(true);
    // it is cut off by a call, too, and not by what it was told
    if (this.ac.state !== 'running') void this.ac.resume();
  }

  /** The page is put away. */
  sleeps(): void {
    this.goes(false);
  }

  /** Once a picture. */
  step(): void {
    this.goes(!this.sound.silent(NAPS));
  }

  private goes(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    void (on ? this.ac.resume() : this.ac.suspend());
  }
}

/** `balanced`: it asks for some more of it some fifty times a second, and not at every chance there
 * is, which has a phone awake hundreds of times a second. It comes out a fiftieth of a second later. */
function opened(): AudioContext {
  try {
    return new AudioContext({ sampleRate: RATE, latencyHint: 'balanced' });
  } catch {
    // one that only knows its own rate
    return new AudioContext();
  }
}
