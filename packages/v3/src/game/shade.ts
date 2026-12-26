import type { Renderer } from '../engine/renderer';
import type { Vehicle } from './vehicle';

/** The shade right under a vehicle: up to how high over the ground there is any, how much light is left
 * in it, how big it is beside the hull, and how softly it ends. In an arena it is a firm one, so that
 * what drives stands off any ground, and one sees over what place somebody flies. */
const FAINT = { high: 60, dark: 0.42, big: 0.8, soft: 6 } as const;
const FIRM = { high: 240, dark: 0.26, big: 0.96, soft: 5 } as const;

/** It is dark under a vehicle: the darker, the nearer it is to the ground, which is so high there. */
export function shades(r: Renderer, v: Vehicle, floor: number, firm: boolean): void {
  const up = Math.max(v.z - floor, 0);
  const { high, dark, big, soft } = firm ? FIRM : FAINT;
  if (up > high) return;
  const { long, wide } = v.spec.hull;
  const k = up / high;
  const [w, much] = [wide * big * 0.9, dark + (1 - dark) * k];
  r.pools.shade(v.x, v.y, floor + 0.15, v.a, long * big, w, soft + 24 * k, much);
}
