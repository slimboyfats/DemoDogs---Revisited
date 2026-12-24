import { expect, test } from 'vitest';
import { HORNS } from '../game/prizes';
import { honk } from './horns';

/** Something that sounds, and only remembers from when until when. */
class Node {
  starts = Infinity;
  stops = -Infinity;
  readonly frequency = { value: 0, setValueAtTime: ok, exponentialRampToValueAtTime: ok };
  readonly gain = {
    setValueAtTime: (v: number) => this.loud(v),
    linearRampToValueAtTime: (v: number) => this.loud(v),
    exponentialRampToValueAtTime: ok,
  };
  readonly Q = { value: 0 };
  most = 0;

  private loud(v: number): void {
    this.most = Math.max(this.most, v);
  }

  connect(to: unknown): unknown {
    return to;
  }

  start(t: number): void {
    this.starts = t;
  }

  stop(t: number): void {
    this.stops = t;
  }
}
function ok(v: number, t: number): void {
  // a pitch that is nothing, or a time that is none, is refused by a browser
  if (!(v > 0) || !Number.isFinite(t)) throw new RangeError(`${v} at ${t}`);
}

test('there is a horn for each that can be won: heard at once, and over within two seconds', () => {
  for (const horn of HORNS) {
    const all: Node[] = [];
    const made = (): Node => {
      const n = new Node();
      all.push(n);
      return n;
    };
    const ac = {
      createOscillator: made,
      createGain: made,
      createBiquadFilter: made,
      createBufferSource: made,
    } as unknown as BaseAudioContext;
    honk(horn, { ac, to: made() as unknown as AudioNode, hiss: {} as AudioBuffer, at: 10, v: 1 });
    expect(Math.min(...all.map((n) => n.starts))).toBe(10);
    expect(Math.max(...all.map((n) => n.stops))).toBeLessThan(12.1);
    expect(Math.max(...all.map((n) => n.most))).toBeGreaterThan(0.1);
  }
});
