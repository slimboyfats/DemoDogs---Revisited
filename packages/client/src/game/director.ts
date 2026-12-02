import type { SimEvent } from '@demodogs/shared';
import type { Car, World } from '@demodogs/sim';

/** How long a shot holds before the director looks for another, s of race time. */
const SHOT = [3.2, 5.2] as const;
/** A blast or a wreck this close to the car on screen is worth cutting to (art px). */
const NEAR = 260;
/** How slow a replay runs through a big moment, and for how long (real s). */
export const SLOW_RATE = 0.4;
const SLOW_FOR = 1.1;
/** A pack this far from the shot is somewhere else (art px). */
const ELSEWHERE = 140;
/** A car this high off the ground is in the air: the replay slows to watch it hang. */
const AIRBORNE = 6;
/** A shot is not cut away from for a big moment until it has been held this long. */
const LEAST = 1.2;

/** What a director can be asked: a shot of a car, and whether to cut to it with a fade. */
export interface Shot {
  car: number;
  /** Why: shown under the replay's chip. */
  why: string;
}

/**
 * The replay's camera operator: who to watch, when to cut, and when to slow down. It looks at
 * the world and its events as a viewer would (the leader, a scrap in the pack, a blast, a car in
 * the air), never at anything the sim keeps hidden, and throws its own dice (never `world.rng`:
 * the replay must run exactly as the race did).
 */
export class Director {
  /** The car the camera is on. */
  car = 0;
  /** Why it is on it. */
  why = 'THE START';
  /** A cut waiting for the picture to be kept before it is made (for the fade). */
  armed: Shot | null = null;
  /** Real seconds of slow motion still to run. */
  private slow = 0;
  /** Race time the shot began, and when it is due to end. */
  private from = 0;
  private until = 0;
  private dice: number;

  constructor(seed: number, first: number) {
    this.dice = (seed ^ 0x9e3779b9) >>> 0 || 1;
    this.car = first;
  }

  /** A number from 0 to 1, from the director's own dice. */
  private roll(): number {
    let x = this.dice;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.dice = x >>> 0;
    return this.dice / 4294967296;
  }

  /** Ask for a cut to `car` (made once the picture has been kept: `take`). */
  private cutTo(w: World, car: number, why: string): void {
    if (car === this.car && !this.armed) {
      this.why = why;
      this.hold(w);
      return;
    }
    this.armed = { car, why };
  }

  private hold(w: World): void {
    this.from = w.time;
    this.until = w.time + SHOT[0] + this.roll() * (SHOT[1] - SHOT[0]);
  }

  /** Make the cut asked for. */
  take(w: World): void {
    if (!this.armed) return;
    this.car = this.armed.car;
    this.why = this.armed.why;
    this.armed = null;
    this.hold(w);
  }

  /** After a tick: look at what happened and decide on the next shot. */
  tick(w: World, events: readonly SimEvent[]): void {
    if (this.armed) return;
    const on = w.cars[this.car];
    const held = w.time - this.from;
    // a big moment near the shot, or anywhere once the shot has run a while
    for (const e of events) {
      if (e.t === 'wreck') {
        const c = w.cars[e.car];
        if (!c) continue;
        if (e.car === this.car || held > LEAST) {
          this.slow = SLOW_FOR;
          this.cutTo(w, e.car, `${c.name} IS SCRAP`);
          return;
        }
      } else if (e.t === 'explode' && on && Math.hypot(e.x - on.x, e.y - on.y) < NEAR) {
        this.slow = Math.max(this.slow, SLOW_FOR * 0.7);
      } else if (e.t === 'pad' && e.kind === 'jump' && held > LEAST) {
        const c = w.cars[e.car];
        if (c && !c.wrecked) {
          this.cutTo(w, e.car, `${c.name} TAKES OFF`);
          return;
        }
      }
    }
    if (w.time < this.until && on && !(on.wrecked && !on.haunt && held > 2.5)) return;
    this.cutTo(w, ...this.pick(w));
  }

  /** How fast the replay runs now (1 normal), `dt` real seconds on. */
  rate(w: World, dt: number): number {
    this.slow = Math.max(0, this.slow - dt);
    const c = w.cars[this.car];
    const air = c && !c.wrecked && c.z - c.deck > AIRBORNE;
    return this.slow > 0 || air ? SLOW_RATE : 1;
  }

  /** The next car worth watching, and why. */
  private pick(w: World): [number, string] {
    const live = w.cars.filter((c) => !c.wrecked);
    if (live.length === 0) return [this.car, this.why];
    const race = w.kind === 'race';
    const r = this.roll();
    // the leader, now and then; the player's own car often; else the tightest scrap there is
    if (race && r < 0.3) {
      const lead = leader(w, live);
      if (lead) return [lead.index, `${lead.name} LEADS`];
    }
    if (r < 0.6) {
      const me = w.humans.find((c) => !c.wrecked);
      if (me && me.index !== this.car) return [me.index, me.name];
    }
    // (a scrap somewhere else: the pack the camera is already on is no new shot)
    const here = w.cars[this.car];
    const scrap = tightest(
      here ? live.filter((c) => Math.hypot(c.x - here.x, c.y - here.y) > ELSEWHERE) : live,
    );
    if (scrap && scrap.index !== this.car)
      return [scrap.index, race ? 'IN THE PACK' : 'IN THE SCRAP'];
    const other = live[Math.floor(this.roll() * live.length)]!;
    return [other.index, other.name];
  }
}

/** The car in front that is still running. */
function leader(w: World, live: readonly Car[]): Car | undefined {
  return w.standings().find((c) => live.includes(c));
}

/** The car with the most others close round it. */
function tightest(live: readonly Car[]): Car | undefined {
  let best: Car | undefined;
  let most = 0;
  for (const c of live) {
    let n = 0;
    for (const d of live) if (d !== c && Math.hypot(d.x - c.x, d.y - c.y) < 70) n++;
    if (n > most) {
      most = n;
      best = c;
    }
  }
  return best;
}
