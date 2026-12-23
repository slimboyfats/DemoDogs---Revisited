import type { Button } from '../input/hands';
import { GARAGE } from '../game/garage';
import { HOLDS, RELOAD } from '../game/arms';
import type { Game, News } from '../game/game';
import type { Mission } from '../game/mission';
import { SIGNS, type Arm } from '../models/pickups';
import { $, blocks, el, HEART, shows, sign } from './dom';
import { Goals } from './goals';
import { chartOf, NAVY, TrackMap, type Dot } from './map';

/** How many of the lesser words stand on the screen at once. */
const TELLS = 3;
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
/** What the cats, and what is to be blown up, are on the map. */
const CATS = '#b05cff';
const GOAL = '#ff2f7e';

/** What lies over the picture while racing: place, lap, map, words, and what the buttons hold; on a
 * mission what there is to do, where, and how many lives are left. */
export class Hud {
  private map: TrackMap;
  private readonly goals: Goals;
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
  }

  /** The map of the world the game is in now; a low screen gets a low one. */
  private chart(): TrackMap {
    const low = Math.min(innerWidth, innerHeight) < 345;
    const { name, orders } = this.game.world;
    $('#stand').hidden = Boolean(orders);
    $('#job').hidden = !orders;
    return new TrackMap($<HTMLCanvasElement>('#map'), chartOf(name, 170, low ? 76 : 96));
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
        this.shout.replaceChildren(s);
        continue;
      }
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
      while (this.tells.children.length > TELLS) this.tells.firstElementChild!.remove();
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
    const { me, mark, race, mission } = game;
    this.hit();
    this.point();
    this.goals.draw(this.size.w, this.size.h);
    if (mission) this.job(mission);
    else {
      this.place(mark.place);
      this.lap(`${race.lap(mark)}/${race.laps}`);
      this.boss(null);
    }
    this.wrong(!mission && mark.wrong > 1 && mark.time === null);
    const arm = me.alive ? me.special : null;
    this.armed(arm?.kind ?? '');
    // only blades are counted: of fire the button itself is the tank, and there is one plane
    this.rockets(!arm ? me.rockets : arm.kind === 'saw' ? arm.left : 0);
    this.mines(me.mines);
    this.jumps(me.spec.kind === 'mech');
    this.fills(me.alive && me.boost < 1 && (me.slid > 0 || me.wake));
    this.tip(this.advice());
    // the gauges and the dots a little slower than the picture: nobody sees it, and the page rests
    if (this.frame++ % 3) return;
    const full = (b: Button, much: number): void =>
      buttons[b].style.setProperty('--full', much.toFixed(2));
    full('boost', me.boost);
    const ready = (every: number): number => 1 - Math.max(0, me.reload) / every;
    if (arm) full('big', arm.kind === 'flame' ? arm.left / HOLDS.flame : ready(RELOAD));
    else full('big', me.rockets ? ready(me.spec.big.every) : 0);
    buttons.fire.classList.toggle('gone', !me.has(me.spec.gun.part));
    buttons.big.classList.toggle('gone', !arm && (!me.has(me.spec.big.part) || !me.rockets));
    this.map.draw(this.dots());
  }

  /** What there is to know as they set out: on a mission what it is about, and then something
   * more. */
  private advice(): string {
    const { mission, race } = this.game;
    const n = this.raced();
    if (!mission) return race.clock < 2 ? TIPS[n % TIPS.length]! : '';
    if (race.clock < 4.5) return HINTS[0];
    return race.clock < 9 ? HINTS[1 + (n % (HINTS.length - 1))]! : '';
  }

  /** Who is where: the cats that are awake, what is to go, and on top of them the dogs. */
  private *dots(): Generator<Dot> {
    const { vehicles, me, mission, time } = this.game;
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
