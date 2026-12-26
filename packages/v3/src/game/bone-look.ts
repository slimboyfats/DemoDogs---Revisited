import { M } from '../engine/materials';
import {
  chain,
  identity,
  rotation,
  scaling,
  translation,
  type Mat4,
  type Vec3,
} from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { catches, line } from '../fx/throws';
import { turn } from '../world/course';
import type { Model } from '../world/solid';
import { COMES, type Bone } from './bone';
import type { Bout } from './bout';
import type { Game } from './game';
import { ring } from './lobs';
import { lookOf } from './looks';
import type { Planet } from './planet';
import type { Vehicle } from './vehicle';

/** How big its blocks are as it lies there, on somebody's roof, and as it goes round a planet it was brought
 * to. */
const SIZES = { lies: 1.5, held: 0.95, mouth: 1.1, home: 0.8 } as const;
/** How high over the ground it hangs, how far up and down it goes there, how fast, and how it leans. */
const HANGS = { over: 10, bobs: 6, beats: 2.6, leans: 0.22 } as const;
/** How far over a pile it is, and what is told of whoever has it over that. */
const OVER = 5;
/** Seen from further off than that it is drawn bigger, up to so much: from anywhere one sees who has it. */
const GROWS = { from: 340, most: 2.3 } as const;
/** How high up the line of light goes that says from anywhere where it is, and where it begins over it. */
const LIGHT = { high: 620, from: 14 } as const;
/** Those at home go round it: how far out beyond the dome, how high up, and how fast. */
const ROUND = { out: 26, high: 150, turns: 0.35 } as const;
/** For so long it is bigger as somebody gets it, and by how much; and it leaps up there from where it lay, in
 * so many seconds and so high. */
const POPS = { lasts: 0.35, much: 0.7, leaps: 0.2, high: 46 } as const;
/** Whoever nothing can be done to yet lights up: so often a second, so much, and less in the last moments. */
const GLOWS = { beats: 2.5, least: 0.12, much: 0.55, ends: 0.35 } as const;

/** A dog has it across in its mouth (pups.ts), and what is flat of it looks back and up, so much. Whoever is as far
 * off as `from` sees less and less of that: until `to` it goes up over the head and turns its broad side to them. */
const MOUTH = { leans: 0.5, from: 340, to: 560, over: 1 } as const;
const ACROSS = chain(rotation(2, Math.PI / 2), rotation(1, Math.PI / 2));

/** What there is to be seen of the golden bone. */
export class BoneLook {
  private readonly model: Model;
  private readonly target: Handle;
  private readonly at: Mat4 = identity();
  private popped = -9;
  /** Where it was as somebody got it. */
  private was: Vec3 = [0, 0, 0];
  /** How high over the ground the upper end of it is. */
  top = 0;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    private readonly bone: Bone,
  ) {
    this.model = game.world.model('prize-bone');
    this.target = lookOf(game.r, 'arms-target', PASS.picture);
  }

  /** Somebody has it now. */
  taken(v: Vehicle): void {
    const { game, bout, bone } = this;
    this.popped = game.time;
    this.was = [bone.x, bone.y, bone.z + HANGS.over];
    const { x, y, z, vx, vy } = game.shown(v);
    if (game.fx.seen(x, y)) catches(game.fx, x, y, z + 30, vx, vy, bout.colour(v));
  }

  /** How much whoever has it shines with so many seconds left in which nothing can be done to them. */
  glows(left: number): number {
    const { beats, least, much, ends } = GLOWS;
    const beat = 0.5 + 0.5 * Math.cos(left * beats * Math.PI * 2);
    return (least + (much - least) * beat) * Math.min(1, left / ends);
  }

  /** It was struck off somebody. */
  off([x, y, z]: Vec3): void {
    const { fx } = this.game;
    if (fx.seen(x, y)) bang(fx, x, y, z, 1.1);
  }

  /** It is at home there. */
  home(p: Planet): void {
    const { game } = this;
    p.feast(1);
    game.world.gust(p.x, p.y, 22, game.time);
  }

  draw(r: Renderer): void {
    const { game, bout, bone } = this;
    const { time } = game;
    this.homes(r);
    const { state, x, y, z, a, t } = bone;
    if (state === 'none') return;
    const off = Math.hypot(x - r.from[0]!, y - r.from[1]!);
    const grown = Math.max(1, Math.min(GROWS.most, off / GROWS.from));
    const v = state === 'held' ? game.shown(bone.holder!) : null;
    const light = bone.holder ? bout.colour(bone.holder) : M.fireGold;
    if (v) {
      const pops = Math.max(0, 1 - (time - this.popped) / POPS.lasts);
      const mouth = game.pups.mouth(bone.holder!);
      const far = Math.max(0, Math.min(1, (off - MOUTH.from) / (MOUTH.to - MOUTH.from)));
      const held = mouth ? SIZES.mouth + (SIZES.held - SIZES.mouth) * far : SIZES.held;
      const size = held * grown * (1 + POPS.much * pops * pops);
      const over = bone.over(v) + OVER;
      const [ox, oy, oz] = v.load!.heap.carries(v, over);
      const wide = this.model.vol.sx * size;
      // it lies across, as in a dog's mouth, and what is flat of it looks back and up
      const m = mouth
        ? this.bitten(mouth, v, far, wide)
        : chain(
            v.frames(0, 1, this.at),
            translation(ox, oy, over + oz),
            rotation(1, -0.5),
            rotation(2, Math.PI / 2),
            translation(0, 0, wide / 2),
            rotation(1, Math.PI / 2),
          );
      const k = Math.min(1, (time - this.popped) / POPS.leaps);
      if (k < 1) {
        const [bx, by, bz] = this.was;
        m[12]! += (bx - m[12]!) * (1 - k);
        m[13]! += (by - m[13]!) * (1 - k);
        m[14]! += (bz - m[14]!) * (1 - k) + POPS.high * 4 * k * (1 - k);
      }
      this.puts(r, m, size, 0.5);
      this.top = mouth ? m[14]! + wide / 2 : v.z + over + oz + wide;
      // (whoever has it knows)
      if (bone.holder !== game.me) this.shines(r, v.x, v.y, this.top + LIGHT.from, light);
      return;
    }
    const lands = state === 'comes';
    const bobs =
      state === 'lies' ? HANGS.over + Math.sin(t * HANGS.beats) * HANGS.bobs : HANGS.over;
    const spin = state === 'flies' ? t * 11 : HANGS.leans;
    const m = chain(translation(x, y, z + bobs), rotation(2, a), rotation(1, spin));
    const size = SIZES.lies * grown;
    this.puts(r, m, size, 0);
    if (lands) ring(r, this.target, [x, y, 0], t / COMES.takes, time, 1.7);
    this.top = z + bobs + this.model.vol.sz * size;
    this.shines(r, x, y, lands ? 0 : this.top + LIGHT.from, light);
  }

  /** Where it is, so wide, that somebody has in their `mouth`: there, or, seen from `far` off (0 to 1), over the
   * head, for all to see. */
  private bitten(mouth: Mat4, v: Vehicle, far: number, wide: number): Mat4 {
    const { leans, over } = MOUTH;
    const [ex, ey] = this.game.r.from;
    const a = Math.atan2(mouth[1]!, mouth[0]!);
    // it looks the same from in front and from behind, so it never goes round by more than a quarter
    const eye = turn(a, Math.atan2(v.y - ey!, v.x - ex!));
    const behind = Math.abs(eye) <= Math.PI / 2;
    const on = behind ? eye : eye - Math.sign(eye) * Math.PI;
    const back = leans * (1 - far + (behind ? far : -far));
    const up = v.z + this.game.finery.top(this.bone.holder!) + over + wide / 2;
    const at = (i: number, there: number): number =>
      mouth[12 + i]! + (there - mouth[12 + i]!) * far;
    return chain(
      translation(at(0, v.x), at(1, v.y), at(2, up)),
      rotation(2, a + on * far),
      rotation(1, -back),
      ACROSS,
    );
  }

  /** A line of light goes up from there: that is seen over all that stands between. */
  private shines(r: Renderer, x: number, y: number, from: number, light: number): void {
    line(r, [x, y, from], [x, y, from + LIGHT.high], 0, this.game.time, light);
  }

  /** It stands on the middle of its foot at a place, or `mid` (0.5) its middle is there. */
  private puts(r: Renderer, m: Mat4, size: number, mid: number): void {
    const { h, vol } = this.model;
    const [sx, sy, sz] = [vol.sx / 2, vol.sy / 2, vol.sz * mid];
    r.draw(h, chain(m, scaling(size), translation(-sx, -sy, -sz)));
  }

  /** Those that are at home go round what is there: one sees how many. */
  private homes(r: Renderer): void {
    const { game, bout, bone } = this;
    for (const p of bout.planets) {
      const n = bone.home[p.k]!;
      const far = bout.arena.homes[p.k]!.r + ROUND.out;
      for (let i = 0; i < n; i++) {
        const b = (i / n) * Math.PI * 2 + game.time * ROUND.turns * (p.k ? -1 : 1);
        const [x, y] = [p.x + Math.cos(b) * far, p.y + Math.sin(b) * far];
        const m = chain(translation(x, y, ROUND.high), rotation(2, b * 2.7), rotation(1, 0.35));
        this.puts(r, m, SIZES.home, 0.5);
      }
    }
  }
}
