/**
 * How fast this phone draws the scene: it drives by itself a while at each of three
 * sharpnesses, then says what came out, to read off or to photograph.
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

/** Seconds each one drives for. */
const SECONDS = 9;

/** Drives by itself at each sharpness in turn, and puts what came of it on the screen. */
export class SpeedTest {
  private readonly out: string[] = [];
  private frames: number[] = [];
  private lap = -1;
  private last = 0;
  private from = 0;
  private size = { w: 0, h: 0 };
  private best = 0;
  /** Frames a second, lately. */
  fps = 0;

  constructor(
    private readonly box: HTMLElement,
    /** What draws the picture, to say beside the numbers. */
    private readonly chip: string,
    private readonly sharpen: (scale: number) => { w: number; h: number },
    /** Called when it begins and when it is over. */
    private readonly told: (on: boolean) => void,
  ) {}

  get running(): boolean {
    return this.lap >= 0;
  }

  start(): void {
    this.out.length = 0;
    this.best = 0;
    this.lap = 0;
    this.begin();
    this.told(true);
    this.say('Speed test: it drives by itself for half a minute');
  }

  private begin(): void {
    this.frames = [];
    this.from = 0;
    this.size = this.sharpen(LAPS[this.lap]!.scale);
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
    if (t - this.from < 600) return;
    if (ms < 400) this.frames.push(ms);
    if (this.frames.length % 30 === 0) this.fps = summary(this.frames.slice(-30)).fps;
    if (!this.running) {
      if (this.frames.length > 600) this.frames = this.frames.slice(-60);
      return;
    }
    if (t - this.from < SECONDS * 1000) return;
    const { fps, slow } = summary(this.frames);
    const { w, h } = this.size;
    this.out.push(`${LAPS[this.lap]!.name} (${w} × ${h}): ${fps} a second, slow ones ${slow} ms`);
    // the sharpest that held out is the one to go on with
    if (fps >= 57 && !this.best) this.best = LAPS[this.lap]!.scale;
    this.lap++;
    if (this.lap < LAPS.length) {
      this.begin();
      this.say(...this.out);
      return;
    }
    this.lap = -1;
    this.frames = [];
    this.sharpen(this.best || LAPS.at(-1)!.scale);
    this.say(...this.out, this.chip);
    this.told(false);
  }
}
