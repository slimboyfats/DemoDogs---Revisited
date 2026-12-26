import type { Button } from '../input/hands';
import { TEAMS, type Bout } from '../game/bout';
import { GARAGE } from '../game/garage';
import { CALLED, finds, HOLDS, LASTS, NEXT } from '../game/arms';
import type { Coach } from '../game/coach';
import type { Game, News } from '../game/game';
import type { Mission } from '../game/mission';
import type { Vehicle } from '../game/vehicle';
import type { Spot } from '../game/view';
import { SIGNS, type Arm } from '../models/pickups';
import { ROWS, type Kind } from '../tricks/table';
import { Clear } from './clear';
import { $, again, blocks, el, HEART, moves, says, shows, sign } from './dom';
import { Goals } from './goals';
import type { Ink } from './ink';
import { Lines } from './lines';
import { worldOf } from '../world/worlds';
import { chartOf, NAVY, TrackMap, type Dot } from './map';
import { Radar } from './radar';
import { Round } from './round';
import { Tank } from './tank';

/** What is on the button for mines, and on the same one where one jumps instead. */
const MINE = 'M5 13h14v5H5zM8 9h8v3H8zM11 5h2v3h-2zM3 19h18v2H3z';
const OVER = 'M3 13V9h4V5h11v4h3v6h-3v4H9v-3h7v-3h2v-2h-2V8H9v3h3l-6 7-6-7z';
const UP = 'M12 2 3 11h5v5h8v-5h5zM8 18h8v4H8z';
/** All one has, on its way. */
const THROW = 'M10 5h12v12H10zM3 6h5v2H3zM1 10h7v2H1zM3 14h5v2H3z';
/** What it does in an arena, and the sign for that. */
const DOES = { '': MINE, JUMP: UP, SLAM: UP, FLIP: OVER, THROW, FIRE: MINE, LEAP: UP } as const;
/** So long the button for them says that there is somebody, once there was: one drives past many. */
const AIMS = 0.4;
/** And so near somebody has to be to what goes out all about one. */
const NEAR = 280;
/** Of which weapons it is said how many there are left. */
const COUNTED: ReadonlySet<Arm> = new Set(['saw', 'salvo', 'glove', 'missile', 'hook', 'wave']);
/** The time to jump over what somebody has let go: so soon it is there, and no sooner than that, where
 * it pulls as hard as on earth. */
const JUMPS = { from: 0.9, to: 0.17 } as const;
/** How many words stand on the screen at once: fewer in an arena, where one is to see far. */
const TELLS = { race: 3, arena: 2 } as const;
/** So long, in the game's own time, big news in an arena has the top of the picture to itself: tips, and
 * what is only good to hear, come after it. What is bad news does not wait. */
const LOUD = 2.3;
/** One of these stands under the lights of each race, one after another. */
const TIPS = [
  'Left thumb down: it points the way to go',
  'Hold FIRE: the gun aims by itself',
  'Hold BRAKE in a bend to slide, let go to shoot off',
  'Close behind someone your boost fills fast',
  'Blow someone up: you get a rocket and boost',
  'Hurt? A green crate puts you back together',
  'A black crate with a violet rim holds a special weapon',
] as const;
/** And of these on a mission. */
const HINTS = [
  'Blow up whatever has a pink arrow over it',
  'Their shots are slow: keep moving and they miss',
  'A ring on the ground? Get out of it',
  'Every cat you blow up gives you a rocket',
  'You cannot hurt the dogs who come along',
] as const;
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
/** How often a second the figures and the gauges are seen to, and the map in between: nobody reads
 * more, and the page rests. */
const RATE = 15;

/** What lies over the picture while racing: place, lap, map, words, and what the buttons hold; on a
 * mission what there is to do, where, and how many lives are left; in an arena how the round
 * stands. */
export class Hud {
  /** One of these two: that of a track is a part of the page, and that of an arena one of the picture. */
  private map: TrackMap | null = null;
  private radar: Radar | null = null;
  private readonly tops = new Clear();
  private readonly goals: Goals;
  private readonly round: Round;
  private readonly tank: Tank;
  private readonly shout = $('#shout');
  private readonly tells = $('#tells');
  private readonly all = $('#hud');
  /** Which beat of `RATE` it was at the last picture for the figures, which one for the map, and when
   * that was, in the game's own time. */
  private beat = -1;
  private maps = -1;
  private last = -1;
  private size = { w: innerWidth, h: innerHeight };
  /** What the driver's vehicle had taken when last looked at and when that was, and how much of it
   * is still felt, 0 to 1. */
  private taken = 0;
  private then = 0;
  private pain = 0;
  /** Until when big news is to be read, and what is told after it. */
  private loud = -1;
  private waits: News | null = null;
  /** What is told in an arena where rounds are easy to follow. */
  private readonly lines: Lines;
  /** What the button for rockets has on it, and what it was called on there in this round. */
  private rocket?: string;
  private readonly told = new Set<string>();
  /** Whether they have keys and a mouse, and no thumbs on the glass. */
  private readonly keys = matchMedia('(hover: hover) and (pointer: fine)');

  constructor(
    private readonly game: Game,
    private readonly buttons: Readonly<Record<Button, HTMLElement>>,
    /** Who tells them how a round in an arena works. */
    private readonly coach: Coach,
    /** What goes about over the picture is drawn with this. */
    private readonly ink: Ink,
    /** How many races there have been: each begins with other advice. */
    private readonly raced: () => number = () => 0,
  ) {
    addEventListener('resize', () => (this.size = { w: innerWidth, h: innerHeight }));
    this.lines = new Lines((v) => game.called(v));
    this.charts();
    this.goals = new Goals(game, this.tops, ink);
    this.round = new Round(game, this.tops, ink);
    this.tank = new Tank(ink, this.tops, buttons.boost);
  }

  /** The map of the world the game is in now; a low screen gets a low one. */
  private charts(): void {
    const low = Math.min(innerWidth, innerHeight) < 345;
    const { name, orders } = this.game.world;
    const arena = worldOf(name).arena !== undefined;
    $('#stand').hidden = Boolean(orders) || arena;
    $('#job').hidden = !orders;
    $('#hud').classList.toggle('arena', arena);
    this.wheels(arena ? 'JUMP' : '');
    const [w, h] = arena ? [110, low ? 60 : 78] : [170, low ? 76 : 96];
    const [place, chart] = [$<HTMLCanvasElement>('#map'), chartOf(name, w, h)];
    this.radar = arena ? new Radar(this.ink, this.tops, place, chart) : null;
    this.map = arena ? null : new TrackMap(place, chart);
  }

  /** The race goes on in another world. */
  visit(): void {
    this.charts();
    this.beat = this.maps = -1;
  }

  private readonly place = shows<number>((now, before) => {
    const box = $('#place');
    box.querySelector('b')!.textContent = String(now);
    box.classList.remove('up', 'down');
    if (before) again(box, now < before ? 'up' : 'down');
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
    if (before && Number(gone)) again(box, 'up');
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
   * crate it came out of. In an arena it is the one for what one's own make can do, else. */
  private readonly armed = shows<Arm | Kind | ''>((now) => {
    const { big } = this.buttons;
    big.dataset['arm'] = now;
    const own = ROWS.get(now);
    // what it is called stands beside it for a moment: once a round, where that is easy to follow
    const name = big.querySelector('em')!;
    const says = now && this.game.bout && !(this.game.calms && this.told.has(now));
    name.textContent = says ? (own?.called ?? CALLED[now as Arm]) : '';
    this.told.add(now);
    again(name, 'new');
    const [box, path] = [big.querySelector('svg')!, big.querySelector('path')!];
    this.rocket ??= path.getAttribute('d')!;
    path.setAttribute('d', now ? blocks(own?.sign ?? SIGNS[now as Arm]) : this.rocket);
    box.setAttribute('viewBox', now ? '0 0 12 12' : '0 0 24 24');
  });
  /** Whether that is on its way back yet, and whether there is somebody it would strike now. */
  private readonly charges = shows<boolean>((is, was) => {
    const { big } = this.buttons;
    big.classList.toggle('charges', is);
    if (was && !is) again(big, 'there');
  });
  private readonly apt = shows<boolean>((is) => {
    this.buttons.big.classList.toggle('now', is);
  });
  /** Whether what is on it finds somebody, and when it last did: its ring is calm else. */
  private readonly aims = shows<boolean>((is) => {
    this.buttons.big.classList.toggle('aims', is);
  });
  private aimed = -Infinity;

  /** Whether somebody is where a wave or a ball gets to: those are for all about one. */
  private near(): boolean {
    const { bout, me, vehicles } = this.game;
    return vehicles.some(
      (v) => v.alive && !!bout?.foes(me, v) && Math.hypot(v.x - me.x, v.y - me.y) < NEAR,
    );
  }
  private readonly mines = shows<number>((n) => {
    this.pips('mine', n);
    this.buttons.mine.hidden = !n;
  });
  /** In an arena the button for mines is the one to jump with, and it is always there. */
  private readonly wheels = shows<keyof typeof DOES>((now) => {
    const { mine } = this.buttons;
    mine.hidden = !now;
    mine.classList.toggle('slams', now === 'SLAM');
    mine.querySelector('b')!.textContent = now;
    mine.querySelector('path')!.setAttribute('d', DOES[now]);
    // the longest key is to jump with there
    mine.querySelector('kbd')!.textContent = now ? 'SPACE' : 'C';
  });
  /** Whether a flip would blow somebody up by now. */
  private readonly strong = shows<boolean>((is) => {
    this.buttons.mine.classList.toggle('flips', is);
  });
  /** Whether it is time to jump: over a missile, or over a wave. */
  private readonly now = shows<boolean>((is) => {
    this.buttons.mine.classList.toggle('now', is);
  });
  /** Whether there is a jump left: only told in an arena. */
  private readonly hops = shows<boolean>((now) => {
    this.buttons.mine.classList.toggle('gone', !now);
  });
  /** How full the rings round the buttons are. */
  private readonly full = (['boost', 'big'] as const).map((b) =>
    shows<string>((now) => {
      this.buttons[b].style.setProperty('--full', now);
    }),
  );
  private readonly fills = shows<boolean>((now) => {
    this.buttons.boost.classList.toggle('fills', now);
  });
  private readonly tip = shows<string>((now) => {
    says($('#tip'), now);
  });
  /** What BOOST does now. */
  private readonly jets = shows<string>((now) => {
    this.buttons.boost.querySelector('span')!.textContent = now;
  });

  private pips(b: Button, n: number): void {
    const box = this.buttons[b].querySelector('.pips')!;
    box.replaceChildren(...Array.from({ length: n }, () => el('i')));
  }

  /** What was there to say goes on the screen. */
  say(news: News[]): void {
    const { race, over, bout, calms, time } = this.game;
    // who is racing has it at the top of the picture, clear of the road and their own vehicle
    const races = race.clock > 1 && over === null;
    if (calms && bout && races) {
      // the last seconds are counted beside all else
      const counts = news.filter((n) => n.big === true && n.text.length < 3);
      const now = this.lines.takes(
        news.splice(0).filter((n) => !counts.includes(n)),
        time,
      );
      for (const one of now ? [...counts, now] : counts) this.tell(one);
      return;
    }
    if (this.waits && !this.hush) {
      news.unshift(this.waits);
      this.waits = null;
    }
    for (const one of news.splice(0)) {
      const { text, tone, big, extra } = one;
      if (extra && calms && bout) continue;
      if (big && !races) {
        const long = text.length > 8 ? 'long line' : text.length > 3 ? 'long' : '';
        const s = el('span', text, `${tone ?? ''} ${long}`);
        s.addEventListener('animationend', () => s.remove());
        this.clear();
        this.shout.append(s);
        continue;
      }
      // they have the page to themselves
      if (!races && this.shout.childElementCount) continue;
      if (!big && tone !== 'bad' && this.hush) {
        this.waits = one;
        continue;
      }
      this.tell(one);
    }
  }

  /** It stands at the top of the picture for a while. */
  private tell({ text, tone, big = false, who }: News): void {
    const { bout, calms, time } = this.game;
    // the same thing once more while it still stands there is counted, not said again
    const same = [...this.tells.children].find((d) => (d as HTMLElement).dataset.says === text);
    const n = same ? Number((same as HTMLElement).dataset.times) + 1 : 1;
    same?.remove();
    const d = el('div', n > 1 ? `${text} \u00d7${n}` : text, `${tone ?? ''} ${big ? 'big' : ''}`);
    if (who && calms) this.names(d, who);
    // the last seconds are counted in great figures
    const counts = big && text.length < 3;
    d.classList.toggle('count', counts);
    if (big && !counts && bout) this.loud = time + LOUD;
    Object.assign(d.dataset, { says: text, times: String(n) });
    // one line at a time, where rounds are easy to follow, beside the count
    if (calms && bout) this.tells.querySelector(counts ? '.count' : ':not(.count)')?.remove();
    // big news takes the place of the big news before it
    else if (big) for (const old of this.tells.querySelectorAll('.big')) old.remove();
    d.addEventListener('animationend', () => d.remove());
    this.tells.append(d);
    // the oldest go first, big news last of all
    const most = bout ? TELLS.arena : TELLS.race;
    while (this.tells.children.length > most)
      (this.tells.querySelector(':not(.big)') ?? this.tells.firstElementChild!).remove();
  }

  /** Whoever is named in a line stands there in the colour of their side, and the rest of it in white. */
  private names(line: HTMLElement, who: Vehicle): void {
    const { game } = this;
    const name = game.called(who);
    const [before = '', after] = line.textContent.split(name);
    if (!game.bout?.teams || after === undefined) return;
    const b = el('b', name);
    b.style.color = TEAMS[who.team]!.color;
    line.className = '';
    line.replaceChildren(before, b, after);
  }

  clear(): void {
    this.shout.replaceChildren();
    this.tells.replaceChildren();
    this.lines.clear();
    this.told.clear();
    this.waits = null;
    this.loud = -1;
  }

  /** Whether big news is being read, or anything at all, where there is to be one thing at a time. */
  private get hush(): boolean {
    const { calms, bout, time } = this.game;
    if (calms && bout) return this.lines.stands(time);
    const left = this.loud - time;
    return left > 0 && left <= LOUD;
  }

  /** The edges of the picture go red at every hit, more so at a hard one. */
  private hit(w: number, h: number): void {
    const { me, time } = this.game;
    const more = me.strain - this.taken;
    this.pain *= Math.exp(-5 * Math.max(0, time - this.then));
    if (more > 0) this.pain = Math.min(1, Math.max(this.pain, 0.18 + more * 4));
    this.taken = me.strain;
    this.then = time;
    if (this.pain > 0.02) this.ink.reddens(w, h, this.pain);
  }

  /** The arrow over the driver's own vehicle, clear of its roof. */
  private point(spot: Spot): void {
    const { pointed, time } = this.game;
    if (pointed <= 0.02) return;
    const { x, y, z, spec } = this.game.shown();
    const [u, v] = spot(x, y, z + spec.mid + 21);
    const down = v * this.size.h + Math.sin(time * 7) * 2.5;
    this.ink.arrow('me', u * this.size.w, down, 0, pointed);
  }

  draw(): void {
    const { game, buttons } = this;
    // how it went has the page to itself
    if (this.all.hidden || game.stacks) return;
    const { me, mark, race, mission, bout } = game;
    const { w, h } = this.size;
    // the map comes half a beat after the figures, or the page would have both to do at once; while the
    // clock stands all of it is as it is to stay
    const beat = Math.floor(game.time * RATE);
    const half = Math.floor(game.time * RATE + 0.5);
    const stays = game.time === this.last;
    const slow = stays || beat !== this.beat;
    const maps = stays || half !== this.maps;
    [this.beat, this.maps, this.last] = [beat, half, game.time];
    const spot = game.view.spots();
    moves();
    this.tops.looks();
    this.ink.begins(w, h, game.time);
    this.hit(w, h);
    if (this.radar) {
      if (maps) this.radar.stands(this.dots());
      this.radar.draw();
    }
    const faster = me.alive && me.boost < 1 && (me.slid > 0 || me.wake);
    if (bout) {
      if (slow) this.tank.stands(me.boost);
      this.tank.draw(me.boost, faster);
    }
    this.round.draw(w, h, spot, slow);
    this.goals.draw(w, h, spot);
    this.point(spot);
    this.ink.signs.draw();
    if (mission) this.job(mission);
    else if (!bout) {
      this.place(mark.place);
      this.lap(`${race.lap(mark)}/${race.laps}`);
      this.boss(null);
    }
    this.wrong(!mission && !bout && mark.wrong > 1 && mark.time === null);
    // (what is in a present yet is on no button)
    const wrapped = bout?.present?.holds('trick');
    const own = (me.alive && !wrapped && bout?.tricks.first(me) && bout.tricks.row(me)) || null;
    const arm = me.alive && !own ? me.special : null;
    this.armed(arm?.kind ?? own?.kind ?? '');
    // only some are counted: of fire the button itself is the tank, and there is one plane
    this.rockets(!arm ? me.rockets : COUNTED.has(arm.kind) ? arm.left : 0);
    if (bout) {
      // whatever has hold of one says what the button does then
      const does = me.taken?.says ?? null;
      const hops = !me.taken && me.hops > 0 && bout.tricks.jumps(me);
      const again = me.aloof && hops;
      const slams = game.world.air.slams || me.springs;
      const leaps = hops && !again && (bout.great?.overhead?.(me) ?? false);
      this.hops(me.alive && (does !== null || hops));
      this.strong(does !== null || leaps || (again && !slams && me.strong));
      const over = bout.throws.may(me) ? 'THROW' : 'FLIP';
      const up = leaps ? 'LEAP' : 'JUMP';
      this.wheels(does ?? (!again ? up : slams ? 'SLAM' : over));
      const comes =
        me.alive && !me.aloof && !bout.over ? (game.arms.comes(me) ?? bout.bone?.comes(me)) : null;
      const soon = comes ? comes.in / game.world.air.slow : Infinity;
      this.now(soon < JUMPS.from && soon > JUMPS.to);
    } else {
      this.hops(true);
      this.mines(me.mines);
    }
    const paves = me.road !== null || bout?.roads.may(me);
    this.jets(paves ? 'ROAD' : me.spec.kind === 'mech' && !me.tuned ? 'JUMP' : 'BOOST');
    if (maps) this.map?.draw(this.dots());
    if (!slow) return;
    this.tip(this.advice());
    const [boost, big] = this.full;
    if (!bout) {
      this.fills(faster);
      boost!(me.boost.toFixed(2));
    }
    const ready = (every: number): number => 1 - Math.max(0, me.reload) / every;
    if (arm) {
      const { kind, left } = arm;
      big!((LASTS.has(kind) ? left / HOLDS[kind] : ready(NEXT[kind])).toFixed(2));
    } else {
      const much = own ? bout!.tricks.full(me) : me.rockets ? ready(me.spec.big.every) : 0;
      big!(much.toFixed(2));
    }
    this.charges(own !== null && !bout!.tricks.ready(me));
    this.apt(own !== null && bout!.tricks.ready(me) && bout!.tricks.apt(me));
    if (me.prey || (arm && finds(arm) === undefined && this.near())) this.aimed = game.time;
    this.aims(Math.abs(game.time - this.aimed) < AIMS);
    buttons.fire.classList.toggle('gone', !me.has(me.spec.gun.part));
    const none = !arm && !own;
    buttons.big.classList.toggle('gone', none && (!me.has(me.spec.big.part) || !me.rockets));
  }

  /** What there is to know as they set out: on a mission what it is about, and then something
   * more. */
  private advice(): string {
    const { mission, race, bout } = this.game;
    const n = this.raced();
    if (bout) return this.coach.says(this.keys.matches, this.hush);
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
    const { gold, bone } = bout;
    // it beats, so that nobody has to look for it
    if (gold && !bone?.calls)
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
      const r = 2.5 + 1.7 * Math.min(1, (v.load?.n ?? 0) / PILES);
      if (bout.stakes.price(this.game.who(v)))
        yield { x: v.x, y: v.y, r: r + 2.2 + Math.sin(time * 7), color: GOLD, edge: NAVY };
      const friend = v.team === me.team;
      yield { x: v.x, y: v.y, r, color, edge: friend || v.driven ? '#fff' : NAVY, friend };
    }
    yield { x: me.x, y: me.y, r: 3.6, color: '#fff', edge: NAVY, a: me.a };
    // over whoever has it, or by itself
    if (bone?.out) {
      const r = 6.6 + 0.7 * Math.sin(time * 7);
      yield { x: bone.x, y: bone.y, r, color: GOLD, edge: NAVY, bone: true };
    }
  }

  /** The great thing of an arena, while it stands there, or all there are of it; what goes next; and
   * where it is as it is loose. */
  private *wonders({ great, teams }: Bout): Generator<Dot> {
    const { vehicles, me, time } = this.game;
    for (const { x, y, r, whose, does, told } of great?.marks() ?? []) {
      if (told) continue;
      if (does === 'waits') yield { x, y, r, color: '#fff', edge: NAVY, round: true };
      else if (does === 'stands') yield { x, y, r, color: ROCK, edge: NAVY };
      else if (does === 'gold') yield { x, y, r, color: GOLD, edge: NAVY };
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
