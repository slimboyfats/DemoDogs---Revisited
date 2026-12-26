import { about } from '../engine/area';
import { pow } from '../engine/exact';
import { MARK } from '../engine/marks';
import { chain, rotation, scaling, translation, type Mat4, type Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { glints } from '../fx/arena';
import { dives, ploughs } from '../fx/cod';
import {
  BAIT,
  COD,
  COD_BODY,
  COD_FIN,
  COD_FLUKE,
  COD_HEAD,
  COD_JAW,
  COD_TAIL,
  POLES,
  SPINE,
} from '../models/catfish';
import { sizeOf } from '../models/things';
import { COMES, LUNGES, type Catfish } from './catfish';
import type { Game } from './game';
import { ring } from './lobs';

/** How long its pieces are from its neck back, one after another. */
const BODY = COD_BODY.long * COD;
const TAIL = BODY + COD_TAIL.long * COD;
export const REACH = TAIL + COD_FLUKE.long * COD;
/** How far each piece goes into the one before it, in its own blocks: no gap opens as it bends. */
const INTO = 2.4;
/** How it winds as it swims: how far to the sides its tail goes, how much of that there is of it
 * further up, how many times along it, and how fast, still and for each block a second. */
const WINDS = { wide: 30, grows: 1.4, each: 0.019, beats: 2.2, more: 0.014 } as const;
/** Its fins hang so far behind its neck, so far to the side and so far under the line of its spine,
 * all in its blocks, and flap that far. */
const FINS = { back: 8, aside: 9, under: 4, flaps: 0.4 } as const;
/** How far its jaw drops and its head goes up as it opens its mouth, in radians. */
const GAPES = { jaw: 0.82, head: 0.32 } as const;
/** Its mouth opens in this part of the way up, stays open for so many seconds once it is out, and is
 * shut so many after that. */
const SNAPS = { from: 0.42, over: 0.34, stays: 0.15, shuts: 0.07 } as const;
/** It is under the ice, or a part of it, as long as its middle is no higher than that. */
const SUNK = 64;
/** Its sail: how far behind its neck, and how the scratch is that it leaves: how broad, how bold, how
 * long each piece of it. */
const SAIL = { back: 62, wide: 8, bold: 0.95, long: 26 } as const;
const SIZE = sizeOf('bait');
/** How high up the hook hangs, and from how deep the next one jumps to it. */
const HOOK = 23 * sizeOf('bait-poles');
const DEEP = 60;
/** How high the poles are that it hangs from. */
const HIGH = POLES.high * sizeOf('bait-poles');
/** How high the line is tied on, and how thick it is. */
const LINE = { high: 17, thick: 1.7 } as const;
/** How big the ring is beside the one that is drawn. */
const RING = 18.5;

/** What there is to be seen of the catfish: all its pieces, one behind the other on the way its neck
 * has gone, the ring where it will come up, and the bait on its hook or on its line. */
export class Look {
  private was = 0;
  /** How far it is with its winding. */
  private beat = 0;
  /** Where the last piece of the scratch of its sail ends. */
  private last: readonly [number, number] | null = null;
  private splashed = false;

  constructor(
    private readonly game: Game,
    private readonly fish: Catfish,
  ) {}

  /** Where it is so many blocks behind its neck, winding as it swims. */
  private back(far: number): Vec3 {
    const { trail, speed } = this.fish;
    const [x, y, z] = trail.back(far);
    const [u, v] = trail.back(far + 12);
    const l = Math.hypot(x - u, y - v) || 1;
    const { wide, grows, each } = WINDS;
    const calm = speed < 320 ? 1 : 0.7;
    const off = wide * calm * pow(far / REACH, grows) * Math.sin(this.beat - far * each);
    return [x - ((y - v) / l) * off, y + ((x - u) / l) * off, z];
  }

  /** How far its mouth is open, from 0 to 1. */
  private get gapes(): number {
    const { does, t, lunge } = this.fish;
    if (does === 'lunges') {
      const k = (t / lunge!.takes - SNAPS.from) / SNAPS.over;
      return Math.max(0, Math.min(1, k));
    }
    if (does === 'leaps') return Math.max(0, Math.min(1, 1 - (t - SNAPS.stays) / SNAPS.shuts));
    // it has just seen that the bait is gone
    if (does === 'hunts' && t < 0.7) return 0.6 * Math.sin((t / 0.7) * Math.PI);
    return 0.05;
  }

  /** Whether any of it that is out of the ice is on the way from one place to another. */
  bars([x, y, z]: Vec3, [tx, ty, tz]: Vec3): boolean {
    const { fish } = this;
    if (fish.does !== 'leaps' && fish.z < -100) return false;
    const [dx, dy, dz] = [tx - x, ty - y, tz - z];
    const long = dx * dx + dy * dy + dz * dz || 1;
    for (let far = 0; far < REACH; far += 60) {
      const [px, py, pz] = fish.trail.back(far);
      if (pz < -40) continue;
      const k = ((px - x) * dx + (py - y) * dy + (pz - z) * dz) / long;
      if (k < 0.05 || k > 1) continue;
      if (Math.hypot(x + dx * k - px, y + dy * k - py, z + dz * k - pz) < 58) return true;
    }
    return false;
  }

  draw(r: Renderer): void {
    const { game, fish } = this;
    const dt = Math.max(0, Math.min(0.1, game.time - this.was));
    this.was = game.time;
    this.beat += (WINDS.beats + fish.speed * WINDS.more) * dt;
    this.swims(r);
    this.cuts(r);
    this.bait(r);
    const { lunge, does, t } = fish;
    if (does !== 'lunges') return;
    const { x, y, takes } = lunge!;
    const look = game.world.model('arms-target').h;
    ring(r, look, [x, y, 0.3], t / takes, game.time, LUNGES.r / RING);
  }

  // ---- all of it

  private swims(r: Renderer): void {
    const { game, fish } = this;
    const { world } = game;
    const [x, y] = this.back(90);
    const near = r.knows(about(x, y, 150), 190);
    const cut = near && r.before(x, y, 170);
    /** One of its pieces, its middle so high up. */
    const puts = (name: string, m: Mat4, z: number): void => {
      const model = world.model(name);
      if (!near) {
        // from afar one does not see through the ice
        if (z > -90) world.afar(model, model.h, m, x, y);
        return;
      }
      r.sunk = z < SUNK;
      r.cut = cut && z > -40;
      r.draw(model.h, m);
      r.sunk = r.cut = false;
    };
    const open = this.gapes;
    const [hx, hy, hz] = this.back(0);
    const steep = Math.atan2(fish.vz, Math.max(60, fish.speed));
    const roll = fish.does === 'leaps' ? Math.sin(fish.t * 3.2) * 0.35 : 0;
    const head = chain(
      translation(hx, hy, hz),
      rotation(2, fish.a - Math.sin(this.beat + 0.6) * 0.1),
      rotation(1, -steep - open * GAPES.head),
      rotation(0, roll),
      scaling(COD),
      translation(0, -COD_HEAD.mid, -SPINE),
    );
    const on = hz + Math.sin(steep) * 70;
    puts('cod-head', head, on);
    const jaw = chain(
      head,
      translation(3.4, COD_HEAD.mid, COD_JAW.hinge),
      rotation(1, open * GAPES.jaw),
      translation(0, -COD_JAW.mid, -COD_JAW.hinge),
    );
    puts('cod-jaw', jaw, on);
    const [body, z] = this.piece(0, BODY, COD_BODY, roll * 0.8);
    puts('cod-body', body, z);
    for (const side of [1, -1]) {
      const flaps = Math.sin(this.beat * 1.3) * FINS.flaps + 0.25;
      const fin = chain(
        body,
        translation(
          COD_BODY.long - FINS.back,
          COD_BODY.mid + side * FINS.aside,
          SPINE - FINS.under,
        ),
        // the other one is the same, turned over
        rotation(0, side > 0 ? -flaps : Math.PI + flaps),
        rotation(2, 0.5),
        translation(-COD_FIN.long * 0.6, 0, -COD_FIN.high / 2),
      );
      puts('cod-fin', fin, z);
    }
    const [tail, tz] = this.piece(BODY, TAIL, COD_TAIL, roll * 0.5);
    puts('cod-tail', tail, tz);
    const [fluke, fz] = this.piece(TAIL, REACH, COD_FLUKE, 0);
    puts('cod-fluke', fluke, fz);
  }

  /** One piece of it, from so far behind its neck to so far: how it lies, and how high its middle. */
  private piece(
    from: number,
    to: number,
    { long, mid }: { readonly long: number; readonly mid: number },
    roll: number,
  ): readonly [Mat4, number] {
    const [x, y, z] = this.back(from);
    const [u, v, w] = this.back(to);
    const [dx, dy, dz] = [x - u, y - v, z - w];
    const m = chain(
      translation(x, y, z),
      rotation(2, Math.atan2(dy, dx)),
      rotation(1, -Math.atan2(dz, Math.hypot(dx, dy))),
      rotation(0, roll),
      scaling(COD),
      translation(INTO - long, -mid, -SPINE),
    );
    return [m, (z + w) / 2];
  }

  /** Its sail cuts through the ice: that is thrown up to both sides, and a white line is left. */
  private cuts(r: Renderer): void {
    const { game, fish } = this;
    const { fx } = game;
    const [x, y, z] = fish.trail.back(SAIL.back);
    if (z < -110 || z > 20 || fish.speed < 60) {
      this.last = null;
      return;
    }
    if (fx.seen(x, y)) {
      const [c, s] = [Math.cos(fish.a), Math.sin(fish.a)];
      ploughs(fx, x + c * 34, y + s * 34, c * fish.speed, s * fish.speed);
    }
    const { last } = this;
    const far = last ? Math.hypot(x - last[0], y - last[1]) : 0;
    if (last && far < SAIL.long) return;
    this.last = [x, y];
    if (last && far < SAIL.long * 4) r.marks.lay(...last, x, y, SAIL.wide, SAIL.bold, MARK.ice);
  }

  // ---- what it is after

  private bait(r: Renderer): void {
    const { game, fish } = this;
    const { bait, does, t, bx, by, holder } = fish;
    const { fx, time, world } = game;
    if (bait === 'gone' || game.bout?.bone) {
      this.splashed = false;
      return;
    }
    const model = world.model('bait');
    const nose = translation(1 - BAIT.long, -BAIT.wide / 2, -9);
    let m: Mat4;
    if (bait === 'hangs') {
      // up out of the hole and onto the hook; then it only sways there
      const k = does === 'comes' ? Math.min(1, (t - COMES.poles) / (COMES.takes - COMES.poles)) : 1;
      if (does === 'comes') this.poles(r, Math.min(1, t / COMES.poles));
      if (k < 0) return;
      const up = k * (2 - k);
      const z = HOOK - 4 - (HOOK + DEEP) * (1 - up);
      if (k < 1 && !this.splashed) {
        this.splashed = true;
        dives(fx, 0, 0, 26);
      }
      const sways = Math.sin(time * 1.7) * 0.12;
      m = chain(
        translation(0, 0, z),
        rotation(2, time * 0.7 + (1 - k) * 9),
        rotation(1, sways - Math.PI / 2),
        scaling(SIZE),
        nose,
      );
    } else if (holder) {
      // it hops along behind them, its tail beating
      const v = game.shown(holder);
      const [tx, ty, tz] = this.tied(v.x, v.y, v.z, v.a, v.spec.hull.long);
      const hops = Math.abs(Math.sin(time * 9.5)) * Math.min(9, v.speed * 0.025);
      const [dx, dy] = [tx - bx, ty - by];
      const z = 11 + hops;
      const a = Math.atan2(dy, dx);
      const head = BAIT.long * SIZE * 0.5;
      const [nx, ny] = [bx + Math.cos(a) * head, by + Math.sin(a) * head];
      m = chain(
        translation(nx, ny, z + 9),
        rotation(2, a + Math.sin(time * 15) * 0.16),
        rotation(0, Math.sin(time * 15 + 1) * 0.35),
        scaling(SIZE),
        nose,
      );
      this.line(r, [nx, ny, z + 9], [tx, ty, tz]);
    } else {
      // it flops about on the ice
      const flops = Math.abs(Math.sin(time * 7));
      m = chain(
        translation(bx, by, 14 + flops * 16),
        rotation(2, Math.floor((time * 7) / Math.PI) * 1.9),
        rotation(0, Math.PI / 2),
        rotation(1, Math.sin(time * 14) * 0.3),
        scaling(SIZE),
        translation(-BAIT.long / 2, -BAIT.wide / 2, -BAIT.high / 2),
      );
    }
    if (r.knows(about(bx, by, 32), 100)) r.draw(model.h, m);
    else world.afar(model, model.h, m, bx, by);
    if (fx.seen(bx, by)) glints(fx, bx, by, 26, bait === 'hangs' ? POLES.high * 2 : 44);
  }

  /** New ones come up out of the ice, `k` of the way. */
  private poles(r: Renderer, k: number): void {
    const { world } = this.game;
    const { stand } = this.fish;
    const under = (1 - k * k * (3 - 2 * k)) * HIGH;
    const m = chain(translation(0, 0, -under), stand);
    const model = world.model('bait-poles');
    if (r.knows(about(0, 0, 80), HIGH)) {
      r.sunk = under > 0;
      r.draw(model.h, m);
      r.sunk = false;
    } else world.afar(model, model.h, m, 0, 0);
  }

  /** Where on a vehicle the line is tied. */
  private tied(x: number, y: number, z: number, a: number, long: number): Vec3 {
    return [x - Math.cos(a) * long, y - Math.sin(a) * long, z + LINE.high];
  }

  private line(r: Renderer, [x, y, z]: Vec3, [u, v, w]: Vec3): void {
    const [dx, dy, dz] = [u - x, v - y, w - z];
    const flat = Math.hypot(dx, dy);
    const { thick } = LINE;
    const m = chain(
      translation(x, y, z),
      rotation(2, Math.atan2(dy, dx)),
      rotation(1, Math.atan2(flat, dz)),
      scaling(thick, thick, Math.hypot(flat, dz)),
      translation(-0.5, -0.5, 0),
    );
    r.draw(this.game.world.model('bait-line').h, m);
  }
}
