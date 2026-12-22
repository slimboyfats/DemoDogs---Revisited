import type { Voxel } from './voxels';

/** A block lying where it came to rest: a thing on the ground still, not yet a mark on it. */
export interface Lying {
  x: number;
  y: number;
  z: number;
  rot: number;
  rgb: number;
  s: number;
}

/** What can knock lying blocks about. */
export interface Kicker {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** How far round its middle it reaches. */
  r: number;
}

/** The most that lie about at once, at full quality; past that the oldest sinks into the ground. */
export const MOST = 900;
/** Anything smaller than this is dust: it is a mark on the ground as soon as it lands. */
export const LEAST = 0.24;
/** Slower than this a car rolls over what lies there without moving it. */
const NUDGE = 45;
/** The most that are knocked up in one tick, so a car ploughing through a heap costs no more. */
const KICKS = 12;

/**
 * The blocks knocked off things, lying where they stopped: real blocks, lit and casting a shadow,
 * that a car sends flying again when it drives through them. The newest are kept.
 */
export class Litter {
  readonly lying: Lying[] = [];
  /** Where the oldest is, once there are as many as may be. */
  private next = 0;

  /** Lay a block to rest. Returns the one that has to go to make room, if any. */
  lay(v: Voxel, most: number): Lying | null {
    const one: Lying = { x: v.x, y: v.y, z: v.z, rot: v.rot, rgb: v.rgb, s: v.s };
    const L = this.lying;
    if (L.length < most) {
      L.push(one);
      return null;
    }
    if (most <= 0) return one;
    this.next %= L.length;
    const old = L[this.next]!;
    L[this.next++] = one;
    return old;
  }

  /** Let the oldest go until no more than `most` lie about (the quality has dropped). */
  trim(most: number, gone: (l: Lying) => void): void {
    const L = this.lying;
    while (L.length > most) {
      this.next %= L.length;
      gone(L[this.next]!);
      L.splice(this.next, 1);
    }
  }

  /** A car driving through: what it meets is thrown up ahead of it and to its sides. */
  kick(k: Kicker, throws: (v: Voxel) => void, roll: () => number): void {
    const speed = Math.hypot(k.vx, k.vy);
    if (speed < NUDGE) return;
    const L = this.lying;
    const rr = k.r * k.r;
    let left = KICKS;
    for (let i = L.length - 1; i >= 0 && left > 0; i--) {
      const l = L[i]!;
      const dx = l.x - k.x;
      const dy = l.y - k.y;
      if (dx * dx + dy * dy > rr) continue;
      left--;
      const d = Math.hypot(dx, dy) || 1;
      const out = speed * (0.15 + 0.25 * roll());
      const on = 0.35 + 0.4 * roll();
      throws({
        x: l.x,
        y: l.y,
        z: l.z + 0.1,
        vx: k.vx * on + (dx / d) * out,
        vy: k.vy * on + (dy / d) * out,
        vz: Math.min(72, 14 + speed * 0.3 * roll()),
        rot: l.rot,
        spin: (roll() - 0.5) * 22,
        rgb: l.rgb,
        s: l.s,
        age: 0,
      });
      L[i] = L[L.length - 1]!;
      L.pop();
    }
  }
}
