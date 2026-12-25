import type { Renderer } from '../engine/renderer';
import { assembled, inPaint, painted } from '../work/shelf';
import { GARAGE, type Kin, type Make } from './garage';
import { seatsOf } from './load';
import type { Paint } from './prizes';
import { dropStock, makeStock, type Stock } from './rig';

/** What all vehicles of a make share, in a coat of paint or without: there from when it is first
 * asked for. */
export class Stocks {
  private readonly all = new Map<string, Stock>();

  constructor(private readonly r: Renderer) {}

  of(make: Kin, paint: Paint | null = null): Stock {
    const name = paint ? inPaint(make as Make, paint) : make;
    let stock = this.all.get(name);
    if (!stock) {
      const bare = assembled(make);
      const all = paint ? painted(make as Make, paint) : bare;
      this.all.set(name, (stock = makeStock(this.r, all, paint ? bare.vehicle : undefined)));
    }
    return stock;
  }

  /** The same without a coat of paint, if it is there already. */
  there(make: Make): Stock | undefined {
    return this.all.get(make);
  }

  /** Get a make ready before anybody drives it: that takes a while, and most of that is where cubes
   * sit on it. */
  readies(make: Make): void {
    seatsOf(this.of(make), GARAGE[make].spec);
  }

  /** Coats of paint that nobody has on any more need no room on the graphics chip. */
  strips(wears: (make: Make) => Paint | null): void {
    for (const [name, stock] of this.all) {
      const [make, paint] = name.split('+') as [Make, Paint?];
      if (!paint || wears(make) === paint) continue;
      this.all.delete(name);
      dropStock(this.r, stock);
    }
  }
}
