import { TUNE_MAX } from '@demodogs/shared';
import type { Content } from '@demodogs/sim';
import {
  FINAL_PRIZE,
  GEAR,
  addOns,
  buyAddon,
  buyCar,
  buyUpgrade,
  levelOf,
  raceSetup,
  repair,
  repairCost,
  shop,
  tradeIn,
  upgradeCost,
  type Buy,
  type Career,
  type Part,
} from '../game/career';
import {
  CUPS,
  KINDS,
  STREET,
  MEDALS,
  barred,
  clock,
  cupRound,
  cupTable,
  enterCup,
  finalOpen,
  nextStep,
  opened,
  trophyCount,
  withdraw,
} from '../game/cups';
import type { StandView } from './stand';
import { morph } from './transitions';

type Tab = 'events' | 'garage' | 'cars';
const TABS: readonly [Tab, string][] = [
  ['events', 'EVENTS'],
  ['garage', 'GARAGE'],
  ['cars', 'CARS'],
];
const PARTS: readonly [Part, string, string][] = [
  ['engine', 'ENGINE', 'Top speed and pull.'],
  ['tyres', 'TYRES', 'Grip in the bends.'],
  ['armor', 'ARMOUR', 'Takes more before it breaks.'],
  ['nitro', GEAR.nitro.name, GEAR.nitro.blurb],
  ['guns', GEAR.guns.name, GEAR.guns.blurb],
  ['ram', GEAR.ram.name, GEAR.ram.blurb],
];
const PLACED = ['', '★ WON', '2ND', '3RD'];
const FRESH = 'Tap again to throw this career away.';
const WITHDRAW = 'Tap again to walk away. The entry fee is gone.';
export const money = (n: number): string =>
  `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US')}`;

export type Kid = Node | string | null | false;
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  ...kids: Kid[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k !== null && k !== false) e.append(k);
  return e;
}

export interface CareerHooks {
  /** Something to be heard: the till, a refusal, or the engine of a car put on the turntable. */
  heard?: (what: 'buy' | 'denied' | 'rev', car?: string) => void;
  /** The career changed (a purchase): save it. */
  change(k: Career): void;
  /** Race the Top Dog. */
  final(): void;
  /** Run the next round of the tournament. */
  cup(): void;
  back(): void;
  /** Throw the career away and start again. */
  reset(): void;
  /** The car on the stand (or what it says) has changed: show `stand()`. */
  stand?: () => void;
}

/**
 * The career's hub between races, three tabs: EVENTS (the path of tournaments, the one being run,
 * and the Top Dog at the end), GARAGE (repairs, upgrades, add-ons) and CARS. It draws the state it
 * is given and calls the rules in game/career.ts and game/cups.ts; it holds nothing of its own but
 * the open tab.
 */
export class CareerScreen {
  private tab: Tab = 'events';
  /** The tab last drawn while the screen was up: drawn again, its rows do not rise in again. */
  private drawn: Tab | null = null;
  private note = '';
  private preview: string | null = null;
  private k!: Career;
  private view: StandView = { car: '', turn: false };

  constructor(
    private readonly root: HTMLElement,
    private readonly content: Content,
    private readonly hooks: CareerHooks,
  ) {}

  open(k: Career): void {
    this.k = k;
    this.note = '';
    this.preview = null;
    this.tab = 'events';
    this.render();
  }

  /**
   * What the stand shows: your car with its upgrades and its bodywork, or a car from the dealer
   * being looked at. The arrows look through the dealer's cars, but not while a tournament is run.
   */
  stand(): StandView {
    return this.view;
  }

  /** The stand's arrows: the next car of the dealer's on the stand, a tap in the list buys it. */
  browse(step: number): void {
    if (!this.k || this.k.cup) return;
    const ids = shop(this.content).map((c) => c.id);
    const at = ids.indexOf(this.preview ?? this.k.car);
    const id = ids[(at + step + ids.length) % ids.length]!;
    this.tab = 'cars';
    if (id === this.k.car) {
      this.preview = null;
      this.note = '';
    } else {
      this.preview = id;
      this.hooks.heard?.('rev', id);
      this.note = `${this.content.car.get(id)!.meta.name}: tap it again to buy.`;
    }
    this.render();
    this.root.querySelector('.item.picked')?.scrollIntoView({ block: 'nearest' });
  }

  private buy(r: Buy, done: string): void {
    if (r.ok) {
      this.k = r.career;
      this.hooks.change(r.career);
      this.note = done;
      this.hooks.heard?.('buy');
    } else {
      this.note = r.why;
      this.hooks.heard?.('denied');
    }
    this.render();
  }

  private item(
    title: string,
    blurb: string,
    price: string,
    act: (() => void) | null,
    cls = '',
  ): HTMLElement {
    const b = el(
      'button',
      `item ${cls}`,
      el('span', '', el('b', '', title), el('small', '', blurb)),
      el('em', '', price),
    );
    if (act) b.onclick = act;
    else b.disabled = true;
    return b;
  }

  private body(): HTMLElement[] {
    const C = this.content;
    const k = this.k;
    switch (this.tab) {
      case 'events':
        return k.cup ? this.cupRun() : this.path();
      case 'garage': {
        const fix = repairCost(C, k);
        const sealed = k.cup?.sealed === true;
        const out = [
          this.item(
            'REPAIR',
            sealed
              ? `Bodywork at ${k.hp}%. No repairs until the tournament is over.`
              : fix
                ? `Bodywork at ${k.hp}%.`
                : 'Not a dent on it.',
            sealed ? 'SEALED' : fix ? money(fix) : 'OK',
            fix && !sealed ? () => this.buy(repair(C, k), 'Patched up.') : null,
          ),
        ];
        for (const [part, name, blurb] of PARTS) {
          const cost = upgradeCost(C, k, part);
          const lv = levelOf(k, part);
          out.push(
            this.item(
              `${name} ${'●'.repeat(lv)}${'○'.repeat(TUNE_MAX - lv)}`,
              blurb,
              cost === null ? 'MAX' : money(cost),
              cost === null ? null : () => this.buy(buyUpgrade(C, k, part), `${name} fitted.`),
            ),
          );
        }
        // add-ons: bolted on once and kept until the car is traded in
        for (const a of addOns(C)) {
          const has = k.addons.includes(a.id);
          out.push(
            this.item(
              a.name.toUpperCase(),
              a.blurb,
              has ? 'FITTED' : money(a.price),
              has ? null : () => this.buy(buyAddon(C, k, a.id), `${a.name} bolted on.`),
              'addon',
            ),
          );
        }
        out.push(
          el('p', 'help', 'Everything here stays on this car. Trade it in and it goes with it.'),
        );
        return out;
      }
      case 'cars': {
        const back = tradeIn(C, k);
        const out = shop(C).map((c) => {
          const mine = c.id === k.car;
          const b = this.item(
            c.name.toUpperCase(),
            c.blurb,
            mine ? 'YOURS' : money(c.price - back),
            mine || k.cup
              ? null
              : () => {
                  // first tap puts it on the turntable, the second buys it
                  if (this.preview !== c.id) {
                    this.preview = c.id;
                    this.hooks.heard?.('rev', c.id);
                    this.note = `${c.name}: tap again to buy.`;
                    this.render();
                  } else {
                    this.preview = null;
                    this.buy(buyCar(C, k, c.id), `The ${c.name} is yours.`);
                  }
                },
            this.preview === c.id ? 'picked' : '',
          );
          return b;
        });
        if (k.cup)
          out.unshift(el('p', 'help', 'The dealer is shut to you until the tournament is over.'));
        out.push(
          el(
            'p',
            'help',
            `Prices are after trading in your car (${money(back)}). Upgrades and add-ons stay with the old car.`,
          ),
        );
        return out;
      }
    }
  }

  /**
   * The path: every tournament in order, then the Top Dog. Those with a trophy can be run again,
   * the next one is yellow, and the rest wait behind it.
   */
  private path(): HTMLElement[] {
    const C = this.content;
    const k = this.k;
    const next = nextStep(k);
    const out: HTMLElement[] = [];
    if (k.champion)
      out.push(el('p', 'banner', 'TOP DOG! The path is yours. Race on for the money.'));
    else
      out.push(
        el(
          'p',
          'help lead',
          'Finish in the top three to win a trophy and open the next event. Spend what you win in the GARAGE.',
        ),
      );
    // first, the free race that is always there: no one is stuck with no cash for an entry
    out.push(
      this.item(
        `FREE · ${STREET.name}`,
        `${STREET.blurb} ${STREET.rivals + 1} cars, pays up to ${money(STREET.round)}.`,
        'FREE',
        k.cup ? null : () => this.buy(enterCup(k, STREET.id), 'Entered. Top three are paid.'),
        'cup street',
      ),
    );
    CUPS.forEach((d, i) => {
      const won = PLACED[k.trophies[d.id] ?? 0]!;
      const open = opened(k, d);
      const why = barred(k, d);
      const cars = d.rivals ? `${d.rivals + 1} cars` : 'solo';
      out.push(
        this.item(
          `${i + 1} · ${d.name}${won ? ` · ${won}` : ''}`,
          open
            ? `${KINDS[d.kind].name} · ${d.rounds} races · ${cars}. ${d.blurb} Wins ${money(d.purse[0])}.`
            : `${KINDS[d.kind].name} · ${d.rounds} races · ${cars}.`,
          !open ? 'LOCKED' : `${money(d.fee)} TO ENTER`,
          why
            ? open
              ? () => {
                  this.note = why;
                  this.hooks.heard?.('denied');
                  this.render();
                }
              : null
            : () => this.buy(enterCup(k, d.id), `Entered. ${KINDS[d.kind].rule}`),
          `cup ${d.kind} ${next === d ? 'final next' : won ? 'done' : open ? '' : 'locked'}`,
        ),
      );
    });
    const s = raceSetup(C, k);
    out.push(
      this.item(
        `${CUPS.length + 1} · THE TOP DOG${k.champion ? ' · ★ BEATEN' : ''}`,
        finalOpen(k) || k.champion
          ? `One on one with ${s.field[0]!.name} at ${C.venue.get(s.venue)!.meta.name}.`
          : `Win a trophy in the ${CUPS.at(-1)!.name} and the Top Dog will race you.`,
        finalOpen(k) || k.champion ? money(FINAL_PRIZE) : 'LOCKED',
        finalOpen(k) || (k.champion && !k.cup) ? () => this.hooks.final() : null,
        `cup topdog ${next === 'final' ? 'final next' : k.champion ? 'done' : 'locked'}`,
      ),
    );
    const again = el('button', 'small', 'START A NEW CAREER');
    again.onclick = () => {
      if (this.note !== FRESH) {
        this.note = FRESH;
        this.render();
      } else this.hooks.reset();
    };
    out.push(again);
    return out;
  }

  /** The tournament being run: the next round, the table, and the way out. */
  private cupRun(): HTMLElement[] {
    const C = this.content;
    const k = this.k;
    const r = cupRound(C, k);
    if (!r) return [];
    const d = r.def;
    const venue = C.venue.get(r.venue)!.meta.name;
    const bits: string[] = [];
    if (r.field.length) bits.push(r.field.map((e) => e.name).join(', '));
    if (r.laps) bits.push(`${r.laps} laps`);
    if (r.modifiers.length)
      bits.push(r.modifiers.map((id) => C.modifier.get(id)?.label ?? '').join(' + '));
    if (r.mark) bits.push(`WANTED: ${r.mark}, ${money(r.bounty ?? 0)}`);
    if (r.par) bits.push(r.par.map((t, i) => `${MEDALS[3 - i]} ${clock(t)}`).join(' · '));
    const out: HTMLElement[] = [
      el(
        'p',
        'banner',
        `${d.name} · ROUND ${r.round + 1} OF ${d.rounds}`,
        el('small', '', KINDS[d.kind].rule),
      ),
      this.item(
        `START: ${venue.toUpperCase()}`,
        `${bits.join(' · ')}.`,
        d.kind === 'trial' ? `UP TO ${money(d.round)}` : `${money(d.round)} A WIN`,
        () => this.hooks.cup(),
        'final',
      ),
    ];
    const t = el('table');
    if (d.kind === 'trial') {
      for (let i = 0; i < d.rounds; i++) {
        const tr = t.insertRow();
        const m = k.cup!.medals[i];
        tr.insertCell().textContent = `ROUND ${i + 1}`;
        const c = tr.insertCell();
        c.textContent = m === undefined ? '…' : MEDALS[m]!;
        if (m) c.className = `medal m${m}`;
      }
    } else
      cupTable(k).forEach((s, i) => {
        const tr = t.insertRow();
        tr.className = `${s.me ? 'me' : ''} ${s.out ? 'gone' : ''}`;
        tr.insertCell().textContent = String(i + 1);
        const dot = el('span', 'dot');
        dot.style.background = s.paint;
        tr.insertCell().append(dot, s.name);
        tr.insertCell().textContent =
          d.kind === 'last' ? (s.out ? 'OUT' : 'IN') : `${s.points} pts`;
      });
    const quit = el('button', 'small', 'WITHDRAW');
    quit.onclick = () => {
      if (this.note !== WITHDRAW) {
        this.note = WITHDRAW;
        this.render();
      } else {
        this.k = withdraw(k);
        this.hooks.change(this.k);
        this.note = 'Withdrawn.';
        this.render();
      }
    };
    out.push(
      el('div', 'tableWrap', t),
      el(
        'p',
        'help',
        k.cup!.sealed
          ? 'No repairs until this one is over. Upgrades and add-ons can still be bought in the GARAGE.'
          : 'Between races, fix the car or make it quicker in the GARAGE.',
      ),
      quit,
    );
    return out;
  }

  private render(): void {
    const k = this.k;
    const back = el('button', 'small', 'MENU');
    back.onclick = () => this.hooks.back();
    const tabs = el('div', 'tabs');
    for (const [id, name] of TABS) {
      const b = el('button', id === this.tab ? 'on' : '', name);
      b.onclick = () => {
        const at = (t: Tab): number => TABS.findIndex(([x]) => x === t);
        const was = this.tab;
        this.tab = id;
        this.note = '';
        this.preview = null;
        // to another tab the list slides over to its side; the head and the car stay where they are
        if (id === was) this.render();
        else morph(() => this.render(), at(id) > at(was) ? 'next' : 'prev');
      };
      tabs.append(b);
    }
    const list = el('div', 'list', ...this.body());
    // the same tab drawn again on screen (a car browsed, a buy): it changes in place, no flicker
    const still = this.drawn === this.tab && this.root.closest('.hidden') === null;
    this.drawn = this.tab;
    this.root.replaceChildren(
      el(
        'div',
        'careerHead',
        el('h2', '', 'CAREER'),
        el('span', 'cash', money(k.cash)),
        el('span', 'rank', `★ ${trophyCount(k)} OF ${CUPS.length}`),
        back,
      ),
      el('div', still ? 'events still' : 'events', tabs, el('p', 'note', this.note || ' '), list),
    );
    // the stand: a car of the dealer's as it comes, or yours with what it has had done
    const hp = el('i', '', el('b'));
    (hp.firstChild as HTMLElement).style.width = `${k.hp}%`;
    this.view = this.preview
      ? {
          car: this.preview,
          turn: true,
          more: [el('p', 'kitLine', `FOR SALE · ${money(this.price(this.preview))}`)],
        }
      : {
          car: k.car,
          tune: k.tune,
          turn: !k.cup,
          more: [el('div', 'stats one', el('label', '', 'BODYWORK', hp))],
        };
    this.hooks.stand?.();
  }

  /** What a car of the dealer's costs after trading yours in. */
  private price(id: string): number {
    const c = shop(this.content).find((x) => x.id === id);
    return c ? c.price - tradeIn(this.content, this.k) : 0;
  }
}
