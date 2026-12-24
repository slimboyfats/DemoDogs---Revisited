import { chain, rotation, translation, type Vec3 } from '../engine/math';
import type { Handle, Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { chainOf } from '../fx/arsenal';
import { BALL } from '../models/arsenal';
import type { Solid } from '../world/solid';
import type { Hit } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** How one swings: how far off the middle of whoever has it, how many seconds it takes to get out
 * there, how fast it goes round, in radians a second, and how high over what that one drives on. */
const SWINGS = { far: 92, out: 0.45, turns: 5.6, high: 17 } as const;
/** What part of what one carries comes off, and how many cubes more, if it strikes them; how hard they
 * fly, and what part of them is for whoever swings it. */
const HIT: Hit = { part: 0.4, least: 35, hard: 320, spoils: 0.8 };
/** How hard whoever it strikes is thrown on and up, what their frame has of it, and for how many
 * seconds after that it goes by them, and by anything else. */
const BLOWS = { on: 520, up: 140, harm: 0.3, again: 0.9, thing: 0.22 } as const;
/** How big a lump it has out of what stands there, and out of what others have brought home, and how
 * many cubes that is at the most. */
const LUMP = { thing: 17, planet: 21, most: 70 } as const;

/** One that is swung. */
interface Swing {
  readonly by: Vehicle;
  readonly at: number;
  /** Which way it hung when that began. */
  readonly a: number;
  /** Until when it goes by each that it has struck. */
  readonly spares: Map<Vehicle | Solid | 'planet', number>;
}

/** Balls of iron on a chain that swing round whoever has one, and go through what is in their way. */
export class Balls {
  private readonly all: Swing[] = [];

  constructor(
    private readonly game: Game,
    private readonly look: Handle,
  ) {}

  clear(): void {
    this.all.length = 0;
  }

  /** One is let go: it swings for as long as there is something of its time left. */
  starts(by: Vehicle): void {
    const { game } = this;
    this.all.push({ by, at: game.time, a: by.a, spares: new Map() });
    game.noise('hook', by.x, by.y, by === game.me ? 1 : 0.7);
  }

  /** Where one is, seen from the middle of whoever swings it. */
  private round({ at, a }: Swing): Vec3 {
    const t = this.game.time - at;
    const far = SWINGS.far * Math.min(1, t / SWINGS.out);
    const on = a + t * SWINGS.turns;
    return [Math.cos(on) * far, Math.sin(on) * far, SWINGS.high];
  }

  step(): void {
    const { game } = this;
    for (const w of [...this.all]) {
      const { by } = w;
      const s = by.special;
      if (!by.alive || s?.kind !== 'ball' || !s.on) {
        this.all.splice(this.all.indexOf(w), 1);
        continue;
      }
      const t = game.time - w.at;
      const [dx, dy, dz] = this.round(w);
      const at: Vec3 = [by.x + dx, by.y + dy, by.z + dz];
      const on = w.a + t * SWINGS.turns + Math.PI / 2;
      this.meets(w, at, Math.cos(on), Math.sin(on));
      // it is heard once each time round
      const turns = (time: number): number =>
        Math.floor((time * SWINGS.turns) / Math.PI / 2 + 0.25);
      if (turns(t) !== turns(t - 1 / 60))
        game.noise('swing', at[0], at[1], by === game.me ? 0.8 : 0.6);
    }
  }

  /** Whether it goes by somebody or something for now; if not it does from now on. */
  private spares(w: Swing, o: Vehicle | Solid | 'planet', secs: number): boolean {
    const { time } = this.game;
    if ((w.spares.get(o) ?? 0) > time) return true;
    w.spares.set(o, time + secs);
    return false;
  }

  private meets(w: Swing, at: Vec3, c: number, s: number): void {
    const { game } = this;
    const { by } = w;
    const [x, y, z] = at;
    const bout = game.bout!;
    for (const v of game.vehicles) {
      if (!v.alive || v.safe > 0 || !game.foes(by, v)) continue;
      const { long, wide, high } = v.spec.hull;
      const room = BALL / 2 + (long + wide) / 2 + v.load!.reach * 0.4;
      if (Math.hypot(v.x - x, v.y - y) > room) continue;
      if (z < v.z - BALL / 2 || z > v.z + Math.max(high, v.load!.box[3]) + BALL / 2) continue;
      if (this.spares(w, v, BLOWS.again)) continue;
      this.strikes(w, v, at, c, s);
    }
    game.arms.missiles.shaken(x, y, z, 34);
    game.world.near(x, y, BALL * 0.45, (o) => this.breaks(w, o, at, c, s));
    if (
      !((w.spares.get('planet') ?? 0) > game.time) &&
      bout.scrap.grabs(x, y, z, LUMP.planet, LUMP.most, by)
    ) {
      this.spares(w, 'planet', BLOWS.thing);
      this.thuds(w, at, 0.8);
    }
  }

  private strikes(w: Swing, v: Vehicle, at: Vec3, c: number, s: number): void {
    const { game } = this;
    const { by } = w;
    game.bout!.hits(v, by, HIT, ...at);
    const much = Math.sqrt(v.spec.mass);
    v.knock(at[0], at[1], c * BLOWS.on * much, s * BLOWS.on * much);
    v.toss(BLOWS.up / much, (game.roll() - 0.5) * 4, (game.roll() - 0.5) * 6);
    game.scrape(v, ...at, 6, c * 120, s * 120);
    this.thuds(w, [v.x, v.y, at[2]], 1);
    if (v === game.me) {
      game.felt = 1;
      game.fx.shake += 8;
    }
    game.harm(v, BLOWS.harm, by);
  }

  /** Something that stands in its way. */
  private breaks(w: Swing, o: Solid, at: Vec3, c: number, s: number): void {
    const { game } = this;
    const { hold, bursts, snaps, tough, launches } = o.model.kind;
    if (hold === 'none' || o.gone || game.bout!.rim(o) || o.top < at[2] - BALL / 2) return;
    if (this.spares(w, o, tough || launches ? 1 : BLOWS.thing)) return;
    const [x, y, z] = at;
    o.by = game.who(w.by);
    [o.blowX, o.blowY] = [c * 420, s * 420];
    this.thuds(w, at, 0.5);
    if (launches || tough) game.ruins.batter(o, launches ? 1 : tough! / 8, w.by);
    else if (bursts) game.goUp(o, 0.03, w.by);
    else if (hold === 'loose' || hold === 'soft' || snaps) game.ruins.crumble(o);
    else {
      const told = game.bout!.scrap.from(o, x - c * 14, y - s * 14, z, 240);
      if (o.bite(x, y, z, LUMP.thing, told)) game.mender.mend(o, 'floor');
    }
  }

  private thuds({ by }: Swing, [x, y, z]: Vec3, loud: number): void {
    const { game } = this;
    game.noise('punch', x, y, by === game.me ? loud : loud * 0.7);
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z, 0.6 + loud * 0.4);
    game.fx.jolt(x, y, 5 * loud);
  }

  draw(r: Renderer): void {
    const { game } = this;
    for (const w of this.all) {
      const v = game.shown(w.by);
      const [dx, dy, dz] = this.round(w);
      const [x, y, z] = [v.x + dx, v.y + dy, v.z + dz];
      const roof = v.z + Math.max(v.spec.hull.high, v.load?.box[3] ?? 0) * 0.6;
      const k = 1 - BALL / 2 / Math.max(BALL, Math.hypot(dx, dy));
      chainOf(r, [v.x, v.y, roof], [v.x + dx * k, v.y + dy * k, roof + (z - roof) * k], 7);
      r.draw(this.look, hangs(x, y, z, Math.atan2(dy, dx), game.time * 3));
      r.pools.shade(x, y, game.world.surface(x, y) + 0.15, 0, 20, 20, 10, 0.5);
      r.halos.add(x, y, z, 74, 0, 0, game.bout!.colour(w.by), 0.3);
    }
  }

  *print(): Generator<number> {
    for (const { a, at } of this.all) for (const n of [a, at]) yield n;
  }
}

/** The ball with its middle at a place, turned so far about, and rolled over so far. */
export function hangs(
  x: number,
  y: number,
  z: number,
  a: number,
  over: number,
  k = 1,
): ReturnType<typeof chain> {
  const h = (-BALL / 2) * k;
  const m = chain(translation(x, y, z), rotation(2, a), rotation(1, over), translation(h, h, h));
  for (let i = 0; i < 12; i++) m[i]! *= k;
  return m;
}
