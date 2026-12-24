import type { Button } from '../input/hands';
import { TEAMS, type Bout } from '../game/bout';
import { GARAGE } from '../game/garage';
import { HOLDS, LASTS, NEXT } from '../game/arms';
import type { Game, News } from '../game/game';
import type { Mission } from '../game/mission';
import { SIGNS, type Arm } from '../models/pickups';
import { $, blocks, el, HEART, shows, sign } from './dom';
import { Goals } from './goals';
import { worldOf } from '../world/worlds';
import { chartOf, NAVY, TrackMap, type Dot } from './map';
import { Round } from './round';

/** What is on the button for mines, and on the same one where one jumps instead. */
const MINE = 'M5 13h14v5H5zM8 9h8v3H8zM11 5h2v3h-2zM3 19h18v2H3z';
const UP = 'M12 2 3 11h5v5h8v-5h5zM8 18h8v4H8z';
/** Of which weapons it is said how many there are left. */
const COUNTED: ReadonlySet<Arm> = new Set(['saw', 'salvo', 'glove', 'missile', 'hook', 'wave']);
/** The time to jump over what somebody has let go: so soon it is there, and no sooner than that, where
 * it pulls as hard as on earth. */
const JUMPS = { from: 0.9, to: 0.17 } as const;
/** How many words stand on the screen at once: fewer in an arena, where one is to see far. */
const TELLS = { race: 3, arena: 2 } as const;
/** One of these stands under the lights of each race, one after another. */
const TIPS = [
  'Left thumb down: it points the way to go',
  'Hold FIRE: the gun aims by itself',
  'Hold BRAKE in a bend to slide, let go to shoot off',
  'Close behind someone your boost fills fast',
  'Blow someone up: you get a rocket and boost',
  'Hurt? A green crate puts you back together',
  'A black crate with a gold rim holds a special weapon',
] as const;
/** And of these on a mission. */
const HINTS = [
  'Blow up whatever has a pink arrow over it',
  'Their shots are slow: keep moving and they miss',
  'A ring on the ground? Get out of it',
  'Every cat you blow up gives you a rocket',
  'You cannot hurt the dogs who come along',
] as const;
/** And of these in an arena: how one drives there, by thumb or by keys, and then what it is about,
 * which is not the same for teams and for those who are all for themselves. */
const DRIVES = {
  thumb: 'Left thumb: point where you want to go',
  keys: 'Drive with the arrows or W A S D',
} as const;
const SCORES = {
  teams: ['Bring them home: your planet grows', 'Crash into THEIR planet: take a chunk of it'],
  solo: ['The biggest pile at the end wins'],
} as const;
const SMASH = 'Smash things: the blocks fly to you';
const SHOOT = 'Missile: turn to someone and press, their blocks fly to you';
const RAM = 'Crash into someone HARD: their blocks fly to you';
const CRATES = 'Black crates hold weapons';
const DODGE = 'A missile after you? JUMP as it gets there';
const CANS = 'Yellow cans fill your BOOST';
const FALLS = ['Hit others at full BOOST to blow them up', CANS, 'JUMP twice, hold BOOST: you fly'];
/** The same where one stays up for so long that it is worth coming down on somebody. */
const FLOATS = ['JUMP, then press again: you SLAM down on them', CANS];
/** For how many seconds one stands there. */
const READS = 3.6;
/** Of how many blocks a planet, and what one carries, is as big on the map as it gets. */
const PLANETS = 12000;
const PILES = 800;
/** What the cats, and what is to be blown up, are on the map. */
const CATS = '#b05cff';
const GOLD = '#ffd23a';
/** And something great that rolls about, and is not one's own. */
const LOOSE = '#ff4a3d';
/** Those of a row that stand there. */
const ROCK = '#e08a4e';
const GOAL = '#ff2f7e';

/** What lies over the picture while racing: place, lap, map, words, and what the buttons hold; on a
 * mission what there is to do, where, and how many lives are left; in an arena how the round
 * stands. */
export class Hud {
  private map: TrackMap;
  private readonly goals: Goals;
  private readonly round: Round;
  private readonly shout = $('#shout');
  private readonly tells = $('#tells');
  private readonly arrow = $('#me');
  private frame = 0;
  private size = { w: innerWidth, h: innerHeight };
  /** What the driver's vehicle had taken when last looked at and when that was, and how much of it
   * is still felt, 0 to 1. */
  private taken = 0;
  private then = 0;
  private pain = 0;
  /** What the button for rockets has on it. */
  private rocket?: string;

  constructor(
    private readonly game: Game,
    private readonly buttons: Readonly<Record<Button, HTMLElement>>,
    /** How many races there have been: each begins with other advice. */
    private readonly raced: () => number = () => 0,
  ) {
    addEventListener('resize', () => (this.size = { w: innerWidth, h: innerHeight }));
    this.map = this.chart();
    this.goals = new Goals(game);
    this.round = new Round(game);
  }

  /** The map of the world the game is in now; a low screen gets a low one. */
  private chart(): TrackMap {
    const low = Math.min(innerWidth, innerHeight) < 345;
    const { name, orders } = this.game.world;
    const arena = worldOf(name).arena !== undefined;
    $('#stand').hidden = Boolean(orders) || arena;
    $('#job').hidden = !orders;
    $('#hud').classList.toggle('arena', arena);
    this.wheels(arena ? 'JUMP' : '');
    const [w, h] = arena ? [110, low ? 60 : 78] : [170, low ? 76 : 96];
    return new TrackMap($<HTMLCanvasElement>('#map'), chartOf(name, w, h));
  }

  /** The race goes on in another world. */
  visit(): void {
    this.map = this.chart();
  }

  private readonly place = shows<number>((now, before) => {
    const box = $('#place');
    box.querySelector('b')!.textContent = String(now);
    box.classList.remove('up', 'down');
    if (!before) return;
    void box.offsetWidth; // so that it moves again
    box.classList.add(now < before ? 'up' : 'down');
  });
  private readonly lap = shows<string>((now) => {
    $('#lap b').textContent = now;
  });
  private readonly wrong = shows<boolean>((now) => {
    $('#wrong').hidden = !now;
  });

  // ---- on a mission

  /** So many of so many are gone; of a single thing there is nothing to count. */
  private readonly count = shows<string>((now, before) => {
    const box = $('#count');
    const [gone, all] = now.split('/');
    box.hidden = all === '1';
    box.querySelector('b')!.textContent = gone!;
    box.querySelector('i')!.textContent = `/${all}`;
    box.classList.remove('up');
    if (!before || !Number(gone)) return;
    void box.offsetWidth;
    box.classList.add('up');
  });
  private readonly what = shows<string>((now) => {
    $('#what').textContent = now;
  });
  private readonly lives = shows<string>((says) => {
    const [now, all] = says.split('/').map(Number);
    const l = Array.from({ length: all! }, (_, i) => sign(HEART, i < now! ? 'on' : ''));
    $('#lives').replaceChildren(...l);
  });
  private readonly boss = shows<number | null>((now) => {
    const box = $('#boss');
    box.hidden = now === null;
    $('#hud').classList.toggle('bossed', now !== null);
    if (now !== null) box.style.setProperty('--much', `${(now * 100).toFixed(1)}%`);
  });
  private readonly named = shows<string>((now) => {
    $('#boss b').textContent = now;
  });
  private readonly dazed = shows<boolean>((now) => {
    $('#boss').classList.toggle('dazed', now);
  });

  private job(m: Mission): void {
    const { shown } = m;
    this.count(m.done(shown).join('/'));
    this.what(shown.what);
    this.lives(`${m.lives}/${m.hearts}`);
    this.boss(m.boss);
    this.named(m.big?.name ?? '');
    this.dazed(m.dazed);
  }

  // ---- the buttons

  private readonly rockets = shows<number>((n) => this.pips('big', n));
  /** The button for rockets is the one for a special weapon as long as there is one: it wears the
   * crate it came out of. */
  private readonly armed = shows<Arm | ''>((now) => {
    const { big } = this.buttons;
    big.dataset['arm'] = now;
    const [box, path] = [big.querySelector('svg')!, big.querySelector('path')!];
    this.rocket ??= path.getAttribute('d')!;
    path.setAttribute('d', now ? blocks(SIGNS[now]) : this.rocket);
    box.setAttribute('viewBox', now ? '0 0 12 12' : '0 0 24 24');
  });
  private readonly mines = shows<number>((n) => {
    this.pips('mine', n);
    this.buttons.mine.hidden = !n;
  });
  /** In an arena the button for mines is the one to jump with, and it is always there. */
  private readonly wheels = shows<'' | 'JUMP' | 'SLAM'>((now) => {
    const { mine } = this.buttons;
    mine.hidden = !now;
    mine.classList.toggle('slams', now === 'SLAM');
    mine.querySelector('b')!.textContent = now;
    mine.querySelector('path')!.setAttribute('d', now ? UP : MINE);
    // the longest key is to jump with there
    mine.querySelector('kbd')!.textContent = now ? 'SPACE' : 'C';
  });
  /** Whether it is time to jump: over a missile, or over a wave. */
  private readonly now = shows<boolean>((is) => {
    this.buttons.mine.classList.toggle('now', is);
  });
  /** Whether there is a jump left, and how full the tank is, of a hundred: only told in an arena. */
  private readonly hops = shows<boolean>((now) => {
    this.buttons.mine.classList.toggle('gone', !now);
  });
  private readonly tank = shows<number>((now) => {
    this.buttons.boost.querySelector('u')!.textContent = String(now);
  });
  private readonly fills = shows<boolean>((now) => {
    this.buttons.boost.classList.toggle('fills', now);
  });
  private readonly tip = shows<string>((now) => {
    $('#tip').textContent = now;
  });
  private readonly ache = shows<number>((now) => {
    $('#ache').style.opacity = String(now);
  });
  private readonly jumps = shows<boolean>((now) => {
    this.buttons.boost.querySelector('span')!.textContent = now ? 'JUMP' : 'BOOST';
  });

  private pips(b: Button, n: number): void {
    const box = this.buttons[b].querySelector('.pips')!;
    box.replaceChildren(...Array.from({ length: n }, () => el('i')));
  }

  /** What was there to say goes on the screen. */
  say(news: News[]): void {
    const { race, over } = this.game;
    // who is racing has it at the top of the picture, clear of the road and their own vehicle
    const races = race.clock > 1 && over === null;
    for (const { text, tone, big } of news.splice(0)) {
      if (big && !races) {
        const s = el('span', text, `${tone ?? ''} ${text.length > 3 ? 'long' : ''}`);
        s.addEventListener('animationend', () => s.remove());
        this.clear();
        this.shout.append(s);
        continue;
      }
      // they have the page to themselves
      if (!races && this.shout.childElementCount) continue;
      // the same thing once more while it still stands there is counted, not said again
      const same = [...this.tells.children].find((d) => (d as HTMLElement).dataset.says === text);
      const n = same ? Number((same as HTMLElement).dataset.times) + 1 : 1;
      same?.remove();
      const d = el('div', n > 1 ? `${text} \u00d7${n}` : text, `${tone ?? ''} ${big ? 'big' : ''}`);
      Object.assign(d.dataset, { says: text, times: String(n) });
      // big news takes the place of the big news before it
      if (big) for (const old of this.tells.querySelectorAll('.big')) old.remove();
      d.addEventListener('animationend', () => d.remove());
      this.tells.append(d);
      // the oldest go first, big news last of all
      const most = this.game.bout ? TELLS.arena : TELLS.race;
      while (this.tells.children.length > most)
        (this.tells.querySelector(':not(.big)') ?? this.tells.firstElementChild!).remove();
    }
  }

  clear(): void {
    this.shout.replaceChildren();
    this.tells.replaceChildren();
  }

  /** The edges of the picture go red at every hit, more so at a hard one. */
  private hit(): void {
    const { me, time } = this.game;
    const more = me.strain - this.taken;
    this.pain *= Math.exp(-5 * Math.max(0, time - this.then));
    if (more > 0) this.pain = Math.min(1, Math.max(this.pain, 0.18 + more * 4));
    this.taken = me.strain;
    this.then = time;
    this.ache(Math.round(this.pain * 25) / 25);
  }

  private readonly points = shows<boolean>((now) => {
    this.arrow.style.display = now ? '' : 'none';
  });

  /** The arrow over the driver's own vehicle, clear of its roof. */
  private point(): void {
    const { pointed, time, view } = this.game;
    this.points(pointed > 0.02);
    if (pointed <= 0.02) return;
    const { x, y: at, z, spec } = this.game.shown();
    const [u, v] = view.spot(x, at, z + spec.mid + 21);
    const y = v * this.size.h + Math.sin(time * 7) * 2.5;
    this.arrow.style.transform = `translate(${(u * this.size.w).toFixed(1)}px, ${y.toFixed(1)}px) scale(${pointed.toFixed(2)})`;
  }

  draw(): void {
    const { game, buttons } = this;
    const { me, mark, race, mission, bout } = game;
    this.hit();
    this.point();
    this.goals.draw(this.size.w, this.size.h);
    this.round.draw(this.size.w, this.size.h);
    if (mission) this.job(mission);
    else if (!bout) {
      this.place(mark.place);
      this.lap(`${race.lap(mark)}/${race.laps}`);
      this.boss(null);
    }
    this.wrong(!mission && !bout && mark.wrong > 1 && mark.time === null);
    const arm = me.alive ? me.special : null;
    this.armed(arm?.kind ?? '');
    // only some are counted: of fire the button itself is the tank, and there is one plane
    this.rockets(!arm ? me.rockets : COUNTED.has(arm.kind) ? arm.left : 0);
    if (bout) {
      this.hops(me.alive && me.hops > 0);
      this.wheels(game.world.air.slams && me.flying && me.hops ? 'SLAM' : 'JUMP');
      const comes = me.alive && !me.flying && !bout.over ? game.arms.comes(me) : null;
      const soon = comes ? comes.in / game.world.air.slow : Infinity;
      this.now(soon < JUMPS.from && soon > JUMPS.to);
      this.tank(Math.round(me.boost * 100));
    } else {
      this.hops(true);
      this.mines(me.mines);
    }
    this.jumps(me.spec.kind === 'mech' && !me.tuned);
    this.fills(me.alive && me.boost < 1 && (me.slid > 0 || me.wake));
    this.tip(this.advice());
    // the gauges and the dots a little slower than the picture: nobody sees it, and the page rests
    if (this.frame++ % 3) return;
    const full = (b: Button, much: number): void =>
      buttons[b].style.setProperty('--full', much.toFixed(2));
    full('boost', me.boost);
    const ready = (every: number): number => 1 - Math.max(0, me.reload) / every;
    if (arm) {
      const { kind, left } = arm;
      full('big', LASTS.has(kind) ? left / HOLDS[kind] : ready(NEXT[kind]));
    } else full('big', me.rockets ? ready(me.spec.big.every) : 0);
    buttons.fire.classList.toggle('gone', !me.has(me.spec.gun.part));
    buttons.big.classList.toggle('gone', !arm && (!me.has(me.spec.big.part) || !me.rockets));
    this.map.draw(this.dots());
  }

  /** What there is to know as they set out: on a mission what it is about, and then something
   * more. */
  private advice(): string {
    const { mission, race, bout } = this.game;
    const n = this.raced();
    if (bout) {
      // the first three rounds all of them one after another, then one each time
      const { tips = [], urges } = bout.wonder ?? {};
      const more = this.game.world.air.slams ? FLOATS : FALLS;
      const [scores, ...raids] = SCORES[bout.rules];
      if (n > 2) {
        const some = [RAM, ...raids, DODGE, ...tips, CRATES, ...more];
        return race.clock < READS ? some[n % some.length]! : '';
      }
      if (urges) return urges;
      const how = matchMedia('(hover: hover) and (pointer: fine)').matches ? 'keys' : 'thumb';
      const all = [DRIVES[how], SMASH, SHOOT, ...tips.slice(0, 1), scores, RAM, ...raids];
      all.push(CRATES, DODGE, ...tips.slice(1), ...more);
      return all[Math.floor((race.clock + 3) / READS)] ?? '';
    }
    if (!mission) return race.clock < 2 ? TIPS[n % TIPS.length]! : '';
    if (race.clock < 4.5) return HINTS[0];
    return race.clock < 9 ? HINTS[1 + (n % (HINTS.length - 1))]! : '';
  }

  /** Who is where in an arena, in the colours of the two sides, with their domes under them. */
  private *sides(bout: Bout): Generator<Dot> {
    const { vehicles, me, time } = this.game;
    const { homes } = bout.arena;
    if (bout.teams)
      for (const [k, { x, y }] of homes.entries()) {
        // as its planet grows, so does this
        const r = 4.6 + 2.6 * Math.min(1, bout.score(k) / PLANETS);
        yield { x, y, r, color: TEAMS[k]!.color, edge: '#fff' };
      }
    const { gold } = bout;
    // it beats, so that nobody has to look for it
    if (gold)
      yield {
        x: gold.x,
        y: gold.y,
        r: 4.6 + 1.3 * Math.sin(time * 7),
        color: GOLD,
        edge: '#fff',
      };
    yield* this.wonders(bout);
    for (const v of vehicles) {
      if (!v.alive || v === me) continue;
      const color = bout.teams ? TEAMS[v.team]!.color : GARAGE[v.name].color;
      // the more one has, the bigger it is
      const r = 1.9 + 2 * Math.min(1, (v.load?.n ?? 0) / PILES);
      yield { x: v.x, y: v.y, r, color, edge: v.driven ? '#fff' : NAVY };
    }
    yield { x: me.x, y: me.y, r: 3.6, color: '#fff', edge: NAVY, a: me.a };
  }

  /** The great thing of an arena, while it stands there, or all there are of it; what goes next; and
   * where it is as it is loose. */
  private *wonders({ wonder, teams }: Bout): Generator<Dot> {
    const { vehicles, me, time } = this.game;
    for (const { x, y, r, whose, does } of wonder?.marks() ?? []) {
      if (does === 'waits') yield { x, y, r, color: '#fff', edge: NAVY, round: true };
      else if (does === 'stands') yield { x, y, r, color: ROCK, edge: NAVY };
      else {
        const by = vehicles[whose];
        const color = teams && by ? TEAMS[by.team]!.color : by === me ? GOLD : LOOSE;
        const beats = r * (1 + Math.sin(time * 9) * 0.14);
        yield { x, y, r: beats, color, edge: '#fff', round: does === 'loose' };
      }
    }
  }

  /** Who is where: the cats that are awake, what is to go, and on top of them the dogs. */
  private *dots(): Generator<Dot> {
    const { vehicles, me, mission, time, bout } = this.game;
    if (bout) {
      yield* this.sides(bout);
      return;
    }
    if (mission) {
      for (const { cat, alive, asleep, x, y } of vehicles)
        if (cat && alive && !asleep) yield { x, y, r: 2, color: CATS, edge: NAVY };
      const r = 4 + Math.sin(time * 6);
      const { task } = mission;
      if (task)
        for (const { x, y } of mission.targets(task.tag))
          yield { x, y, r, color: GOAL, edge: '#fff' };
    }
    for (const v of vehicles) {
      if (v.cat) break;
      const mine = v === me;
      if (v.alive || mine)
        yield {
          x: v.x,
          y: v.y,
          // the driver's own is the biggest; a friend's stands out as well
          r: mine ? 5.5 : v.driven ? 4.5 : 3.5,
          color: GARAGE[v.name].color,
          edge: v.driven ? '#fff' : NAVY,
        };
    }
  }
}
