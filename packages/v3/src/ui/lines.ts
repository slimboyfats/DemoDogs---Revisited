import type { News } from '../game/game';
import type { Vehicle } from '../game/vehicle';

/** Seconds of the game's own time a line stands there (that goes a little faster than the page's, where
 * it has faded after 2.2), and how long at the least before another one may have its place; how long one
 * waits for that at the most, as "JUMP!" is of no use any more by then; and how long the same thing is not
 * said once more, the shorter time for what is good news, and how often what is bad news is said in a round.
 * More of `least`: each can be read, and more is left out. */
const STANDS = {
  ...{ lasts: 2.6, least: 0.9, waits: 1.2 },
  ...{ again: { bad: 15, good: 3 }, often: 2 },
} as const;

/** Great news comes before what is bad for whoever drives here, and that before all else. */
const weighs = ({ big, tone }: News): number => (big ? 2 : 0) + Number(tone === 'bad');

/**
 * What stands at the top of the picture in an arena where rounds are easy to follow (`Game.calms`):
 * one line at a time, long enough to be read, and only what is about whoever drives here or for all of
 * them. Whatever is to be seen anyway is `extra` and not said. It was fifty lines in two minutes, two at a
 * time for a quarter of that.
 */
export class Lines {
  private now: News | null = null;
  private since = -Infinity;
  /** What has its turn next, and since when it waits. */
  private next: { readonly one: News; readonly at: number } | null = null;
  /** When each thing was last said, whoever it was about, and how often by now. */
  private readonly said = new Map<string, { readonly at: number; readonly times: number }>();

  constructor(private readonly called: (v: Vehicle) => string) {}

  /** Whether a line stands there by now. */
  stands(time: number): boolean {
    return time >= this.since && time < this.since + STANDS.lasts;
  }

  /** What takes the place of what stands there now, if anything does; `news`: what there was to say
   * since the last time. */
  takes(news: readonly News[], time: number): News | null {
    // another round, or another day
    if (time < this.since) this.clear();
    for (const one of news) {
      if (one.extra || this.again(one, time)) continue;
      if (!this.next || weighs(one) >= weighs(this.next.one)) this.next = { one, at: time };
    }
    const { next } = this;
    if (!next) return null;
    if (time > next.at + STANDS.waits) this.next = null;
    if (!this.next || !this.free(next.one, time)) return null;
    [this.now, this.since, this.next] = [next.one, time, null];
    const about = this.about(next.one);
    this.said.set(about, { at: time, times: 1 + (this.said.get(about)?.times ?? 0) });
    return next.one;
  }

  /** Whether that may have the place now. */
  private free(one: News, time: number): boolean {
    if (!this.now || !this.stands(time)) return true;
    return time > this.since + STANDS.least && weighs(one) >= weighs(this.now);
  }

  /** Whether that was said just now, or so often that by now one knows it by the button that turns red. */
  private again(one: News, time: number): boolean {
    const { at, times } = this.said.get(this.about(one)) ?? { at: -Infinity, times: 0 };
    if (one.tone !== 'bad') return time < at + STANDS.again.good;
    return times >= STANDS.often || time < at + STANDS.again.bad;
  }

  /** What it says, but for how many and who. */
  private about({ text, who }: News): string {
    return (who ? text.replace(this.called(who), '') : text).replace(/\d+/g, '');
  }

  clear(): void {
    [this.now, this.next, this.since] = [null, null, -Infinity];
    this.said.clear();
  }
}
