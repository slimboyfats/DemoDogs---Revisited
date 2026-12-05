import { describe, expect, it } from 'vitest';
import { planCamera } from './cam-plan';

/** A closed line through the corners of a rounded rectangle, sampled every 4 px. */
function stadium(w: number, h: number, r: number): { x: number[]; y: number[] } {
  const x: number[] = [];
  const y: number[] = [];
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 4);
    for (let i = 0; i < n; i++) {
      x.push(x0 + ((x1 - x0) * i) / n);
      y.push(y0 + ((y1 - y0) * i) / n);
    }
  };
  const arc = (cx: number, cy: number, a0: number) => {
    const n = Math.max(2, Math.round((r * Math.PI) / 2 / 4));
    for (let i = 0; i < n; i++) {
      const a = a0 + ((Math.PI / 2) * i) / n;
      x.push(cx + Math.cos(a) * r);
      y.push(cy + Math.sin(a) * r);
    }
  };
  line(r, 0, w - r, 0);
  arc(w - r, r, -Math.PI / 2);
  line(w, r, w, h - r);
  arc(w - r, h - r, 0);
  line(w - r, h, r, h);
  arc(r, h - r, Math.PI / 2);
  line(0, h - r, 0, r);
  arc(r, r, Math.PI);
  return { x, y };
}

const off = (a: number, b: number) => {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
};
/** How many samples of a plan the picture is dead still at. */
const still = (p: Float32Array) => {
  let n = 0;
  for (let i = 0; i < p.length; i++) if (off(p[i]!, p[(i + 1) % p.length]!) < 1e-6) n++;
  return n / p.length;
};

describe("the road's rules for the turning view", () => {
  it('holds one way down a straight and turns once for each corner', () => {
    const { x, y } = stadium(1400, 1000, 60);
    const plan = planCamera(x, y);
    expect(plan.turns).toBe(4);
    // the middle of the top straight runs east, and the picture is still most of the lap
    const mid = Math.round((1400 - 120) / 4 / 2);
    expect(off(plan.way[mid]!, 0)).toBeLessThan(0.03);
    expect(still(plan.way)).toBeGreaterThan(0.7);
    // and it never jumps: every step is a small one
    let most = 0;
    for (let i = 0; i < plan.way.length; i++)
      most = Math.max(most, off(plan.way[i]!, plan.way[(i + 1) % plan.way.length]!));
    expect(most).toBeLessThan(0.2);
  });

  it('does not turn at all for a chicane or a kink', () => {
    // a long oval whose top straight wiggles 30 px aside and back
    const { x, y } = stadium(2000, 900, 80);
    const plain = planCamera(x, y);
    for (let i = 60; i < 400; i++) y[i] = y[i]! + 30 * Math.sin(((i - 60) / 340) * Math.PI * 2);
    const wavy = planCamera(x, y);
    expect(wavy.turns).toBe(plain.turns);
    for (let i = 80; i < 380; i += 20) expect(off(wavy.way[i]!, 0)).toBeLessThan(0.08);
  });

  it('drifts round a tight corner, and only eases round a wide one', () => {
    const tight = stadium(1400, 1000, 44);
    const wide = stadium(2400, 2000, 420);
    const a = planCamera(tight.x, tight.y);
    const b = planCamera(wide.x, wide.y);
    expect(a.drifts).toBe(4);
    expect(Math.max(...a.drift)).toBeGreaterThan(0.5);
    expect(b.drifts).toBe(0);
    expect(Math.max(...b.drift)).toBe(0);
    // the drift swings a little past the way it ends on
    const end = a.way[Math.round((1400 - 88) / 4 + 17 + (1000 - 88) / 8)]!;
    let past = 0;
    for (let i = Math.round((1400 - 88) / 4) - 30; i < (1400 - 88) / 4 + 80; i++)
      past = Math.max(past, a.way[i]! - end);
    expect(past).toBeGreaterThan(0.03);
    expect(past).toBeLessThan(0.3);
  });

  it('a ring with no straight is taken in a few turns with holds between', () => {
    const rx: number[] = [];
    const ry: number[] = [];
    for (let i = 0; i < 900; i++) {
      rx.push(Math.cos((i / 900) * Math.PI * 2) * 573);
      ry.push(Math.sin((i / 900) * Math.PI * 2) * 573);
    }
    const p = planCamera(rx, ry);
    expect(p.turns).toBeGreaterThanOrEqual(3);
    expect(p.turns).toBeLessThanOrEqual(12);
    // and the picture is never far off the road's way
    for (let i = 0; i < 900; i += 10)
      expect(off(p.way[i]!, (i / 900) * Math.PI * 2 + Math.PI / 2)).toBeLessThan(1.3);
  });
});
