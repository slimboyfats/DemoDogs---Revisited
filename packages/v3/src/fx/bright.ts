import { M } from '../engine/materials';
import type { Effects } from './effects';

/**
 * What goes up in an arena. There one has to see past it at once, as three of four times it is somebody
 * else's business: a white flash, a ball of white and gold that stands for a moment, a ring that runs out
 * over the ground, a little pale smoke, and that is it. Nothing of it turns red or black: a heap of dark
 * cubes on a bright ground was what one saw first in the whole picture, and it hid whoever came out of it.
 */
const BRIGHT = {
  /** How big the ball is, in the blast's own size, and of how many lumps. */
  ball: 2.3,
  lumps: 8,
  /** For how many seconds it stands there, and by when it would be soot. */
  life: 0.36,
  more: 0.12,
  cools: 1.05,
  /** How big one is that is nobody's business here, beside one that is. */
  least: 0.42,
  smoke: 3,
  clods: 9,
  sparks: 9,
} as const;

/** `r` is how big it is, `earth` what the ground is made of there and `dust` what dust off that is, `much`
 * how much it matters to whoever drives here, 0 to 1 (game/matters.ts). */
export function goesUp(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  r: number,
  earth: number,
  dust: number,
  much: number,
): void {
  const { cubes } = fx;
  const p = (): number => cubes.roll();
  // where a lot goes up at once there is less of each
  const calm = fx.calms(much);
  const wide = r * (BRIGHT.least + (1 - BRIGHT.least) * much) * (0.7 + 0.3 * calm);
  const big = Math.sqrt(wide / 17);
  // water puts the fire out
  const wet = earth === M.foam;
  cubes.push(x, y, z, r * 5, 210 * (r / 17));
  fx.star(x, y, z + wide * 0.7, wide, Math.round(4 + 6 * much * calm));
  fx.ring(x, y, z, wide * 6.6, 0.25 + 0.6 * much * calm, much < 0.8);
  fx.glow(x, y, z + wide * 0.8, wide * 3.4, 0.45 * much, 0.3);

  const ball = wide * BRIGHT.ball;
  const lumps = Math.round(BRIGHT.lumps * (0.5 + 0.5 * calm));
  const round = p() * 6.3;
  for (let i = 0; i < lumps; i++) {
    // the first right on top, the others round about it lower and lower
    const up = 1 - ((i + 0.3) / lumps) * 0.98;
    const a = round + i * 2.39996;
    const flat = Math.sqrt(1 - up * up);
    const far = i % 3 ? 0.55 + p() * 0.14 : 0.2 + p() * 0.2;
    const [ox, oy, oz] = [Math.cos(a) * flat * far, Math.sin(a) * flat * far, up * far];
    cubes.add(
      {
        x: x + ox * ball * 0.3,
        y: y + oy * ball * 0.3,
        z: z + 3 + oz * ball * 0.3,
        vx: ox * ball * 11,
        vy: oy * ball * 11,
        vz: oz * ball * 12,
        size: ball * (0.86 + p() * 0.2 - far * 0.2),
        life: BRIGHT.life + p() * BRIGHT.more + up * 0.08,
        m: M.foam,
        drag: 9,
        from: 0.6,
        ...(wet ? {} : { burnt: 0.02 + up * 0.14 + p() * 0.06, cools: BRIGHT.cools }),
        puff: 1,
      },
      true,
    );
  }
  // where it was a little smoke goes up, as light as the dust there is
  const smoke = Math.round(BRIGHT.smoke * much * calm);
  for (let i = 0; i < smoke; i++) {
    const a = round + (i / smoke) * Math.PI * 2;
    const off = wide * (0.5 + p() * 0.7);
    cubes.add(
      {
        x: x + Math.cos(a) * off,
        y: y + Math.sin(a) * off,
        z: z + wide * (0.6 + p() * 0.8),
        vx: Math.cos(a) * 34,
        vy: Math.sin(a) * 34,
        vz: 70 + p() * 50,
        size: wide * (0.6 + p() * 0.3),
        life: 0.26 + p() * 0.16,
        m: M.foam,
        drag: 1.6,
        from: 0.5,
        wait: 0.2 + p() * 0.08,
        puff: 0.5,
      },
      true,
    );
  }
  // sparks that fly off in low arcs, and a few clods of what it stood on
  const sparks = wet ? 0 : Math.round(BRIGHT.sparks * much * calm);
  for (let i = 0; i < sparks; i++) {
    const a = ((i + p() * 0.8) / sparks) * Math.PI * 2;
    const v = (170 + p() * 150) * big;
    cubes.add({
      x,
      y,
      z: z + wide * 0.5,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      vz: (110 + p() * 120) * big,
      size: (3.6 + p() * 2.2) * big,
      life: 0.42 + p() * 0.2,
      m: i % 3 ? M.fireGold : M.fireHot,
      fall: 300,
      drag: 0.6,
      glow: 0.5,
    });
  }
  const clods = Math.round(BRIGHT.clods * much * calm);
  for (let i = 0; i < clods; i++) {
    const a = p() * Math.PI * 2;
    const v = (60 + p() * 120) * big;
    cubes.add({
      x: x + Math.cos(a) * wide * 0.5,
      y: y + Math.sin(a) * wide * 0.5,
      z: z + 3,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      vz: (110 + p() * 110) * big,
      size: 2 + p() * 2.4,
      life: 0.45 + p() * 0.25,
      m: i % 2 ? dust : earth,
      fall: 320,
    });
  }
}
