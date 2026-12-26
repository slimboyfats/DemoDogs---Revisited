import { beforeEach, describe, expect, it } from 'vitest';
import { EARTH } from '../world/air';
import { turn } from '../world/course';
import { alone } from './testing';
import { idle } from './vehicle';

const stage = alone('bruiser');
const { game } = stage;
const { view } = game;
const chase = view.chase;

/** So many seconds of the picture and of whoever drives, who does nothing. */
function goes(seconds: number, each: () => void = () => undefined): void {
  stage.goes(seconds, () => {
    each();
    return idle();
  });
}

describe('the picture from behind, as whoever drives saw it', () => {
  it('is the one of a moment ago, however it turned since', () => {
    stage.again('bruiser');
    stage.put(stage.me, 0, 700, 0, 200);
    chase.jump();
    const was: number[] = [];
    let turned = 0;
    for (let i = 0; i < 400; i++) {
      const before = chase.a;
      // round to the left, then to the right
      stage.goes(1 / 120, () => ({ ...idle(), gas: 1, steer: i < 200 ? 1 : -1 }));
      turned += Math.abs(turn(before, chase.a));
      was.push(chase.a);
      if (i < 60) continue;
      const off = was.slice(-50, -25).map((a) => Math.abs(turn(a, chase.seen)));
      expect(Math.min(...off), `${i}`).toBeLessThan(0.02);
    }
    expect(turned).toBeGreaterThan(1);
  });
});

describe('the picture from behind, while a blow has the vehicle', () => {
  beforeEach(() => {
    stage.again('bruiser');
    stage.put(stage.me, 0, 700, 0, 300);
    chase.jump();
    goes(0.5);
  });

  it('stands still however it spins, and goes after it again once it has come down', () => {
    const { me } = stage;
    const before = chase.a;
    me.toss(120, 0, 0);
    me.knock(me.x + 10, me.y - 14, 0, 900 * me.spec.mass);
    expect(me.reels).toBeGreaterThan(0);
    let [turned, spun, was] = [0, 0, me.a];
    for (let i = 0; i < 48; i++) {
      goes(1 / 120);
      spun += Math.abs(Math.atan2(Math.sin(me.a - was), Math.cos(me.a - was)));
      was = me.a;
      turned = Math.max(turned, Math.abs(chase.a - before));
    }
    expect(spun).toBeGreaterThan(0.3);
    expect(turned).toBeLessThan(0.12);
    goes(2);
    expect(me.reels).toBe(0);
    const off = Math.atan2(Math.sin(me.a - chase.a), Math.cos(me.a - chase.a));
    expect(Math.abs(off)).toBeLessThan(0.5);
  });

  it('has it in sight, however many of them come at once', () => {
    const { me } = stage;
    let high = 0;
    view.camera(2.2, 1);
    goes(2.5, () => {
      if (high < 60) me.toss(240, 0, 0);
      high = Math.max(high, me.z);
      const [x, y] = view.spot(me.x, me.y, me.z);
      expect(x).toBeGreaterThan(0.1);
      expect(x).toBeLessThan(0.9);
      expect(y).toBeGreaterThan(0.02);
      expect(y).toBeLessThan(0.95);
    });
    // no higher than one good blow throws it
    expect(high).toBeGreaterThan(60);
    expect(high).toBeLessThan(((EARTH.most * EARTH.most) / (2 * EARTH.fall)) * 2);
  });
});

describe('the picture from behind, as a round opens', () => {
  it('begins nearer to the vehicle and draws straight back from it, softly, until the last light', () => {
    stage.again('bruiser');
    chase.jump();
    goes(3);
    const { away: usual, at: place, heading } = view.camera(2.6, 1);
    chase.jump();
    chase.opens();
    const seen = [view.camera(2.6, 1)];
    for (let i = 0; i < 180; i++) {
      goes(1 / 60);
      seen.push(view.camera(2.6, 1));
    }
    expect(seen[0]!.away).toBeLessThan(usual * 0.75);
    expect(seen.at(-1)!.away).toBeCloseTo(usual, 3);
    expect(seen.at(-1)!.at[0]).toBeCloseTo(place[0], 3);
    const steps = seen.slice(1).map((c, i) => c.away - seen[i]!.away);
    // never to and fro, and nothing turns
    expect(Math.min(...steps)).toBeGreaterThan(-1e-6);
    for (const c of seen) {
      expect(c.heading).toBeCloseTo(heading!, 6);
      expect(c.tilt).toBeCloseTo(seen[0]!.tilt, 6);
    }
    // as slow at both ends as it is fast between them
    const most = Math.max(...steps);
    expect(steps[0]!).toBeLessThan(most * 0.1);
    expect(steps[158]!).toBeLessThan(most * 0.1);
    expect(most).toBeLessThan(usual * 0.005);
    // the race is on before long: by then it is where it belongs
    expect(seen[170]!.away).toBeCloseTo(usual, 3);
  });
});
