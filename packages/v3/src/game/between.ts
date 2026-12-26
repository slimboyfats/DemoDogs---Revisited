import { turn } from '../world/course';
import { Catfish } from './catfish';
import type { Game } from './game';
import { EDGE } from './scrap';
import { Towers } from './towers';

/** What has moved further than this in one step was put there, in blocks. */
const PUT = 60;
/** What of a thing goes on evenly from step to step, and what of that is a way round. */
const VEHICLE = ['x', 'y', 'z', 'a', 'pitch', 'roll', 'ran', 'whirl'] as const;
const EYE = ['x', 'y', 'z', 'a', 'high', 'rush', 'open', 'load', 'press'] as const;
const FLIES = ['x', 'y', 'z', 'a', 'up', 'age', 'spin', 'bank', 't', 's'] as const;
const WONDER = [
  ...['x', 'y', 'z', 'a', 't', 'high', 'spin', 'lean', 'far', 'gone', 'bx', 'by', 'open'],
] as const;
const TOWER = ['t', 'a', 'lean', 'turn'] as const;
const MOVER = ['x', 'y', 'z', 'a', 'pitch', 'lean', 'spin', 's'] as const;
const ROUND: ReadonlySet<string> = new Set(['a', 'pitch', 'roll', 'spin', 'bank', 'turn']);
/** These only ever go on: if one has gone back something else has begun. */
const ONWARD: ReadonlySet<string> = new Set(['t', 'age', 'gone']);

type Moves = Record<string, number>;

/**
 * What is shown between two steps of the rules. Each step it is noted down where all that moves was;
 * for a picture that comes between two of them all is put where it is by then, drawn, and put back to
 * the last digit, so that the rules never know. What goes only every other step (what flies about,
 * weapons) is moved on for the one in between: on a screen that shows a picture each step it went
 * by fits and starts beside all the rest.
 */
export class Between {
  private readonly past = new WeakMap<object, Float64Array>();
  /** How often it was noted down where things were: what was not there then has no past. */
  private n = 0;
  private flown = 0;
  /** What was put elsewhere for a picture, and where it belongs. */
  private readonly things: Moves[] = [];
  private readonly keys: string[] = [];
  private readonly was: number[] = [];
  private drifted = false;
  private lies = new Float32Array(0);
  private floats = new Float32Array(0);

  constructor(private readonly game: Game) {}

  /** Before each step. */
  notes(): void {
    const { game } = this;
    const { view, bout } = game;
    this.n++;
    for (const v of game.vehicles) this.note(v, VEHICLE, this.n);
    this.note(view.chase, EYE, this.n);
    if (bout?.wonder) this.note(bout.wonder, WONDER, this.n);
    for (const t of this.towers) this.note(t, TOWER, this.n);
    for (const o of bout?.great?.movers ?? []) this.note(o, MOVER, this.n);
    // the others go in odd steps
    if (game['tick'] % 2 === 0) return;
    this.flown++;
    this.flying((o) => this.note(o, FLIES, this.flown));
  }

  /** Those of a row that fall. */
  private get towers(): readonly object[] {
    const { wonder } = this.game.bout ?? {};
    return wonder instanceof Towers ? wonder.busy : [];
  }

  /** What swims along its own way is that many steps further back on it. */
  private trails(late: number): void {
    const { wonder } = this.game.bout ?? {};
    if (!(wonder instanceof Catfish)) return;
    const { trail, speed, vz } = wonder;
    trail.late = late * this.game['dt'] * Math.hypot(speed, vz);
  }

  private flying(does: (o: object) => void): void {
    const { arms } = this.game;
    arms.missiles['all'].forEach(does);
    arms['hooks']['all'].forEach(does);
    arms['blades']['all'].forEach(does);
    arms['twisters']['all'].forEach(does);
    arms['raids']['all'].forEach(does);
    for (const { flies } of arms['balls']['all']) if (flies) does(flies);
    this.game['lobs']['all'].forEach(does);
    this.game.bout?.throws.all.forEach(does);
    if (this.game.bout?.bone?.out) does(this.game.bout.bone);
  }

  private note(o: object, keys: readonly string[], n: number): void {
    let p = this.past.get(o);
    if (!p) this.past.set(o, (p = new Float64Array(keys.length + 1)));
    for (let i = 0; i < keys.length; i++) p[i] = (o as Moves)[keys[i]!]!;
    p[keys.length] = n;
  }

  /** Have it all there as it was `late` steps before the last one, and put it back after. */
  shows(late: number, draws: () => void): void {
    const { game } = this;
    const dt = game['dt'];
    // for how long the others have gone on since their last step
    const on = (game['tick'] % 2) - late;
    const even = Math.abs(late) < 1e-3;
    if (even && !on) return draws();
    const { time } = game;
    const shown = game.shown();
    const { me } = game;
    try {
      if (!even) {
        // (nothing that goes by the clock knows what was before the start)
        game.time = Math.max(0, time - late * dt);
        for (const v of game.vehicles) this.puts(v, VEHICLE, this.n, -late);
        this.puts(game.view.chase, EYE, this.n, -late);
        if (game.bout?.wonder) this.puts(game.bout.wonder, WONDER, this.n, -late);
        for (const t of this.towers) this.puts(t, TOWER, this.n, -late);
        for (const o of game.bout?.great?.movers ?? []) this.puts(o, MOVER, this.n, -late);
        for (const v of game.vehicles) v.unsettle();
        this.trails(late);
        if (shown !== me) game.ahead.glides(-late);
      }
      this.flying((o) => this.puts(o, FLIES, this.flown, on / 2));
      this.drifts(on * dt, -late * dt);
      draws();
    } finally {
      this.back();
      game.time = time;
      if (!even) {
        for (const v of game.vehicles) v.unsettle();
        this.trails(0);
        if (shown !== me) game.ahead.glides(0);
      }
    }
  }

  /** One thing is that much of a step further on than after the last one. */
  private puts(o: object, keys: readonly string[], n: number, by: number): void {
    const p = this.past.get(o);
    if (!p || p[keys.length] !== n) return;
    const is = o as Moves;
    const [i, j] = [keys.indexOf('x'), keys.indexOf('y')];
    if (Math.abs(is.x! - p[i]!) + Math.abs(is.y! - p[j]!) > PUT) return;
    for (let k = 0; k < keys.length; k++) if (ONWARD.has(keys[k]!) && is[keys[k]!]! < p[k]!) return;
    for (let k = 0; k < keys.length; k++) {
      const key = keys[k]!;
      const now = is[key];
      if (now === undefined || now === p[k]) continue;
      const much = ROUND.has(key) ? turn(p[k]!, now) : now - p[k]!;
      if (much) this.put(is, key, now + much * by);
    }
  }

  private put(o: Moves, key: string, to: number): void {
    this.things.push(o);
    this.keys.push(key);
    this.was.push(o[key]!);
    o[key] = to;
  }

  /** What flies by itself is on its way: the small things for `on` seconds, which go every other
   * step, pieces and shots for `off`. */
  private drifts(on: number, off: number): void {
    const { game } = this;
    if (off) {
      for (const s of game['shots']) {
        this.put(s as unknown as Moves, 'x', s.x + s.vx * off);
        this.put(s as unknown as Moves, 'y', s.y + s.vy * off);
        this.put(s as unknown as Moves, 'z', s.z + s.vz * off);
      }
      for (const s of game.bout?.tricks.shells ?? []) {
        this.put(s as unknown as Moves, 'x', s.x + s.v[0] * off);
        this.put(s as unknown as Moves, 'y', s.y + s.v[1] * off);
      }
      for (const p of game.pieces.all) {
        if (p.asleep) continue;
        this.put(p as unknown as Moves, 'px', p.px + p.vx * off);
        this.put(p as unknown as Moves, 'py', p.py + p.vy * off);
        this.put(p as unknown as Moves, 'pz', p.pz + p.vz * off);
        const m = p.m as unknown as Moves;
        this.put(m, '12', m[12]! + p.vx * off);
        this.put(m, '13', m[13]! + p.vy * off);
        this.put(m, '14', m[14]! + p.vz * off);
      }
    }
    if (!on) return;
    this.drifted = true;
    for (const { load } of game.vehicles)
      if (load) this.put(load.heap as unknown as Moves, 'on', on);
    const { cubes } = game.fx;
    // the cubes fly by the time alone
    this.put(cubes.bits as unknown as Moves, 'now', cubes.bits.now + on);
    const { all, each, n } = cubes.rows;
    if (this.floats.length < all.length) this.floats = new Float32Array(all.length);
    this.floats.set(all.subarray(0, n * each));
    for (let o = 0; o < n * each; o += each) {
      all[o]! += all[o + 3]! * on;
      all[o + 1]! += all[o + 4]! * on;
      all[o + 2]! += lands(all[o + 2]!, all[o + 5]! * on, all[o + 6]!);
    }
    if (!game.bout) return;
    const { x, y, z, vx, vy, vz, awake } = game.bout.scrap as unknown as Flies;
    if (this.lies.length < awake.length * 3) this.lies = new Float32Array(awake.length * 6);
    const { lies } = this;
    for (let k = 0, o = 0; k < awake.length; k++, o += 3) {
      const i = awake[k]!;
      lies[o] = x[i]!;
      lies[o + 1] = y[i]!;
      lies[o + 2] = z[i]!;
      x[i]! += vx[i]! * on;
      y[i]! += vy[i]! * on;
      z[i]! += lands(z[i]!, vz[i]! * on, EDGE);
    }
  }

  private back(): void {
    const { things, keys, was } = this;
    for (let i = things.length - 1; i >= 0; i--) things[i]![keys[i]!] = was[i]!;
    things.length = keys.length = was.length = 0;
    if (!this.drifted) return;
    this.drifted = false;
    const { all, each, n } = this.game.fx.cubes.rows;
    all.set(this.floats.subarray(0, n * each));
    if (!this.game.bout) return;
    const { x, y, z, awake } = this.game.bout.scrap as unknown as Flies;
    for (let k = 0, o = 0; k < awake.length; k++, o += 3) {
      const i = awake[k]!;
      x[i] = this.lies[o]!;
      y[i] = this.lies[o + 1]!;
      z[i] = this.lies[o + 2]!;
    }
  }
}

/** How far up or down one goes that is so high up and that big: not into the ground, which it will
 * have bounced off by then. */
const lands = (z: number, by: number, size: number): number => (by < 0 && z + by < size ? 0 : by);

/** The loose cubes of an arena that are on their way. */
interface Flies {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly awake: readonly number[];
}
