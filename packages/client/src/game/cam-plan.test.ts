import { describe, expect, it } from 'vitest';
import { planCamera, RoadCam } from './cam-plan';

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
/** A car driven round the line at `speed` px/s for a lap, the camera stepped 60 times a second. */
function drive(x: number[], y: number[], speed = 130, pace = 3) {
  const cam = new RoadCam(planCamera(x, y));
  cam.pace = pace;
  let mix = 0;
  let holds = 0;
  const N = x.length;
  const ways: number[] = [];
  const at: number[] = [];
  const outs: number[] = [];
  let blur = 0;
  let out = 0;
  let most = 0;
  let still = 0;
  let was = cam.snap(0);
  for (let d = 0; d < N * 4; d += speed / 60) {
    const i = Math.floor(d / 4) % N;
    const j = (i + 3) % N;
    const h = Math.atan2(y[j]! - y[i]!, x[j]! - x[i]!);
    const way = cam.step(i, Math.cos(h) * speed, Math.sin(h) * speed, 1 / 60);
    if (way === was) still++;
    most = Math.max(most, Math.abs(way - was));
    was = way;
    ways.push(way);
    at.push(i);
    outs.push(cam.out);
    blur = Math.max(blur, cam.blur);
    mix = Math.max(mix, cam.mix);
    if (cam.hold) holds++;
    out = Math.max(out, cam.out);
  }
  /** The way held when the car was last at sample `i`. */
  const when = (i: number) => ways[at.lastIndexOf(i)]!;
  const outAt = (i: number) => outs[at.lastIndexOf(i)]!;
  return { cam, ways, when, outAt, mix, holds, blur, out, most, still: still / ways.length };
}

describe("the road's rules for the turning view", () => {
  it('holds one way down a straight and turns once for each corner', () => {
    const { x, y } = stadium(1400, 1000, 60);
    const plan = planCamera(x, y);
    expect(plan.turns).toBe(4);
    expect(plan.ways.length).toBe(4);
    const run = drive(x, y);
    // the middle of the top straight runs east, and the picture is still most of the lap
    const mid = Math.round((1400 - 120) / 4 / 2);
    expect(off(run.when(mid), 0)).toBeLessThan(0.03);
    expect(run.still).toBeGreaterThan(0.85);
    // and it never jumps: every tick's step is a small one
    expect(run.most).toBeLessThan(0.12);
    // it pulls back for the turns and is back in on the straights
    expect(run.out).toBeGreaterThan(0.8);
    expect(run.outAt(mid)).toBeLessThan(0.05);
  });

  it('does not turn at all for a chicane or a kink', () => {
    // a long oval whose top straight wiggles 30 px aside and back
    const { x, y } = stadium(2000, 900, 80);
    const plain = planCamera(x, y);
    for (let i = 60; i < 400; i++) y[i] = y[i]! + 30 * Math.sin(((i - 60) / 340) * Math.PI * 2);
    const wavy = planCamera(x, y);
    expect(wavy.turns).toBe(plain.turns);
    const run = drive(x, y);
    for (let i = 80; i < 380; i += 20) expect(off(run.when(i), 0)).toBeLessThan(0.08);
  });

  it('drifts round a tight corner, and only eases round a wide one', () => {
    const tight = stadium(1400, 1000, 44);
    const wide = stadium(2400, 2000, 420);
    const a = planCamera(tight.x, tight.y);
    const b = planCamera(wide.x, wide.y);
    expect(a.drifts).toBe(4);
    expect(b.drifts).toBe(0);
    const fast = drive(tight.x, tight.y);
    const slow = drive(wide.x, wide.y);
    expect(fast.blur).toBeGreaterThan(0.5);
    expect(slow.blur).toBe(0);
    // the drift swings a little past the way it ends on (the first corner turns to the south)
    let past = 0;
    for (const w of fast.ways.slice(0, fast.ways.length / 3))
      past = Math.max(past, w - Math.PI / 2);
    expect(past).toBeGreaterThan(0.03);
    expect(past).toBeLessThan(0.3);
  });

  it('waits for the car: a turn starts when the car has come round, or the bend is over', () => {
    const { x, y } = stadium(1400, 1000, 120);
    const cam = new RoadCam(planCamera(x, y));
    const corner = Math.round((1400 - 240) / 4);
    cam.snap(corner - 40);
    // into the bend but still going east: the picture holds, and pulls back
    for (let k = 0; k < 60; k++) cam.step(corner + 12, 130, 0, 1 / 60);
    expect(cam.moving).toBe(false);
    expect(off(cam.way, 0)).toBeLessThan(0.03);
    expect(cam.out).toBeGreaterThan(0.8);
    // a car standing in the bend, pointing anywhere, moves nothing
    for (let k = 0; k < 30; k++) cam.step(corner + 12, 0, 20, 1 / 60);
    expect(cam.moving).toBe(false);
    // the car comes round to the south: one short turn on the clock, wherever the car is
    for (let k = 0; k < 100; k++) cam.step(corner + 14, 30, 126, 1 / 60);
    expect(cam.moving).toBe(false);
    expect(off(cam.way, Math.PI / 2)).toBeLessThan(0.03);
    // and past the bend's end it turns whatever the car does
    cam.snap(corner - 40);
    for (let k = 0; k < 100; k++) cam.step(corner + 90, 130, 0, 1 / 60);
    expect(off(cam.way, Math.PI / 2)).toBeLessThan(0.03);
  });

  it('turns slower at a slower pace, with no swing past and no blur', () => {
    const { x, y } = stadium(1400, 1000, 44);
    const quick = drive(x, y, 130, 3);
    const slow = drive(x, y, 130, 1);
    expect(slow.most).toBeLessThan(quick.most * 0.5);
    expect(slow.blur).toBe(0);
    let past = 0;
    for (const w of slow.ways.slice(0, slow.ways.length / 3))
      past = Math.max(past, w - Math.PI / 2);
    expect(past).toBeLessThan(0.03);
    expect(slow.still).toBeGreaterThan(0.6);
  });

  it('a cut never turns the picture: it keeps a frame, jumps and dissolves', () => {
    const { x, y } = stadium(1400, 1000, 60);
    const run = drive(x, y, 130, 0);
    // every tick the way is one of the four held, never between two
    for (const w of run.ways) {
      const q = w / (Math.PI / 2);
      expect(Math.abs(q - Math.round(q))).toBeLessThan(0.04);
    }
    expect(run.holds).toBeGreaterThanOrEqual(4 * 2);
    expect(run.mix).toBeGreaterThan(0.9);
    expect(run.cam.mix).toBe(0);
    expect(run.out).toBe(0);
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
    const run = drive(rx, ry);
    for (let i = 0; i < 900; i += 10)
      expect(off(run.when(i), (i / 900) * Math.PI * 2 + Math.PI / 2)).toBeLessThan(1.3);
    expect(run.still).toBeGreaterThan(0.6);
  });
});
