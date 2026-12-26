import type { Renderer } from '../engine/renderer';
import { sided } from '../models/liveries';
import { assembled, inPaint, painted } from '../work/shelf';
import { GARAGE, type Kin, type Make } from './garage';
import { knows } from './load';
import type { Paint } from './prizes';
import { dropStock, makeStock, type Stock } from './rig';

/** What all vehicles of a make share, in a coat of paint or without, and in the colours of a side or in
 * its own: there from when it is first asked for. */
export class Stocks {
  private readonly all = new Map<string, Stock>();
  /** Where two sides play all that is somebody's is in the colour of their side (sides.ts);
   * `?sides=none`: every vehicle is painted as it is alone, and cubes are of what they were. */
  sides = true;
  /** What the one here drives keeps its own paint there; `?mine=side`: it has its side's as well. */
  mine = true;

  constructor(private readonly r: Renderer) {}

  of(make: Kin, paint: Paint | null = null, side: number | null = null): Stock {
    const name = called(make, paint, side);
    let stock = this.all.get(name);
    if (!stock) {
      const bare = assembled(make);
      if (bare.seats) knows(GARAGE[make].spec, bare.seats);
      const own = paint ? painted(make as Make, paint) : bare;
      const all = side === null ? own : sided(own, make as Make, paint, side);
      stock = makeStock(this.r, all, name, all === bare ? undefined : bare.vehicle);
      this.all.set(name, stock);
    }
    return stock;
  }

  /** The same without a coat of paint, if it is there already. */
  there(make: Make, side: number | null = null): Stock | undefined {
    return this.all.get(called(make, null, side));
  }

  /** Get a make ready before anybody drives it, as that takes a while. */
  readies(make: Make, side: number | null = null): void {
    this.of(make, null, side);
  }

  /** Coats of paint that nobody has on any more need no room on the graphics chip, but for one that is to be
   * seen for a moment yet. */
  strips(wears: (make: Make) => Paint | null, but: Stock | null = null): void {
    for (const [name, stock] of this.all) {
      const [make, paint] = name.split('@')[0]!.split('+') as [Make, Paint?];
      if (!paint || wears(make) === paint || stock === but) continue;
      this.all.delete(name);
      dropStock(this.r, stock);
    }
  }
}

/** What one of them is called: a make, in a coat of paint, in the colours of a side. */
export const called = (make: Kin, paint: Paint | null, side: number | null): string =>
  (paint ? inPaint(make as Make, paint) : make) + (side === null ? '' : `@${side}`);
