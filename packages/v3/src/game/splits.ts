import type { Half, Way } from '../engine/cleave';
import { sq } from '../engine/exact';
import { about, chain, translation, type Mat4 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { COARSE } from '../engine/shaped';
import { sent, spent } from '../engine/spent';
import type { Pool } from '../work/pool';
import { bearsOf, type Solid } from '../world/solid';
import type { Game } from './game';
import type { Piece } from './pieces';
import type { Vehicle } from './vehicle';

/** How the two halves of a thing fall open: how fast they begin to tip over, a second, and how much faster
 * with each second; how fast their feet go out to the side, and on with whoever split it, of their speed,
 * and how soon that stops. They lie there until the rules have it come down too, for so long at the most. */
const HALVES = { tips: 2.2, more: 9, out: 60, on: 0.42, stops: 1.6, lies: 1.3 } as const;
/** One that comes down on something that stands beside it leans on that: of so many of its blocks it is asked
 * whether they are in there by then, every so many seconds of its way, and what is lower is not in the way. */
const LEANS = { asks: 90, every: 0.045, high: 24 } as const;
/** Before that one is not asked again whether it will come down, in seconds. */
const AGAIN = 0.08;
/** What one goes to in the end: so many big cubes, so big, and how fast they fly. */
const CUBES = { n: 16, size: [6, 11], life: [0.45, 0.8], up: [60, 170], out: 130 } as const;

/** One half on its way. */
interface Falls {
  readonly s: Solid;
  readonly h: Handle;
  readonly half: Half;
  /** Where it was in the world as a part of the whole. */
  readonly m: Mat4;
  /** The way through it, and which side of that this one goes to. */
  readonly c: number;
  readonly d: number;
  readonly side: number;
  /** Where the edge is that it tips over, and how fast that goes. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly fall: number;
  readonly since: number;
  /** After how many seconds it lies on the ground, or leans on something. */
  lies: number;
  down: boolean;
  /** What comes down in its place for the rules, once that does. */
  part: Piece | null;
}

/**
 * What one sees of it when something big is smashed. The rules have all of it stand until nobody is in there
 * any more, and then what is over the hole comes down in one piece (engine/breaking.ts). Whoever drives is
 * long past by then and never saw it. So it splits in two along their way the moment they go in, as a log
 * does under an axe, and falls open to both sides like a doll's house, with all the rooms in it. It is looks
 * alone: what there is to get, and when, and what is in the way, goes by the rules as ever.
 */
export class Splits {
  /** `?burst=none`: without. */
  on = true;
  private readonly all: Falls[] = [];
  private asked = new WeakMap<Solid, number>();
  private readonly turn: Mat4 = new Float32Array(16);

  constructor(
    private readonly game: Game,
    private readonly r: Renderer,
    private readonly pool: Pool,
  ) {}

  clear(): void {
    for (const f of this.all) this.frees(f);
    this.all.length = 0;
    // (the clock begins anew)
    this.asked = new WeakMap();
  }

  /** Somebody has just gone in through a wall of it. */
  enters(v: Vehicle, s: Solid, wide: number, top: number): void {
    const { game, asked } = this;
    const { x, y, speed } = v;
    if (!this.on || !game.bout || s.open || !s.model.kind.hollow || speed < 60) return;
    if (game.time < (asked.get(s) ?? 0) || !game.fx.seen(s.x, s.y)) return;
    asked.set(s, game.time + AGAIN);
    const { m, vol, model } = s;
    const { scale, kind } = model;
    const [c, d] = [v.vx / speed, v.vy / speed];
    const at = s.local(x, y, v.z + 2);
    const way: Way = {
      x: at[0]!,
      y: at[1]!,
      a: (m[0]! * c + m[1]! * d) / scale,
      b: (m[4]! * c + m[5]! * d) / scale,
      wide: wide / scale,
      low: at[2]!,
      high: at[2]! + (top - 2) / scale,
    };
    const size = [vol.sx, vol.sy, vol.sz] as const;
    const bears = kind.glass ? 1e-3 : bearsOf(s);
    this.pool.do(
      { kind: 'cleave', cells: vol.cells.slice(), size, way, bears },
      ({ cleft }) => {
        if (!cleft) return;
        const late = s.gone || s.open || s.vol !== vol;
        // (or nobody is in there any more, and it stood that)
        if (late || (game.time > s.prop && !s.weak)) {
          sent(cleft.stump, ...cleft.halves.map((h) => h?.mesh));
          return;
        }
        game.mender.opens(s, cleft.level, { mesh: cleft.stump, rough: null });
        cleft.halves.forEach((half, i) => {
          if (half) this.tips(s, half, way, i ? -1 : 1, cleft.level, c, d, speed);
        });
      },
      () => -Infinity,
    );
  }

  /** It stands after all, as one cannot be quite sure of that beforehand: all that is left of it is there
   * again. */
  stands(s: Solid): void {
    const { vol } = s;
    const size = [vol.sx, vol.sy, vol.sz] as const;
    const coarse = s.rough ? COARSE : 0;
    const looks = { root: 'floor', coarse, crumb: 0, bears: 0, propped: false, under: 0 } as const;
    this.pool.do(
      { kind: 'settle', cells: vol.cells.slice(), size, ...looks },
      (done) => {
        sent(...done.bits.map((b) => b.mesh));
        if (s.open && !s.gone && s.vol === vol) this.game.mender.opens(s, 0, done);
        else sent(done.mesh, done.rough);
      },
      () => -Infinity,
    );
  }

  private tips(
    s: Solid,
    half: Half,
    way: Way,
    side: number,
    level: number,
    c: number,
    d: number,
    speed: number,
  ): void {
    const { m } = s;
    const h = this.r.upload(half.mesh, PASS.picture | PASS.sun);
    sent(half.mesh);
    // the edge it tips over, beside the middle of it
    const [mx, my] = [half.at[0] + half.middle[0] - way.x, half.at[1] + half.middle[1] - way.y];
    const along = mx * way.a + my * way.b;
    const px = way.x + way.a * along - way.b * side * half.foot;
    const py = way.y + way.b * along + way.a * side * half.foot;
    const { out, on, tips, more } = HALVES;
    const f: Falls = {
      s,
      h,
      half,
      m: chain(m, translation(...half.at)),
      ...{ c, d, side },
      x: m[0]! * px + m[4]! * py + m[12]!,
      y: m[1]! * px + m[5]! * py + m[13]!,
      z: m[10]! * level + m[14]!,
      vx: -d * side * out + c * speed * on,
      vy: c * side * out + d * speed * on,
      fall: this.game.world.air.fall,
      since: this.game.time,
      lies: (Math.sqrt(sq(tips) + 2 * more * half.lies) - tips) / more,
      down: false,
      part: null,
    };
    f.lies = this.leans(f);
    this.all.push(f);
  }

  /** After how many seconds one is down, or has something else that stands in its way. */
  private leans(f: Falls): number {
    const { s, half, lies } = f;
    const { asks, every, high } = LEANS;
    const beside: Solid[] = [];
    this.game.world.near(s.x, s.y, s.reach * 1.6, (o) => {
      const { hold } = o.model.kind;
      if (o === s || o.gone || o.open || hold === 'none' || hold === 'soft') return;
      if (o.top > s.m[14]! + high) beside.push(o);
    });
    if (!beside.length) return lies;
    const { cells, size } = half;
    const some: number[] = [];
    const by = Math.max(1, Math.floor(half.count / asks));
    let n = 0;
    for (const [i, m] of cells.entries()) if (m && n++ % by === 0) some.push(i);
    for (let t = 0; t < lies; t += every) {
      const m = this.at(f, t);
      for (const i of some) {
        const [x, y, z] = placed(m, size, i);
        if (beside.some((o) => o.at(x, y, z))) return t;
      }
    }
    return lies;
  }

  /** For the rules a part of it comes away now, that is seen as those halves; or a part of that. */
  falls(from: Solid, p: Piece): void {
    if (!from.open && !(from as Partial<Piece>).unseen) return;
    p.unseen = true;
    for (const f of this.all) if (f.s === from && (!f.part || f.part.bulk < p.bulk)) f.part = p;
  }

  /** What is only there to be looked at goes in steps twice as long. */
  step(): void {
    const { all, game } = this;
    let k = 0;
    for (const f of all) {
      const t = game.time - f.since;
      if (!f.down && t >= f.lies) {
        f.down = true;
        this.thuds(f);
      }
      const over = f.part ? f.part.gone : f.s.gone || !f.s.open;
      if (f.down && (over || t > HALVES.lies)) {
        this.bursts(f);
        this.frees(f);
      } else all[k++] = f;
    }
    all.length = k;
  }

  /** Where one is so many seconds after it began. */
  private at(f: Falls, now = Math.max(0, this.game.time - f.since)): Mat4 {
    const t = Math.min(f.lies, now);
    const a = -f.side * (HALVES.tips * t + (HALVES.more * t * t) / 2);
    const gone = (1 - Math.exp(-HALVES.stops * t)) / HALVES.stops;
    const [x, y] = [f.x + f.vx * gone, f.y + f.vy * gone];
    const z = Math.max(this.game.world.height(x, y), f.z - (f.fall * now * now) / 2);
    // turned about the way through it
    const turn = about(f.c, f.d, 0, a, this.turn);
    return chain(translation(x, y, z), turn, translation(-f.x, -f.y, -f.z), f.m);
  }

  /** It is down. */
  private thuds(f: Falls): void {
    const { fx } = this.game;
    const m = this.at(f);
    for (let i = 0; i < 4; i++) {
      const [x, y, z, stuff] = this.cell(f, m);
      if (stuff) fx.dust(x, y, z * 0.2, stuff, 10);
    }
    fx.jolt(f.x, f.y, 2);
  }

  /** It goes to pieces where it lies: a few big cubes. */
  private bursts(f: Falls): void {
    const { fx, chance } = this.game;
    const m = this.at(f);
    const roll = (): number => chance.call(this.game);
    const [mx, my, mz] = f.half.middle;
    const cx = m[0]! * mx + m[4]! * my + m[8]! * mz + m[12]!;
    const cy = m[1]! * mx + m[5]! * my + m[9]! * mz + m[13]!;
    const { n, size, life, up, out } = CUBES;
    for (let i = 0; i < n; i++) {
      const [x, y, z, stuff] = this.cell(f, m);
      if (!stuff) continue;
      const far = Math.hypot(x - cx, y - cy) || 1;
      fx.cubes.add({
        ...{ x, y, z },
        vx: ((x - cx) / far) * out * (0.4 + roll()),
        vy: ((y - cy) / far) * out * (0.4 + roll()),
        vz: up[0] + (up[1] - up[0]) * roll(),
        size: size[0] + (size[1] - size[0]) * roll(),
        life: life[0] + (life[1] - life[0]) * roll(),
        m: stuff,
        fall: 300,
      });
    }
  }

  /** Where one of its cells is, whichever, and what that is made of. */
  private cell({ half }: Falls, m: Mat4): readonly [number, number, number, number] {
    const { cells, size } = half;
    for (let i = 0; i < 40; i++) {
      const at = Math.floor(this.game.chance() * cells.length);
      const stuff = cells[at];
      if (!stuff) continue;
      return [...placed(m, size, at), stuff];
    }
    return [0, 0, 0, 0];
  }

  private frees({ h, half }: Falls): void {
    this.r.release(h);
    spent(half.cells);
  }

  draw(): void {
    const { r } = this;
    for (const f of this.all) {
      const m = this.at(f);
      const [a, b, c] = f.half.middle;
      const x = m[0]! * a + m[4]! * b + m[8]! * c + m[12]!;
      const y = m[1]! * a + m[5]! * b + m[9]! * c + m[13]!;
      r.cut = r.before(x, y, f.h.reach * f.s.model.scale);
      r.draw(f.h, m);
    }
    r.cut = false;
  }
}

/** Where in the world the middle of one of its cells is, by its number. */
function placed(m: Mat4, [sx, sy]: Half['size'], i: number): [number, number, number] {
  const a = (i % sx) + 0.5;
  const b = (Math.floor(i / sx) % sy) + 0.5;
  const c = Math.floor(i / sx / sy) + 0.5;
  return [
    m[0]! * a + m[4]! * b + m[8]! * c + m[12]!,
    m[1]! * a + m[5]! * b + m[9]! * c + m[13]!,
    m[2]! * a + m[6]! * b + m[10]! * c + m[14]!,
  ];
}
