/**
 * Keeps the picture steady. A screen shows a new picture so many times a second, and what is drawn
 * now for one of them and now for two of them judders; so it is drawn for each of them, or for
 * every other one, and nothing in between. What the chip cannot keep up with is drawn a little less
 * sharp, by steps too small to be seen, and sharper again when there is room. If it is the page
 * itself that is late, that would help nobody, and the picture stays as sharp as it is.
 */

/** How many pictures a second the driver asked for; `auto`: as many as can be kept up. */
export type Speed = 'auto' | 60 | 120;

/** Milliseconds from one picture to the next at sixty a second. */
const SIXTY = 1000 / 60;
/** The least sharp it goes; and the least at which twice as many pictures are still worth it. */
export const LEAST = 0.4;
export const WORTH = 0.75;
/** For how long pictures are looked at before anything is made of them, in milliseconds; how many
 * such looks in a row have to be good before twice as many are tried; and pictures after a change that
 * say nothing. */
const LOOK = 500;
const GOOD = 6;
const REST = 20;
/** How many of them may be late: now and then one is, whatever is drawn. */
const FEW = 0.06;
const MANY = 0.25;
/** From how many times as long as it should have been on a picture is late. */
const LATE = 1.35;
/** What part of its time the page itself may need before being late is its own fault. */
const OWN = 0.7;
/** How much sharper it gets with each good look, and for how long it leaves that alone after it was
 * too much, in milliseconds: twice as long each time, up to so long. */
const STEP = 0.03;
const WAITS = { first: 5000, most: 160_000 } as const;
/** What was too sharp once is not tried again so soon: it stays that far under it for so many times as
 * long, or it goes to and fro between too much and a little less for good. */
const UNDER = { by: 0.93, waits: 3 } as const;
/** So long after anybody last touched the page, in milliseconds, it `dozes`: that is a phone that was
 * put down, and it stays cool. Sooner, and somebody who only looks on sees it. */
export const DOZES = 30_000;

export class Pace {
  /** Milliseconds between two pictures of the screen: the least that was seen, sixty to begin. */
  private period = SIXTY;
  private readonly gaps: number[] = [];
  private asked = 0;
  private drawn = 0;
  /** Whether a picture is drawn each time the screen can show one, and whether that failed. */
  private quick = false;
  private failed = false;
  /** What the pictures of this look came to: how many, late by the chip, late by the page, how long. */
  private frames = 0;
  private late = 0;
  private busy = 0;
  private long = 0;
  private rest = REST;
  private good = 0;
  private bad = 0;
  /** For how long it is not to get any sharper, and for how long the next time. */
  private waits = 0;
  private patience: number = WAITS.first;
  /** Whether it got sharper since it was too much. */
  private tried = false;
  /** The sharpest it may be, and for how much longer. */
  private top = 1;
  private under = 0;
  /** How sharp it was with half as many. */
  private calm = 1;
  private resting = false;
  /** Whether nobody has touched anything for long. */
  dozes = false;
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
    this.again();
  }

  /** Something else is drawn from now on: what was too much before may not be now. */
  again(): void {
    this.failed = false;
    this.waits = this.under = 0;
    this.patience = WAITS.first;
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

  get rests(): boolean {
    return this.resting;
  }

  /** While there is only something to pick on the screen: a phone in the hand stays cool. If it
   * `dozes` as well, half of those pictures do. */
  set rests(rests: boolean) {
    if (rests === this.resting) return;
    this.resting = rests;
    this.anew();
  }

  private get every(): number {
    const sixty = Math.max(1, Math.floor(SIXTY / this.period + 0.2));
    if (this.free) return 1;
    if (this.resting) return this.dozes ? sixty * 2 : sixty;
    return this.quick ? 1 : sixty;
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
    // some say no more than whole milliseconds: what they come to is told by many of them
    const like = gaps.filter((g) => Math.abs(g - usual) < Math.min(1.6, usual * 0.2));
    const is = like.reduce((a, b) => a + b, 0) / like.length;
    gaps.length = 0;
    if (usual <= 3) return;
    if (Math.abs(is - this.period) < this.period * 0.05) this.period += (is - this.period) * 0.3;
    else if (is < this.period) {
      this.period = is;
      this.anew();
    }
  }

  private anew(): void {
    this.rest = REST;
    this.good = this.bad = this.frames = this.late = this.busy = this.long = 0;
  }

  /** Called with how long it was from the last picture to this one, and how much of that the page
   * itself was at work. */
  frame(ms: number, own: number): void {
    // the page was away, or everything was being set up anew
    if (this.rest > 0 || ms > 400) {
      this.rest--;
      return;
    }
    const due = this.every * this.period;
    this.frames++;
    this.long += ms;
    // a screen that never got to say how quick it is counts by its own pictures all the same
    if (ms > Math.min(due + this.period * 0.6, due * LATE)) {
      if (own > due * OWN) this.busy++;
      else this.late++;
    }
    if (this.long < LOOK) return;
    const [late, busy] = [this.late / this.frames, this.busy / this.frames];
    this.waits -= this.long;
    this.under -= this.long;
    this.frames = this.late = this.busy = this.long = 0;
    // now and then one is late whatever is drawn; it has to go on for a while to mean something
    this.bad = late + busy > FEW ? this.bad + 1 : 0;
    this.good = this.bad ? 0 : this.good + 1;
    if (late + busy <= MANY && this.bad < 2) {
      if (this.good) this.better();
      return;
    }
    this.bad = 0;
    if (late > busy) this.slower(late);
    else if (this.quick && this.speed === 'auto') this.steady();
  }

  /** The chip cannot keep up. */
  private slower(late: number): void {
    // only a try to be sharper that came to nothing makes it wait longer; something heavy that goes
    // on for a while is over some day
    if (this.tried) this.patience = Math.min(this.patience * 2, WAITS.most);
    this.tried = false;
    this.waits = this.patience;
    this.under = this.patience * UNDER.waits;
    this.top = this.scale * UNDER.by;
    const next = this.scale * (late > 0.6 ? 0.82 : 0.93);
    if (this.quick && this.speed === 'auto' && (this.fixed || next < WORTH)) this.steady();
    else if (!this.fixed) this.scale = Math.max(LEAST, next);
  }

  /** Twice as many was worth a try: back to every other one, for good. */
  private steady(): void {
    this.quick = false;
    this.failed = true;
    this.under = 0;
    if (!this.fixed) this.scale = Math.max(this.scale, this.calm);
    this.anew();
  }

  private better(): void {
    if (!this.fixed && this.scale < 1) {
      const top = this.under > 0 ? this.top : 1;
      const next = Math.min(top, this.scale + STEP);
      if (this.waits <= 0 && next > this.scale) {
        this.scale = next;
        this.tried = true;
      }
    } else if (this.good > 40) this.patience = WAITS.first;
    // time to spare for all we know
    const enough = this.fixed || this.scale > 0.98;
    if (this.good < GOOD || !enough || this.quick || this.failed || !this.fast) return;
    if (this.speed !== 'auto') return;
    this.calm = this.scale;
    this.quick = true;
    this.anew();
  }
}
