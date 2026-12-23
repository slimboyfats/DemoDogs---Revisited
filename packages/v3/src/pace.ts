/**
 * Keeps the picture steady. A screen shows a new picture so many times a second, and what is drawn
 * now for one of them and now for two of them judders; so it is drawn for each of them, or for
 * every other one, and nothing in between. What cannot be kept up with at one sharpness is drawn a
 * little less sharp, and sharper again when there is plenty of room.
 */

/** How many pictures a second the driver asked for; `auto`: as many as can be kept up. */
export type Speed = 'auto' | 60 | 120;

/** Milliseconds from one picture to the next at sixty a second. */
const SIXTY = 1000 / 60;
/** The least sharp it goes. */
export const LEAST = 0.4;
/** For how long frames are looked at before anything is made of them, in milliseconds; how many
 * such looks in a row have to be good before more is asked for; frames after a change that say
 * nothing, as everything is being set up anew. */
const LOOK = 800;
const GOOD = 5;
const REST = 24;

export class Pace {
  /** Milliseconds between two pictures of the screen: the least that was seen, sixty to begin. */
  private period = SIXTY;
  private readonly gaps: number[] = [];
  private asked = 0;
  private drawn = 0;
  /** Whether a picture is drawn each time the screen can show one, and whether that failed. */
  private quick = false;
  private failed = false;
  private frames = 0;
  private late = 0;
  private long = 0;
  private rest = REST;
  private good = 0;
  private bad = 0;
  /** What was too sharp once is not tried again. */
  private most = 1;
  /** Draw whenever it is asked to: for a test of what the phone can do. */
  free = false;

  constructor(
    /** How sharp the picture is, 1 being as sharp as the screen. */
    public scale: number,
    private speed: Speed = 'auto',
    /** Whether the sharpness is left as the driver set it. */
    public fixed = false,
  ) {
    this.goal = speed;
  }

  get goal(): Speed {
    return this.speed;
  }

  set goal(speed: Speed) {
    this.speed = speed;
    this.quick = speed === 120;
    this.failed = false;
    this.most = 1;
    this.anew();
  }

  /** How many pictures a second are drawn when all goes well. */
  get rate(): number {
    return Math.round(1000 / (this.every * this.period));
  }

  /** Milliseconds from one picture of the screen to the next. */
  get screen(): number {
    return this.period;
  }

  /** Whether the screen can show more than sixty a second. */
  get fast(): boolean {
    return this.period < SIXTY * 0.8;
  }

  private get every(): number {
    return this.free || this.quick ? 1 : Math.max(1, Math.floor(SIXTY / this.period + 0.2));
  }

  /** Called each time the screen asks for a picture. How long since the last one that was drawn,
   * or 0 when this one is to be left out. */
  due(t: number): number {
    this.see(t - this.asked);
    this.asked = t;
    const ms = t - this.drawn;
    if (ms < (this.every - 0.5) * this.period) return 0;
    this.drawn = t;
    return ms;
  }

  /** What the screen's own pace is, from how often it asks. */
  private see(gap: number): void {
    const { gaps } = this;
    gaps.push(gap);
    if (gaps.length < 48) return;
    gaps.sort((a, b) => a - b);
    // most of them are held up now and then, none comes too soon but by a hair
    const usual = gaps[12]!;
    if (usual > 3 && usual < this.period * 0.95) {
      this.period = usual;
      this.anew();
    }
    gaps.length = 0;
  }

  private anew(): void {
    this.rest = REST;
    this.good = this.bad = this.frames = this.late = this.long = 0;
  }

  /** Called with how long each drawn frame took. Whether the sharpness changed. */
  frame(ms: number): boolean {
    // the page was away, or everything was being set up anew
    if (this.rest > 0 || ms > 400) {
      this.rest--;
      return false;
    }
    const due = this.every * this.period;
    this.frames++;
    this.long += ms;
    if (ms > due + this.period * 0.6) this.late++;
    if (this.long < LOOK) return false;
    const late = this.late / this.frames;
    this.frames = this.late = this.long = 0;
    // now and then one is late whatever is drawn; it has to go on for a while to mean something
    this.bad = late > 0.06 ? this.bad + 1 : 0;
    if (late > 0.25 || this.bad > 1) return this.slower(late);
    this.good = this.bad ? 0 : this.good + 1;
    return this.good >= GOOD && this.faster();
  }

  private slower(late: number): boolean {
    this.good = this.bad = 0;
    if (this.quick && this.speed === 'auto') {
      // it was worth a try: back to every other one, for good
      this.quick = false;
      this.failed = true;
      this.anew();
      return false;
    }
    if (this.fixed || this.scale <= LEAST) return false;
    this.most = this.scale - 0.1;
    return this.to(this.scale - (late > 0.6 ? 0.2 : 0.1));
  }

  private faster(): boolean {
    this.good = 0;
    if (!this.fixed && this.scale < this.most - 0.02)
      return this.to(Math.min(this.most, this.scale + 0.1));
    // as sharp as it gets, and time to spare for all we know
    if (this.speed === 'auto' && !this.quick && !this.failed && this.fast) {
      this.quick = true;
      this.anew();
    }
    return false;
  }

  private to(scale: number): boolean {
    this.scale = Math.round(Math.max(LEAST, scale) * 100) / 100;
    this.anew();
    return true;
  }
}
