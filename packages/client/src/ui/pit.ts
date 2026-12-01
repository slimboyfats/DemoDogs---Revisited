import { TUNE_MAX } from '@demodogs/shared';
import type { Content } from '@demodogs/sim';
import {
  PARTS,
  buy,
  cashLeft,
  nextVenue,
  partCost,
  refund,
  standing,
  tourAddons,
  tourTable,
  type Tour,
  type TourDriver,
  type TourKit,
  type TourPart,
} from '../game/tour';
import { el, money } from './career-screen';
import type { StandView } from './stand';

export interface PitHooks {
  heard?: (what: 'buy' | 'denied') => void;
  /** This driver's car with a new kit: keep it (offline), or send it to the host (online). */
  kit(kit: TourKit): void;
  /** The way on: the next race (offline, or the host), or nothing while a guest waits. */
  go(): void;
  /** Walk out of the tournament (offline), or to the room's settings (the host), or leave. */
  back(): void;
  /** The car on the stand (or what it says) has changed: show `stand()`. */
  stand?: () => void;
}

/** What the pit says beside its buttons; online the room decides who may start the race. */
export interface PitView {
  tour: Tour;
  /** Whose pit this is: the seat of the driver (0 offline). */
  seat: number;
  /** The yellow button, or null where it is not this driver's to press (a guest). */
  go: string | null;
  /** A line under it: who is waiting for whom. */
  wait?: string;
  back: string;
  /** Online: this driver has said they are ready (the yellow button then takes it back). */
  ready?: boolean;
  /** Online: the line under the way on, read again every frame (the pit's clock, who is ready). */
  clock?: () => string;
}

const ORD = ['', '1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH', '9TH', '10TH'];
export const placeWord = (n: number): string => ORD[n] ?? `${n}TH`;

/**
 * The pit between the races of a tournament: the car on home's stand at the left, and at the right
 * the way on, the money left, the upgrades for sale (a tap buys a level, UNDO takes the last back)
 * and the table. The same screen offline and online; it draws the view it is given and hands every
 * change of kit back through `hooks.kit`.
 */
export class PitScreen {
  private tab: 'shop' | 'table' = 'shop';
  /** The tab last drawn while the screen was up: drawn again, its rows do not rise in again. */
  private drawn: 'shop' | 'table' | null = null;
  private note = '';
  private undo: (TourPart | string)[] = [];
  private view!: PitView;
  private shown = '';
  private clockEl: HTMLElement | null = null;
  private stood: StandView = { car: '', turn: false };

  constructor(
    private readonly root: HTMLElement,
    private readonly content: Content,
    private readonly hooks: PitHooks,
  ) {}

  /** What the stand shows: this driver's car with what has been bought for it; it cannot be changed. */
  stand(): StandView {
    return this.stood;
  }

  /** A fresh visit: the shop, nothing to undo. */
  open(v: PitView): void {
    this.tab = 'shop';
    this.note = '';
    this.undo = [];
    this.show(v);
  }

  /**
   * The same visit with the tournament changed under it (online: the host's word). This driver's
   * own car stays as bought here, since the host's word on it can be a buy or two behind, and
   * nothing is drawn again unless something this screen shows has changed: another driver
   * buying is none of it.
   */
  show(v: PitView): void {
    const mine = this.view && v.seat === this.view.seat && v.tour.round === this.view.tour.round;
    const me = mine ? this.me : undefined;
    if (me)
      v = {
        ...v,
        tour: { ...v.tour, drivers: v.tour.drivers.map((d) => (d.seat === v.seat ? me : d)) },
      };
    this.view = v;
    if (this.seen() !== this.shown) this.render();
  }

  /** All that this screen shows, so a change elsewhere draws nothing. */
  private seen(): string {
    const v = this.view;
    return JSON.stringify([
      v.seat,
      v.go,
      v.wait,
      v.back,
      v.ready,
      v.tour.round,
      v.tour.races,
      nextVenue(v.tour),
      v.tour.drivers.map((d) =>
        d.seat === v.seat ? d : [d.seat, d.name, d.paint, d.points, d.place],
      ),
      this.tab,
      this.note,
      this.undo.length,
    ]);
  }

  /** The pit's clock, read again every frame. */
  draw(): void {
    const line = this.view?.clock?.();
    if (this.clockEl && line !== undefined && this.clockEl.textContent !== line)
      this.clockEl.textContent = line;
  }

  private get me(): TourDriver | undefined {
    return this.view?.tour.drivers.find((d) => d.seat === this.view.seat);
  }

  private take(what: TourPart | string, done: string): void {
    const me = this.me;
    if (!me) return;
    const r = buy(this.content, me, what);
    if (typeof r === 'string') {
      this.note = r;
      this.hooks.heard?.('denied');
    } else {
      this.undo.push(what);
      this.note = done;
      this.hooks.heard?.('buy');
      this.hooks.kit(r.kit);
      this.swap(r);
    }
    this.render();
  }

  private back1(): void {
    const me = this.me;
    const what = this.undo.pop();
    if (!me || what === undefined) return;
    const r = refund(me, what);
    this.note = 'Taken back.';
    this.hooks.kit(r.kit);
    this.swap(r);
    this.render();
  }

  /** Show the new kit at once; the tournament it comes back in says the same. */
  private swap(d: TourDriver): void {
    const t = this.view.tour;
    this.view = {
      ...this.view,
      tour: { ...t, drivers: t.drivers.map((x) => (x.seat === d.seat ? d : x)) },
    };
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

  private shop(me: TourDriver): HTMLElement[] {
    const C = this.content;
    const left = cashLeft(C, me);
    const out: HTMLElement[] = [];
    for (const { part, name, blurb } of PARTS) {
      const cost = partCost(me.kit, part);
      const lv = me.kit[part];
      out.push(
        this.item(
          `${name} ${'●'.repeat(lv)}${'○'.repeat(TUNE_MAX - lv)}`,
          blurb,
          cost === null ? 'MAX' : money(cost),
          cost === null ? null : () => this.take(part, `${name} fitted.`),
          cost !== null && cost > left ? 'dear' : '',
        ),
      );
    }
    for (const a of tourAddons(C)) {
      const has = me.kit.addons.includes(a.id);
      out.push(
        this.item(
          a.name.toUpperCase(),
          a.blurb,
          has ? 'FITTED' : money(a.price),
          has ? null : () => this.take(a.id, `${a.name} bolted on.`),
          `addon ${!has && a.price > left ? 'dear' : ''}`,
        ),
      );
    }
    out.push(
      el(
        'p',
        'help',
        'Everything here is yours until the tournament ends. The next one starts stock.',
      ),
    );
    return out;
  }

  private table(): HTMLElement[] {
    const t = el('table', 'tourTable');
    const head = t.insertRow();
    for (const h of ['', 'DRIVER', 'LAST', 'PTS']) head.appendChild(el('th', '', h));
    tourTable(this.view.tour).forEach((d, i) => {
      const tr = t.insertRow();
      if (d.seat === this.view.seat) tr.className = 'me';
      tr.insertCell().textContent = String(i + 1);
      const dot = el('span', 'dot');
      dot.style.background = d.paint;
      tr.insertCell().append(dot, d.name);
      tr.insertCell().textContent = d.place ? placeWord(d.place) : '–';
      tr.insertCell().textContent = String(d.points);
    });
    return [el('div', 'tableWrap', t)];
  }

  private render(): void {
    const v = this.view;
    const t = v.tour;
    const me = this.me;
    if (!me) {
      this.root.replaceChildren();
      return;
    }
    const C = this.content;
    const venue = nextVenue(t);
    const back = el('button', 'small', v.back);
    back.onclick = () => this.hooks.back();
    const tabs = el('div', 'tabs');
    for (const [id, name] of [
      ['shop', 'UPGRADES'],
      ['table', 'STANDINGS'],
    ] as const) {
      const b = el('button', id === this.tab ? 'on' : '', name);
      b.onclick = () => {
        this.tab = id;
        this.note = '';
        this.root.querySelector('.list')?.scrollTo(0, 0);
        this.render();
      };
      tabs.append(b);
    }
    const next = `RACE ${t.round + 1} OF ${t.races}`;
    const where = venue ? (C.venue.get(venue)?.meta.name.toUpperCase() ?? '') : '';
    this.clockEl = v.clock ? el('small', 'clock', v.clock()) : null;
    const go = v.go
      ? this.item(
          v.go,
          where ? `${next} · ${where}` : next,
          v.ready ? '✓' : '›',
          () => this.hooks.go(),
          `final go${v.ready ? ' ready' : ''}`,
        )
      : el(
          'p',
          'banner wait',
          v.wait ?? 'WAITING FOR THE HOST TO START',
          el('small', '', `${next}${where ? ` · ${where}` : ''}`),
        );
    const scroll = this.root.querySelector('.list')?.scrollTop ?? 0;
    const undo = el('button', 'small undo', 'UNDO');
    undo.onclick = () => this.back1();
    undo.disabled = this.undo.length === 0;
    const pos = standing(t, v.seat);
    const lv = (Object.keys(me.kit) as (keyof TourKit)[])
      .filter((k) => k !== 'addons')
      .reduce((s, k) => s + (me.kit[k] as number), 0);
    const still = this.drawn === this.tab && this.root.closest('.hidden') === null;
    this.drawn = this.tab;
    this.root.replaceChildren(
      el(
        'div',
        'careerHead',
        el('h2', '', 'PIT STOP'),
        el('span', 'cash', money(cashLeft(C, me))),
        el('span', 'rank', `${placeWord(pos)} · ${me.points} PTS`),
        back,
      ),
      el(
        'div',
        still ? 'events still' : 'events',
        go,
        this.clockEl,
        tabs,
        el('div', 'noteRow', el('p', 'note', this.note || ' '), this.tab === 'shop' ? undo : null),
        el('div', 'list', ...(this.tab === 'shop' ? this.shop(me) : this.table())),
      ),
    );
    this.stood = {
      car: me.car,
      tune: me.kit,
      turn: false,
      more: [
        el(
          'p',
          'kitLine',
          `${lv} UPGRADE${lv === 1 ? '' : 'S'}${me.kit.addons.length ? ` · ${me.kit.addons.length} ADD-ON${me.kit.addons.length === 1 ? '' : 'S'}` : ''}`,
        ),
        ...(me.place
          ? [el('p', 'kitLine last', `LAST RACE ${placeWord(me.place)} · +${money(me.paid)}`)]
          : []),
      ],
    };
    this.hooks.stand?.();
    // a buy draws the list again: keep it where the thumb left it
    if (scroll) this.root.querySelector('.list')!.scrollTop = scroll;
    this.shown = this.seen();
  }
}
