import { friendCodeFrom, showCode } from '@demodogs/shared';
import type { FriendsLink, Invite } from '../net/friends';
import { notifyState, turnOff, turnOn } from '../net/notify';

export interface FriendsScreenHooks {
  back(): void;
  /** Ask a friend into a race: into the room this player is in, or a new one. */
  invite(code: string): void;
  /** Go to the room a friend waits in. */
  join(room: string): void;
  /** The room this player is in now, if any (INVITE says where they would go). */
  room(): string | null;
}

type El = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Record<string, unknown>,
  ...kids: (Node | string)[]
) => HTMLElementTagNameMap[K];

const h: El = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
const btn = (text: string, onclick: () => void, cls = '') =>
  h('button', { textContent: text, onclick, className: cls });

/** The link that adds this player as a friend when opened. */
export function friendLink(code: string, loc: { origin: string; pathname: string }): string {
  return `${loc.origin}${loc.pathname}?friend=${code}`;
}

/**
 * The FRIENDS screen: this player's friend code to share, a box to add someone's, requests to
 * answer, and the list, each friend online or not, with INVITE (and JOIN when they wait in a room).
 */
export class FriendsScreen {
  private note = '';
  private sure = '';
  private draft = '';

  constructor(
    private readonly el: HTMLElement,
    private readonly link: FriendsLink,
    private readonly baseUrl: string,
    private readonly hooks: FriendsScreenHooks,
  ) {}

  /** Open with a code to add (a `?friend=` link): it is asked at once. */
  open(add?: string): void {
    this.link.start();
    this.note = '';
    this.sure = '';
    if (add) {
      const code = friendCodeFrom(add);
      const why = this.link.add(code);
      this.note =
        why ?? `Asked ${showCode(code)} to be friends. They’ll show here when they say yes.`;
    }
    this.render();
  }

  say(text: string): void {
    this.note = text;
    this.render();
  }

  private serverLine(): string {
    const s = this.link.status;
    if (s === 'waking') return 'Waking up the lobby server… (this can take a minute)';
    if (s === 'connecting') return 'Reaching the lobby server…';
    if (s === 'offline') return 'Can’t reach the lobby server right now. Trying again soon.';
    if (s === 'outdated') return 'This game is older than the lobby server: reload the page.';
    return '';
  }

  render(): void {
    const root = this.el;
    const at = document.activeElement;
    const typing = at instanceof HTMLInputElement && root.contains(at);
    if (typing) this.draft = at.value;
    const L = this.link;
    const b = L.book;
    root.replaceChildren();
    // two sides: who you are and adding someone, and the list (side by side on a phone on its side)
    const el = h('div', { className: 'meSide' });
    const list = h('div', { className: 'listSide' });
    root.append(el, list);
    el.append(h('h2', { textContent: 'FRIENDS' }));

    // ── who this player is ──
    const mine = friendLink(L.code, location);
    const copy = () => {
      if (!navigator.clipboard) return this.say(mine);
      navigator.clipboard.writeText(mine).then(
        () => this.say('Your friend link is copied. Send it to a friend.'),
        () => this.say(mine),
      );
    };
    const share = () => {
      if (!navigator.share) return copy();
      navigator
        .share({ title: 'DemoDogs', text: `Add me in DemoDogs: ${showCode(L.code)}`, url: mine })
        .catch(() => {});
    };
    el.append(
      h(
        'div',
        { className: 'roomHead myCode' },
        h('p', { className: 'roomCode' }, 'YOUR CODE ', h('b', { textContent: showCode(L.code) })),
        btn('SHARE', share, 'invite'),
        ...(typeof navigator.share === 'function' ? [btn('COPY', copy, 'small')] : []),
      ),
    );

    // ── add someone ──
    const add = () => {
      const code = friendCodeFrom(input.value);
      const why = L.add(code);
      this.draft = why ? input.value : '';
      this.say(why ?? `Asked ${showCode(code)}. They’ll show as a friend when they say yes.`);
    };
    const input = h('input', {
      placeholder: 'FRIEND CODE',
      maxLength: 200,
      ariaLabel: 'Friend code',
      autocapitalize: 'characters',
      autocomplete: 'off',
      spellcheck: false,
      enterKeyHint: 'go',
      value: this.draft,
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === 'Enter') add();
      },
      oninput: () => {
        this.draft = input.value;
      },
    });
    el.append(h('div', { className: 'row' }, input, btn('ADD', add, 'addBtn')));

    const line = this.note || this.serverLine();
    if (line) el.append(h('p', { className: 'note', textContent: line }));

    // ── requests ──
    if (b.got.length) {
      list.append(h('p', { className: 'sect', textContent: 'WANT TO BE FRIENDS' }));
      const ul = h('ul', { className: 'friendList asks' });
      for (const g of b.got)
        ul.append(
          h(
            'li',
            {},
            h('span', { className: 'who', textContent: `${g.name} · ${showCode(g.code)}` }),
            btn('YES', () => L.reply(g.code, true), 'yes'),
            btn('NO', () => L.reply(g.code, false), 'small'),
          ),
        );
      list.append(ul);
    }

    // ── friends ──
    if (b.friends.length) {
      list.append(h('p', { className: 'sect', textContent: 'YOUR FRIENDS' }));
      const ul = h('ul', { className: 'friendList' });
      const order = [...b.friends].sort(
        (x, y) =>
          Number(L.online.has(y.code)) - Number(L.online.has(x.code)) ||
          x.name.localeCompare(y.name),
      );
      for (const f of order) {
        const on = L.online.get(f.code);
        const waiting = b.sent.some((s) => s.code === f.code);
        const state = waiting ? 'ASKED' : on ? (on.room ? 'IN A ROOM' : 'ONLINE') : 'OFFLINE';
        const row = h(
          'li',
          { className: on ? 'on' : 'off' },
          h('span', { className: 'live', ariaLabel: on ? 'online' : 'offline' }),
          h('span', {
            className: 'who',
            textContent: f.name || showCode(f.code),
            title: showCode(f.code),
          }),
          h('span', { className: 'pill', textContent: state }),
        );
        if (on?.room && on.room !== this.hooks.room())
          row.append(btn('JOIN', () => this.hooks.join(on.room!), 'yes'));
        if (!waiting)
          row.append(
            btn(
              'INVITE',
              () => {
                this.hooks.invite(f.code);
              },
              'inviteBtn',
            ),
          );
        row.append(
          btn(
            this.sure === f.code ? 'REMOVE?' : '✕',
            () => {
              if (this.sure === f.code) {
                this.sure = '';
                L.remove(f.code);
              } else {
                this.sure = f.code;
                this.render();
              }
            },
            `small drop ${this.sure === f.code ? 'sure' : ''}`,
          ),
        );
        ul.append(row);
      }
      list.append(ul);
    } else if (!b.got.length) {
      list.append(
        h('p', {
          className: 'hint',
          textContent:
            'No friends yet. SHARE your code, or type a friend’s. Once you both add each other you see when they’re online and can invite them to a race.',
        }),
      );
    }

    // ── notifications ──
    const ns = notifyState(b.push);
    if (ns !== 'unsupported') {
      list.append(
        h(
          'div',
          { className: 'tabs notifyRow' },
          h('b', { textContent: 'NOTIFY ME' }),
          btn(
            ns === 'on' ? 'ON' : ns === 'denied' ? 'BLOCKED' : 'OFF',
            () => void this.toggleNotify(ns),
            ns === 'on' ? 'on' : '',
          ),
        ),
        h('p', {
          className: 'hint',
          textContent:
            ns === 'denied'
              ? 'Notifications are blocked for this site. Allow them in the browser’s site settings.'
              : 'When a friend invites you to a race, even with the game closed. On an iPhone, add the game to your home screen first.',
        }),
      );
    }

    root.append(btn('BACK', () => this.hooks.back(), 'small backBtn'));
    if (typing) {
      const again = root.querySelector('input');
      again?.focus();
    }
  }

  private async toggleNotify(state: string): Promise<void> {
    if (state === 'on') {
      await turnOff();
      this.link.setPush(null);
      this.say('Notifications off.');
      return;
    }
    if (state === 'denied') {
      this.say('Allow notifications for this site in the browser’s settings, then try again.');
      return;
    }
    this.say('Asking…');
    const r = await turnOn(this.baseUrl);
    if (!r.ok) return this.say('Notifications were not allowed.');
    this.link.setPush(r.push);
    this.say(
      r.push
        ? 'Notifications on. A friend’s invite reaches you even with the game closed.'
        : 'Notifications on while the game is open in the background.',
    );
  }
}

interface Toast {
  key: string;
  text: string;
  sub: string;
  actions: { text: string; go: () => void; cls?: string }[];
  ms: number;
}

/**
 * Notices that drop in over the menus: a friend's request, an invite (JOIN / NO), what came of
 * one sent. Held while racing and shown once the race is over, so nobody is pulled out of one.
 */
export class Toasts {
  private queue: Toast[] = [];
  private held = false;
  private shown: { t: Toast; el: HTMLElement; timer: ReturnType<typeof setTimeout> }[] = [];

  constructor(private readonly el: HTMLElement) {}

  hold(on: boolean): void {
    this.held = on;
    this.el.classList.toggle('hidden', on);
    if (!on) this.flush();
  }

  invite(inv: Invite, join: () => void, no: () => void): void {
    this.push({
      key: `invite-${inv.room}`,
      text: `${inv.name} invites you to race`,
      sub: inv.summary ? `${inv.summary} · room ${inv.room}` : `Room ${inv.room}`,
      actions: [
        { text: 'JOIN', go: join, cls: 'go' },
        { text: 'NO', go: no, cls: 'small' },
      ],
      ms: 45_000,
    });
  }

  ask(name: string, code: string, yes: () => void, no: () => void): void {
    this.push({
      key: `ask-${code}`,
      text: `${name} wants to be friends`,
      sub: showCode(code),
      actions: [
        { text: 'YES', go: yes, cls: 'go' },
        { text: 'NO', go: no, cls: 'small' },
      ],
      ms: 30_000,
    });
  }

  info(text: string, sub = ''): void {
    this.push({ key: `info-${text}`, text, sub, actions: [], ms: 4_000 });
  }

  private push(t: Toast): void {
    this.queue = this.queue.filter((q) => q.key !== t.key);
    this.close(t.key);
    this.queue.push(t);
    this.flush();
  }

  private flush(): void {
    if (this.held) return;
    for (const t of this.queue.splice(0)) this.show(t);
  }

  private show(t: Toast): void {
    // at most three at once: the oldest go
    while (this.shown.length >= 3) this.close(this.shown[0]!.t.key);
    const card = h(
      'div',
      { className: 'toast', role: 'status' },
      h(
        'div',
        { className: 'words' },
        h('b', { textContent: t.text }),
        h('small', { textContent: t.sub }),
      ),
    );
    if (t.actions.length) {
      const row = h('div', { className: 'acts' });
      for (const a of t.actions)
        row.append(
          btn(
            a.text,
            () => {
              this.close(t.key);
              a.go();
            },
            a.cls ?? '',
          ),
        );
      card.append(row);
    } else card.onclick = () => this.close(t.key);
    this.el.append(card);
    const timer = setTimeout(() => this.close(t.key), t.ms);
    this.shown.push({ t, el: card, timer });
  }

  private close(key: string): void {
    const i = this.shown.findIndex((s) => s.t.key === key);
    if (i < 0) return;
    const s = this.shown[i]!;
    clearTimeout(s.timer);
    s.el.remove();
    this.shown.splice(i, 1);
  }
}
