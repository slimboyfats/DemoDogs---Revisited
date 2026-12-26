/**
 * Keeps the picture steady. A screen shows a new picture so many times a second, and what is drawn
 * now for one of them and now for two of them judders; so it is drawn for each of them, or for
 * every other one, and nothing in between. Where a fast screen gets one each time and that is too
 * much all of a sudden, it is every other one within a tenth of a second, whatever whoever drives
 * asked for, and each of them again once there has been room for a while. What the chip cannot keep
 * up with for longer is drawn a little less sharp, by steps too small to be seen, and sharper again
 * when there is room. If it is the page itself that is late, that would help nobody, and the picture
 * stays as sharp as it is.
 */

/** How many pictures a second the driver asked for; `auto`: as many as can be kept up. */
export type Speed = 'auto' | 60 | 120;

/** Milliseconds from one picture to the next at sixty a second. */
const SIXTY = 1000 / 60;
/** The least sharp it goes; and the least at which twice as many pictures are still worth it. */
export const LEAST = 0.4;
export const WORTH = 0.75;
/** For how long pictures are looked at before anything is made of them but that, in milliseconds; and
 * pictures that say nothing: after a change, and after every other one is left out or is not any more. */
const LOOK = 500;
const REST = { much: 20, some: 3 } as const;
/** How many of them may be late: now and then one is, whatever is drawn. */
const FEW = 0.06;
const MANY = 0.25;
/** From how many times as long as it should have been on a picture is late. */
const LATE = 1.35;
/** What part of its time the page itself may need before being late is its own fault. */
const OWN = 0.7;
/** As many as the screen can show are too many once that many of so many pictures in a row were late, or
 * that many while it is only a try, which it is for so many milliseconds. */
const LAST = 12;
const TOO = { many: 5, tried: 4, tries: 1000 } as const;
/** They are tried again after so many milliseconds in which hardly any was late: `first`, and `soon` for one
 * who asked for them. Twice as long each time that comes to nothing, up to so long; but one that went well for
 * so long was no try. */
const AGAIN = { first: 3000, most: 96_000, soon: 1500, asked: 12_000, well: 8000 } as const;
/** Every other one at once is late as well: then what is done by and by, as painting the ground one comes to,
 * is less with each that is, down to so much of it, and more again with each that is not, but only `near` what
 * was too much, from there on by next to nothing: or it is too much again and again. */
const SPARES = { less: 0.7, more: 0.01, near: 0.9, most: 0.001, least: 0.25 } as const;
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
  /** Whether a picture is drawn each time the screen can show one; since when it has been so or not, for how
   * long there has been room, and for how long there has to be before that is tried again. */
  private quick = false;
  private since = 0;
  private room = 0;
  private wants: number = AGAIN.first;
  /** Which of the last pictures were late, a bit each, and how many. */
  private last = 0;
  private lates = 0;
  /** How much there is to be of all that is done by and by, 1 being all of it, and how much was too much. */
  spare = 1;
  private much = 1;
  /** What the pictures of this look came to: how many, late by the chip, late by the page, how long. */
  private frames = 0;
  private chips = 0;
  private busy = 0;
  private long = 0;
  private rest: number = REST.much;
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
  private calm = 0;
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
    this.wants = this.speed === 120 ? AGAIN.soon : AGAIN.first;
    this.waits = this.under = 0;
    this.patience = WAITS.first;
    this.spare = this.much = 1;
    this.anew();
  }

  /** Whether there is a picture each time the screen can show one: a visit begins as the last one ended. */
  get all(): boolean {
    return this.quick;
  }

  set all(all: boolean) {
    this.quick = all && this.speed !== 60;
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
    this.spare = this.much = 1;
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

  private anew(rest: number = REST.much): void {
    this.rest = rest;
    this.good = this.bad = this.frames = this.chips = this.busy = this.long = 0;
    this.last = this.lates = this.since = this.room = 0;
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
    const late = ms > Math.min(due + this.period * 0.6, due * LATE);
    if (late) {
      if (own > due * OWN) this.busy++;
      else this.chips++;
    }
    this.notes(late, ms);
    if (this.quick) {
      if (this.lates >= (this.since < TOO.tries ? TOO.tried : TOO.many)) return this.halves();
    } else if (this.room >= this.wants && this.may()) return this.doubles();
    if (this.long >= LOOK) this.looks();
  }

  /** One more picture that was late, or was not. */
  private notes(late: boolean, ms: number): void {
    this.lates += Number(late) - ((this.last >> (LAST - 1)) & 1);
    this.last = ((this.last << 1) | Number(late)) & ((1 << LAST) - 1);
    this.since += ms;
    this.room = this.lates > 1 ? 0 : this.room + ms;
    if (!this.quick) this.spares(late);
  }

  private spares(late: boolean): void {
    const { less, more, near, most, least } = SPARES;
    if (!late) {
      this.spare = Math.min(1, this.spare + (this.spare < this.much * near ? more : most));
      return;
    }
    // the first one after a while tells how much that is, those that follow only pay for it
    if (this.lates === 1) this.much = this.spare;
    this.spare = Math.max(least, this.spare * less);
  }

  /** Whether there is any use in twice as many: not on a screen that shows no more, and not while it would only
   * be less sharp for them, unless that was asked for. */
  private may(): boolean {
    if (!this.fast || this.speed === 60) return false;
    return this.fixed || this.speed === 120 || this.scale > 0.98;
  }

  /** There seems to be time for a picture each time the screen can show one. */
  private doubles(): void {
    this.calm = this.scale;
    this.quick = true;
    this.spare = this.much = 1;
    this.anew(REST.some);
  }

  /** There is not, for now: every other one at once. */
  private halves(): void {
    const { since, speed, lates, scale } = this;
    const { first, most, soon, asked, well } = AGAIN;
    const by = speed === 120;
    this.wants = since > well ? (by ? soon : first) : Math.min(this.wants * 2, by ? asked : most);
    this.quick = false;
    this.under = 0;
    // whoever asked for them gets them less sharp the next time, if there was no room for them from the first
    if (!this.fixed && !by) this.scale = Math.max(scale, this.calm);
    else if (!this.fixed && since < TOO.tries) this.scale = this.softer(lates / LAST);
    this.anew(REST.some);
  }

  /** What there is to be made of half a second of them. */
  private looks(): void {
    const [late, busy] = [this.chips / this.frames, this.busy / this.frames];
    this.waits -= this.long;
    this.under -= this.long;
    this.frames = this.chips = this.busy = this.long = 0;
    // now and then one is late whatever is drawn; it has to go on for a while to mean something
    this.bad = late + busy > FEW ? this.bad + 1 : 0;
    this.good = this.bad ? 0 : this.good + 1;
    if (late + busy <= MANY && this.bad < 2) {
      if (this.good) this.better();
      return;
    }
    this.bad = 0;
    if (late > busy) this.slower(late);
    else if (this.quick && this.speed === 'auto') this.halves();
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
    const next = this.softer(late);
    const over = this.fixed ? late > MANY : next < WORTH;
    if (this.quick && this.speed === 'auto' && over) this.halves();
    else if (!this.fixed) this.scale = next;
  }

  /** A little less sharp than it is, or a good deal if most of them are late. */
  private softer(late: number): number {
    return Math.max(LEAST, this.scale * (late > 0.6 ? 0.82 : 0.93));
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
  }
}
