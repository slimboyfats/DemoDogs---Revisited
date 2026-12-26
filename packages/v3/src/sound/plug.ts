/**
 * What keeps the sound cheap. A phone works out every wire that leads to its speaker a few hundred
 * times a second, for as long as it is plugged in, and whether there is anything to hear in it or
 * not: a tyre that does not squeal costs what one does that squeals.
 */

/** How many samples a second: nobody hears what there would be above half of that, and a phone has
 * as much less to do. */
export const RATE = 32_000;
/** How many seconds after the last of it something is unplugged: it has died away by then. */
const DIES = 1;

/** A wire to something that is heard now and then: plugged in while it is, and for a moment after. */
export class Plug {
  private on = true;
  private last = 0;
  /** All that a tape is told is told before any of it is played: what is unplugged by then is on none of it. */
  private readonly taped: boolean;

  constructor(
    private readonly from: AudioNode,
    private readonly to: AudioNode,
    private readonly dies = DIES,
  ) {
    from.connect(to);
    this.taped = 'OfflineAudioContext' in globalThis && from.context instanceof OfflineAudioContext;
  }

  /** Whether there `is` anything to hear in it now. What is unplugged need not be told anything:
   * that is what comes back. */
  heard(is: boolean, t: number): boolean {
    if (is) {
      this.last = t;
      if (!this.on) this.from.connect(this.to);
      this.on = true;
    } else if (this.on && !this.taped && t > this.last + this.dies) {
      this.from.disconnect(this.to);
      this.on = false;
    }
    return this.on;
  }
}

/** What goes its way slowly (a pitch that follows the road, a tone, a side) is looked at some hundred
 * times a second and not with every sample: nobody hears that, and a filter that moves costs a
 * fraction of it. */
export function slowly(...params: readonly AudioParam[]): void {
  for (const p of params) p.automationRate = 'k-rate';
}
