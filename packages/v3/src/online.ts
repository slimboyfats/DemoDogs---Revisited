import type { Game } from './game/game';
import type { Make } from './game/garage';
import { idle, type Controls } from './game/vehicle';
import { Gathering, MOST, type Plan } from './net/gathering';
import type { Match } from './net/match';
import { onward } from './net/onward';
import type { Wire } from './net/wire';
import { nameOf, type Lobby } from './ui/lobby';
import { Names } from './ui/names';
import type { WorldName } from './world/worlds';

/** Hears how much of something is done, 0 to 1. */
export type Told = (done: number) => void;

/** For how many milliseconds a frame one who is far behind works at that. */
const CATCHES = 30;

/** What the page does for those who play together. */
export interface Page {
  /** Off to another world: done when everything in it is made. */
  travel(name: WorldName, told: Told): Promise<void>;
  /** They stand on the grid together. */
  gathers(): void;
  /** They are off. */
  begins(): void;
  /** Somebody else has what is driven here: it is this one now. */
  drives(make?: Make): void;
}

/** Those who play together, as they are on this phone: on the grid between races, all in the world
 * that is next, and in the race that is on. */
export class Online {
  readonly room: Gathering;
  private readonly names: Names;
  private match: Match | null = null;
  /** The world that is being built. */
  private to: WorldName | null = null;
  /** Who stands on the grid. */
  private stood = '';
  private make: Make;

  constructor(
    private readonly game: Game,
    private readonly wire: Wire,
    me: { readonly key: string; readonly name: string; readonly make: Make },
    plan: Plan,
    private readonly lobby: Lobby,
    private readonly page: Page,
  ) {
    this.room = new Gathering(wire, { ...me, since: Date.now() }, plan);
    this.names = new Names(game);
    this.make = me.make;
  }

  /** Whether there is a race here now, or a mission. */
  get racing(): boolean {
    return this.match !== null;
  }

  /** How much of what happened without them those have seen who are far behind, 0 to 1. */
  get behind(): number | null {
    const { match } = this;
    return match?.lost ? 1 - match.behind / match.log.length : null;
  }

  /** Why it does not go on, if it does not. */
  get trouble(): string {
    const { match, room, wire } = this;
    if (!match) return '';
    if (!wire.up) return 'NO CONNECTION';
    const boss = room.members.find((m) => m.leads);
    return match.waits > 40 ? `WAITING FOR ${boss ? nameOf(boss) : 'THE OTHERS'}` : '';
  }

  /** Once a frame; `now` in milliseconds. */
  frame(now: number): void {
    const { room, game } = this;
    room.step(now);
    const world = room.match ? room.match.start.world : room.plan.world;
    if (this.to) return;
    if (world !== game.world.name) {
      void this.goes(world, (done) => this.lobby.built(world, done));
      return;
    }
    if (room.match !== this.match) this.turns(room.match);
    if (!this.match) this.stands();
  }

  /** To the world that is next, which the one here picked. */
  async plans(plan: Plan, told: Told): Promise<void> {
    this.room.plans(plan);
    await this.goes(plan.world, told);
  }

  private async goes(world: WorldName, told: Told): Promise<void> {
    this.to = world;
    await this.page.travel(world, told);
    this.to = null;
    this.stood = '';
    this.lobby.built(world, 1);
  }

  /** A race begins here, or it is over. */
  private turns(match: Match | null): void {
    this.match = match;
    this.stood = '';
    this.names.clear();
    if (!match) {
      this.page.gathers();
      return;
    }
    const { crew, laps } = match.start;
    this.calls(crew);
    match.play(this.game);
    if (laps) this.page.begins();
  }

  private calls(crew: readonly { readonly name: string; readonly make: Make }[]): void {
    this.game.names = new Map(crew.map((s) => [s.make, nameOf(s)]));
  }

  /** Between two races all who are there stand on the grid. */
  private stands(): void {
    const { room, game, lobby, wire } = this;
    lobby.show(room, wire.how);
    const crew = room.members.slice(0, MOST);
    const mine = Math.max(
      0,
      crew.findIndex((m) => m.me),
    );
    const is = JSON.stringify(crew.map(({ name, make }) => [name, make]));
    if (is === this.stood) return;
    const { make } = crew[mine]!;
    this.page.drives(make === this.make ? undefined : (this.make = make));
    this.stood = is;
    this.calls(crew);
    this.names.clear();
    game.lineUp({ crew: crew.map((m) => m.make), mine, seed: 1, rivals: 1 });
  }

  /** Something else to drive for the one here. */
  drives(make: Make): void {
    this.make = make;
    this.room.be({ make });
  }

  /** So many steps are due, and this is what the hands here do. */
  run(due: number, hands: Controls): void {
    const { room, match, game } = this;
    if (!room.match || room.match !== match) {
      // the world is still being built: whoever leads goes on, whoever does not says they are here
      if (room.match) room.match.run(due, idle());
      else for (let i = 0; i < due; i++) game.step(hands);
      return;
    }
    onward(match, game, due, hands);
    const t = performance.now();
    while (match.lost && performance.now() - t < CATCHES) match.run(0, hands);
  }

  /** Put the names over those who drive along. */
  draw(): void {
    const { game } = this;
    const first = game.race.entries.length - game.crew;
    const crew = game.vehicles.slice(first, first + game.crew);
    this.names.draw(crew.filter((v) => v !== game.me && v.driven));
  }

  leave(): void {
    this.names.clear();
    this.game.names = new Map();
    this.room.leave();
  }
}
