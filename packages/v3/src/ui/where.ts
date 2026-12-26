import { nextOf, type Cup } from '../game/cup';
import { RULES, worldOf, type WorldName } from '../world/worlds';
import { roundOf } from './cups';
import { el, shows } from './dom';
import arena from './shots/arena.webp';
import fair from './shots/fair.webp';
import gulch from './shots/gulch.webp';
import lake from './shots/lake.webp';
import moon from './shots/moon.webp';
import podium from './shots/podium.webp';

/** What each place looks like, taken by the game itself (scripts/v3-shots.mjs), and how far down
 * that picture, in per cent, a strip of it shows the most. */
const STADIUM = [arena, 23] as const;
const MOON = [moon, 22] as const;
const FAIR = [fair, 22] as const;
const GULCH = [gulch, 46] as const;
const LAKE = [lake, 14] as const;
const SHOTS: Partial<Record<WorldName, readonly [string, number]>> = {
  arena: STADIUM,
  solo: STADIUM,
  moon: MOON,
  'moon-solo': MOON,
  fair: FAIR,
  'fair-solo': FAIR,
  gulch: GULCH,
  'gulch-solo': GULCH,
  lake: LAKE,
  'lake-solo': LAKE,
};

/** How much wider than high one of them is. */
export const SHOT = 1.4;

/** A picture of it for what stands on this to lie on. */
export function pictured(e: HTMLElement, name: WorldName): void {
  const [shot, strip = 50] = SHOTS[name] ?? [];
  e.style.setProperty('--shot', shot ? `url(${shot})` : 'none');
  e.style.setProperty('--strip', `${strip}%`);
  e.style.setProperty('--down', String(strip / 100));
}

/** The same for what goes through all of them. */
export function cupPictured(e: HTMLElement): void {
  e.style.setProperty('--shot', `url(${podium})`);
  e.style.setProperty('--strip', '0%');
}

/** A slab that says where to: a picture of the place, what it is called and how one plays there, or
 * which round of a cup it is. A tap is for somewhere else. */
export class Where {
  private readonly place = el('b');
  private readonly rules = el('small');

  constructor(
    private readonly slab: HTMLElement,
    change: () => void,
  ) {
    const words = el('span');
    words.append(this.place, this.rules);
    slab.append(words, el('em', 'CHANGE'));
    slab.addEventListener('click', change);
  }

  private readonly is = shows<string>((says) => {
    const [name, round] = says.split('\n') as [WorldName, string];
    const { title, rules } = worldOf(name);
    this.place.textContent = title;
    this.rules.textContent = round || (rules ? RULES[rules].title : '');
    pictured(this.slab, name);
  });

  at(name: WorldName, cup: Cup | null = null): void {
    const round = cup && nextOf(cup) ? `THE CUP \u00b7 ${roundOf(cup)}` : cup ? 'THE CUP' : '';
    this.is(`${name}\n${round}`);
  }

  /** How much of a place that is to be built is there. */
  built(done: number): void {
    this.slab.style.setProperty('--full', done < 1 ? done.toFixed(3) : '0');
  }
}
