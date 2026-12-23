import type { Renderer } from '../engine/renderer';
import type { Effects } from '../fx/effects';
import type { RigPart } from './rig';
import type { Vehicle } from './vehicle';

/** How long a block takes to fly back, and how long after one part the next is whole. */
const FLIGHT = 0.32;
const APART = 0.09;
/** How many blocks are seen coming for one part. */
const SEEN = 26;

interface Coming {
  readonly v: Vehicle;
  readonly part: RigPart;
  /** When its blocks set out, and when it is whole. */
  sets: number;
  readonly whole: number;
}

/** Vehicles on their way to being whole again: part after part, their blocks come flying back. */
export class Healing {
  private readonly coming: Coming[] = [];

  constructor(
    private readonly r: Renderer,
    private readonly fx: Effects,
  ) {}

  clear(): void {
    this.coming.length = 0;
  }

  /** Every part of it that lost anything is to be as it was. */
  mend(v: Vehicle, time: number): void {
    v.strain = 0;
    let n = 0;
    for (const part of v.rig.parts) {
      if (part.off || (!part.own && !part.gone)) continue;
      const sets = time + n++ * APART;
      this.coming.push({ v, part, sets, whole: sets + FLIGHT });
    }
  }

  step(time: number): void {
    for (let i = this.coming.length - 1; i >= 0; i--) {
      const c = this.coming[i]!;
      if (!c.v.alive) this.coming.splice(i, 1);
      else if (c.whole <= time) {
        c.part.renew(this.r);
        this.coming.splice(i, 1);
      } else if (c.sets <= time) {
        c.sets = Infinity;
        this.call(c);
      }
    }
  }

  /** Its blocks set out for where they are missing. */
  private call({ v, part }: Coming): void {
    if (!this.fx.seen(v.x, v.y)) return;
    const { vol } = part.model;
    const { cells } = vol;
    // where a part that came off belongs is known from what it hangs on
    const m = v.settle().hang(part);
    const step = Math.max(1, Math.floor(cells.length / 4000));
    const gone: number[] = [];
    for (let i = (part.model.count * 7) % step; i < cells.length; i += step)
      if (cells[i] && (part.gone || !part.vol.cells[i])) gone.push(i);
    const every = Math.max(1, Math.floor(gone.length / SEEN));
    for (let k = 0; k < gone.length; k += every) {
      const i = gone[k]!;
      const x = (i % vol.sx) + 0.5;
      const y = (Math.floor(i / vol.sx) % vol.sy) + 0.5;
      const z = Math.floor(i / vol.sx / vol.sy) + 0.5;
      this.fx.gather(
        m[0]! * x + m[4]! * y + m[8]! * z + m[12]!,
        m[1]! * x + m[5]! * y + m[9]! * z + m[13]!,
        m[2]! * x + m[6]! * y + m[10]! * z + m[14]!,
        cells[i]!,
        FLIGHT,
        v.vx,
        v.vy,
      );
    }
  }
}
