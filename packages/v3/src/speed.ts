/**
 * How fast this phone draws the scene: it drives by itself in the middle of a fight, as sharp as
 * the screen is, and only if that is too much for it at less sharp ones. Then it says what came out in
 * plain words, to read off or to photograph: how sharp the picture may be to stay smooth, and which
 * was late, the graphics chip or the game's own work.
 */
export interface Lap {
  readonly name: string;
  /** Points of the picture to one of the page's, times the phone's own. */
  readonly scale: number;
}

export const LAPS: readonly Lap[] = [
  { name: 'Sharp', scale: 1 },
  { name: 'Middle', scale: 0.75 },
  { name: 'Soft', scale: 0.55 },
  { name: 'Softest', scale: 0.4 },
];

/** What the frames of one lap came to: how many a second, and how long the slow ones took. */
export function summary(ms: readonly number[]): { fps: number; slow: number } {
  if (!ms.length) return { fps: 0, slow: 0 };
  const sorted = [...ms].sort((a, b) => a - b);
  const all = ms.reduce((a, b) => a + b, 0);
  return {
    fps: Math.round((ms.length * 1000) / all),
    slow: Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!),
  };
}

/** What a lap came to: how long each picture took, and how much of that the page itself was at work. */
export interface Ran {
  readonly name: string;
  readonly ms: readonly number[];
  readonly own: readonly number[];
}

/** One in so many may be late, and from how many times as long as it should have been on it is. */
const FEW = 0.06;
const LATE = 1.35;
/** What part of its time the page may need before being late is its own fault. */
const OWN = 0.7;

/** Whether the pictures came that many times a second, one as even as the next. */
export function holds(ms: readonly number[], rate: number): boolean {
  const late = ms.filter((m) => m > (LATE * 1000) / rate).length;
  return ms.length > 0 && late <= ms.length * FEW && summary(ms).fps >= rate * 0.95;
}

/** What all of the laps come to, in plain words, for a screen that shows that many pictures a second. */
export function verdict(laps: readonly Ran[], most: number): string[] {
  const says = (most > 75 ? [most, 60] : [60]).map((rate) => {
    const at = laps.find(({ ms }) => holds(ms, rate));
    return `Smooth at ${rate} a second: ${at ? `yes, ${at.name}` : 'no'}`;
  });
  const first = laps[0];
  if (!first || holds(first.ms, most)) return [...says, 'Nothing is late'];
  const due = 1000 / most;
  const slow = first.ms
    .map((m, i) => [m, first.own[i] ?? 0] as const)
    .filter(([m]) => m > due * LATE);
  const page = slow.filter(([, own]) => own > due * OWN).length;
  const work = summary(first.own).slow;
  return [
    ...says,
    page * 2 > slow.length
      ? `Late: the game's own work (up to ${work} ms a picture)`
      : `Late: the graphics chip (the game's own work is up to ${work} ms)`,
  ];
}

/** What one picture takes of the time the screen has for it, in words: `each` are the milliseconds
 * some of them took. */
export function room(each: readonly number[], screen: number): string {
  const one = middle(each);
  const much = one > 0 ? screen / one : 0;
  const has = `One picture takes ${one.toFixed(1)} ms of ${screen.toFixed(1)}`;
  return much > 1.05 ? `${has}: power for ${much.toFixed(1)} times as much` : has;
}

/** What one takes in the middle: neither the quick ones nor the slow ones count. */
const middle = (each: readonly number[]): number =>
  [...each].sort((a, b) => a - b)[each.length >> 1] ?? 0;

/** Seconds each one drives for, and for how long nothing counts, as the phone settles. */
const SECONDS = 8;
const SETTLES = 0.6;
/** Milliseconds from one blast to the next, and how many pictures are timed by themselves. */
const BLASTS = 420;
const TIMED = 15;

/** What the test has done for it by the page. */
export interface Course {
  /** Draws the picture that sharp from now on. How big that is. */
  sharpen(scale: number): { w: number; h: number };
  /** Called when it begins and when it is over. */
  told(on: boolean): void;
  /** Something goes up near the driver. */
  bang(): void;
  /** Draws one picture and waits until it is there: `whole`, all of it anew, as every picture was
   * before most of it was put together out of the last ones (engine/weave.ts). */
  draw(whole: boolean): void;
  /** Milliseconds from one picture of the screen to the next. */
  screen(): number;
}

/** Drives by itself, and puts what came of it on the screen. */
export class SpeedTest {
  private readonly out: string[] = [];
  private frames: number[] = [];
  private own: number[] = [];
  private laps: Ran[] = [];
  private lap = -1;
  private last = 0;
  private from = 0;
  private bangs = 0;
  private size = { w: 0, h: 0 };
  /** Frames a second, lately. */
  fps = 0;

  constructor(
    private readonly box: HTMLElement,
    /** What draws the picture, and how, to say beside the numbers. */
    private readonly chip: () => string,
    private readonly course: Course,
  ) {}

  get running(): boolean {
    return this.lap >= 0;
  }

  start(): void {
    this.out.length = this.laps.length = 0;
    this.lap = 0;
    this.begin();
    this.course.told(true);
    this.say('Speed test: it drives by itself, right through a fight');
  }

  private begin(): void {
    this.frames = [];
    this.own = [];
    this.from = 0;
    this.size = this.course.sharpen(LAPS[this.lap]!.scale);
  }

  private say(...lines: string[]): void {
    this.box.hidden = false;
    this.box.replaceChildren(
      ...lines.map((l) => {
        const p = document.createElement('p');
        p.textContent = l;
        return p;
      }),
    );
  }

  /** Called with every frame's time, and how long the page itself was at work since the last one. */
  frame(t: number, own: number): void {
    const ms = t - this.last;
    this.last = t;
    this.from ||= t;
    // the first frames after a change of sharpness are the phone settling, not its speed
    if (t - this.from < SETTLES * 1000) return;
    if (ms < 400) {
      this.frames.push(ms);
      this.own.push(own);
    }
    if (this.frames.length % 30 === 0) this.fps = summary(this.frames.slice(-30)).fps;
    if (!this.running) {
      if (this.frames.length > 600) {
        this.frames = this.frames.slice(-60);
        this.own = [];
      }
      return;
    }
    if (t - this.bangs > BLASTS) {
      this.bangs = t;
      this.course.bang();
    }
    if (t - this.from < SECONDS * 1000) return;
    this.next();
  }

  /** What came of one lap, and whether there is to be another. */
  private next(): void {
    const { course, out } = this;
    const { fps, slow } = summary(this.frames);
    const { w, h } = this.size;
    const { name } = LAPS[this.lap]!;
    const most = Math.round(1000 / course.screen());
    this.laps.push({ name, ms: this.frames, own: this.own });
    out.push(`${name} (${w} × ${h}): ${fps} a second, slow ones ${slow} ms`);
    if (!holds(this.frames, most) && this.lap < LAPS.length - 1) {
      this.lap++;
      this.begin();
      this.say(...out);
      return;
    }
    // it is all still in the air: how long one picture of it takes by itself
    const each = (whole: boolean): number[] =>
      Array.from({ length: TIMED }, () => {
        const from = performance.now();
        course.draw(whole);
        return performance.now() - from;
      }).slice(3);
    const [now, before] = [each(false), each(true)];
    this.lap = -1;
    this.frames = [];
    this.own = [];
    this.say(
      ...verdict(this.laps, most),
      ...out,
      room(now, course.screen()),
      `With all of it drawn each time: ${middle(before).toFixed(1)} ms`,
      this.chip(),
    );
    course.told(false);
  }
}
