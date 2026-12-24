import type { Effects } from './effects';

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;
const some = (fx: Effects): number => fx.cubes.roll();

/** Something as heavy as a house rolls over the ground: what that is made of (`m`) flies up behind it,
 * on both sides, `wide` off its middle. */
export function churns(
  fx: Effects,
  x: number,
  y: number,
  wide: number,
  m: number,
  vx: number,
  vy: number,
): void {
  const speed = Math.hypot(vx, vy) || 1;
  const [c, s] = [vx / speed, vy / speed];
  const much = Math.min(1, speed / 480);
  for (let i = 0; i < 3; i++) {
    const side = i % 2 ? 1 : -1;
    const off = side * wide * (0.5 + some(fx) * 0.6);
    const soft = i === 2;
    fx.cubes.add({
      x: x - s * off - c * 18,
      y: y + c * off - s * 18,
      z: 4 + some(fx) * 6,
      vx: vx * (0.1 + some(fx) * 0.3) - s * side * 90 * some(fx) + half(fx) * 60,
      vy: vy * (0.1 + some(fx) * 0.3) + c * side * 90 * some(fx) + half(fx) * 60,
      vz: (soft ? 20 : 70) + some(fx) * 150 * much,
      size: soft ? 16 + some(fx) * 18 : 3.5 + some(fx) * some(fx) * 9,
      life: 0.5 + some(fx) * 0.6,
      m,
      fall: soft ? 0 : 300,
      drag: soft ? 1.6 : 0.2,
      from: soft ? 0.4 : 1,
      ...(soft ? { soft: 0.5 } : {}),
    });
  }
}
