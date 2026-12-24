import { within, type Area } from '../engine/area';
import { sq } from '../engine/exact';
import { chain, rotation, translation, type Mat4 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { thing } from '../work/shelf';
import type { Vehicle } from './vehicle';

/** How far under a vehicle one has to be to go off, how far beside it it may lie, and how long after
 * it was laid it is awake. */
const UNDER = 9;
const BESIDE = 5;
const WAKES = 0.55;
/** The most that lie about, and for how many seconds: the oldest goes up when one more is laid. */
const MOST = 12;
const LASTS = 26;

export interface Mine {
  readonly x: number;
  readonly y: number;
  z: number;
  readonly by: Vehicle;
  readonly laid: number;
  /** When it goes up by itself, because something beside it did. */
  fuse: number;
}

/** What lies on the road and waits. It does not mind who laid it. */
export class Mines {
  readonly all: Mine[] = [];
  private readonly look: Handle;
  private readonly lamp: Handle;
  private time = 0;

  constructor(r: Renderer) {
    this.look = r.upload(thing('mine').mesh, PASS.picture | PASS.sun);
    this.lamp = r.upload(thing('mine-lamp').mesh, PASS.picture);
  }

  clear(): void {
    this.all.length = this.time = 0;
  }

  lay(x: number, y: number, z: number, by: Vehicle): void {
    if (this.all.length >= MOST) this.all[0]!.fuse = this.time;
    this.all.push({ x, y, z, by, laid: this.time, fuse: this.time + LASTS });
  }

  /** Those that go up now: something is on them, or their time has come. */
  step(
    time: number,
    vehicles: readonly Vehicle[],
    height: (x: number, y: number) => number,
    trips = (m: Mine, v: Vehicle): boolean => this.under(m, v),
  ): Mine[] {
    this.time = time;
    const up: Mine[] = [];
    for (const m of this.all) {
      // the road may have gone from under it
      m.z = Math.min(m.z, Math.max(height(m.x, m.y), m.z - 0.6));
      if (m.fuse <= time || vehicles.some((v) => trips(m, v))) up.push(m);
    }
    for (const m of up) this.all.splice(this.all.indexOf(m), 1);
    return up;
  }

  /** Whether something is on top of one that is awake; what floats on air does not press on it. */
  under(m: Mine, v: Vehicle): boolean {
    if (v.spec.kind === 'hover') return false;
    const [dx, dy] = [m.x - v.x, m.y - v.y];
    if (Math.abs(dx) > 70 || Math.abs(dy) > 70 || !v.alive || v.z > m.z + 14) return false;
    if (this.time - m.laid < WAKES) return false;
    const { long, wide } = v.spec.hull;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    return Math.abs(dx * c + dy * s) < long - UNDER && Math.abs(dy * c - dx * s) < wide + BESIDE;
  }

  /** Those within a blast follow it. */
  shake(x: number, y: number, r: number): void {
    for (const m of this.all)
      if (Math.hypot(m.x - x, m.y - y) < r) m.fuse = Math.min(m.fuse, this.time + 0.12);
  }

  /** How far along the way from one place to another one is hit, 0 to 1. */
  way(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ): { t: number; mine: Mine } | null {
    const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
    const l = dx * dx + dy * dy + dz * dz || 1;
    for (const m of this.all) {
      const t = ((m.x - ax) * dx + (m.y - ay) * dy + (m.z + 3 - az) * dz) / l;
      if (t < 0 || t > 1) continue;
      const far = sq(ax + dx * t - m.x) + sq(ay + dy * t - m.y) + sq(az + dz * t - m.z - 3);
      if (far < 64) return { t, mine: m };
    }
    return null;
  }

  private readonly dot: Mat4 = new Float32Array(16);

  draw(r: Renderer, area: Area): void {
    for (const m of this.all) {
      if (!within(area, m.x, m.y)) continue;
      r.draw(
        this.look,
        chain(translation(m.x, m.y, m.z), rotation(2, m.laid * 7), translation(-8.5, -8.5, 0)),
      );
      const on = this.time - m.laid > WAKES && (this.time * 2.2 + m.laid) % 1 < 0.5;
      if (!on) continue;
      const k = 3.4;
      this.dot.set([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0]);
      this.dot.set([m.x - k / 2, m.y - k / 2, m.z + 6, 1], 12);
      r.draw(this.lamp, this.dot);
    }
  }
}
