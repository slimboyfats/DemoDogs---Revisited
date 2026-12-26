import { about } from '../engine/area';
import { chain, rotation, scaling, translation, type Mat4 } from '../engine/math';
import { PASS, type Renderer } from '../engine/renderer';
import { motes, smokes } from '../fx/saucer';
import { BEAM, RIM, TIN } from '../models/saucer';
import type { Model } from '../world/solid';
import type { Burglar } from './burglar';
import type { Game } from './game';
import { lookOf } from './looks';

/** How far all of it reaches from its middle, how high it is with its ears, and how white it is for a
 * moment as it is struck. */
const WHOLE = { reach: 130, high: 150, flash: 0.9, for: 0.16 } as const;
/** The rings its light is made of: how far one is over the other, how fast they go up, how much smaller
 * they are up there, and how much the one on the ground beats. */
const RINGS = { apart: 17, up: 105, top: 0.55, ground: 1.18, beats: 0.06 } as const;
/** So many seconds from one bit of light to the next, and from one puff of smoke. */
const MOTES = { every: 0.03, smoke: 0.045 } as const;

/** What there is to be seen of the cat burglar: its saucer, the light under it and what goes up in that. */
export class Look {
  private quiet = 0;

  constructor(private readonly game: Game) {}

  draw(r: Renderer, b: Burglar): void {
    const { world, time, fx } = this.game;
    const { saucer, loots } = b;
    const { x, y, z } = saucer;
    const { reach, high } = WHOLE;
    if (!r.sees(x, y, z / 2, z / 2 + high)) return;
    const near = r.knows(about(x, y, reach), z + high);
    const puts = (model: Model, m: Mat4): void => {
      if (near) r.draw(model.h, m);
      else world.afar(model, model.h, m, x, y);
    };
    r.cut = near && r.before(x, y, reach);
    const fresh = saucer.shaken - (saucer.sways - WHOLE.for);
    if (fresh > 0) r.flash((WHOLE.flash * fresh) / WHOLE.for);
    puts(world.model('saucer'), saucer.frame());
    const ring = world.model('saucer-ring');
    const half = ring.vol.sx / 2;
    const turned = saucer.frame(TIN, half, half, -RIM.from, saucer.spin);
    // (its shade would be in the middle of that of the saucer)
    if (near) r.draw(lookOf(r, 'saucer-ring', PASS.picture), turned);
    else world.afar(ring, ring.h, turned, x, y);
    if (fresh > 0) r.flash(0);
    r.cut = false;
    for (const l of loots) puts(l.of, l.frame);
    if (b.lit) this.beam(r, b);
    if (time < this.quiet || !fx.seen(x, y)) return;
    if (b.does === 'falls') {
      this.quiet = time + MOTES.smoke;
      smokes(fx, x, y, z);
    } else if (b.lit && near) {
      this.quiet = time + MOTES.every;
      const g = world.height(x, y);
      motes(fx, x, y, g, z - g, BEAM.r * TIN);
    }
  }

  /** The light under it: rings that go up, one after another, and one on the ground about the place
   * where one gets into it. */
  private beam(r: Renderer, { saucer }: Burglar): void {
    const { world, time } = this.game;
    const { x, y, z } = saucer;
    const g = world.height(x, y);
    const high = z - g;
    const look = lookOf(r, 'saucer-beam', PASS.picture);
    const { apart, up, top, ground, beats } = RINGS;
    const n = BEAM.r + 1;
    const lies = (at: number, big: number): void =>
      r.draw(
        look,
        chain(
          translation(x, y, g + at),
          rotation(2, time * 0.9 + at * 0.01),
          scaling(big * TIN, big * TIN, TIN * 0.8),
          translation(-n, -n, 0),
        ),
      );
    lies(0.6, ground + beats * Math.sin(time * 7));
    for (let at = (time * up) % apart; at < high; at += apart)
      if (at > 5) lies(at, 1 - (1 - top) * (at / high));
  }
}
