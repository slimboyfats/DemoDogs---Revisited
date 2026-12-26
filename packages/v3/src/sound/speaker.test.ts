import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Noise } from '../game/game';
import { alone } from '../game/testing';
import { Plug } from './plug';
import { Speaker } from './speaker';

/** What is no number stops a real one, and the page with it. */
const takes = (value: number): void => {
  if (!Number.isFinite(value)) throw new TypeError('no number');
};

/** Whatever is built out of: it takes all numbers that are told to it, and knows what it leads to. */
class Node {
  readonly to = new Set<unknown>();
  readonly param = {
    value: 0,
    automationRate: 'a-rate',
    setValueAtTime: vi.fn(takes),
    setTargetAtTime: vi.fn(takes),
    exponentialRampToValueAtTime: vi.fn(takes),
  };
  readonly gain = this.param;
  readonly frequency = this.param;
  readonly detune = this.param;
  readonly offset = this.param;
  readonly playbackRate = this.param;
  readonly pan = this.param;
  readonly delayTime = this.param;
  readonly Q = this.param;
  readonly threshold = this.param;
  readonly knee = this.param;
  readonly ratio = this.param;
  readonly attack = this.param;
  readonly release = this.param;
  start = vi.fn();
  stop = vi.fn();
  connect(to: unknown): unknown {
    this.to.add(to);
    return to;
  }
  disconnect(to?: unknown): void {
    if (to) this.to.delete(to);
    else this.to.clear();
  }
}

let made: Fake[] = [];
let nodes = 0;
/** A phone's sound that is always there at once. */
class Fake {
  state = 'running';
  currentTime = 0;
  readonly destination = new Node();
  readonly sampleRate: number;
  constructor(readonly asked: { sampleRate?: number; latencyHint?: string } = {}) {
    if (refuses && asked.sampleRate) throw new Error('only its own');
    this.sampleRate = asked.sampleRate ?? 48_000;
    made.push(this);
    for (const k of [
      'Gain',
      'BiquadFilter',
      'Oscillator',
      'StereoPanner',
      'WaveShaper',
      'Convolver',
      'ChannelMerger',
      'BufferSource',
      'ConstantSource',
      'Delay',
      'DynamicsCompressor',
    ])
      Object.assign(this, {
        [`create${k}`]: () => {
          nodes++;
          return new Node();
        },
      });
  }
  createBuffer(_: number, n: number): { getChannelData: () => Float32Array } {
    const d = new Float32Array(n);
    return { getChannelData: () => d };
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.state = 'suspended';
    return Promise.resolve();
  }
}
let refuses = false;

beforeEach(() => {
  made = [];
  refuses = false;
  vi.stubGlobal('AudioContext', Fake);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const EAR = { x: 0, y: 0, a: 0 };
const noise = (): Noise[] => [{ what: 'stick', x: 10, y: 0, loud: 1 }];
/** So many seconds go by, thirty pictures in each. */
const goes = (s: Speaker, ac: Fake, seconds: number, each = (): void => undefined): void => {
  for (let i = 0; i < seconds * 30; i++) {
    if (ac.state === 'running') ac.currentTime += 1 / 30;
    each();
    s.step();
  }
};

test('it goes to sleep when nobody has heard anything for a while, and a finger wakes it', () => {
  const s = new Speaker(0.7);
  const ac = made[0]!;
  s.wakes();
  goes(s, ac, 5, () => s.sound.quiet());
  expect(ac.state).toBe('running');
  goes(s, ac, 5, () => s.sound.quiet());
  expect(ac.state).toBe('suspended');
  s.wakes();
  expect(ac.state).toBe('running');
  goes(s, ac, 5, () => s.sound.quiet());
  expect(ac.state).toBe('running');
});

test('so does the first thing there is to hear, which is not lost by it', () => {
  const s = new Speaker(0.7);
  const ac = made[0]!;
  goes(s, ac, 12);
  expect(ac.state).toBe('suspended');
  const before = nodes;
  s.sound.hear(noise(), EAR);
  expect(nodes).toBeGreaterThan(before);
  s.step();
  expect(ac.state).toBe('running');
});

test('a voice beyond the last note of the scale is that one', () => {
  const s = new Speaker(0.7);
  for (const what of ['stack', 'snatch', 'domino'] as const)
    for (const voice of [-0.5, 0, 1, 1.6]) {
      goes(s, made[0]!, 1);
      expect(() => s.sound.hear([{ what, x: 10, y: 0, loud: 1, voice }], EAR)).not.toThrow();
    }
});

test('with the sound turned all the way down it sleeps, and nothing is made that nobody hears', () => {
  const s = new Speaker(0.7);
  const ac = made[0]!;
  goes(s, ac, 1);
  s.sound.volume(0);
  goes(s, ac, 1);
  expect(ac.state).toBe('suspended');
  const before = nodes;
  const all = noise();
  s.sound.hear(all, EAR);
  // it is off the list all the same
  expect(all).toHaveLength(0);
  expect(nodes).toBe(before);
  s.step();
  expect(ac.state).toBe('suspended');
  s.sound.volume(0.5);
  s.step();
  expect(ac.state).toBe('running');
});

test('put away with the page it stays so until that is back', () => {
  const s = new Speaker(0.7);
  const ac = made[0]!;
  s.sleeps();
  expect(ac.state).toBe('suspended');
  s.wakes();
  expect(ac.state).toBe('running');
  // cut off by a call
  ac.state = 'interrupted';
  s.wakes();
  expect(ac.state).toBe('running');
});

test('a phone that only knows its own rate gets that', () => {
  refuses = true;
  expect(() => new Speaker(0.7)).not.toThrow();
  expect(made[0]!.sampleRate).toBe(48_000);
});

test('what is not heard is unplugged once it has died away, and is there again at once', () => {
  const [from, to] = [new Node(), new Node()];
  const p = new Plug(from as unknown as AudioNode, to as unknown as AudioNode);
  expect(from.to.has(to)).toBe(true);
  p.heard(true, 10);
  p.heard(false, 10.5);
  expect(from.to.has(to)).toBe(true);
  p.heard(false, 11.1);
  expect(from.to.has(to)).toBe(false);
  p.heard(true, 11.2);
  expect(from.to.has(to)).toBe(true);
  p.heard(false, 11.9);
  expect(from.to.has(to)).toBe(true);
});

test('all else gives way while something comes at whoever drives, and the tune at home holds its breath', () => {
  const s = new Speaker(0.7);
  const { game } = alone();
  let heed: typeof game.ears.heed = null;
  vi.spyOn(game.ears, 'heed', 'get').mockImplementation(() => heed);
  const { rest, tune } = s.sound as unknown as Record<'rest' | 'tune', Node>;
  /** What they are set to now. */
  const at = (): number[] => {
    made[0]!.currentTime += 0.1;
    s.sound.engines(game, EAR);
    return [rest, tune].map((n) => n.param.setTargetAtTime.mock.calls.at(-1)![0]);
  };
  const [, plays] = at();
  expect(plays).toBeGreaterThan(0);
  expect(at()).toEqual([1, plays]);
  heed = { x: -300, y: 0, near: 0, barks: 0 };
  // somebody it only has a look at
  expect(at()).toEqual([1, plays]);
  // it gives way to the tune as well, and the more the greater that is
  s.sound.hear([{ what: 'home', x: 10, y: 0, loud: 1, voice: 100 }], EAR);
  const [little] = at();
  expect(little).toBeLessThan(0.8);
  s.sound.hear([{ what: 'home', x: 10, y: 0, loud: 1, voice: 900 }], EAR);
  expect(at()[0]).toBeLessThan(little! * 0.5);
  heed = { x: -300, y: 0, near: 0.5, barks: 0 };
  const [half, none] = at();
  expect(half).toBeLessThan(0.8);
  expect(none).toBe(0);
  heed = { x: -300, y: 0, near: 0.6, barks: 1 };
  expect(at()[0]).toBeLessThan(half! * 0.6);
  // and it does not stay so when the round is over in the middle of it
  made[0]!.currentTime += 0.1;
  s.sound.quiet();
  expect(rest.param.setTargetAtTime.mock.calls.at(-1)![0]).toBe(1);
});

test('one hears less of the own engine the longer it does the same', () => {
  const s = new Speaker(0.7);
  const { game, me } = alone();
  const loud = vi.fn();
  vi.spyOn(s.sound['own'], 'run').mockImplementation((...all: unknown[]) => loud(all));
  const heard = (s.sound as unknown as { heard(v: typeof me, t: number): number }).heard.bind(
    s.sound,
  );
  me.vx = 300;
  const first = heard(me, 1);
  expect(heard(me, 4)).toBeLessThan(first * 0.6);
  // off it goes on a boost
  me.boosting = true;
  expect(heard(me, 4.1)).toBeCloseTo(first, 2);
  s.sound.engines(game, EAR);
  expect(loud).toHaveBeenCalled();
});

test('one tune at a time, and a greater load has the greater one', () => {
  const s = new Speaker(0.7);
  const ac = made[0]!;
  const song = (): { lines: number; until: number } =>
    (s.sound as unknown as { song: { lines: number; until: number } }).song;
  const home = (voice: number): void =>
    s.sound.hear([{ what: 'home', x: 10, y: 0, loud: 1, voice }], EAR);
  home(500);
  expect(song().lines).toBe(3);
  ac.currentTime += 0.4;
  home(80);
  expect(song().lines).toBe(3);
  home(900);
  expect(song().lines).toBe(4);
  ac.currentTime += 6;
  home(80);
  expect(song().lines).toBe(1);
});
