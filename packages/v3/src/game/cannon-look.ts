import { about } from '../engine/area';
import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { chain, rotation, scaling, translation, type Mat4, type Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { CANNON, EYES, HANGS, IRON, PIVOTS } from '../models/cannon';
import type { Cannon } from './cannon';
import type { Game } from './game';
import { ring } from './lobs';

/** How far it reaches from its middle, and how high it does. */
const R = 130;
const HIGH = 170;
/** How far its mouth opens and its head goes up with that, in radians; how far it is thrown back by a
 * shot, in blocks, and how soon that is over; how much it swells before one. */
const JAW = { down: 0.62, up: 0.1 } as const;
const KICK = { by: 30, over: 6 } as const;
const SWELLS = 0.05;
/** Where its fuse is, in the blocks of its barrel from where that hangs: at the back, on top. */
const FUSE: Vec3 = [-19, 0, 17];
/** The way there, of cubes over the pitch: how many, how big they are near by and how much bigger for
 * each block they are off, and how fast they run along it. */
const DOTS = { n: 21, size: 7, more: 1 / 150, runs: 1.4 } as const;
/** How big the ring is where one will come down, and how much more of it for each block that is off, so
 * that it is seen from here. */
const RING = { big: 2.4, more: 1 / 700 } as const;

/** What there is to be seen of the great cannon: it and all that moves on it, and for whoever is in it
 * the way they will go. */
export class Look {
  constructor(
    private readonly game: Game,
    private readonly cannon: Cannon,
    /** How its base stands there. */
    readonly m: Mat4,
  ) {}

  /** What its barrel hangs in, and all that hangs on that. */
  private get frame(): Mat4 {
    const { game, cannon } = this;
    const { x, y, a, lean, high, does, t, burnt } = cannon;
    const back = does === 'fired' ? KICK.by * Math.exp(-t * KICK.over) : 0;
    // it can hardly wait
    const shake = burnt * 1.1;
    const [u, w] = [Math.sin(game.time * 91) * shake, Math.sin(game.time * 77 + 1) * shake];
    const fat = SWELLS * burnt * (1 + Math.sin(game.time * 34) * 0.6);
    return chain(
      translation(x + u, y + w, high + CANNON.hangs),
      rotation(2, a),
      rotation(1, -lean),
      translation(-back, 0, 0),
      scaling(IRON * (1 - fat), IRON * (1 + fat), IRON * (1 + fat)),
    );
  }

  /** Where its fuse burns. */
  fuse(): Vec3 {
    const { frame: m } = this;
    const [a, b, c] = FUSE;
    return [0, 1, 2].map((i) => m[i]! * a + m[4 + i]! * b + m[8 + i]! * c + m[12 + i]!) as [
      number,
      number,
      number,
    ];
  }

  draw(r: Renderer): void {
    const { cannon } = this;
    const { does } = cannon;
    if (does !== 'away' && does !== 'shakes') this.iron(r);
    this.shows(r);
  }

  private iron(r: Renderer): void {
    const { game, cannon } = this;
    const { world, time } = game;
    const { x, y, a, high, open, ready, does, t } = cannon;
    const near = r.knows(about(x, y, R), HIGH);
    r.cut = near && r.before(x, y, R);
    const puts = (name: string, m: Mat4): void => {
      const model = world.model(name);
      if (near) r.draw(model.h, m);
      else world.afar(model, model.h, m, x, y);
    };
    if (does === 'sinks' || does === 'rises') {
      const m = this.m.slice();
      m[14]! += high;
      puts('cannon-base', m);
    }
    const hung = (m: Mat4, at: Vec3, [px, py, pz]: Vec3, ...turned: Mat4[]): Mat4 =>
      chain(m, translation(...at), ...turned, translation(-px, -py, -pz));
    puts(
      'cannon-mount',
      hung(chain(translation(x, y, high), rotation(2, a), scaling(IRON)), [0, 0, 0], PIVOTS.mount),
    );
    const barrel = this.frame;
    const head = chain(barrel, rotation(1, -open * JAW.up));
    puts('cannon-barrel', hung(head, [0, 0, 0], PIVOTS.barrel));
    puts('cannon-jaw', hung(head, HANGS.jaw, PIVOTS.jaw, rotation(1, open * JAW.down)));
    // they fly up as it goes off, and swing a little at all times
    const flap = (does === 'fired' ? 1.7 * Math.exp(-t * 3) : 0) + Math.sin(time * 3) * 0.05;
    const [ex, ey, ez] = HANGS.ear;
    puts('cannon-ear', hung(head, [ex, -ey, ez], PIVOTS.ear, rotation(0, -flap)));
    puts('cannon-ear', hung(head, [ex, ey, ez], PIVOTS.ear, rotation(0, flap), scaling(1, -1, 1)));
    puts(ready ? 'cannon-eyes-go' : 'cannon-eyes-hot', chain(head, translation(...EYES)));
    r.cut = false;
  }

  /** Where somebody will come down: for whoever is in it the way there as well. */
  private shows(r: Renderer): void {
    const { game, cannon } = this;
    const { shot, goal, does, x, y } = cannon;
    const { world, time, me, bout } = game;
    const look = world.model('arms-target').h;
    const lies = (tx: number, ty: number, k: number, big: number): void =>
      ring(r, look, [tx, ty, world.height(tx, ty)], k, time, big);
    if (shot && !shot.goal.p) {
      const k = 1 - cannon.left / shot.takes;
      lies(shot.x, shot.y, 0.4 + k * 0.6, RING.big);
    }
    if (does !== 'holds' || !goal || cannon.who !== game.vehicles.indexOf(me)) return;
    const far = Math.hypot(goal.x - x, goal.y - y);
    if (goal.p) lies(goal.x, goal.y, 1, bout!.arena.homes[0]!.r / 17);
    else lies(goal.x, goal.y, 1, RING.big + far * RING.more);
    if (me.held < 0.2) return;
    const [cx, cy] = [(goal.x - x) / far, (goal.y - y) / far];
    const z = goal.p?.high ?? world.height(goal.x, goal.y);
    for (let i = 0; i < DOTS.n; i++) {
      const k = (i + ((time * DOTS.runs) % 1)) / DOTS.n;
      const on = far * k;
      if (on < CANNON.nose + 20) continue;
      const up = CANNON.hangs + (z - CANNON.hangs) * k + cannon.arc(far) * 4 * (k - sq(k));
      const size = DOTS.size + on * DOTS.more;
      r.cubes.add(x + cx * on, y + cy * on, up, size, cannon.a, 0, M.white, 0.35);
    }
  }
}
