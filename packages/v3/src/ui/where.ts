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

/** What each place looks like, taken by the game itself (scripts/v3-shots.mjs); and where in that picture,
 * in per cent, there is the most to see: how far down for a strip of it, how far along for a column. */
type Shot = readonly [shot: string, down: number, along: number];
const STADIUM: Shot = [arena, 46, 26];
const MOON: Shot = [moon, 34, 60];
const FAIR: Shot = [fair, 48, 67];
const GULCH: Shot = [gulch, 46, 73];
const LAKE: Shot = [lake, 44, 36];
const PODIUM: Shot = [podium, 5, 50];
const SHOTS: Partial<Record<WorldName, Shot>> = {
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

/** A picture for what stands on this to lie on, and where to look at it. */
function lies(e: HTMLElement, [shot, down, along]: Shot): void {
  e.style.setProperty('--shot', shot ? `url(${shot})` : 'none');
  e.style.setProperty('--strip', `${down}%`);
  e.style.setProperty('--down', String(down / 100));
  e.style.setProperty('--column', `${along}%`);
  e.style.setProperty('--along', String(along / 100));
}

/** One of that place. */
export const pictured = (e: HTMLElement, name: WorldName): void =>
  lies(e, SHOTS[name] ?? ['', 50, 50]);

/** And of what goes through all of them. */
export const cupPictured = (e: HTMLElement): void => lies(e, PODIUM);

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
