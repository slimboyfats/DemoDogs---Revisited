/**
 * How fast this phone draws the scene: it drives by itself in the middle of a fight, as sharp as
 * the screen is, and only if that is too much for it at two less sharp ones. Then it says what came
 * out, to read off or to photograph.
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

/** What one picture takes of the time the screen has for it, in words: `each` are the milliseconds
 * some of them took. */
export function room(each: readonly number[], screen: number): string {
  const one = [...each].sort((a, b) => a - b)[each.length >> 1] ?? 0;
  const much = one > 0 ? screen / one : 0;
  const has = `One picture takes ${one.toFixed(1)} ms of ${screen.toFixed(1)}`;
  return much > 1.05 ? `${has}: power for ${much.toFixed(1)} times as much` : has;
}

/** Seconds each one drives for, and for how long nothing counts, as the phone settles. */
const SECONDS = 10;
const SETTLES = 0.6;
/** Milliseconds from one blast to the next, and how many pictures are timed by themselves. */
const BLASTS = 420;
const TIMED = 15;
/** So many pictures a second are enough to stay with a sharpness. */
const ENOUGH = 57;

/** What the test has done for it by the page. */
export interface Course {
  /** Draws the picture that sharp from now on. How big that is. */
  sharpen(scale: number): { w: number; h: number };
  /** Called when it begins and when it is over. */
  told(on: boolean): void;
  /** Something goes up near the driver. */
  bang(): void;
  /** Draws one picture and waits until it is there. */
  draw(): void;
  /** Milliseconds from one picture of the screen to the next. */
  screen(): number;
}

/** Drives by itself, and puts what came of it on the screen. */
export class SpeedTest {
  private readonly out: string[] = [];
  private frames: number[] = [];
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
    this.out.length = 0;
    this.lap = 0;
    this.begin();
    this.course.told(true);
    this.say('Speed test: it drives by itself, right through a fight');
  }

  private begin(): void {
    this.frames = [];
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

  /** Called with every frame's time. */
  frame(t: number): void {
    const ms = t - this.last;
    this.last = t;
    this.from ||= t;
    // the first frames after a change of sharpness are the phone settling, not its speed
    if (t - this.from < SETTLES * 1000) return;
    if (ms < 400) this.frames.push(ms);
    if (this.frames.length % 30 === 0) this.fps = summary(this.frames.slice(-30)).fps;
    if (!this.running) {
      if (this.frames.length > 600) this.frames = this.frames.slice(-60);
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
    out.push(`${LAPS[this.lap]!.name} (${w} × ${h}): ${fps} a second, slow ones ${slow} ms`);
    if (fps < ENOUGH && this.lap < LAPS.length - 1) {
      this.lap++;
      this.begin();
      this.say(...out);
      return;
    }
    // it is all still in the air: how long one picture of it takes by itself
    const each = Array.from({ length: TIMED }, () => {
      const from = performance.now();
      course.draw();
      return performance.now() - from;
    });
    this.lap = -1;
    this.frames = [];
    this.say(...out, room(each.slice(3), course.screen()), this.chip());
    course.told(false);
  }
}
