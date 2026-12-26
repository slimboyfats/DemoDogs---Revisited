import { about } from '../engine/area';
import {
  chain,
  hung,
  identity,
  moved,
  rotation,
  scaling,
  sized,
  translation,
  type Mat4,
} from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { grinds, puffs, steams } from '../fx/heist';
import { FUNNEL, GOLDEN, TURNS } from '../models/heist';
import { sizeOf } from '../models/things';
import { WAY } from '../models/wheel';
import type { Game } from './game';
import { SIZE, WIDE, type Car, type Train } from './rails';
import { ownerOf } from './wheel-look';

/** The arrows on the rails before it: how far apart they lie, how many there are, how far before its
 * nose the first one is, and how big they are beside those of the giant wheel. */
const WAYS = { apart: 92, n: 6, first: 60, big: 0.62 } as const;
/** So many seconds from one puff to the next as it stands there, and as it goes as fast as it can. */
const PUFFS = { stands: 0.42, runs: 0.075 } as const;

/** The world itself. */
const BASE = identity();

/** What there is to be seen of the gold trains. */
export class Look {
  /** What the one being drawn stands on, and where a part of it is: as many as there are of them, not
   * one is made anew for a picture. */
  private readonly on = identity();
  private readonly at = identity();
  /** Until when the chimney of each is quiet, and the clock of the last picture. */
  private readonly quiet = new WeakMap<Train, number>();

  constructor(private readonly game: Game) {}

  draw(r: Renderer, t: Train): void {
    const { world } = this.game;
    const { on, at } = this;
    for (const c of t.cars) {
      // what is all in the tunnel nobody sees
      if (c.s < -c.half - 8 || c.s > t.long + c.half + 8) continue;
      const near = r.knows(about(c.x, c.y, c.half), c.high * 1.5);
      if (!r.sees(c.x, c.y, 0, c.half * 1.6)) continue;
      r.cut = near && r.before(c.x, c.y, c.half);
      const puts = (name: string, m: Mat4): void => {
        const model = world.model(name);
        if (near) r.draw(model.h, m);
        else world.afar(model, model.h, m, c.x, c.y);
      };
      hung(BASE, c.x, c.y, c.z, c.lean, c.pitch, c.a, on);
      puts(`gold-${c.kind}`, moved(sized(on, SIZE, at), c.nook[0], c.nook[1], c.nook[2], at));
      this.wheels(c, puts);
      r.cut = false;
    }
    const [e] = t.cars;
    if (!e || e.kind !== 'engine') return;
    if (t.does === 'runs') this.arrows(r, t, e);
    this.leaves(t, e);
  }

  /** The wheels under the one that stands on `on`. */
  private wheels(c: Car, puts: (name: string, m: Mat4) => void): void {
    const { big, small, gauge } = TURNS;
    const { on, at: m } = this;
    const turns = (name: string, r: number, at: readonly number[]): void => {
      for (const x of at) {
        const along = (x - GOLDEN.long[c.kind] / 2) * SIZE;
        hung(on, along, 0, r * SIZE, 0, (c.spin * big.r) / r, 0, m);
        puts(name, moved(sized(m, SIZE, m), -r, -gauge / 2, -r, m));
      }
    };
    if (c.kind === 'engine') turns('gold-axle', big.r, big.at);
    turns('gold-wheel', small.r, small.at[c.kind]);
  }

  /** Arrows on the rails: this is where it goes. They lie still, and it runs over them. */
  private arrows(r: Renderer, t: Train, e: Car): void {
    const { game } = this;
    const { world } = game;
    const { apart, n, first, big } = WAYS;
    const look = world.model(`wheel-way${ownerOf(game, t.whose)}`).h;
    const nose = e.s + e.half;
    const size = sizeOf('wheel-way') * big;
    const from = Math.ceil((nose + first) / apart) * apart;
    for (let i = 0; i < n; i++) {
      const s = from + i * apart;
      if (s > t.long - 40) return;
      const [x, y] = t.at(s);
      // the furthest are smaller: they grow as it comes nearer
      const k = size * Math.min(1, (nose + first + n * apart - s) / (apart * 2.4));
      r.draw(
        look,
        chain(
          translation(x, y, world.height(x, y) + 0.7),
          rotation(2, e.a),
          scaling(k, k, 1),
          translation(-WAY.long / 2, -WAY.wide / 2, 0),
        ),
      );
    }
  }

  /** Smoke, steam and sparks. */
  private leaves(t: Train, e: Car): void {
    const { fx, time } = this.game;
    if (time < (this.quiet.get(t) ?? 0) || !fx.seen(e.x, e.y)) return;
    if (e.s < -e.half * 0.4 || e.s > t.long) return;
    const { does } = t;
    const hard = does === 'runs' || does === 'leaps' ? 1 : 0.12;
    this.quiet.set(t, time + (hard === 1 ? PUFFS.runs : PUFFS.stands));
    const m = e.frame;
    const at = (x: number, y: number, z: number): [number, number, number] => [
      m[0]! * x + m[4]! * y + m[8]! * z + m[12]!,
      m[1]! * x + m[5]! * y + m[9]! * z + m[13]!,
      m[2]! * x + m[6]! * y + m[10]! * z + m[14]!,
    ];
    const mid = GOLDEN.horns / 2;
    puffs(fx, ...at(FUNNEL.x, mid, FUNNEL.z), hard, e.vx, e.vy);
    const [sx, sy] = at(50, mid, 0);
    if (does === 'waits' || t.t < 1) steams(fx, sx, sy, e.a, WIDE, hard > 0.5 ? 1.5 : 0.6);
    if (does === 'runs' && t.t < 1.1)
      for (const y of [mid - 8, mid + 8])
        for (const x of TURNS.big.at) grinds(fx, ...at(x, y, 0), -t.dx * 90, -t.dy * 90, 2);
    if (does === 'leaps')
      for (const x of [8, 30, 56]) grinds(fx, ...at(x, mid, 0), e.vx * 0.5, e.vy * 0.5, 4);
  }
}
