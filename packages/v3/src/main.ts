import './engine/exact';
import { crew, heard } from './work/crew';
import { Renderer } from './engine/renderer';
import {
  bestOf,
  comes,
  heatOf,
  leads as ahead,
  nextOf,
  resultOf,
  ROUNDS,
  rulesOf,
  type Cup,
} from './game/cup';
import { Coach } from './game/coach';
import { Feud, Grudges } from './game/feud';
import { Fines, HATTED, lookOf } from './game/fines';
import { DROP, Game, STEP, type Heat } from './game/game';
import { MAKES, type Make } from './game/garage';
import { wearOf, wornAs, type Hat } from './game/prizes';
import type { Stock } from './game/rig';
import { Scout } from './game/mates';
import { hatOf } from './game/hats';
import type { Mind } from './game/minds';
import { Rival } from './game/rival';
import type { Controls } from './game/vehicle';
import { TILT } from './game/view';
import { BUTTONS, Hands, type Behind, type Button } from './input/hands';
import { Beat } from './beat';
import { DOZES, Pace, type Speed } from './pace';
import { FIGHTS, Rehearsal } from './rehearsal';
import { SpeedTest } from './speed';
import { showModels } from './stage';
import { Sound } from './sound/sound';
import { gearOf } from './tricks/gear';
import { Speaker } from './sound/speaker';
import { Takes } from './sound/takes';
import { wav } from './sound/tape';
import { outdated } from './net/build';
import { comes as knocks } from './net/comes';
import { isRoom, newRoom, placeOf, roomOf, serverOf, wakes, wayOut } from './net/ways';
import { Online, type Told } from './online';
import { dawns, Opening } from './opening';
import { Board } from './ui/board';
import { roundOf } from './ui/cups';
import { $, shows } from './ui/dom';
import { Dressing, offers, type Word } from './ui/dressing';
import { Early } from './ui/early';
import { between, dare, dares } from './ui/feud';
import { Firsts } from './ui/firsts';
import { Ghost } from './ui/ghost';
import { Gifts } from './ui/gifts';
import { Guest } from './ui/guest';
import { Pads } from './ui/pads';
import { Hud } from './ui/hud';
import { Ink } from './ui/ink';
import { keep, kept, whoami, withBones } from './ui/keep';
import { landOf } from './ui/land';
import { expected, Lobby } from './ui/lobby';
import { logo } from './ui/logo';
import { Full, minds, Watch } from './ui/phone';
import { Picker } from './ui/picker';
import { Crowning } from './ui/podium';
import { Poster } from './ui/poster';
import { Ready } from './ui/ready';
import { Sheet } from './ui/sheet';
import { Counting } from './ui/stacks';
import { Standings } from './ui/standings';
import { pictured } from './ui/where';
import { until, Wipe } from './ui/wipe';
import { podiumOf } from './game/podium';
import { Pool } from './work/pool';
import { Stocks } from './game/stocks';
import { clears, fill, hurried, inPaint, needs, soon, stages, type Rank } from './work/shelf';
import { grounds, Stocker } from './work/stock';
import { Layout } from './world/layout';
import { Days } from './world/moods';
import type { Rules } from './world/pitch';
import { Scene } from './world/scene';
import {
  after,
  ARENA_NAMES,
  PLACES,
  WORLD_NAMES,
  worldOf,
  type ArenaName,
  type WorldName,
} from './world/worlds';

/** What hangs over everything while a world is built, and how much of it there is. */
const loading = $('#loading');
const builds: Told = (done) => {
  loading.style.setProperty('--done', done.toFixed(3));
  // (where the first screen is there from the beginning its button says so)
  if (!early) return;
  early.told(done * (site0?.round ? FIRST : 1));
  early.step(1 / 60);
};
/** So much of what fills PLAY is there with the first picture, if there is a lot to come after that. */
const FIRST = 0.3;
function hang(says: string): void {
  loading.querySelector('span')!.textContent = says;
  loading.classList.remove('land');
  loading.hidden = false;
}
function curtain(name: WorldName): void {
  builds(0);
  const { title, orders } = worldOf(name);
  hang(orders ? `On the way: ${title}` : `Building the ${title.toLowerCase()}`);
}
/** The same from one arena to the next, with a picture of it. */
function postcard(name: WorldName): void {
  curtain(name);
  pictured(loading, name);
  const { title, says } = worldOf(name);
  loading.querySelector('b')!.textContent = title;
  loading.querySelector('small')!.textContent = says;
  loading.classList.add('shot');
}

/** Say on the screen what went wrong: a phone has no console to look in. */
function sorry(what: string): void {
  $('#poster').hidden = true;
  loading.textContent = what;
  loading.className = '';
  loading.hidden = false;
}
addEventListener('error', (e) => sorry(e.message));
addEventListener('unhandledrejection', (e) => sorry(String(e.reason)));

const query = new URLSearchParams(location.search);
/** Leave the clock to a script: `window.v3.draw(t)`. */
const still = query.has('still');

/** What was kept on this phone. */
const set = kept();
/** A cup that was not over the last time goes on where it was. */
const begun = !query.has('world') && !still && set.cup ? set.cups[set.cup] : undefined;
const ride = pickOf(MAKES, query.get('ride') ?? begun?.make ?? set.make) ?? 'bruiser';
// the races and the missions are on no screen, but whoever knows their address gets there
const first =
  (begun && nextOf(begun)) ??
  pickOf(WORLD_NAMES, query.get('world')) ??
  pickOf(ARENA_NAMES, set.arena) ??
  'arena';
const pool = new Pool(crew, heard);
/** What the arenas are built of is laid in while nobody plays. */
const stocker = new Stocker(pool);

// whoever is new here gets one thing after another (game/unpacks.ts)
const firsts = new Firsts(set, query);
/** Whether whoever is here came by a friend's link: then a friend waits for them. */
const asked = (): boolean => Boolean(serverOf(location) && roomOf(location));
/** It is there before anything else is: what there is to read on it is read while the arena is built. */
const poster = new Poster();
/** Whether they get a first screen of their own in that world: whoever never saw the game has nothing to
 * pick by. */
const lures = (name: WorldName): boolean =>
  firsts.fresh && (asked() ? !poster.past : !roomOf(location)) && worldOf(name).arena !== undefined;
poster.open = lures(first) && !begun && !still && !query.has('show');
if (asked()) poster.joins(null);
/** What hears of a tap before there is a game, and which buttons need none; and where whoever comes by a
 * link goes without one. */
const AT_ONCE = '.step, #dots button, [data-full]';
const goesTo = (): HTMLElement | null => (asked() ? $('#online') : null);
let early = poster.open ? new Early(AT_ONCE, goesTo(), $('#poster .slab')) : null;

/** The one of them that is called so. */
function pickOf<T extends string>(all: readonly T[], name?: string | null): T | undefined {
  return all.find((n) => n === name);
}

/** A world that is on its way: as it is laid out, and until all that stands in it is made. */
interface Site {
  readonly layout: Layout;
  readonly made: Promise<void>;
  /** If one is in it before that: until there is all that a round has need of, and how much of that there
   * is. */
  readonly round: Promise<void> | null;
  readonly much: () => number;
}

/** Whether somebody looks at the page: a script finds all of it there and nothing before that, or it says
 * `?opens`; `?whole`: so does everybody. */
const live =
  !['whole', 'auto', 'still', 'show'].some((s) => query.has(s)) &&
  (!navigator.webdriver || query.has('opens'));
/** Whether one is in an arena as soon as there is something to be seen of it, and all the rest comes up
 * round one (opening.ts). What the phone has laid in is there before that would be worth it. */
const opens = (name: WorldName): boolean =>
  live && pool.many && worldOf(name).arena?.sees !== undefined && !pool.laid.has(name);

// `?mood=golden`: it is always that hour in an arena, `?mood=none`: always its own day
const days = new Days(set.been, query.get('mood') ?? '');
/** What there is to be seen of the first one from the beginning, with all there is to do lying over it, and no
 * curtain (ui/land.ts). */
const { hours } = worldOf(first);
const land = live && hours ? landOf(first, days.next(first, hours).name) : undefined;

/** As long as there is nothing to be seen of it what one drives comes before anything else, then the ground
 * one sees, and only then all that stands on it. */
let blind = true;
const RIDES: Rank = () => -4e6;
/** What there is to be seen of whoever drives here: the vehicle, what is bolted on it, and a hat. */
const rides = (make: Make): readonly string[] => [make, ...gearOf(make)];
const GROUND = -3e6;
const STANDS: Rank = (nth) => (blind ? nth / 1e6 - 1.03 : nth - 1e6);

/** Lay a world out, and have the builders sculpt everything there is in it. `me`: what one sees first, if
 * one is there from the beginning, and `fine` the same in finer blocks. */
function site(
  name: WorldName,
  told: Told,
  me: readonly string[] = [],
  fine: () => void = () => undefined,
): Site {
  const layout = new Layout(name);
  const all = needs(layout);
  // (what is laid in on the phone is fetched again as soon)
  if (pool.looks) clears(all);
  let n = 0;
  const far = worldOf(name).arena?.sees !== undefined;
  if (!me.length || !opens(name)) {
    const made = fill(pool, all, () => told((++n / all.length) * 0.8), far);
    fine();
    return { layout, made, round: null, much: () => n / all.length };
  }
  blind = true;
  void fill(pool, me, () => undefined, far, RIDES);
  fine();
  // they are at that before there is anybody to ask for it
  pool.ahead(grounds(name), GROUND);
  pool.floods(GROUND + 1);
  const { round, rest } = stages(layout);
  const first = fill(pool, round, () => n++, far, STANDS);
  const made = Promise.all([first, fill(pool, rest, () => undefined, far, STANDS)]);
  return {
    ...{ layout, round: first, much: () => n / round.length },
    made: made.then(() => undefined),
  };
}

/** So many ms at the most does one wait for another vehicle to be there as one sees it from near by. */
const SOON = 350;
/** What one looks at from right before it in finer blocks than it has; `?fine=none`: nothing. */
const fines = new Fines(pool);
fines.on = query.get('fine') !== 'none';
/** Whether the dogs in an arena are the big ones (game/pups.ts). */
const big = query.get('dogs') !== 'none';
/** What whoever is here has on. */
const worn = wearOf(set.stash.wears);

/** The one the page opens with: they are at that before there is anything to draw a picture with. */
let site0: Site | null = null;
if (!query.has('show')) {
  if (land) {
    document.documentElement.dataset.land = land;
    loading.classList.add('land');
  } else curtain(first);
  const { hat, paint } = worn;
  const look = lookOf(ride, hat, paint ? inPaint(ride, paint) : ride);
  site0 = site(first, builds, [...rides(ride), ...hatOf(hat)], () => {
    if (!still) fines.readies(look);
  });
}
/** What it is called is painted on the first screen while the builders are on their way, and wherever else it
 * stands once there is time for that. */
const logos = new Set(document.querySelectorAll<HTMLCanvasElement>('.logo'));
const named = (on = 'body'): void => {
  for (const c of logos)
    if (c.closest(on) && logos.delete(c))
      logo(c, Math.min(300, innerWidth * (innerWidth > innerHeight ? 0.29 : 0.62)));
};
named(land && (poster.open ? '#poster' : '#picker'));
const full = new Full(set.full, (wants) => {
  set.full = wants;
  keep(set);
});
/** Where one picks what to drive. All there is to do on the first screen is there before there is anything
 * behind it, and before the page is busy with that: whatever is tapped `early` hears of. */
const picker = new Picker(ride);
if (land) {
  early ??= new Early(AT_ONCE, goesTo(), asked() ? expected() : undefined);
  offers(set.stash.fresh);
  picker.plain = () => !begun && firsts.box.lacks.has('trick');
  picker.at(first, begun ?? null);
  picker.comes();
  picker.open = !poster.open;
  document.body.classList.toggle('unpacks', firsts.on);
}
/** Until that is on the screen (nothing is where nobody looks at the page). */
const painted = new Promise<void>((next) => {
  requestAnimationFrame(() => setTimeout(next));
  setTimeout(next, land ? 100 : 0);
});
if (site0) await Promise.all([pool.there, painted]);

const canvas = $<HTMLCanvasElement>('#view');
minds(canvas, sorry);
/** Points of the screen's picture to one of the page's: one for each of the screen's, or everything is
 * blurred a little as it is stretched to fit. */
let finest = 1;
/** So many points are drawn at most, as sharp as it gets: a screen of four times as many as a big one
 * has shows no more of these blocks, and few chips keep up with that. */
const POINTS = 4e6;
function fine(): void {
  finest = Math.min(devicePixelRatio || 1, 3, Math.sqrt(POINTS / (innerWidth * innerHeight)));
}
fine();
/** How much of that is drawn, where whoever drives has set it by hand; until they do it looks after
 * itself (`Pace`), and begins with what came of that the last time. */
const asSet = Number(query.get('scale') ?? (still ? 0 : set.sharp / 100));
const begins = asSet || (still ? 0 : set.fine / 100) || Math.min(1, 2.2 / finest);

function fit(): void {
  fine();
  const [w, h] = [Math.round(innerWidth * finest), Math.round(innerHeight * finest)];
  // even the same size once more is a new picture, and an empty one
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
}
addEventListener('resize', fit);
fit();
const r = new Renderer(canvas, {
  smooth: query.get('msaa') !== '0',
  thorough: still,
});
r.many = query.get('msaa') === '4';
r.scale = begins;

/** Let the driver's own vehicle be driven by one who knows how. */
const auto = (game: Game): Mind =>
  game.bout?.mind(game.vehicles.indexOf(game.me)) ??
  (game.mission ? new Scout(game, 0) : new Rival(9, { fierce: 0.7, rough: 0.5, sharp: 0.8 }));

/** For so many seconds one looks at who has won a round of a cup before it says how that stands. */
const GLAD = 1.5;
/** Whether how it went is to be shown: the last of it is looked at first, a victory longer. */
const settled = ({ over, mission, bout }: Game, counting: Counting, cup = false): boolean =>
  bout
    ? counting.told(cup ? GLAD : 0)
    : over !== null && over > (mission?.over === 'won' ? 4.2 : 2.6);

/** Wait until the page has shown what it was given. */
const shown = (): Promise<void> => new Promise((next) => setTimeout(next, 16));
/** The page waits for that, and does one bit after another meanwhile of what is to be done anyway. */
const waits = async (all: Promise<unknown>, does: Iterator<void>): Promise<void> => {
  let there = false;
  void all.then(() => (there = true));
  while (!there && !does.next().done)
    await Promise.race([all, new Promise((next) => setTimeout(next))]);
  await all;
};

const buttons = Object.fromEntries(BUTTONS.map((b) => [b, $(`#${b}`)])) as Record<
  Button,
  HTMLElement
>;
const hands = new Hands($('#pad'), $('#stick'), buttons, Math.sin(TILT));

async function play(open: Site): Promise<void> {
  /** Those who play together, if there is anybody. */
  let online: Online | null = null;
  /** The cup one drives alone, if one does: a round in every arena there is; and the one that is on,
   * whether that is one's own or that of all who play together. */
  let own: Cup | null = begun ?? null;
  const cup = (): Cup | null => (online ? online.cup : own);
  const heat = (): Heat | null => {
    const now = cup();
    return now && heatOf(now);
  };
  const laps = Number(query.get('laps') ?? 3);
  // a page on the web finds others by a server, which may have to wake up first
  const server = serverOf(location);
  if (server && (roomOf(location) ?? set.room)) wakes(server);
  const stocks = new Stocks(r);
  stocks.sides = query.get('sides') !== 'none';
  stocks.mine = query.get('mine') !== 'side';
  // what one wears is made along with all the rest
  const { paint, hat } = worn;
  const painting = fill(pool, paint && !still ? [inPaint(ride, paint)] : [], () => undefined);
  /** What one drives as long as there is no game there yet. */
  let mine = ride;
  let opening = null as Opening | null;
  /** The first screen in that world. */
  const greets = (name: WorldName): void => {
    if (!asked()) poster.shows('PLAY');
    // (among friends they see it until they want to pick something, or are off)
    poster.open = lures(name) && !own && (!online || asked());
    picker.open = !poster.open;
    document.body.classList.toggle('unpacks', firsts.on && !online);
  };
  /** Whether what one drives has no trick yet. */
  const plain = (): boolean => !online && !own && firsts.box.lacks.has('trick');
  const touched = (e: Event): void => {
    if (!(e.target as Element).closest('[data-full]')) full.goes();
  };
  addEventListener('pointerup', touched, { once: true });
  /** To find the way to a friend takes a while as well, and whether this still is the newest game: so that is
   * asked while all of this is being built. */
  const met = (room: string): { old: Promise<boolean>; way: ReturnType<typeof knocks> } => ({
    old: outdated(),
    way: knocks(wayOut(location, server, room), set.name),
  });
  let link = asked() ? met(roomOf(location)!) : null;
  void link?.old.then((old) => {
    if (old) location.reload();
  });
  /** An arena one is in before all of it is built: once there is what one drives there. Nobody sees any
   * other meanwhile. And what is left of what its first picture takes. */
  const founds = async (
    { layout }: Site,
    make: Make,
    wears: Hat | null,
  ): Promise<readonly [Scene, Iterator<void>]> => {
    const { name } = layout;
    const world = new Scene(r, pool, layout, true);
    const { hours } = worldOf(name);
    if (hours) world.mood = days.next(name, hours);
    for (const m of MAKES) if (m !== make) void soon(m, true).then(() => stocks.readies(m));
    mine = make;
    const does = dawns(r, world, make);
    await waits(hurried([...rides(make), ...hatOf(wears)], true), does);
    return [world, does];
  };
  /** One is in there from the first moment on that there is something to be seen of it, which `seen` is told,
   * until there is all that a round has need of. */
  const looksOn = async (
    [world, does]: readonly [Scene, Iterator<void>],
    { round, much }: Site,
    told: Told,
    [stock, wears, to]: readonly [(make: Make) => Stock, Hat | null, HTMLElement | null],
    seen: () => void,
  ): Promise<{ readonly make: Make; readonly time: number }> => {
    greets(world.name);
    const fresh = { lure: poster.open, plain: plain() };
    const own = (opening = new Opening(r, world, stock, wears, mine, fines, fresh));
    own.pups.big = big;
    let fine = false;
    void fines.soon(own.wears(mine)).then(() => (fine = true));
    for (let is = own.makes(); is < 1 || !fine; is = own.makes()) {
      told(is);
      does.next();
      await shown();
    }
    const till = (early ??= new Early(AT_ONCE, to, to ? expected() : undefined));
    till.goes();
    picker.at(world.name, cup());
    own.begins((dt) => {
      till.told(much());
      till.step(dt);
    });
    blind = false;
    seen();
    await round;
    till.full();
    // it takes a moment until the game is there. If nobody waits for that it comes when nothing moves, or
    // one would see that all of it stops
    await Promise.race([till.asked, own.rests()]);
    pool.floods();
    own.ends();
    return { make: mine, time: own.time };
  };
  /** A world, once everything there is in it is made. */
  const lay = async ({ layout, made }: Site): Promise<Scene> => {
    const world = new Scene(r, pool, layout);
    const far = world.sees !== undefined;
    // the page does meanwhile what it can
    if (pool.many) for (const make of MAKES) void soon(make, far).then(() => stocks.readies(make));
    await waits(made, r.readies());
    // to stand it all up takes a while
    pool.floods();
    return world;
  };
  /** This is the arena one is in the next time the page is opened. */
  const likes = (name: WorldName): void => {
    if (worldOf(name).arena) set.arena = name;
  };
  likes(first);
  picker.picks = {
    look: (m) => {
      if (opening) return looks(m);
      // (there is none to be seen yet, and once there is it is that one)
      if (early) return;
      if (online) return online.drives(m);
      void picks(m);
    },
    elsewhere: () => elsewhere(),
    play: (make) => {
      if (early) return early.taps();
      void wipe.over(() => start(make));
    },
    anew: () => {
      if (!own) return;
      const rules = rulesOf(own);
      Reflect.deleteProperty(set.cups, rules);
      takes({ from: here(rules), done: [] });
      pick();
    },
  };
  picker.plain = plain;
  poster.goes = () => {
    if (!asked()) return void wipe.over(() => start(game.mark.make));
    if (poster.does === 'PLAY') return again();
    if (poster.does !== 'PICK A CAR') return;
    poster.past = true;
    greets(game.world.name);
  };
  /** Another vehicle is to stand there, as soon as it is made. */
  const looks = (make: Make): void => {
    mine = make;
    fines.readies([make]);
    const there = hurried(rides(make), true);
    void there
      .then(() => opening && fines.soon(opening.wears(make)))
      .then(() => {
        if (mine === make) opening?.looks(make);
      });
  };
  /** The same once there is a game: it comes down as soon as it is there in the blocks one sees from near by,
   * which is at once as a rule. */
  const picks = async (make: Make): Promise<void> => {
    mine = make;
    await fines.soon(game.wears(make), SOON);
    // (by now they may look at another one, or be off)
    if (mine !== make || online || !picker.open || !game.waiting) return;
    game.picks(make, heat());
    dressing.suits();
  };
  /** What one drove there before there was a game, and for how long. */
  let from: { readonly make: Make; readonly time: number } | null = null;
  let world: Scene;
  if (open.round) {
    const [there] = await Promise.all([founds(open, ride, hat), painting]);
    [world] = there;
    const stock = (make: Make): Stock => stocks.of(make, make === ride && paint ? paint : null);
    from = await looksOn(there, open, builds, [stock, hat, goesTo()], () => {
      loading.hidden = true;
      if (picker.looked !== mine) looks(picker.looked);
    });
  } else {
    world = await lay(open);
    mine = picker.looked;
  }
  await painting;
  const game = new Game(r, pool, mine, undefined, world, stocks, days, still);
  let zoom = Number(query.get('zoom') ?? set.zoom / 100);
  const view = (): ReturnType<Game['view']['camera']> => {
    game.view.chase.fresh = poster.open;
    return game.view.camera(canvas.width / canvas.height, zoom);
  };
  /** Where the picture is from behind the vehicle one drives by that. */
  const sits = (): void => {
    const behind = (): Behind => ({
      time: game.time,
      looks: game.view.chase.seen,
      faces: game.shown().a,
      ahead: game.me.ahead,
    });
    hands.behind = game.bout ? behind : null;
  };
  // what comes up in a round is not to be the same each time the page is opened; `?twist=rain,moon`
  // has those two come up, `?twist=none` nothing
  if (!still) game.luck = Math.random();
  game.twist = query.get('twist')?.split(',') ?? [];
  // and `?change=none` leaves an arena as it is for all of a round
  game.changes = query.get('change') !== 'none';
  game.bones = query.get('bone') !== 'none';
  // and `?dogs=none` has the small ones sit in an arena's cars that sit there in a race
  game.pups.big = big;
  // and with `?throws=none` a flip is only a flip, however much one carries
  game.flings = query.get('throws') !== 'none';
  game.leash = query.get('leash') !== 'none';
  // `?burst=none`: what is smashed goes to crumbs, as it did before, and nothing falls open
  game.bursts.on = game.splits.on = query.get('burst') !== 'none';
  game.jobs = query.get('jobs') !== 'none';
  // `?drive=none`: nobody has a road of their own blocks, and a slide, a can and a dodge bring none
  game.roads = query.get('drive') !== 'none';
  // `?tricks=none`: nobody has a trick of their own, but a missile now and then, as it was before
  game.tricks = query.get('tricks') !== 'none';
  // `?calm=none`: all of it at once before one's eyes, and all of it said, as it was before
  game.calm = query.get('calm') !== 'none';
  // `?field=8`: that many in an arena, as it was before, and not as many as there are (game/field.ts)
  game.crowd = Number(query.get('field')) || null;
  // `?clear=none`: loose blocks, crumbs and blasts look as they did before
  game.clearer = query.get('clear') !== 'none';
  game.fines = fines;
  game.unpacks = () => firsts.box;
  if (firsts.on) {
    game.lineUp(mine);
    // it is on the list of no arena, as nobody else gets to see it
    void fill(pool, ['gift'], () => undefined);
  }
  // `?ears=none`: the dog at the wheel hears nothing first: beeps and words, as it was before
  game.ears.on = query.get('ears') !== 'none';
  game.ears.warned = set.warned;
  // `?feud=none`: nobody has it in for whoever drives here
  if (!still && query.get('feud') !== 'none') game.grudges = new Grudges(set.feuds);
  if (still) {
    if (game.crowd) game.lineUp(ride);
    // `?wears=1234`: a hat, paint, a trail and a horn, each by its number, 0 for none
    if (query.has('wears')) {
      game.finery.mine = wearOf(query.get('wears'));
      game.lineUp(ride);
    }
    sits();
    // `?pick` stays with the picking of a vehicle, else the race is on
    if (!query.has('pick')) {
      game.begin(laps);
      game.view.jump();
      if (query.has('auto')) game.autopilot = auto(game);
    }
    let now = 0;
    // `?tape=20`: that many seconds of sound are taken down as the game goes, `&from=30` on
    const long = Number(query.get('tape') ?? 0);
    const from = Number(query.get('from') ?? 0);
    const tape = long ? new OfflineAudioContext(2, long * 44100, 44100) : null;
    const sound = tape && new Sound(tape);
    const draw = (t: number, controls?: Partial<Controls>): void => {
      for (let i = 0; now < t; i++) {
        now += STEP;
        game.step({ ...hands.read(), ...controls });
        game.view.chase.points = hands.points;
        if (!sound) continue;
        if (now < from) {
          game.noises.length = 0;
          continue;
        }
        sound.at(now - from);
        sound.hear(game.noises, game.ear, game.bout !== null && game.calms);
        if (game.waiting) sound.quiet();
        else if (i % 2 === 0) sound.engines(game, game.ear);
      }
      game.noises.length = 0;
      game.draw(view());
      over?.say(game.news);
      over?.draw();
      counting?.draw();
      if (!counting || !settled(game, counting)) return;
      racing(false);
      end.draw();
    };
    // `?hud` puts the display over the picture as well
    const over = query.has('hud')
      ? new Hud(game, buttons, new Coach(game, new Set()), new Ink(r.signs))
      : null;
    const counting = over && new Counting(game);
    const end = new Board(
      game,
      () => undefined,
      () => undefined,
      () => undefined,
    );
    const racing = (on: boolean): void => {
      $('#hud').hidden = $('#gear').hidden = !on;
    };
    if (over) racing(true);
    const heard = async (): Promise<string> => (tape ? wav(await tape.startRendering()) : '');
    // a script may have a fight nobody sees, too
    const practice = (seconds: number): Rehearsal =>
      new Rehearsal(canvas, pool, game.world.layout, ride, seconds);
    Object.assign(window, { v3: { r, game, draw, heard, logo, practice } });
    loading.hidden = true;
    return;
  }
  // all of that has a say in who is there, and what one wears
  game.finery.mine = wearOf(set.stash.wears);
  if (from) game.unfolds(from.time);
  game.lineUp(mine, heat());
  /** The first picture with something new in it takes longer than any other, so nobody is to see it: it is
   * drawn behind the curtain; or, if there was none, once nothing goes on on the first screen, and behind
   * the wall that is before a round at the latest. */
  let tried = false;
  const tries = (): void => {
    if (!tried) r.rehearse(() => game.draw(view()));
    tried = true;
  };
  /** Until the ground about the grid is built. */
  const ground = async (told: Told): Promise<void> => {
    for (;;) {
      const cam = view();
      game.prepare(cam);
      const ready = game.world.land.ready(r.shows(cam), cam.at[0], cam.at[1]);
      told(0.8 + ready * 0.2);
      if (ready === 1 && r.built && game.world.seen) break;
      await shown();
    }
    tried = false;
    tries();
    game.draw(view());
  };
  if (!from) await ground(builds);
  loading.hidden = true;

  // ---- a fight nobody sees, so that the first one everybody sees is not the first for the browser

  let practice: Rehearsal | null = null;
  /** The arenas there was one in. */
  const been = new Set<WorldName>();
  const practises = (): void => {
    practice?.stops();
    practice = null;
    const { name, layout } = game.world;
    if (!game.bout || !pool.many || been.has(name) || query.has('cold')) return;
    const lasts = been.size ? FIGHTS.later : FIGHTS.first;
    practice = new Rehearsal(canvas, pool, layout, game.mark.make, lasts);
    been.add(name);
  };
  /** Get on with that: the next picture is due then. */
  const rehearses = (due: number): void => {
    if (!practice || away) return;
    const { waiting, race } = game;
    // a round that has begun has the phone to itself, and so has the way there if that was enough
    const on = waiting || (!online && race.clock < 0 && practice.time < FIGHTS.enough);
    if (on && !test.running && !practice.done) practice.goes(due);
    else {
      practice.stops();
      practice = null;
    }
  };
  /** Once all there is in an arena is made, or it would have the page itself make that. */
  const drills = ({ made }: Site, of: Scene): void =>
    void made.then(() => {
      if (game.world === of && !away) practises();
    });
  drills(open, world);

  // ---- the screens: picking a vehicle, playing, and the results over the end of it

  const knows = new Set(set.knows);
  const coach = new Coach(game, knows, () => {
    set.knows = [...knows];
    keep(set);
  });
  coach.far = () => firsts.box;
  const hud = new Hud(game, buttons, coach, new Ink(r.signs), () => set.raced - 1);
  const lights = new Ready(game, buttons.boost);
  const ghost = new Ghost();
  const pads = new Pads(
    () => !$('#hud').hidden && Boolean(settings.hidden),
    () => (coach.pad = true),
  );
  /** Another world may be another kind of game. */
  const seats = (): void => {
    const { bout } = game;
    sits();
    settings.classList.toggle('arena', bout !== null);
    $('#tow').textContent = bout ? 'TOW ME' : 'BACK TO ROAD';
  };
  /** Between two worlds, when there is nothing to be drawn. */
  let away = false;
  /** Off to another world; the old one is looked at until everything in the new one is made. */
  const travel = async (name: WorldName, told: Told): Promise<void> => {
    if (name !== game.world.name) {
      practice?.stops();
      const world = await lay(site(name, told));
      away = true;
      game.visit(world, heat());
      hud.visit();
      seats();
      await ground(told);
      away = false;
      pace.again();
      practises();
    } else if (!online) game.lineUp(game.mark.make, heat());
    likes(name);
    keep(set);
    // one may have left the others on the way there
    if (!online && picker.open) picker.at(name, own);
  };
  /** The same for one who drives alone and picks something: they are there as soon as there is anything to be
   * seen of it, and it is built round them. */
  const enters = async (name: WorldName, told: Told, make = game.mark.make): Promise<void> => {
    if (online || name === game.world.name || !opens(name)) return travel(name, told);
    practice?.stops();
    const { finery } = game;
    const { hat } = finery.mine;
    const open = site(name, told, [...rides(make), ...hatOf(hat)]);
    away = true;
    game.world.leave();
    const there = await founds(open, make, hat);
    const [world] = there;
    const stock = (m: Make): Stock => stocks.of(m, finery.coat(m));
    await new Promise<void>((seen) => {
      void looksOn(there, open, told, [stock, hat, null], seen).then((from) => {
        game.visit(world, heat(), from);
        hud.visit();
        seats();
        away = false;
        pace.again();
        drills(open, world);
        takesOver();
      });
    });
    likes(name);
    keep(set);
  };
  /** The game is there, and does what was asked for before there was anybody to hear it. */
  const takesOver = (): void => {
    named();
    opening = null;
    game.drop = DROP;
    void dressing.readies(game.mark.make);
    // (somebody may have picked another one while there was none to be seen)
    if (!online && picker.looked !== game.mark.make) void picks(picker.looked);
    // (what was tapped is done now, and not kept for later once more)
    const was = early;
    early = null;
    was?.ends();
  };
  /** On the way from one screen to another blocks fly by. */
  const wipe = new Wipe((comes) => sound?.tap(comes ? 'comes' : 'leaves'));
  /** The same with a picture of it to be seen meanwhile, which then goes to pieces. */
  const hop = async (name: WorldName, does: () => void): Promise<void> => {
    const there = travel(name, builds);
    await wipe.over(() => postcard(name));
    await there;
    void wipe.off(name);
    loading.hidden = true;
    loading.classList.remove('shot');
    does();
  };
  const settings = $('#settings');
  /** The screen on which a vehicle is picked, or the display that lies over a race. */
  const parks = (): void => {
    settings.hidden = true;
    dressing.open = false;
    counting.close();
    board.close();
    standings.close();
    crowning.close();
    $('#hud').hidden = $('#gear').hidden = true;
    // together one may change to something else even in the middle of a cup
    picker.at(game.world.name, online ? null : own);
    greets(game.world.name);
  };
  const drives = (): void => {
    // what is still on its way up stands there now
    game.world.settles();
    tries();
    // (somebody may have tapped before there was anybody to hear it)
    if (!speaker && (navigator as Partial<Navigator>).userActivation?.hasBeenActive) wake();
    if (game.bout) set.rounds++;
    else set.raced++;
    set.warned = game.ears.warned;
    keep(set);
    full.goes();
    settings.hidden = true;
    poster.open = picker.open = false;
    counting.close();
    board.close();
    standings.close();
    crowning.close();
    counting.best = (!cup() && set.bests[game.world.name]) || 0;
    hud.clear();
    hands.readies();
    settings.classList.toggle('cup', cup() !== null);
    $('#quit').textContent = online ? 'LEAVE' : 'MENU';
    $('#hud').hidden = $('#gear').hidden = false;
  };
  /** What the one here has won to wear, and wears. */
  const dressing = new Dressing(game, pool, set.stash, {
    keeps: () => keep(set),
    paints: () => (online ? online.anew() : game.lineUp(game.mark.make, heat())),
    told: (wears) => online?.room.be({ wears }),
    reads: () => $('#tip').textContent !== '',
  });
  /** What there is to read as they set out: who is after them, or else a tip, or what there is to win. */
  const tellsFirst = (first: Word | null): void => {
    coach.dared = first !== null;
    dressing.begins(first);
  };
  dressing.none = () => !game.box.whole;
  const pick = (make: Make = game.mark.make): void => {
    parks();
    game.lineUp(make, heat());
  };
  /** Off they go in the world that is there: so many laps of it, or what there is to do in it. */
  const start = (make: Make): void => {
    set.make = make;
    drives();
    // what was fought over is made good; a grid that has not moved is as it should be
    const stands = game.waiting && game.mark.make === make && !game.bout?.lure;
    if (!stands) game.lineUp(make, heat());
    game.begin(laps);
    tellsFirst(dare(game));
    announces();
    document.body.classList.toggle('unpacks', !game.box.whole);
    if (query.has('auto')) game.autopilot = auto(game);
  };
  /** Whoever knows it all can have the game as somebody who never saw it, and then has their own again. */
  const guest = new Guest(set);
  const swaps = async (visits: boolean): Promise<void> => {
    if (visits) guest.comes();
    else guest.leaves();
    coach.anew(set.knows);
    dressing.anew();
    own = (set.cup && set.cups[set.cup]) || null;
    const make = pickOf(MAKES, set.make) ?? 'bruiser';
    const there = (): void => {
      picker.shows(make);
      pick(make);
      dressing.suits();
    };
    const to = pickOf(ARENA_NAMES, set.arena) ?? 'arena';
    if (to === game.world.name) await wipe.over(there);
    else await hop(to, there);
  };
  /** Whether they have seen all that somebody new gets to see: then they go on with their own. */
  const seen = (): boolean => guest.here && !firsts.on;
  /** Which round of the cup this is. */
  const announces = (): void => {
    const now = cup();
    if (!now) return;
    const last = now.done.length === ROUNDS - 1;
    game.news.push({ text: last ? 'LAST ROUND COUNTS DOUBLE' : roundOf(now), big: true });
  };
  const again = (): void => {
    if (seen()) return void swaps(false);
    if (!online) void wipe.over(() => start(game.mark.make));
    else if (online.picks.on) online.picks.wants('again');
    else online.soon(() => online?.room.begin());
  };
  /** Back to where one picks a vehicle, or away from the others. */
  const leaves = (): void => {
    if (seen()) return void swaps(false);
    void wipe.over(() => (online ? apart() : pick()), true);
  };
  /** Whoever drives alone is in another cup now, or in none: one that is not over is kept, to go on
   * with. */
  const takes = (next: Cup | null): void => {
    own = next;
    set.cup = next ? rulesOf(next) : '';
    keep(set);
  };
  /** To the arena that was picked, or into a cup: whoever drives alone stands there, and those who
   * play together are all told. */
  const arenas = new Sheet($('#arenas'), {
    arena: async (name, told) => {
      if (online) return online.plans({ world: name, laps }, told);
      takes(null);
      await enters(name, told);
      void wipe.off(name);
    },
    cup: async (rules, told) => {
      const from = here(rules);
      if (online) {
        // the one they are in goes on
        const on = online.cup;
        if (on && rulesOf(on) === rules) return;
        return online.plans({ world: from, laps, cup: { from, done: [] } }, told);
      }
      const was = set.cups[rules];
      const next = was ?? { from, done: [] };
      takes(next);
      const make = pickOf(MAKES, was?.make) ?? game.mark.make;
      await enters(nextOf(next) ?? from, told, make);
      if (!opening && make !== game.mark.make) game.lineUp(make, heat());
      picker.shows(make);
    },
  });
  /** The arena one is in, if it were played like this. */
  const here = (rules: Rules): ArenaName => {
    const { name } = game.world;
    return (PLACES.find((p) => p.teams === name || p.solo === name) ?? PLACES[0]!)[rules];
  };
  const elsewhere = (): void => {
    const now = cup();
    const world = online?.room.plan.world ?? game.world.name;
    const best = set.won;
    dressing.loot();
    const cups = { on: online ? {} : set.cups, best };
    arenas.open(world, now && rulesOf(now), cups, online?.room.members.length);
  };
  /** The same vehicle in the world after this one. */
  const further = async (): Promise<void> => {
    if (seen()) return swaps(false);
    const to = after(game.world.name);
    if (online?.picks.on) return online.picks.wants('next');
    if (online) {
      const { room } = online;
      online.soon(() => {
        room.plans({ world: to, laps: room.plan.laps });
        room.begin();
      });
      return;
    }
    await hop(to, () => start(game.mark.make));
  };
  const board = new Board(
    game,
    again,
    () => {
      if (online?.room.mine) online.soon(() => online?.room.end());
      else leaves();
    },
    () => void further(),
  );
  const gifts = new Gifts(pool);
  /** What the podium is built of is sculpted by the builders, and all who stand there as one sees them from near
   * by. */
  const blocks = async (of: Cup): Promise<void> => {
    const names = podiumOf(bestOf(of).length, ahead(of));
    const seen = game.fines.soon([...game.looks(game.vehicles), ...HATTED]);
    await fill(pool, names, () => undefined, worldOf(game.world.name).arena?.sees !== undefined);
    await seen;
  };
  /** The next arena of the cup is made ready while one looks at how that stands. */
  let making: Promise<void> | null = null;
  const ready = (): Promise<void> => {
    const now = cup();
    const to = now && nextOf(now);
    if (now && !to) return blocks(now);
    if (online) return online.arrives();
    if (!to || to === game.world.name) return making ?? Promise.resolve();
    return (making ??= travel(to, (done) => standings.built(done)).finally(() => (making = null)));
  };
  /** From there one goes on as soon as that is there. */
  const leads = async (does: () => void): Promise<void> => {
    standings.waits();
    await ready();
    if (standings.open) does();
  };
  const standings = new Standings(game, {
    seen: () => void ready(),
    onward: () => {
      const now = cup();
      if (!now || !nextOf(now)) return void crowns();
      void leads(() => {
        again();
        if (online) standings.picked();
      });
    },
    leaves: () => {
      if (online) leaves();
      else
        void leads(() => {
          if (own && !nextOf(own)) takes(null);
          leaves();
        });
    },
  });
  /** It is over: the best of them stand on the podium. */
  const crowns = async (): Promise<void> => {
    const was = cup();
    if (!was) return;
    standings.waits();
    await blocks(was);
    await wipe.over(() => {
      if (!standings.open) return;
      const { make } = game.mark;
      standings.close();
      game.lineUp(make, heat());
      game.crowns(bestOf(was), ahead(was));
      crowning.show(was, make, online?.company ?? null);
    });
  };
  const counting = new Counting(game);
  const crowning = new Crowning(game, {
    onward: () => {
      if (online) return online.looked();
      if (own) takes({ from: here(rulesOf(own)), done: [] });
      leaves();
    },
    leaves: () => {
      if (!online) takes(null);
      leaves();
    },
  });
  seats();

  // ---- together with others who have the page open now

  const lobby = new Lobby(set.name, {
    named: (name) => {
      set.name = name;
      keep(set);
      online?.room.be({ name });
    },
    elsewhere,
    start: again,
    leave: () => apart(),
    anew: () => {
      apart();
      set.room = '';
      void together();
    },
  });
  // whoever is new reads it on their own first screen
  lobby.told = (says) => poster.joins(online?.room ?? null, says);
  const watch = new Watch();
  const together = async (): Promise<void> => {
    lobby.open = true;
    watch.wants(true);
    lobby.says('Looking for a way to the others');
    // those who were in one room once meet there again without a link
    set.room = roomOf(location) ?? (isRoom(set.room) ? set.room : newRoom());
    keep(set);
    // (whoever came by a link is on the way already)
    const on = link ?? { old: server ? outdated() : false, way: null };
    link = null;
    // a page that was open for days is loaded anew, and comes back right to here
    if ((await on.old) && lobby.open) {
      history.replaceState(null, '', placeOf(location, set.room));
      return location.reload();
    }
    if (!lobby.open && !on.way) return;
    const way = on.way?.() ?? wayOut(location, server, set.room);
    const [key, wire] = await Promise.all([whoami(), way]);
    if (!lobby.open) return wire.leave();
    if (wire.link) history.replaceState(null, '', placeOf(location, set.room));
    // the cup one drives alone waits until one is alone again
    takes(null);
    const me = {
      key,
      name: set.name,
      make: game.mark.make,
      wears: wornAs(dressing.locker.wear),
    };
    // friends who meet there again go on where they were
    const { tally } = (set.friends?.room === set.room && set.friends) || {};
    const plan = { world: game.world.name, laps, ...(tally && { tally }) };
    online = new Online(game, wire, me, plan, lobby, {
      travel,
      built: (done) => {
        lobby.built(done);
        standings.built(done);
        board.built(done);
      },
      gathers: (after) => {
        parks();
        loading.hidden = true;
        lobby.open = true;
        if (!after) return void wipe.off();
        picker.open = false;
        comesIn(after);
        standings.show(after, game.mark.make, online?.company ?? null);
      },
      begins: (first) => {
        void wipe.off();
        drives();
        // (how one drives comes before how it stands between them)
        tellsFirst(firsts.fresh ? null : first);
        announces();
      },
      stands: (tally) => {
        set.friends = { room: set.room, tally };
        keep(set);
      },
      drives: (m) => {
        set.make = m ?? set.make;
        keep(set);
        picker.shows(m);
      },
      strange: () =>
        void outdated().then((old) => {
          if (old && online && !online.racing) location.reload();
        }),
    });
    online.room.rivals = set.rivals / 100;
    picker.taken = (m) => online?.room.taken(m) ?? false;
    $('#quit').textContent = 'LEAVE';
    $('#settings h1 span').textContent = 'SETTINGS';
  };
  /** One drives alone again. */
  const apart = (): void => {
    lobby.open = false;
    watch.wants(false);
    if (roomOf(location)) history.replaceState(null, '', placeOf(location, null));
    loading.hidden = true;
    $('#held').hidden = true;
    if (!online) return;
    online.leave();
    online = null;
    $('#quit').textContent = 'MENU';
    $('#settings h1 span').textContent = 'PAUSED';
    pick();
  };
  $('#online').addEventListener('click', () => void together());
  addEventListener('pagehide', () => online?.room.leave());
  // a page that was left and is come back to is as it was, but nobody is there any more
  addEventListener('pageshow', (e) => {
    if (e.persisted && online) location.reload();
  });
  setInterval(() => {
    if (document.hidden) online?.room.rests();
  }, 1000);

  // ---- sound: a phone lets a page make none before it was touched

  let sound: Sound | null = null;
  let speaker: Speaker | null = null;
  const tapes = new Takes();
  /** All that sound is made with. That takes a moment, so it is there before the first tap, if nothing goes
   * on for long enough before that. */
  const plug = (): Speaker => {
    speaker ??= new Speaker(set.loud / 100, tapes);
    sound = speaker.sound;
    return speaker;
  };
  const wake = (): void => {
    const all = plug();
    // put to sleep with the page, or cut off by a call
    if (!document.hidden) all.wakes();
  };
  for (const e of ['pointerup', 'keydown'] as const) addEventListener(e, wake);
  addEventListener('pointerdown', () => speaker?.wakes());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      speaker?.sleeps();
      online?.room.rests();
    } else if (speaker) wake();
  });

  // ---- the settings

  const pace = new Pace(begins, 'auto', asSet > 0);
  /** A slider is pushed there, its groove yellow as far as that. */
  const move = (s: HTMLInputElement, to: number): void => {
    s.value = String(to);
    const [a, b] = [Number(s.min), Number(s.max)];
    s.style.setProperty('--much', `${(((Number(s.value) - a) / (b - a)) * 100).toFixed(1)}%`);
  };
  /** The picture as it stands while nothing goes on, with what goes about over it. */
  const repaints = (): void => {
    if (away) return;
    game.draw(view());
    if (!game.waiting) hud.draw();
  };
  const slide = (id: string, first: number, put: (v: number) => void): HTMLInputElement => {
    const s = $<HTMLInputElement>(id);
    move(s, first);
    s.addEventListener('input', () => {
      move(s, Number(s.value));
      put(Number(s.value));
      keep(set);
      repaints();
    });
    return s;
  };
  // a picture of another size is an empty one, and a race that is paused draws none by itself
  addEventListener('resize', () => repaints());
  const sharpen = (to: number): { w: number; h: number } => {
    r.scale = pace.scale = to;
    const [w, h] = r.points;
    return { w, h };
  };
  const sharp = slide('#sharp', begins * 100, (v) => {
    set.sharp = v;
    pace.fixed = true;
    sharpen(v / 100);
  });
  const speeds: readonly Speed[] = [60, 'auto', 120];
  const hurry = (v: number): void => {
    set.pace = v;
    pace.goal = speeds[v] ?? 'auto';
    $('#pace + b').textContent = String(pace.goal).toUpperCase();
  };
  slide('#pace', set.pace, hurry);
  hurry(set.pace);
  if (set.quick) pace.all = true;
  slide('#zoom', zoom * 100, (v) => (zoom = (set.zoom = v) / 100));
  const calms = (v: number): void => {
    set.calm = v;
    game.view.chase.calm = v / 100;
  };
  slide('#calm', set.calm, calms);
  calms(set.calm);
  const thumbs = (v: number): void => {
    hands.wheel = (set.wheel = v) === 1;
    $('#thumb + b').textContent = v ? 'WHEEL' : 'POINT';
  };
  slide('#thumb', set.wheel, thumbs);
  thumbs(set.wheel);
  slide('#loud', set.loud, (v) => {
    set.loud = v;
    sound?.volume(v / 100);
  });
  const good = (v: number): void => {
    game.rivals = (set.rivals = v) / 100;
    if (online) online.room.rivals = v / 100;
    $('#rivals + b').textContent =
      v < 92 ? 'EASY' : v < 104 ? 'NORMAL' : v < 111 ? 'HARD' : 'FIERCE';
  };
  slide('#rivals', set.rivals, good);
  good(set.rivals);
  const brisk = (v: number): void => {
    game.pace = (set.brisk = v) / 100;
    $('#brisk + b').textContent = `${v}%`;
  };
  slide('#brisk', set.brisk, brisk);
  brisk(set.brisk);
  const press = (id: string, does: () => void): void =>
    $(id).addEventListener('click', () => {
      settings.hidden = true;
      hands.drop();
      does();
    });
  const gear = $('#gear');
  gear.addEventListener('click', () => {
    settings.hidden = !settings.hidden;
    $('#fresh').textContent = guest.here
      ? 'BACK TO MY OWN GAME'
      : firsts.on
        ? 'UNPACK ALL OF IT NOW'
        : 'PLAY AS SOMEBODY NEW';
    move(sharp, Math.round(pace.scale * 100));
    hands.drop();
  });
  addEventListener('keydown', ({ code, repeat }) => {
    if ((code === 'Escape' || code === 'KeyP') && !repeat && !gear.hidden) gear.click();
  });
  press('#on', () => undefined);
  press('#tow', () => (hands.tow = true));
  press('#over', () => (online ? online.room.end() : again()));
  press('#quit', leaves);
  press('#fresh', () => {
    if (guest.here || !firsts.on) return void swaps(!guest.here);
    firsts.skips();
    again();
  });
  press('#test', () => {
    if (online) again();
    else start(game.mark.make);
    test.start();
  });
  // whatever is tapped is heard, but for what one drives with
  document.addEventListener('click', ({ target }) => {
    const b = (target as Element).closest('button');
    if (!b || b.closest('#hud')) return;
    sound?.tap(b.matches('.go') ? 'go' : b.matches('.step, #dots *') ? 'step' : 'tap');
  });
  const test = new SpeedTest($('#speed'), () => `${r.chip}, copies ${r.ways}`, {
    sharpen,
    told: (on) => {
      game.autopilot = on ? auto(game) : null;
      pace.free = on;
      // what it came to is what it goes on from
      if (!on) hurry(set.pace);
      if (!on && set.sharp) sharpen(set.sharp / 100);
    },
    bang: () => game.staged(),
    draw: () => {
      game.draw(view());
      r.wait();
    },
    screen: () => pace.screen,
  });
  $('#speed').addEventListener('click', () => {
    if (!test.running) $('#speed').hidden = true;
  });
  Object.assign(window, {
    v3: { r, game, pace, hands, practice: () => practice, online: () => online },
  });

  // ---- frame after frame

  const rate = shows<number>((n) => {
    $('#rate').textContent = `${n} a second`;
  });
  /** Those who play together have settings of their own: whoever has the say can end it for all. */
  const theirs = shows<string>((far) => {
    $('#lag').textContent = far;
    settings.classList.toggle('together', Boolean(online));
    settings.classList.toggle('say', Boolean(online?.room.mine));
    $('#over').textContent = online ? 'END IT FOR ALL' : 'START OVER';
  });
  /** It is over: the display makes room for how it went, and what was won is kept. */
  const ends = (): void => {
    $('#hud').hidden = $('#gear').hidden = true;
    const { whole } = game.box;
    // (with friends there is nothing to unpack, but they have seen that much more of it)
    if (!whole || online) firsts.passes();
    // there is a present to go on for, and nothing else to be read
    const next = !whole && firsts.on;
    if (!whole) gifts.show(firsts.rounds, game.mark.make);
    document.body.classList.toggle('unpacks', next);
    document.body.classList.toggle('unpacked', !whole && !next);
    board.goes = next ? 'SMASH IT OPEN!' : seen() ? 'BACK TO MY OWN GAME' : null;
    set.fine = Math.round(pace.scale * 100);
    set.quick = Number(pace.all);
    const { mission, bout, world, mark } = game;
    dressing.ends();
    if (mission) set.bones[world.name] = withBones(set.bones[world.name], mission.bones);
    // who has the point, of whoever drives here and the one that has it in for them, or of friends
    const alone = bout && whole && !online && !query.has('auto');
    const turn = alone ? game.grudges?.ends(Feud.round(game)) : null;
    board.told = online?.over() ?? (turn ? between(mark.make, turn) : null);
    standings.told = board.told;
    if (bout && own) counts(own);
    else if (bout && !cup()) {
      const n = bout.share(game.vehicles.indexOf(game.me));
      board.best = set.bests[world.name] ?? 0;
      set.bests[world.name] = Math.max(n, board.best);
    }
    keep(set);
  };
  /** One more round of a cup is played. */
  const counts = (was: Cup): void => {
    const { make } = game.mark;
    const now: Cup = { from: was.from, done: [...was.done, resultOf(game)] };
    const rules = rulesOf(now);
    if (nextOf(now)) set.cups[rules] = { ...now, make };
    else Reflect.deleteProperty(set.cups, rules);
    takes(now);
    comesIn(now);
    counting.close();
    standings.show(now, make, null);
  };
  /** If a cup is over it is kept where the one here came in. */
  const comesIn = (now: Cup): void => {
    const rules = rulesOf(now);
    if (nextOf(now)) return;
    set.won[rules] = Math.min(set.won[rules] ?? 9, comes(now, game.mark.make));
    dressing.cup(now, game.mark.make);
    keep(set);
  };
  /** How many steps are due with each picture, and how far they are ahead of the clock then. A page
   * that was away does not catch up, but where others go on meanwhile it does not lose as much. */
  const beat = new Beat();
  /** What there is to be seen of others who are waited for, or are far ahead. */
  const held = shows<string>((says) => {
    $('#held').textContent = says;
    $('#held').hidden = !says;
  });
  const lost = shows<boolean>((now) => {
    if (now) hang('Catching up with the others');
    else loading.hidden = true;
  });
  /** Who has it in for whoever plays here, before they play. */
  const dared = shows<string>((says) => {
    $('#feud').textContent = says;
    $('#feud').hidden = !says;
  });
  /** For how long the page itself has been at work since the last picture, in milliseconds. */
  let worked = 0;
  /** For how long there has been nothing but something to pick or to read, and whether that is long
   * enough for the builders to do what nobody waits for. (No picture counts for more than so many
   * milliseconds of it: the first one of all would for all the time since the page was opened.) */
  let calm = 0;
  const PICTURE = 100;
  const free = (): boolean => calm > 2000 && !away && !document.hidden;
  /** When somebody last touched the page. If that is long ago nothing hops about in its menus either. */
  let stirred = performance.now();
  for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const)
    addEventListener(e, () => (stirred = performance.now()), { passive: true });
  const dozes = shows<boolean>((now) => document.body.classList.toggle('dozes', now));
  const loop = (t: number): void => {
    // the phone took the picture away (`minds`): all that is drawn from then on goes wrong, and piles up
    if (r.gl.isContextLost()) return speaker?.sleeps();
    requestAnimationFrame(loop);
    const from = performance.now();
    picture(t);
    worked += performance.now() - from;
    // once this picture is on its way there is time until the next one
    if (practice) setTimeout(rehearses, 0, t + pace.screen);
  };
  const picture = (t: number): void => {
    const ms = pace.due(t);
    if (!ms) return;
    const own = worked;
    worked = 0;
    speaker?.step();
    pads.step(t);
    online?.frame(t);
    standings.step(ms);
    if (online && standings.open) standings.along(online.company);
    if (online && crowning.open) crowning.along(online.company);
    if (!settings.hidden) theirs(online?.far ?? '');
    if (!settings.hidden && !online) {
      sound?.quiet();
      rate(test.fps);
      return;
    }
    test.frame(t, own);
    // nothing is gained by more of them while there is only something to pick or to read
    const rests = !test.running && (game.waiting || Boolean($('#hud').hidden));
    pace.rests = rests;
    pool.fights = !rests;
    dozes((pace.dozes = rests && t - stirred > DOZES));
    calm = rests ? calm + Math.min(ms, PICTURE) : 0;
    stocker.goes(free, game.world.name);
    // (one of them with a picture, as each takes longer than that)
    if (free()) {
      if (!speaker) plug();
      else if (!tried) tries();
      else tapes.step();
    }
    if (!test.running && !rests && !away && !practice) pace.frame(ms, own);
    r.scale = pace.scale;
    r.kept.spare = pace.spare;
    const n = beat.due(ms, pace.screen, online ? 60 : 7);
    const c = hands.read();
    game.view.chase.points = hands.points;
    if (online) {
      beat.took(online.run(n, c));
      const { behind } = online;
      lost(behind !== null);
      if (behind !== null) builds(behind);
      held(online.trouble);
      if (behind !== null) {
        // nobody wants to hear of all that was missed
        game.news.length = game.noises.length = 0;
        return;
      }
    }
    if (away) return;
    if (!online) {
      for (let i = 0; i < n; i++) game.step(c);
      beat.took(n);
    }
    // what lies over the picture goes with it
    game.between.shows(beat.ahead, () => {
      game.draw(view());
      online?.draw();
      if (game.waiting) return;
      hud.say(game.news);
      hud.draw();
      lights.draw();
      ghost.shows(!knows.has('drive'));
      ghost.presses(coach.press);
    });
    if (game.felt > 0.05) {
      navigator.vibrate?.(Math.round(12 + game.felt * 60));
      game.felt = 0;
    }
    sound?.hear(game.noises, game.ear, game.bout !== null && game.calms);
    game.noises.length = 0;
    // the wall stands by the time one sees how it came out
    if (game.cuts < wipe.comes) void wipe.over(() => until(() => game.cuts === Infinity));
    counting.draw();
    if (game.waiting) {
      sound?.quiet();
      crowning.draw();
      dared(dares(game));
      return;
    }
    if (game.stacks) sound?.quiet();
    else sound?.engines(game, game.ear);
    // what was won in the last moment is told when one knows how it came out
    if (!game.stacks || counting.told()) dressing.step(ms);
    if (!settled(game, counting, cup() !== null)) return;
    if (!$('#hud').hidden) ends();
    online?.counts();
    if (cup()) return;
    board.company = online?.company ?? null;
    board.draw();
  };
  requestAnimationFrame(loop);
  if (query.has('auto')) start(ride);
  else parks();
  if (!early && asked()) void together();
  takesOver();
}

if (query.has('show')) {
  const draw = showModels(r, query);
  loading.hidden = true;
  Object.assign(window, { v3: { r, draw } });
  const loop = (t: number): void => {
    draw(t / 1000);
    requestAnimationFrame(loop);
  };
  if (!still) requestAnimationFrame(loop);
} else if (site0) void play(site0);
