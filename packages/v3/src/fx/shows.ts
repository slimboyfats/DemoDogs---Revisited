import { M } from '../engine/materials';
import type { Effects } from './effects';

/** One rocket of a box of fireworks: where it is, how it flies, and what colour it bursts in. */
interface Shell {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  /** How many seconds it still waits, and then: for how long it has flown, up to `long`. */
  wait: number;
  t: number;
  readonly long: number;
  readonly m: number;
}

/** How many are in a box, how long after each other they go up, how fast they climb and for how long:
 * they burst low, or it would be over the edge of the picture. */
const SHELLS = { n: 7, every: 0.17, climbs: 340, least: 0.26, more: 0.3, aside: 150 } as const;
/** Of how many sparks each is a ball as it bursts, and how fast those fly. */
const STAR = { n: 58, out: 215 } as const;
/** How many are up there at once at the most. */
const MOST = 34;
const COLOURS = [M.kerbRed, M.yellow, M.sky, M.lime, M.pink, M.white, M.orange, M.purple] as const;
/** How far and how much each lights up all about it as it bursts, and for how long: by day a bigger light than
 * that has a third of the sky white behind whoever has won. */
const LIGHTS = { size: 84, much: 0.45, life: 0.24 } as const;
/** In the middle of a round fewer go up, of fewer sparks, and white and gold: blocks one can have are of all
 * the other colours. And they are only sparks: with all that light each of them, one after another, had a third
 * of the picture white, and whoever drives in it. */
const BRIEF = {
  ...{ n: 4, sparks: 26, colours: [M.fireGold, M.fireGold, M.white] },
  light: { size: 66, much: 0.4, life: 0.16 },
} as const;

/**
 * Fireworks: a box that was full of them is gone, and now they go up out of it, one after another,
 * and each bursts in a colour of its own. They are only there to be looked at, and hurt nobody.
 */
export class Shows {
  private readonly shells: Shell[] = [];

  constructor(
    private readonly fx: Effects,
    /** One of them bursts there. */
    private readonly bursts: (x: number, y: number) => void,
  ) {}

  clear(): void {
    this.shells.length = 0;
  }

  /** A box of them goes off there. */
  lets(x: number, y: number, z: number): void {
    const { fx, shells } = this;
    const { every, least, more, aside } = SHELLS;
    const [n, looks] = fx.brief(x, y) ? [BRIEF.n, BRIEF.colours] : [SHELLS.n, COLOURS];
    for (let i = 0; i < n && shells.length < MOST; i++)
      shells.push({
        x,
        y,
        z,
        vx: (fx.cubes.roll() - 0.5) * aside * 2,
        vy: (fx.cubes.roll() - 0.5) * aside * 2,
        wait: (i + fx.cubes.roll() * 0.7) * every,
        t: 0,
        long: least + fx.cubes.roll() * more,
        m: looks[Math.floor(fx.cubes.roll() * looks.length)]!,
      });
  }

  step(dt: number): void {
    const { fx, shells } = this;
    let k = 0;
    for (const s of shells) {
      if (s.wait > 0) {
        s.wait -= dt;
        shells[k++] = s;
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += SHELLS.climbs * dt;
      s.t += dt;
      if (s.t < s.long) {
        this.climbs(s);
        shells[k++] = s;
      } else if (fx.seen(s.x, s.y)) this.opens(s);
    }
    shells.length = k;
  }

  /** It leaves a tail of sparks as it goes up. */
  private climbs({ x, y, z, vx, vy }: Shell): void {
    const { fx } = this;
    if (!fx.seen(x, y)) return;
    fx.cubes.add({
      x,
      y,
      z,
      vx: vx * 0.2,
      vy: vy * 0.2,
      vz: 20,
      size: 5 + fx.cubes.roll() * 4,
      life: 0.3 + fx.cubes.roll() * 0.25,
      m: M.fireGold,
      glow: 0.6,
      fall: 90,
    });
  }

  private opens({ x, y, z, m }: Shell): void {
    const { fx } = this;
    this.bursts(x, y);
    const [n, light] = fx.brief(x, y) ? [BRIEF.sparks, BRIEF.light] : [STAR.n, LIGHTS];
    fx.glow(x, y, z, light.size, light.much, light.life, m);
    for (let i = 0; i < n; i++) {
      // evenly over a ball
      const up = 1 - (2 * i + 1) / n;
      const a = i * 2.39996;
      const flat = Math.sqrt(1 - up * up);
      const v = i % 3 ? STAR.out : STAR.out * 0.5;
      fx.cubes.add({
        x,
        y,
        z,
        vx: Math.cos(a) * flat * v,
        vy: Math.sin(a) * flat * v,
        vz: up * v,
        size: 5.5 + fx.cubes.roll() * 4.5,
        life: 0.6 + fx.cubes.roll() * 0.6,
        m: i % 3 ? m : M.white,
        glow: 0.5,
        drag: 1.9,
        fall: 70,
      });
    }
  }
}
