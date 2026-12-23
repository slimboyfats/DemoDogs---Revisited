import { TRACK_NAMES, worldOf, type WorldName } from '../world/worlds';
import { $ } from './dom';
import { chartOf } from './map';
import { Sheet, type Go } from './sheet';

/** Which track to race on: a slab on the picking screen, and behind it a sheet of cards. */
export class Tracks {
  private readonly slab = $('#track');
  private readonly sheet: Sheet;

  constructor(now: WorldName, go: Go) {
    this.sheet = new Sheet($('#tracks'), TRACK_NAMES, now, (name, told) => {
      this.shows(name);
      return go(name, told);
    });
    this.slab.addEventListener('click', () => this.show());
    this.shows(now);
  }

  /** The race is somewhere else now. */
  set at(name: WorldName) {
    this.sheet.at = name;
    this.shows(name);
  }

  /** Let one be picked. */
  show(): void {
    this.sheet.open = true;
  }

  private shows(name: WorldName): void {
    const chart = chartOf(name, 84, 54, 4);
    chart.paint(chart.sheet(this.slab.querySelector('canvas')!));
    this.slab.querySelector('b')!.textContent = worldOf(name).title;
  }
}
