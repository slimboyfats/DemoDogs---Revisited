import './engine/exact';
import { Renderer } from './engine/renderer';
import { Game, STEP } from './game/game';
import { MAKES, type Make } from './game/garage';
import { Scout } from './game/mates';
import type { Mind } from './game/minds';
import { Rival } from './game/rival';
import type { Controls } from './game/vehicle';
import { TILT } from './game/view';
import { BUTTONS, Hands, type Behind, type Button } from './input/hands';
import { Pace, type Speed } from './pace';
import { SpeedTest } from './speed';
import { showModels } from './stage';
import { Sound } from './sound/sound';
import { wav } from './sound/tape';
import { isRoom, newRoom, placeOf, roomOf, serverOf, wakes, wayOut } from './net/ways';
import { Online, type Told } from './online';
import { Board } from './ui/board';
import { $, shows } from './ui/dom';
import { Hud } from './ui/hud';
import { bonesOf, keep, kept, whoami, withBones } from './ui/keep';
import { Lobby } from './ui/lobby';
import { logo } from './ui/logo';
import { fills, Watch } from './ui/phone';
import { Picker } from './ui/picker';
import { Sheet } from './ui/sheet';
import { Tracks } from './ui/tracks';
import { Pool } from './work/pool';
import { fill, needs } from './work/shelf';
import { Scene } from './world/scene';
import {
  after,
  ARENA_NAMES,
  MISSION_NAMES,
  TRACK_NAMES,
  WORLD_NAMES,
  worldOf,
  type ArenaName,
  type TrackName,
  type WorldName,
} from './world/worlds';
import Builder from './work/builder?worker&inline';

/** What hangs over everything while a world is built, and how much of it there is. */
const loading = $('#loading');
const builds: Told = (done) => loading.style.setProperty('--done', done.toFixed(3));
function hang(says: string): void {
  loading.querySelector('span')!.textContent = says;
  loading.hidden = false;
}
function curtain(name: WorldName): void {
  builds(0);
  const { title, orders, arena } = worldOf(name);
  const what = arena ? 'arena' : title.toLowerCase();
  hang(orders ? `On the way: ${title}` : `Building the ${what}`);
}

/** Say on the screen what went wrong: a phone has no console to look in. */
function sorry(what: string): void {
  loading.textContent = what;
  loading.hidden = false;
}
addEventListener('error', (e) => sorry(e.message));
addEventListener('unhandledrejection', (e) => sorry(String(e.reason)));

for (const c of document.querySelectorAll<HTMLCanvasElement>('.logo'))
  logo(c, Math.min(300, innerWidth * (innerWidth > innerHeight ? 0.29 : 0.62)));

const canvas = $<HTMLCanvasElement>('#view');
// a phone takes the picture away from a page that was left for a while
canvas.addEventListener('webglcontextlost', () => {
  sorry('The picture is gone. Tap to start again');
  addEventListener('pointerup', () => location.reload(), { once: true });
});
const query = new URLSearchParams(location.search);
const r = new Renderer(canvas, {
  smooth: query.get('msaa') !== '0',
  thorough: query.has('still'),
});
/** Points of the picture to one of the page's when it is as sharp as it gets: one for each of the
 * screen's, or everything is blurred a little as it is stretched to fit. */
const finest = Math.min(devicePixelRatio || 1, 3);
/** How much of that is made use of. */
let scale = Number(query.get('scale') ?? Math.min(1, 2 / finest));

function fit(): { w: number; h: number } {
  const k = finest * scale;
  canvas.width = Math.round(innerWidth * k);
  canvas.height = Math.round(innerHeight * k);
  return { w: canvas.width, h: canvas.height };
}
addEventListener('resize', fit);
fit();

/** Leave the clock to a script: `window.v3.draw(t)`. */
const still = query.has('still');
/** Let the driver's own vehicle be driven by one who knows how. */
const auto = (game: Game): Mind =>
  game.bout?.mind(game.vehicles.indexOf(game.me)) ??
  (game.mission ? new Scout(game, 0) : new Rival(9, { fierce: 0.7, rough: 0.5, sharp: 0.8 }));

/** Whether how it went is to be shown: the last of it is looked at first, a victory longer. */
const settled = ({ over, mission }: Game): boolean =>
  over !== null && over > (mission?.over === 'won' ? 4.2 : 2.6);

/** The builders: other cores of the phone that work out what breaks and what comes into view. */
function builders(): Pool {
  // a script wants each picture whole, so there everything is built on the spot
  if (still) return new Pool();
  try {
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1));
    return new Pool(() => new Builder(), n);
  } catch {
    return new Pool();
  }
}

/** Wait until the page has shown what it was given. */
const shown = (): Promise<void> => new Promise((next) => setTimeout(next, 16));

const buttons = Object.fromEntries(BUTTONS.map((b) => [b, $(`#${b}`)])) as Record<
  Button,
  HTMLElement
>;
const hands = new Hands($('#pad'), $('#stick'), buttons, Math.sin(TILT));

async function play(): Promise<void> {
  const set = kept();
  const asked = query.get('ride') ?? set.make;
  const ride = MAKES.find((m) => m === asked) ?? 'bruiser';
  const laps = Number(query.get('laps') ?? set.laps);
  // a page on the web finds others by a server, which may have to wake up first
  const server = serverOf(location);
  if (server && (roomOf(location) ?? set.room)) wakes(server);
  const pool = builders();
  /** The builders sculpt everything there is in a world while it is laid out here. */
  const lay = async (name: WorldName, told: Told): Promise<Scene> => {
    const all = needs(name);
    let made = 0;
    const far = worldOf(name).arena?.sees !== undefined;
    const done = fill(pool, all, () => told((++made / all.length) * 0.8), far);
    await shown();
    const world = new Scene(r, pool, name);
    await done;
    return world;
  };
  /** The track that races are on, wherever else one is. */
  const track = (): TrackName => TRACK_NAMES.find((n) => n === set.world) ?? 'forest';
  const arena = (): ArenaName => ARENA_NAMES.find((n) => n === set.arena) ?? 'arena';
  /** This is the arena, or the track, that one goes to from now on. */
  const likes = (name: WorldName): void => {
    const { arena, orders } = worldOf(name);
    if (arena) set.arena = name;
    else if (!orders) set.world = name;
  };
  const first = WORLD_NAMES.find((n) => n === query.get('world')) ?? arena();
  likes(first);
  curtain(first);
  const game = new Game(r, pool, ride, undefined, await lay(first, builds));
  let zoom = Number(query.get('zoom') ?? set.zoom / 100);
  const view = (): ReturnType<Game['view']['camera']> =>
    game.view.camera(canvas.width / canvas.height, zoom);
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
  if (still) {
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
        sound.hear(game.noises, game.me);
        if (game.waiting) sound.quiet();
        else if (i % 2 === 0) sound.engines(game, game.me);
      }
      game.noises.length = 0;
      game.draw(view());
      over?.say(game.news);
      over?.draw();
      if (!over || !settled(game)) return;
      racing(false);
      end.draw();
    };
    // `?hud` puts the display over the picture as well
    const over = query.has('hud') ? new Hud(game, buttons) : null;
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
    Object.assign(window, { v3: { r, game, draw, heard, logo } });
    loading.hidden = true;
    return;
  }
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
    // the first picture takes longer than any other: nobody has to look at an empty one meanwhile
    game.draw(view());
  };
  await ground(builds);
  loading.hidden = true;

  // ---- the screens: picking a vehicle and a track, racing, and the results over the race's end

  const hud = new Hud(game, buttons, () => (game.bout ? set.rounds : set.raced) - 1);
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
      const world = await lay(name, told);
      away = true;
      game.visit(world);
      hud.visit();
      seats();
      await ground(told);
      away = false;
    }
    likes(name);
    keep(set);
  };
  /** The same with nothing else to be seen meanwhile. */
  const hop = async (name: WorldName): Promise<void> => {
    curtain(name);
    await travel(name, builds);
    loading.hidden = true;
  };
  const settings = $('#settings');
  /** The screen on which a vehicle is picked, or the display that lies over a race. */
  const parks = (): void => {
    settings.hidden = true;
    board.close();
    $('#hud').hidden = $('#gear').hidden = true;
    picker.arena = arena();
    picker.roads = !game.bout;
    picker.open = true;
  };
  const drives = (): void => {
    if (game.bout) set.rounds++;
    else set.raced++;
    keep(set);
    fills();
    settings.hidden = true;
    picker.open = false;
    board.close();
    hud.clear();
    hands.drop();
    $('#hud').hidden = $('#gear').hidden = false;
  };
  const pick = (make: Make = game.mark.make): void => {
    parks();
    game.lineUp(make);
  };
  /** Off they go in the world that is there: so many laps of it, or what there is to do in it. */
  const start = (make: Make, laps: number): void => {
    Object.assign(set, { make, laps });
    drives();
    // what was fought over is made good; a grid that has not moved is as it should be
    if (!game.waiting || game.mark.make !== make) game.lineUp(make);
    game.begin(laps);
    if (query.has('auto')) game.autopilot = auto(game);
  };
  const play = async (make: Make, name: ArenaName): Promise<void> => {
    if (game.world.name !== name) await hop(name);
    start(make, set.laps);
  };
  /** Nobody races where the cats are, or in an arena. */
  const race = async (make: Make, laps: number): Promise<void> => {
    if (game.mission || game.bout) await hop(track());
    start(make, laps);
  };
  const again = (): void => {
    if (online) online.soon(() => online?.room.begin());
    else start(game.mark.make, set.laps);
  };
  /** Off to what was picked on a sheet, and there it begins at once. */
  const goes = async (name: WorldName, told: Told): Promise<void> => {
    if (online) return online.plans({ world: name, laps: 1 }, told);
    await travel(name, told);
    again();
  };
  const tracks = new Tracks(track(), (name, told) =>
    online ? online.plans({ world: name, laps: set.laps }, told) : travel(name, told),
  );
  const missions = new Sheet($('#missions'), MISSION_NAMES, MISSION_NAMES[0]!, goes, (name) =>
    bonesOf(set.bones[name]),
  );
  const arenas = new Sheet($('#arenas'), ARENA_NAMES, ARENA_NAMES[0]!, goes);
  /** The same vehicle in the world after this one. */
  const further = async (): Promise<void> => {
    const to = after(game.world.name);
    if (online) {
      const { room } = online;
      online.soon(() => {
        room.plans({ world: to, laps: room.plan.laps });
        room.begin();
      });
      return;
    }
    await hop(to);
    if (game.mission) missions.at = to;
    else if (game.bout) arenas.at = to;
    else tracks.at = to;
    again();
  };
  const board = new Board(
    game,
    again,
    () => {
      if (!online) pick();
      else if (online.room.mine) online.soon(() => online?.room.end());
      else apart();
    },
    () => void further(),
  );
  const picker = new Picker(ride, laps, arena(), {
    look: (m) => (online ? online.drives(m) : game.lineUp(m)),
    play: (make, name) => void play(make, name),
    race: (make, laps) => void race(make, laps),
    missions: () => (missions.open = true),
  });
  seats();

  // ---- together with others who have the page open now

  let online: Online | null = null;
  const lobby = new Lobby(set.name, {
    named: (name) => {
      set.name = name;
      keep(set);
      online?.room.be({ name });
    },
    tracks: () => tracks.show(),
    missions: () => (missions.open = true),
    arenas: () => (arenas.open = true),
    laps: (n) => {
      set.laps = n;
      keep(set);
      if (online) online.room.plans({ ...online.room.plan, laps: n });
    },
    start: again,
    leave: () => apart(),
    anew: () => {
      apart();
      set.room = '';
      void together();
    },
  });
  const watch = new Watch();
  const together = async (): Promise<void> => {
    lobby.open = watch.on = true;
    lobby.says('Looking for a way to the others');
    // those who were in one room once meet there again without a link
    set.room = roomOf(location) ?? (isRoom(set.room) ? set.room : newRoom());
    keep(set);
    const [key, wire] = await Promise.all([whoami(), wayOut(location, server, set.room)]);
    if (!lobby.open) return wire.leave();
    if (wire.link) history.replaceState(null, '', placeOf(location, set.room));
    const me = { key, name: set.name, make: game.mark.make };
    online = new Online(game, wire, me, { world: game.world.name, laps: set.laps }, lobby, {
      travel,
      gathers: () => {
        parks();
        lobby.open = true;
        loading.hidden = true;
      },
      begins: drives,
      drives: (m) => {
        set.make = m ?? set.make;
        keep(set);
        picker.shows(m);
      },
    });
    online.room.rivals = set.rivals / 100;
    picker.taken = (m) => online?.room.taken(m) ?? false;
    $('#quit').textContent = 'LEAVE';
    $('#settings h1 span').textContent = 'SETTINGS';
  };
  /** One drives alone again. */
  const apart = (): void => {
    lobby.open = watch.on = false;
    if (roomOf(location)) history.replaceState(null, '', placeOf(location, null));
    loading.hidden = true;
    $('#held').hidden = true;
    if (!online) return;
    online.leave();
    online = null;
    $('#quit').textContent = 'PICK ANOTHER';
    $('#settings h1 span').textContent = 'PAUSED';
    if (game.mission) void hop(track()).then(() => pick());
    else pick();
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
  addEventListener('pointerup', fills, { once: true });

  if (query.has('auto')) start(ride, laps);
  else pick(ride);
  if (server && roomOf(location)) void together();

  // ---- sound: a phone lets a page make none before it was touched

  let sound: Sound | null = null;
  let speaker: AudioContext | null = null;
  const wake = (): void => {
    if (!speaker) {
      speaker = new AudioContext();
      sound = new Sound(speaker, set.loud / 100);
    }
    if (speaker.state === 'suspended' && !document.hidden) void speaker.resume();
  };
  for (const e of ['pointerup', 'keydown'] as const) addEventListener(e, wake);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      void speaker?.suspend();
      online?.room.rests();
    } else if (speaker) wake();
  });

  // ---- the settings

  // until the driver sets the sharpness by hand it looks after itself
  const asSet = query.has('scale') ? scale : set.sharp / 100;
  scale = asSet || set.fine / 100 || scale;
  fit();
  const pace = new Pace(scale, 'auto', asSet > 0);
  /** A slider is pushed there, its groove yellow as far as that. */
  const move = (s: HTMLInputElement, to: number): void => {
    s.value = String(to);
    const [a, b] = [Number(s.min), Number(s.max)];
    s.style.setProperty('--much', `${(((Number(s.value) - a) / (b - a)) * 100).toFixed(1)}%`);
  };
  const slide = (id: string, first: number, put: (v: number) => void): HTMLInputElement => {
    const s = $<HTMLInputElement>(id);
    move(s, first);
    s.addEventListener('input', () => {
      move(s, Number(s.value));
      put(Number(s.value));
      keep(set);
      game.draw(view());
    });
    return s;
  };
  // a picture of another size is an empty one, and a race that is paused draws none by itself
  addEventListener('resize', () => game.draw(view()));
  const sharpen = (to: number): { w: number; h: number } => {
    pace.scale = scale = to;
    move(sharp, Math.round(to * 100));
    return fit();
  };
  const sharp = slide('#sharp', scale * 100, (v) => {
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
  slide('#zoom', zoom * 100, (v) => (zoom = (set.zoom = v) / 100));
  const calms = (v: number): void => {
    set.calm = v;
    game.view.chase.calm = v / 100;
  };
  slide('#calm', set.calm, calms);
  calms(set.calm);
  const thumbs = (v: number): void => {
    hands.wheel = (set.wheel = v) === 1;
    $('#thumb + b').textContent = v ? 'STEERS' : 'POINTS';
  };
  slide('#thumb', set.wheel, thumbs);
  thumbs(set.wheel);
  slide('#loud', set.loud, (v) => {
    set.loud = v;
    if (sound) sound.loud = v / 100;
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
  $('#gear').addEventListener('click', () => {
    settings.hidden = !settings.hidden;
    hands.drop();
  });
  press('#on', () => undefined);
  press('#tow', () => (hands.tow = true));
  press('#over', () => (online ? online.room.end() : again()));
  press('#quit', () => (online ? apart() : pick()));
  press('#test', () => {
    again();
    test.start();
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
  Object.assign(window, { v3: { r, game, pace, hands, online: () => online } });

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
    const { mission, bout, world } = game;
    if (mission) set.bones[world.name] = withBones(set.bones[world.name], mission.bones);
    if (bout) {
      const n = bout.share(game.vehicles.indexOf(game.me));
      board.best = set.bests[world.name] ?? 0;
      set.bests[world.name] = Math.max(n, board.best);
    }
    keep(set);
  };
  let owed = 0;
  /** How many steps are due after so many milliseconds. A page that was away does not catch up, but
   * where others go on meanwhile it does not lose as much. */
  const dueAfter = (ms: number): number => {
    owed = Math.min(owed + ms / 1000 / STEP, online ? 60 : 7);
    // as many steps each frame on a screen that keeps time: one that comes a little early or late
    // is made good when that has come to a whole step
    const usual = Math.round(1 / STEP / pace.rate);
    const n = Math.abs(owed - usual) < 0.9 ? usual : Math.max(0, Math.round(owed));
    owed -= n;
    return n;
  };
  /** What there is to be seen of others who are waited for, or are far ahead. */
  const held = shows<string>((says) => {
    $('#held').textContent = says;
    $('#held').hidden = !says;
  });
  const lost = shows<boolean>((now) => {
    if (now) hang('Catching up with the others');
    else loading.hidden = true;
  });
  const loop = (t: number): void => {
    requestAnimationFrame(loop);
    const ms = pace.due(t);
    if (!ms) return;
    online?.frame(t);
    if (!settings.hidden) theirs(online?.far ?? '');
    if (!settings.hidden && !online) {
      sound?.quiet();
      rate(test.fps);
      return;
    }
    test.frame(t);
    if (!test.running && !game.waiting && !away && pace.frame(ms)) {
      sharpen(pace.scale);
      set.fine = Math.round(pace.scale * 100);
      keep(set);
    }
    const n = dueAfter(ms);
    const c = hands.read();
    game.view.chase.points = hands.points;
    if (online) {
      online.run(n, c);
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
    if (!online) for (let i = 0; i < n; i++) game.step(c);
    game.draw(view());
    online?.draw();
    if (game.felt > 0.05) {
      navigator.vibrate?.(Math.round(12 + game.felt * 60));
      game.felt = 0;
    }
    sound?.hear(game.noises, game.me);
    game.noises.length = 0;
    if (game.waiting) {
      sound?.quiet();
      return;
    }
    sound?.engines(game, game.me);
    hud.say(game.news);
    hud.draw();
    if (!settled(game)) return;
    if (!$('#hud').hidden) ends();
    board.company = online?.company ?? null;
    board.draw();
  };
  requestAnimationFrame(loop);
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
} else void play();
