import type { Clear } from './clear';
import { MARKS, tint, type Ink, type Print } from './ink';
import type { Chart, Dot } from './map';

/** How much of it one sees: what is under it is a part of the arena. */
const MUCH = 0.86;
/** How broad the edge of a dot is, and that of one that is round, which has a hub as big as that. */
const RIM = { square: 0.8, round: 1.12, hub: 0.36 } as const;
/** Somebody who is with one is a disc with an edge so broad, and a rival what stands over them as well:
 * so big for one that is a point half as wide, and its middle so far over its lower end. */
const SIDES = { edge: 1.1, fang: 0.15, up: 6.6 } as const;
/** How much bigger the arrow is for whoever is here than it is painted, by how big a dot of theirs would
 * be. */
const ARROW = 1 / 5;

/** One of them as it is drawn: where on the map, how big, in which colours. */
interface Mark {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly color: number;
  readonly edge: number;
  readonly a: number | undefined;
  readonly round: boolean | undefined;
  readonly friend: boolean | undefined;
  readonly bone: boolean | undefined;
}

/**
 * The map of an arena, drawn into the picture: the arena from above is painted once, and everybody's
 * dots are laid over it. The page only says where (`#map`): as a part of that it was painted and sent
 * to the chip fifteen times a second.
 */
export class Radar {
  private readonly sheet: Print;
  private marks: readonly Mark[] = [];
  private readonly tints = new Map<string, number>();

  constructor(
    private readonly ink: Ink,
    private readonly tops: Clear,
    place: HTMLCanvasElement,
    private readonly chart: Chart,
  ) {
    const { wide, high } = chart;
    // a canvas nobody paints on, so it is no more than a place on the page
    [place.width, place.height] = [1, 1];
    [place.style.width, place.style.height] = [`${wide}px`, `${high}px`];
    this.sheet = ink.own('map', wide, high, (c) => chart.paint(c));
  }

  private tint(color: string): number {
    let is = this.tints.get(color);
    if (is === undefined) this.tints.set(color, (is = tint(color)));
    return is;
  }

  /** Where everybody is by now, whoever lies on top last. */
  stands(dots: Iterable<Dot>): void {
    this.marks = Array.from(dots, ({ x, y, color, edge, r, a, round, friend, bone }) => {
      const [u, v] = this.chart.at(x, y);
      const [m, rim] = [this.tint(color), this.tint(edge)];
      return { x: u, y: v, color: m, edge: rim, r, a, round, friend, bone };
    });
  }

  /** Once a picture. */
  draw(): void {
    const { ink, tops, marks, sheet } = this;
    const at = tops.of('#map');
    if (!at) return;
    const { signs, big } = ink;
    signs.at(at.left, at.top, big, 0, MUCH);
    signs.stamp(sheet, 0, 0);
    const puts = (
      is: 'goer' | 'fang' | 'bone',
      { x, y, color, edge }: Mark,
      size: number,
      a = 0,
      down = 0,
    ): void => {
      signs.at(at.left + x * big, at.top + (y + down) * big, size * big, a, MUCH);
      signs.stamp(ink.about[is], 0, 0, edge);
      signs.stamp(ink[is], 0, 0, color);
      signs.at(at.left, at.top, big, 0, MUCH);
    };
    for (const m of marks) {
      const { x, y, r, color, edge, a, round, friend } = m;
      if (a !== undefined) puts('goer', m, r * ARROW, -a);
      else if (m.bone) puts('bone', m, (r * 2) / MARKS.bone);
      else if (friend) signs.box(x - r, y - r, r * 2, r * 2, r, color, SIDES.edge, edge);
      else if (friend === false) puts('fang', m, r * SIDES.fang, 0, SIDES.up * r * SIDES.fang);
      else if (round) {
        signs.box(x - r, y - r, r * 2, r * 2, r, color, RIM.round, edge);
        const hub = r * RIM.hub;
        signs.box(x - hub, y - hub, hub * 2, hub * 2, hub, edge);
      } else signs.box(x - r, y - r, r * 2, r * 2, 0, color, RIM.square, edge);
    }
  }
}
