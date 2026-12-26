import {
  bite,
  CRUMB,
  march,
  takeOut,
  weigh,
  type Bit,
  type Broken,
  type Hit,
  type Root,
  type Weight,
} from '../engine/breaking';
import { cube, sq } from '../engine/exact';
import { apply, within, type Mat4 } from '../engine/math';
import type { Brush } from '../engine/batch';
import { PASS, type Handle, type Renderer, type Site } from '../engine/renderer';
import { sent, spent } from '../engine/spent';
import type { Area } from '../engine/area';
import { COARSE, type Crowd, type Distant, type Shaped } from '../engine/shaped';
import { Volume } from '../engine/volume';
import type { Errands } from '../work/errands';
import type { Kind } from './kinds';
import { ROW, type Turned } from './turned';
import { Worn } from './worn';

/** What many things that look the same share, for as long as they are whole. */
export interface Model {
  readonly name: string;
  readonly vol: Volume;
  /** The same without its coat of paint, if it has one: that is what its blocks can take. */
  readonly under?: Volume | undefined;
  readonly h: Handle;
  /** The same in coarse, for the picture from above; null when the fine one does for that too. */
  readonly rough: Handle | null;
  readonly count: number;
  readonly kind: Kind;
  /** How big its blocks are: 1 as a rule, 2 or 3 for what grows. */
  readonly scale: number;
  /** How many blocks each of its blocks can carry; none said: any number. */
  readonly bears?: number;
  /** There is glass in it that a blast breaks. */
  readonly windows?: boolean;
  /** What it is from afar, where one sees so far, and who sits on it then. */
  readonly distant?: Afar | null;
  readonly crowd?: Afar['looks'] | null;
}

/** What a thing is from afar: the pictures of it in bigger and bigger blocks, how big those are and
 * how many of its own go to one of them along each side, and what throws its shadow there. */
export interface Afar {
  readonly looks: readonly { readonly size: number; readonly n: number; readonly h: Handle }[];
  readonly casts: Distant['casts'];
}

/** Put what a thing is from afar on the graphics chip, and take it back. */
export const farOff = (r: Renderer, { looks, casts }: Distant): Afar => ({
  looks: looks.map(({ size, n, mesh }) => ({ size, n, h: r.upload(mesh, PASS.far) })),
  casts,
});
export const letGo = (r: Renderer, a: Afar | null | undefined): void => {
  for (const l of a?.looks ?? []) r.release(l.h);
};

/** Put those who sit on a thing on the graphics chip, whose blocks are `scale` big. */
const seated = (r: Renderer, crowd: Crowd, scale: number): Afar['looks'] =>
  crowd.map(({ does, size, mesh }) => ({
    size: does,
    n: size / scale,
    h: r.upload(mesh, PASS.far),
  }));

export function makeModel(
  r: Renderer,
  name: string,
  { vol, mesh, rough, count, bears, windows, weight, distant, crowd }: Shaped,
  kind: Kind,
  scale = 1,
  under?: Volume,
  /** What whoever makes finer pictures calls it (game/fines.ts). */
  of = '',
): Model {
  weights.set(vol, weight);
  return {
    name,
    vol,
    under,
    h: r.upload(mesh, rough ? PASS.picture | PASS.sun : PASS.all, of),
    rough: rough && r.upload(rough, PASS.above),
    count,
    kind,
    scale,
    bears,
    windows,
    distant: distant && farOff(r, distant),
    crowd: crowd && seated(r, crowd, scale),
  };
}

const p = new Float64Array(3);
const q = new Float64Array(3);
/** Something told of a block: where in the world it is, or was, and what it is made of. */
export type Told<T = void> = (x: number, y: number, z: number, m: number) => T;

/** Which of its blocks there is any need to ask about: those in a box, and by what they are made of. */
export interface Among {
  readonly box?: Turned;
  readonly of?: Uint8Array;
}
const ANY: Among = {};
/** All there is, but where there is nothing. */
const ALL = new Uint8Array(256).fill(1);
ALL[0] = 0;

/** What whole things weigh, by their blocks. */
const weights = new WeakMap<Volume, Weight>();

/** The blocks of a thing that is gone, and had some of its own. */
export const NO_BLOCKS = new Volume(1, 1, 1);

/**
 * One thing of blocks in the world: a crate, a tree, a car's body, a piece knocked off something.
 * It shares its looks with the others of its kind until it is hurt; then it has blocks of its own.
 */
export class Solid {
  vol: Volume;
  /** The same without its coat of paint, if it has one (`Model.under`). */
  under: Volume | undefined;
  h: Handle;
  rough: Handle | null;
  /** Its middle in the world, and how far it reaches from there. */
  x = 0;
  y = 0;
  z = 0;
  readonly reach: number;
  /** Blocks it has left. */
  left: number;
  /** Whether its blocks and its picture are its own by now. */
  own = false;
  gone = false;
  /** Whether it is part of the world as it stands: what is kept of that has it in it. */
  stood = false;
  /** Whether it is still on its way up there (world/rising.ts): it counts as if it stood there, and is
   * only seen elsewhere. */
  rises = false;
  /** Whether a builder is looking it over, whether it was hit again meanwhile, and since when it
   * looks as it does. */
  busy = false;
  stale = false;
  since = -1;
  /** Which way it was last hit, and when it may give way again. */
  blowX = 0;
  blowY = 0;
  cool = 0;
  /** Until when it stays up whatever is left under it: someone is in there. */
  prop = 0;
  /** It is about to come down: since when. */
  weak = 0;
  /** Nothing in it bears anything any more. */
  shaken = false;
  /** It fell open to both sides (game/splits.ts): only what is under this level of its blocks is seen of it any
   * more, until the rest has come down for the rules as well; 0 for one that is seen whole. */
  open = 0;
  /** What it is to a mission, and how much of what it can take it has taken (`Kind.tough`): at 1 it
   * is over with it. */
  tag = '';
  strain = 0;
  /** In an arena: how many of its blocks are worth a loose cube, once that was asked for, and how many
   * it has lost since the last of those (game/scrap.ts). */
  per = 0;
  due = 0;
  /** The same: which of the vehicles it is a part of, in the order of the game's; -1 for none. */
  whose = -1;
  /** The same: which of them broke it, and has the first call on what comes out of it; -1 for none. */
  by = -1;
  /** What it is from afar since it was hurt, as of which picture of it, and whether a builder is at
   * another. */
  distant: Afar | null = null;
  asOf: Handle | null = null;
  asked = false;
  /** Its place among all that stands far off, once it was seen from there. */
  site: Site | null = null;
  /** The stretch of the ground it is over, and how high it goes. */
  readonly floor: { -readonly [K in keyof Area]: Area[K] };
  top = 0;
  /** Where blocks went out of it since a builder last looked it over. */
  readonly worn = new Worn();
  /** What it weighs and where it can stand, as it was when it was last looked over. */
  private known: Weight | null = null;
  /** Where its coarse picture goes, worked out when it is drawn after it moved. */
  private coarser: Mat4 | null = null;
  private shifted = true;

  constructor(
    public model: Model,
    public m: Mat4,
  ) {
    ({ vol: this.vol, h: this.h, rough: this.rough, count: this.left } = model);
    this.under = model.under;
    this.reach = model.h.reach * model.scale;
    this.floor = { x0: 0, y0: 0, x1: 0, y1: 0 };
    this.moved();
  }

  /** The same blocks in other colours from now on: for one that has all of them yet. */
  wears(model: Model): void {
    this.model = model;
    ({ vol: this.vol, h: this.h, rough: this.rough, under: this.under } = model);
  }

  get weight(): Weight {
    if (this.known) return this.known;
    let w = weights.get(this.model.vol);
    if (!w) weights.set(this.model.vol, (w = weigh(this.model.vol)));
    return w;
  }

  set weight(w: Weight) {
    this.known = w;
  }

  /** How much of it is left, in blocks of the usual size. */
  get bulk(): number {
    return this.left * cube(this.model.scale);
  }

  /** Called when `m` changed: where its middle is now. */
  moved(): void {
    const { m } = this;
    const [a, b, c] = this.model.h.middle;
    this.x = m[0]! * a + m[4]! * b + m[8]! * c + m[12]!;
    this.y = m[1]! * a + m[5]! * b + m[9]! * c + m[13]!;
    this.z = m[2]! * a + m[6]! * b + m[10]! * c + m[14]!;
    this.shifted = true;
    const w = Math.abs(m[0]!) * a + Math.abs(m[4]!) * b + Math.abs(m[8]!) * c;
    const d = Math.abs(m[1]!) * a + Math.abs(m[5]!) * b + Math.abs(m[9]!) * c;
    const { floor, x, y } = this;
    [floor.x0, floor.x1, floor.y0, floor.y1] = [x - w, x + w, y - d, y + d];
    this.top = this.z + Math.abs(m[2]!) * a + Math.abs(m[6]!) * b + Math.abs(m[10]!) * c;
  }

  /** A place in the world in its own blocks. The array given back is used again by the next call. */
  local(x: number, y: number, z: number, out = p): Float64Array {
    return within(this.m, x, y, z, out, this.model.scale);
  }

  /** Where in the world the middle of one of its cells is, by its number. */
  place(i: number): [number, number, number] {
    const { vol, m } = this;
    const a = (i % vol.sx) + 0.5;
    const b = (Math.floor(i / vol.sx) % vol.sy) + 0.5;
    const c = Math.floor(i / vol.sx / vol.sy) + 0.5;
    return [
      m[0]! * a + m[4]! * b + m[8]! * c + m[12]!,
      m[1]! * a + m[5]! * b + m[9]! * c + m[13]!,
      m[2]! * a + m[6]! * b + m[10]! * c + m[14]!,
    ];
  }

  /** Whether there is a block of it at a place in the world. */
  at(x: number, y: number, z: number): boolean {
    this.local(x, y, z);
    return this.vol.get(Math.floor(p[0]!), Math.floor(p[1]!), Math.floor(p[2]!)) !== 0;
  }

  /** The first of its blocks on the way from one place in the world to another. */
  way(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Hit | null {
    // not even near it: most ways end here
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const l = dx * dx + dy * dy + dz * dz || 1;
    const t = Math.max(
      0,
      Math.min(1, ((this.x - ax) * dx + (this.y - ay) * dy + (this.z - az) * dz) / l),
    );
    const far = sq(ax + dx * t - this.x) + sq(ay + dy * t - this.y) + sq(az + dz * t - this.z);
    if (far > this.reach * this.reach) return null;
    this.local(ax, ay, az, p);
    this.local(bx, by, bz, q);
    return march(this.vol, p[0]!, p[1]!, p[2]!, q[0]!, q[1]!, q[2]!);
  }

  /**
   * Take a ball of blocks out of it round a place in the world. `out` is told where in the world
   * each block was and what it was made of. Gives back how many went.
   */
  bite(x: number, y: number, z: number, r: number, out?: Told): number {
    if (this.gone) return 0;
    this.local(x, y, z);
    const a = p[0]!;
    const b = p[1]!;
    const c = p[2]!;
    r /= this.model.scale;
    const { sx, sy, sz } = this.vol;
    if (a < -r || b < -r || c < -r || a > sx + r || b > sy + r || c > sz + r) return 0;
    this.split();
    const { m } = this;
    const told = (i: number, j: number, k: number, stuff: number): void => {
      if (!out) return;
      const u = i + 0.5;
      const v = j + 0.5;
      const w = k + 0.5;
      out(
        m[0]! * u + m[4]! * v + m[8]! * w + m[12]!,
        m[1]! * u + m[5]! * v + m[9]! * w + m[13]!,
        m[2]! * u + m[6]! * v + m[10]! * w + m[14]!,
        stuff,
      );
    };
    const n = bite(this.vol, a, b, c, r, told, this.under);
    this.left -= n;
    if (n) {
      const far = r + 1;
      this.worn.at(a - far, b - far, c - far, a + far, b + far, c + far);
    }
    return n;
  }

  /** Its blocks are its own from now on. */
  private split(): void {
    if (this.own) return;
    this.own = true;
    this.vol = this.vol.clone();
  }

  /** One of its blocks is made of something else now, and that is no paint: so it is one under that, too. */
  private becomes(at: number, m: number): void {
    const { under, model } = this;
    if (!under) return;
    if (under === model.under) this.under = under.clone();
    this.under!.cells[at] = m;
  }

  /**
   * Have each of its blocks within `r` of a place in the world become what `into` says, which is
   * told where it is and what it is now: nothing at all, for one that goes. Gives back how many went.
   */
  alter(x: number, y: number, z: number, r: number, into: Told<number>, among = ANY): number {
    if (this.gone) return 0;
    const { box, of = ALL } = among;
    const { m } = this;
    const { vol: before, model } = this;
    this.local(x, y, z);
    const a = p[0]!;
    const b = p[1]!;
    const c = p[2]!;
    r /= model.scale;
    const { sx, sy, sz, cells } = before;
    const far = r * r;
    let x0 = Math.max(0, Math.floor(a - r));
    let x1 = Math.min(sx, Math.ceil(a + r));
    const [from, to] = [x0, x1];
    let n = 0;
    for (let k = Math.max(0, Math.floor(c - r)); k < Math.min(sz, c + r); k++) {
      const w = k + 0.5;
      const up = sq(w - c);
      const wx = m[8]! * w;
      const wy = m[9]! * w;
      const wz = m[10]! * w;
      for (let j = Math.max(0, Math.floor(b - r)); j < Math.min(sy, b + r); j++) {
        const v = j + 0.5;
        const off = sq(v - b);
        // a row that the ball does not get to
        if (off + up > far) continue;
        if (box) {
          box.row(m, j, k, from, to);
          x0 = ROW[0]!;
          x1 = ROW[1]!;
        }
        const vx = m[4]! * v;
        const vy = m[5]! * v;
        const vz = m[6]! * v;
        for (let i = x0, at = before.index(x0, j, k); i < x1; i++, at++) {
          const stuff = cells[at]!;
          if (!of[stuff]) continue;
          const u = i + 0.5;
          if (sq(u - a) + off + up > far) continue;
          const now = into(
            m[0]! * u + vx + wx + m[12]!,
            m[1]! * u + vy + wy + m[13]!,
            m[2]! * u + vz + wz + m[14]!,
            stuff,
          );
          if (now === stuff) continue;
          this.split();
          this.vol.cells[at] = now;
          this.worn.at(i, j, k, i + 1, j + 1, k + 1);
          if (!now) n++;
          else this.becomes(at, now);
        }
      }
    }
    this.left -= n;
    return n;
  }

  /**
   * Take out of it all that `goes` picks of its blocks within `r` of a place in the world. `goes`
   * and `out` are told where in the world each block is. Gives back how many went.
   */
  carve(
    x: number,
    y: number,
    z: number,
    r: number,
    goes: Told<boolean>,
    out?: Told,
    among?: Among,
  ): number {
    const into: Told<number> = (u, v, w, m) => {
      if (!goes(u, v, w, m)) return m;
      out?.(u, v, w, m);
      return 0;
    };
    return this.alter(x, y, z, r, into, among);
  }

  /** Whether a place in the world is over the ground it stands on. */
  over(x: number, y: number): boolean {
    this.local(x, y, this.z);
    return p[0]! > 0 && p[1]! > 0 && p[0]! < this.vol.sx && p[1]! < this.vol.sy;
  }

  /** `lx`, `ly`: how far it leans over for each block it is high. */
  draw(r: Brush, lx = 0, ly = 0): void {
    r.draw(this.h, this.m, lx, ly);
  }

  /** Hand it over as it stands, for what is kept of it: its shadow, and how it looks from above. */
  stands(to: Brush): void {
    this.draw(to);
    if (!this.rough) return;
    this.coarser ??= new Float32Array(16);
    if (this.shifted) {
      this.shifted = false;
      this.coarser.set(this.m);
      for (let i = 0; i < 12; i++) this.coarser[i]! *= COARSE;
    }
    to.draw(this.rough, this.coarser);
  }

  /** It looks another way now, or is gone: so do its shadow and the ground about it; `worn`: only where
   * that is, if one knows. */
  spoil(r: Renderer, worn?: Worn): void {
    if (!worn || worn.none) r.kept.spoil(this.floor, this.top);
    else {
      const { floor, top } = worn.over(this.m);
      r.kept.spoil(floor, top, true);
    }
    if (this.gone) r.kept.coats.drop(this);
  }

  /** Give its own picture back to the renderer: it is not drawn any more. What it had of its own is
   * given back as well: left to the browser, the blocks of what broke were half of all that lay about
   * until it cleared up. */
  free(r: Renderer): void {
    this.gone = true;
    if (this.own) this.empties();
    this.worn.taken();
    if (this.h !== this.model.h) r.release(this.h);
    if (this.rough && this.rough !== this.model.rough) r.release(this.rough);
    letGo(r, this.distant);
    this.distant = this.asOf = null;
    if (this.site) r.sites.gives(this.site);
    this.site = null;
  }

  /** Nobody asks for its blocks any more. */
  protected empties(): void {
    spent(this.vol.cells);
    if (this.under && this.under !== this.model.under) spent(this.under.cells);
    this.vol = NO_BLOCKS;
    this.under = undefined;
    this.own = false;
  }

  /** Every block it ever lost is back: it is what its model is again. */
  renew(r: Renderer): void {
    this.free(r);
    const { model } = this;
    ({ vol: this.vol, h: this.h, rough: this.rough, count: this.left } = model);
    this.under = model.under;
    this.own = this.gone = this.busy = this.stale = false;
    this.since = -1;
    this.prop = this.weak = this.strain = this.open = 0;
    this.shaken = false;
    this.known = null;
  }
}

/** How many blocks each block of it can carry as it is by now. */
export const bearsOf = ({ shaken, model }: Solid): number => (shaken ? 1e-3 : (model.bears ?? 0));

/** Fewer blocks than this off a tree are loose leaves. */
const TWIG = 7;

/** What fell off something: its blocks, and where they are in the world. */
export type Fell = (bit: Bit, from: Solid) => void;

/** Seconds between two looks at a thing that is being shot to bits: in the picture, and out of it. */
const PAUSE = { seen: 0.08, unseen: 0.6 } as const;

/**
 * Has things that were hit looked over by the builders and puts what comes back in place: the new
 * picture of what is left, the pieces that came away. A thing is looked over by one builder at a
 * time and only so often; hit again meanwhile, it goes round once more.
 */
export class Mender {
  private now = 0;
  private readonly waiting = new Map<Solid, Root>();
  /** Those that are to be looked over again when nobody is in there any more. */
  readonly propped = new Set<Solid>();

  constructor(
    private readonly r: Renderer,
    private readonly errands: Errands,
    private readonly seen: (s: Solid) => boolean,
    /** A part of something that moves is to be where it is now, and not where it was last drawn. */
    private readonly settles: (s: Solid) => void,
    private readonly fell: Fell,
    private readonly crumb: (x: number, y: number, z: number, m: number, from: Solid) => void,
    /** One that fell open stands after all. */
    private readonly stands: (s: Solid) => void,
  ) {}

  /** Those whose turn has come. */
  step(now: number): void {
    this.now = now;
    for (const [s, root] of this.waiting) {
      if (!s.gone && now < s.since + this.pause(s)) continue;
      this.waiting.delete(s);
      this.look(s, root);
    }
    for (const s of this.propped) {
      if (!s.gone && (now < s.prop || s.busy)) continue;
      this.propped.delete(s);
      if (s.weak) this.look(s, 'floor');
      else if (s.open) this.stands(s);
    }
  }

  clear(): void {
    this.waiting.clear();
    this.propped.clear();
    this.now = 0;
  }

  private pause(s: Solid): number {
    return this.seen(s) ? PAUSE.seen : PAUSE.unseen;
  }

  mend(s: Solid, root: Root): void {
    if (s.gone) return;
    if (s.busy) s.stale = true;
    else if (s.since >= 0 && this.now < s.since + this.pause(s)) this.waiting.set(s, root);
    else this.look(s, root);
  }

  /** From now on it looks like that. */
  private looks(s: Solid, { mesh, rough }: Pick<Broken, 'mesh' | 'rough'>): void {
    const old = [s.h, s.rough];
    const { model } = s;
    // it keeps its own blocks' middle, or it would jump on the screen
    s.h = this.r.upload(mesh ?? NOTHING, model.h.passes);
    if (s.rough) s.rough = this.r.upload(rough ?? NOTHING, PASS.above);
    sent(mesh, rough);
    for (const h of old) if (h && h !== model.h && h !== model.rough) this.r.release(h);
  }

  /** One falls open: only what is under that level of its blocks is seen any more, and looks like that; or
   * with 0 all that is left of it. */
  opens(s: Solid, level: number, look: Pick<Broken, 'mesh' | 'rough'>): void {
    s.open = level;
    this.looks(s, look);
    if (s.stood) s.spoil(this.r);
  }

  private look(s: Solid, root: Root): void {
    if (s.gone || s.busy) return;
    s.busy = true;
    s.stale = false;
    s.since = this.now;
    const { vol } = s;
    const size = [vol.sx, vol.sy, vol.sz] as const;
    const crumb = s.model.scale > 1 ? TWIG : CRUMB;
    const propped = this.now < s.prop;
    const { open } = s;
    const worn = s.worn.taken();
    /** Whether what came back is of a thing that is gone meanwhile, or whole again. */
    const late = (): boolean => s.gone || s.vol !== vol;
    let shown = false;
    const shows = (done: Broken): void => {
      shown = true;
      // (it fell open meanwhile, and there is a picture of what is left of it)
      if (s.open !== open) return sent(done.mesh, done.rough);
      this.looks(s, done);
      if (!s.stood) return;
      // where it was hit, and where something came away by that
      for (const { at, size } of done.bits)
        worn.at(...at, at[0] + size[0], at[1] + size[1], at[2] + size[2]);
      for (const i of done.crumbs) {
        const [x, y, z] = [
          i % vol.sx,
          Math.floor(i / vol.sx) % vol.sy,
          Math.floor(i / vol.sx / vol.sy),
        ];
        worn.at(x, y, z, x + 1, y + 1, z + 1);
      }
      s.spoil(this.r, worn);
    };
    this.errands.do(
      {
        kind: 'settle',
        cells: vol.cells.slice(),
        size,
        root,
        coarse: s.rough ? COARSE : 0,
        crumb,
        bears: root === 'floor' ? bearsOf(s) : 0,
        propped,
        under: propped ? open : 0,
      },
      (done) => {
        if (late()) return;
        s.busy = false;
        if (done.bits.length || done.crumbs.length) this.settles(s);
        // take out here what came away there
        let off = 0;
        for (const b of done.bits) off += takeOut(vol, b);
        for (const i of done.crumbs) {
          const m = vol.cells[i]!;
          if (!m) continue;
          vol.cells[i] = 0;
          off++;
          const at = [i % vol.sx, Math.floor(i / vol.sx) % vol.sy, Math.floor(i / vol.sx / vol.sy)];
          this.crumb(...apply(s.m, [at[0]! + 0.5, at[1]! + 0.5, at[2]! + 0.5]), m, s);
        }
        s.left -= off;
        if (!shown) shows(done);
        for (const b of done.bits) this.fell(b, s);
        s.weight = done.weight;
        if (propped) this.propped.add(s);
        s.weak = propped && done.weak ? s.weak || this.now : 0;
        // (now all that is left of it is seen again)
        if (!propped && s.open === open) s.open = 0;
        if (!done.weight.count) s.gone = true;
        else if (s.stale) this.mend(s, root);
      },
      (done) => {
        // what fell off it is seen where it was until it is there as a piece of its own
        if (!shown && !late() && !done.bits.length) shows(done);
      },
    );
  }
}

const NOTHING = {
  quads: new Uint32Array(0),
  quadCount: 0,
  faces: new Uint8Array(0),
  faceCount: 0,
  size: [1, 1, 1],
} as const;
