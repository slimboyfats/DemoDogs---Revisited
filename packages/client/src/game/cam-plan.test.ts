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

describe("the road's plan for the turning view", () => {
  const { x, y } = stadium(900, 600, 60);
  const plan = planCamera(x, y);

  it('holds one way down a straight', () => {
    // the middle of the top straight runs east, and for a long way either side nothing changes
    const mid = Math.round((900 - 120) / 4 / 2);
    expect(off(plan[mid]!, 0)).toBeLessThan(0.03);
    for (let k = -50; k <= 50; k++) expect(plan[mid + k]).toBeCloseTo(plan[mid]!, 5);
  });

  it('turns once through a bend, eased, and never jumps', () => {
    let most = 0;
    for (let i = 0; i < plan.length; i++)
      most = Math.max(most, off(plan[i]!, plan[(i + 1) % plan.length]!));
    // a quarter turn over a 60 px corner and its lead: a few hundredths of a turn a sample
    expect(most).toBeLessThan(0.12);
    expect(most).toBeGreaterThan(0.02);
    // after the first corner the road runs south
    const south = Math.round((900 - 120) / 4 + (60 * Math.PI) / 2 / 4 + (600 - 120) / 4 / 2);
    expect(off(plan[south]!, Math.PI / 2)).toBeLessThan(0.03);
  });

  it('a tight bend turns faster by the car than a wide one', () => {
    const rate = (r: number) => {
      const s = stadium(1400, 1100, r);
      const p = planCamera(s.x, s.y);
      let m = 0;
      for (let i = 0; i < p.length; i++) m = Math.max(m, off(p[i]!, p[(i + 1) % p.length]!));
      return m;
    };
    expect(rate(40)).toBeGreaterThan(rate(260) * 1.5);
  });

  it('a ring with no straight still has a way everywhere', () => {
    const rx: number[] = [];
    const ry: number[] = [];
    for (let i = 0; i < 400; i++) {
      rx.push(Math.cos((i / 400) * Math.PI * 2) * 255);
      ry.push(Math.sin((i / 400) * Math.PI * 2) * 255);
    }
    const p = planCamera(rx, ry);
    for (let i = 0; i < 400; i += 25)
      expect(off(p[i]!, (i / 400) * Math.PI * 2 + Math.PI / 2)).toBeLessThan(0.2);
  });

  it('never strays far from the way the road goes, through bends one way and then the other', () => {
    // a wavy ring: five bends out and five back in, no straight between them
    const wx: number[] = [];
    const wy: number[] = [];
    const n = 700;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const r = 420 + 110 * Math.sin(5 * t);
      wx.push(Math.cos(t) * r);
      wy.push(Math.sin(t) * r);
    }
    const p = planCamera(wx, wy);
    for (let i = 0; i < n; i++) {
      const j = (i + 14) % n;
      const road = Math.atan2(wy[j]! - wy[i]!, wx[j]! - wx[i]!);
      expect(off(p[i]!, road)).toBeLessThan(0.5);
    }
  });

  it('a long gentle curve is followed, not held as a straight', () => {
    // a ring so wide it hardly bends anywhere: the plan still goes all the way round with it
    const gx: number[] = [];
    const gy: number[] = [];
    const n = 1500;
    for (let i = 0; i < n; i++) {
      gx.push(Math.cos((i / n) * Math.PI * 2) * 955);
      gy.push(Math.sin((i / n) * Math.PI * 2) * 955);
    }
    const p = planCamera(gx, gy);
    for (let i = 0; i < n; i += 50)
      expect(off(p[i]!, (i / n) * Math.PI * 2 + Math.PI / 2)).toBeLessThan(0.2);
  });
});
