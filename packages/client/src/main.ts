import {
  PerfRecorder,
  SlowWatch,
  perfFileName,
  stallDetail,
  watchGl,
  type PerfContext,
} from './game/perf-log';
import { SliceFx } from './render/slice-fx';
import { Resolution, resSteps } from './game/resolution';
import './styles.css';
import './theme.css';
import './builder.css';
import { loadType } from './render/type';
import { RANGE, SCHOOL, loadContent, loadLooks, withRange, withSchool } from '@demodogs/content';
import type { CarManifest } from '@demodogs/shared';
import { engineNote } from './audio/engine';
import { Sound } from './audio/sound';
import { uiSounds } from './ui/ui-sounds';
import {
  forfeit,
  newCareer,
  parseCareer,
  raceSetup,
  readOutcome,
  settle,
  type Career,
  type Outcome,
  type RaceId,
} from './game/career';
import { MEDALS, clock, cupRound, settleCup } from './game/cups';
import {
  PLACE_PAY,
  WRECK_PAY,
  cashLeft,
  newTour,
  nextVenue,
  parseTour,
  readTourRace,
  settleTour,
  standing,
  tourEntrants,
  tourOver,
  tourTable,
  type Tour,
} from './game/tour';
import { PitScreen, placeWord, type PitView } from './ui/pit';
import { Session, type SessionOptions } from './game/session';
import { CameraZoom, VIEWS, zoomSides, zoomStops } from './game/zoom';
import { DIAL_PLACE_NAMES, Speedo } from './game/speedo';
import { TuningStore } from './game/tuning';
import { devSettings } from './ui/dev-settings';
import { Spectator, canGhost, scrapped, zooms, type Zoom } from './game/spectate';
import { Input } from './input/input';
import { isKey } from './input/keys';
import { Art } from './render/art';
import { Hud, placeName } from './render/hud';
import { HITBOX_MODES, HitboxView, type HitboxMode } from './render/hitbox-view';
import { drawNames, drawOverlay, type WorldRenderer } from './render/overlay';
import { PixelScene } from './render/pixel/pixel-scene';
import { groundMode } from './render/ground';
import { SKIES, skyOver } from './render/atmosphere';
import { overdrawLine, type Channel, type OverdrawStats } from './render/pixel/overdraw';
import { setViewDepth, viewDepth } from './render/depth';
import { PITCH, Scene, setTilt, tilt, TILT_DEFAULT, TILT_MIN } from './render/scene';
import {
  allowTurn,
  CHASE,
  setTurnLevel,
  setTurnPace,
  TURN_LEVELS,
  TURN_PACES,
  turnLevel,
  turnPace,
} from './render/turn';
import { CareerScreen, money } from './ui/career-screen';
import { DevPanel } from './ui/dev-panel';
import { Garage } from './ui/garage';
import { Settings } from './ui/settings';
import { mysteryThumb, venueThumb } from './ui/venue-thumb';
import { noteRoll, recentRolls, rollSeed, seedLink, seedParam } from './game/random';
import { KeyHints } from './ui/key-hints';
import { volumeSliders } from './ui/volume';
import { NameTags } from './ui/name-tags';
import { Rivals } from './ui/rivals';
import { results } from './ui/results';
import { SpectateBar } from './ui/spectate';
import { Tutor } from './ui/tutor';
import { LESSON_KEY, STEPS, offerLesson } from './game/lesson';
import { signalUrl } from './net/config';
import { OnlineScreen } from './ui/online';
import { FriendsLink } from './net/friends';
import { tell, worker } from './net/notify';
import { FriendsScreen, Toasts } from './ui/friends';
import { BackgroundClock } from './game/bg-clock';
import { savedRoom, type OnlineRoom } from './net/room';
import type { TrackFile } from '@demodogs/shared';
import {
  customVenueId,
  haunting,
  grant,
  installTrack,
  liftGround,
  randomTrack,
  rangeBlast,
  codeSeed,
  seedCode,
  stuckFor,
  type Content,
  type Installed,
} from '@demodogs/sim';
import {
  linkedTrack,
  LocalTrackStore,
  newTrackId,
  sameTrack,
  unpackTrack,
  type KeyValue,
} from './game/tracks';
import { Feel, FEEL_RANGE } from './game/feel';
import { Pads } from './input/gamepad';
import { PadMenu } from './ui/pad-menu';
import { LevelBuilder } from './ui/builder/builder';
import { TracksScreen } from './ui/tracks-screen';
import { swipeRow } from './ui/swipe-row';
import { modChips, modLine, parseMods, resolveMods } from './ui/mod-chips';
import { morph, settle as settleMove, wayBetween } from './ui/transitions';
import { gauges, type StandView } from './ui/stand';

/**
 * The app: menu with the garage turntable, the game loop, pause and results. URL hooks for testing:
 * ?mods=<names> switches world modifiers on (downpour,gale ... or all, or wild) for quick races
 * and the test range. ?start=<venue>&car=<car>&autoplay&seed=<n> jumps straight into a race (autoplay drives the
 * player's car with the rivals' AI, &ghosts=<n> adds idle drivers so there is a race left to watch
 * once your car is scrapped); ?career opens the career, ?career=<easy|medium|hard|final>
 * enters that race; ?lesson gives the driving lesson; ?dev opens the test range; ?edit opens the track creator on a new track.
 * window.__dd exposes the running session, the
 * career and the test range's tools (`__dd.dev.use(x, y, 'blast')`).
 */
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);

const content = loadContent();
const art = new Art(loadLooks());
const sound = new Sound();
// ?tape=40 tapes that many seconds of sound, in step with the game's ticks (scripts/capture-audio.mjs)
if (params.get('tape')) sound.record(Number(params.get('tape')) || 30);
// a gamepad, where one is plugged in, and how the game feels in the hand: shake, hit-stop, buzz
const pads = new Pads(
  () => navigator.getGamepads?.() ?? [],
  () => feel.setup.pad,
);
const canVibrate = typeof navigator.vibrate === 'function';
const feel = new Feel(safeStore(), {
  ...(canVibrate ? { vibrate: (p: number[]) => void navigator.vibrate(p) } : {}),
  rumble: (ms, strong, weak) => pads.rumble(ms, strong, weak),
  now: () => performance.now(),
});
const padMenu = new PadMenu();
const input = new Input(() => sound.init(), pads);
uiSounds(document, sound);
const keyHints = new KeyHints();
const nameTags = new NameTags();
// how hard the rival drivers are (EASY, NORMAL, HARD): ?rivals=hard picks one for a visit
const rivals = new Rivals(params.get('rivals'));
// how sharp the game is drawn: steps down by itself on a device that keeps falling behind. A
// driven browser (the capture scripts) stays at full unless the address says otherwise, so a slow
// headless frame never changes what a screenshot shows.
const resolution = new Resolution(
  safeStore(),
  params.get('res') ?? (navigator.webdriver ? 'full' : null),
);
// how far out the race camera sits (CLOSE, NORMAL, WIDE): ?zoom=wide picks one for a visit
const camZoom = new CameraZoom(safeStore(), params.get('zoom'));
/** The DEV SETTINGS pane's rule numbers, as saved on this device. */
const tune = new TuningStore(safeStore());
function safeStore(): Storage | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}
// Tab while driving: the names over the cars, on and off (spectating, Tab is the next car)
addEventListener('keydown', (e) => {
  if (!isKey('watch', e.key.toLowerCase()) || e.repeat || e.metaKey || e.ctrlKey || e.altKey)
    return;
  if (screen !== 'game' || paused || specBar.shown) return;
  e.preventDefault();
  nameTags.toggle();
});
const canvas = $<HTMLCanvasElement>('game');
const overlay = $<HTMLCanvasElement>('overlay');
const octx = overlay.getContext('2d')!;
// the voxel engine; ?renderer=canvas (or no WebGL2) uses the 2D canvas
const useCanvas = params.get('renderer') === 'canvas' || !PixelScene.supported();
// (the canvas renderer never turns its view)
if (useCanvas) allowTurn(false);
const scene: WorldRenderer = useCanvas
  ? new Scene(canvas.getContext('2d')!, art)
  : new PixelScene(canvas, art);
const rendererName = useCanvas ? 'canvas' : 'pixel';
// the pixel engine paints the country and the road itself, as fine as the screen is; ?ground=map
// has it read them from a map painted one texel to the art pixel, as the canvas renderer does
groundMode.shader = !useCanvas && params.get('ground') !== 'map';
// ?look=bright: sunny colours, plain clean roads, a mown lawn
groundMode.bright = groundMode.shader && params.get('look') !== 'classic';
loadType();
const hud = new Hud(octx);
const speedo = new Speedo(safeStore());
const garage = new Garage($<HTMLCanvasElement>('garage'), art);

const cars: CarManifest[] = [...content.car.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
const venues = [...content.venue.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
let carIdx = Math.max(
  0,
  cars.findIndex((c) => c.id === 'car.mutt'),
);
let session: Session | null = null;
let lastVenue = venues[0]!.id;
let screen:
  | 'menu'
  | 'game'
  | 'results'
  | 'career'
  | 'pit'
  | 'tourSetup'
  | 'loading'
  | 'online'
  | 'tracks'
  | 'friends' = 'menu';
const SCREENS = [
  'menu',
  'quick',
  'seed',
  'help',
  'results',
  'pauseMenu',
  'settings',
  'tutAsk',
  'tutEnd',
  'career',
  'pit',
  'tourSetup',
  'loader',
  'online',
  'tracks',
  'friends',
] as const;
/** The screen asked for last (null: the race alone), and the one on the page now. */
let wanted: string | null = 'menu';
let painted: string | null = 'menu';
/** The game on screen is the test range. */
let devMode = false;
/** The game on screen is the driving lesson, and its last card is up. */
let lessonMode = false;
let lessonEnd = false;
/** The game on screen is the track creator. */
let editMode = false;
/** The custom track in hand: being built, or being test driven from the editor. */
let editing: TrackFile | null = null;
/** Device pixels per art pixel in the track creator (it can pull back to the whole map). */
let editShown = 4;
/** The custom track being raced (GO AGAIN races it again), or null on the game's own venues. */
let lastCustom: Installed | null = null;
const SAVE = 'dd-career-v1';
let career: Career | null = null;
/** The career race being run, or null in a quick race. */
let careerRace: RaceId | 'cup' | null = null;

/** World modifiers picked for quick races: ?mods= wins, otherwise what was picked last time. */
const MODS = 'dd-mods-v1';
let worldMods: string[] = [];
try {
  worldMods = parseMods(content, params.get('mods') ?? localStorage.getItem(MODS));
} catch {
  worldMods = parseMods(content, params.get('mods'));
}

function saveCareer(k: Career): void {
  career = k;
  try {
    localStorage.setItem(SAVE, JSON.stringify(k));
  } catch {
    /* private mode: the career lasts as long as the page */
  }
}
function loadCareer(): Career {
  if (career) return career;
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(SAVE);
  } catch {
    /* ignore */
  }
  career = parseCareer(content, saved) ?? newCareer(content, Math.floor(Math.random() * 2 ** 31));
  return career;
}
const careerScreen = new CareerScreen($('careerPanel'), content, {
  heard: (what, car) => {
    const c = car ? content.car.get(car) : null;
    if (what === 'rev') {
      if (c) sound.rev(engineNote(c.stats, c.engine));
    } else sound.jingle(what);
  },
  change: saveCareer,
  final: startCareerRace,
  cup: startCupRound,
  back: () => setScreen('menu'),
  reset: () => {
    saveCareer(newCareer(content, Math.floor(Math.random() * 2 ** 31)));
    openCareer();
  },
  stand: () => {
    if (painted === 'career') showCar();
  },
});
function openCareer(): void {
  careerRace = null;
  careerScreen.open(loadCareer());
  setScreen('career');
}

// ---- a tournament from the RACE screen (saved between visits), or the online room's
const TOUR_SAVE = 'dd-tour-v1';
let tour: Tour | null = null;
/** The race on screen is a round of a tournament: offline `tour`, or online the room's. */
let tourRun: Tour | null = null;
/** The results on screen are a tournament race's: CONTINUE goes to the pit. */
let lastTour = false;
function saveTour(t: Tour | null): void {
  tour = t;
  try {
    if (t && !tourOver(t)) localStorage.setItem(TOUR_SAVE, JSON.stringify(t));
    else localStorage.removeItem(TOUR_SAVE);
  } catch {
    /* private mode: the tournament lasts as long as the page */
  }
}
try {
  tour = parseTour(content, localStorage.getItem(TOUR_SAVE));
} catch {
  tour = null;
}
const pit = new PitScreen($('pitPanel'), content, {
  heard: (what) => sound.jingle(what),
  stand: () => {
    if (painted === 'pit') showCar();
  },
  kit: (kit) => {
    if (online.room) return online.room.setKit(kit);
    if (tour)
      saveTour({ ...tour, drivers: tour.drivers.map((d) => (d.seat === 0 ? { ...d, kit } : d)) });
  },
  go: () => {
    const room = online.room;
    if (!room) return startTourRace();
    room.setReady(!room.ready.has(room.you));
  },
  back: () => {
    if (online.room) setScreen('online');
    else {
      setScreen('menu');
      show('quick');
    }
  },
});
/** The pit for the tournament in hand: offline, or the online room's for this seat. */
function openPit(fresh = true): void {
  const room = online.room;
  const t = room ? room.tour : tour;
  if (!t || tourOver(t)) return;
  // online the next race starts when every driver is ready, or when the pit's clock runs out
  const ready = room ? room.ready.has(room.you) : false;
  const view: PitView = !room
    ? { tour: t, seat: 0, go: 'NEXT RACE', back: 'MENU' }
    : {
        tour: t,
        seat: room.you,
        go: ready ? 'READY · TAP TO WAIT' : 'OK · READY',
        ready,
        back: 'ROOM',
        clock: () => pitClock(room),
      };
  if (fresh) pit.open(view);
  else pit.show(view);
  if (screen !== 'pit') setScreen('pit');
}
/** The line under the pit's READY: the clock, and who the race waits for. */
function pitClock(room: OnlineRoom): string {
  const left = room.pitLeft();
  if (left === null) return '';
  const waiting = room.seats.filter((s, i) => s.connected && !room.ready.has(i)).map((s) => s.name);
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return waiting.length
    ? `NEXT RACE IN ${time} · WAITING FOR ${waiting.join(', ').toUpperCase()}`
    : 'EVERYONE IS READY';
}
/** RACE → TOURNAMENT: how many races, or carry on with the saved one. */
function openTourSetup(): void {
  const carry = $('tourCarry');
  carry.classList.toggle('hidden', !tour);
  if (tour) carry.textContent = `CARRY ON · RACE ${tour.round + 1} OF ${tour.races}`;
  setScreen('tourSetup');
}
function startTour(races: number): void {
  const c = cars[carIdx]!;
  saveTour(
    newTour(content, {
      races,
      seed: Math.floor(Math.random() * 2 ** 31),
      humans: [{ name: 'YOU', paint: c.paint, car: c.id }],
      draw: true,
    }),
  );
  // everyone starts stock with nothing to spend, so the first race comes before the first pit
  startTourRace();
}
/** The next race of the tournament in hand, on its own track, every car as its kit makes it. */
function startTourRace(): void {
  const t = tour;
  const venue = t && nextVenue(t);
  if (!t || !venue || !content.venue.has(venue)) return;
  const { humans, field } = tourEntrants(content, t);
  const me = humans[0]!;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const modifiers = resolveMods(content, worldMods, seed);
  void launch(
    { venue, car: me.car, seed, player: me, field, modifiers, playOn: true },
    `TOURNAMENT ${t.round + 1}/${t.races} · ${content.venue.get(venue)!.meta.name.toUpperCase()}${modLine(content, modifiers)}`,
  );
  tourRun = t;
}
/**
 * The hitbox view (`?hitboxes`, `?hitboxes=heights`, or HITBOXES on the test range): every shape
 * the rules use, drawn over whatever is on the screen, in a race as on the range.
 */
const hitboxes = new HitboxView();
{
  const want = params.get('hitboxes');
  if (want !== null)
    hitboxes.mode = HITBOX_MODES.includes(want as HitboxMode) ? (want as HitboxMode) : 'boxes';
}
// (the same view from the SETTINGS sheet's DEV tab, so it can be turned on in any race on a phone)
function showHitboxes(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('.hitBtn'))
    b.textContent = hitboxes.label;
}
for (const b of document.querySelectorAll<HTMLButtonElement>('.hitBtn'))
  b.onclick = () => {
    hitboxes.next();
    showHitboxes();
  };
showHitboxes();
const dev = new DevPanel($('devPanel'), $('devTap'), content, {
  view: () => ({ w: W, h: H, scale, dpr: DPR }),
  restart: startDev,
  exit: () => setScreen('menu'),
  record: () => (perf ? stopPerf() : startPerf()),
  stats: () => {
    if (!(scene instanceof PixelScene)) return 'canvas';
    const o = scene.meterOn ? scene.overdraw : null;
    return `blocks ${scene.instances}${o ? `\nper px  ${overdrawLine(o)}` : ''}`;
  },
  heat: () => {
    if (!(scene instanceof PixelScene)) return 'NO GL';
    // off -> steps -> walks -> hits -> particles -> numbers only -> off
    const order: (Channel | null)[] = ['steps', 'walks', 'hits', 'particles', null];
    if (!scene.meterOn) {
      scene.setHeat('steps');
      return 'HEAT STEPS';
    }
    const i = order.indexOf(scene.heatShown);
    if (scene.heatShown === null) {
      scene.setMeter(false);
      return 'OVERDRAW';
    }
    const next = order[i + 1] ?? null;
    scene.setHeat(next);
    return next ? `HEAT ${next.toUpperCase()}` : 'OVERDRAW NUMBERS';
  },
  hitboxes: () => {
    hitboxes.next();
    showHitboxes();
    return hitboxes.label;
  },
  sky: () => {
    const names = Object.keys(SKIES);
    skyName = names[(names.indexOf(skyName) + 1) % names.length]!;
    setSky(skyName);
    return `SKY ${skyName.toUpperCase().replace('-', ' ')}`;
  },
});
// tracks built in the track creator: kept on the device, raced like any venue
function storage(): KeyValue | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
const trackStore = new LocalTrackStore(storage(), () => new Date().toISOString());
const editor = new LevelBuilder($('builder'), $('buildTap'), content, art, {
  view: () => ({ w: W, h: H, scale: shown, dpr: DPR }),
  rebuild: (made) => {
    const old = session;
    const s = new Session({
      art,
      sound,
      input,
      ...editOptions(made),
      autopilot: false,
      tuning: tune.values,
      feel,
    });
    if (old) Object.assign(s.cam, { x: old.cam.x, y: old.cam.y });
    s.setView(W / shown, H / shown);
    session = s;
    return s;
  },
  ground: (t) =>
    !!session &&
    scene instanceof PixelScene &&
    liftGround(session.world, t) &&
    scene.reground(session.world),
  setZoom: (k) => {
    editShown = shown = k;
    scene.setScale(k);
    session?.setView(W / k, H / k);
  },
  zoomRange: () => {
    const w = session!.world;
    // from the whole map with room to spare, to twice as close as a race is shown
    // (the bars and the tray of a small phone leave about half of it clear)
    const fit = Math.min(W / w.w, (H * 0.6) / (w.h * Math.sin(PITCH)));
    return [Math.min(fit * 0.55, scale / 2), scale * 2];
  },
  save: (t) => {
    editing = t;
    void trackStore.put(t);
  },
  drive: (t) => raceTrack(t),
  exit: () => openTracks(),
  snap: {
    get: () => storage()?.getItem('dd-edit-snap') !== '0',
    set: (on) => {
      try {
        storage()?.setItem('dd-edit-snap', on ? '1' : '0');
      } catch {
        /* it lasts as long as the page */
      }
    },
  },
});
const tracksScreen = new TracksScreen($('tracksPanel'), content, trackStore, {
  edit: startEditor,
  race: (t) => {
    editing = null;
    raceTrack(t);
  },
  back: () => setScreen('menu'),
});
function openTracks(): void {
  editing = null;
  setScreen('tracks');
  tracksScreen.open();
}
function editOptions(made: Installed): Launch & { content: Content } {
  return {
    content: made.content,
    venue: made.venue,
    car: cars[carIdx]!.id,
    seed: 1,
    autopilot: false,
    sandbox: true,
    field: [],
    laps: made.laps,
  };
}
/** The track creator on a track: the track built as a world that stands still. */
function startEditor(t: TrackFile): void {
  careerRace = null;
  editing = t;
  let made;
  try {
    made = installTrack(content, t);
  } catch {
    openTracks();
    return;
  }
  void launch(editOptions(made), 'TRACK CREATOR', (s) => {
    editMode = true;
    editShown = scale;
    // a world that stands still never finishes rising out of the ground: show it risen
    if (scene instanceof PixelScene) {
      scene.bloom = false;
      scene.plain = true;
    }
    document.body.classList.add('editing');
    editor.open(s, t);
    if (made.dropped.length)
      editor.say(`Not in this version of the game, left out: ${made.dropped.join(', ')}`);
  });
}
/** The random track being raced (its seed, and the track it made), or null on any other. */
let lastRandom: { seed: number; track: TrackFile } | null = null;
/**
 * Race a track nobody built: the one `seed` makes, or a new one off this device's dice. GO AGAIN
 * races the same one; its code is on the pause menu and the results, to share or to keep.
 */
function startRandom(seed = rollSeed(Math.random)): void {
  const track = randomTrack(content, seed);
  noteRoll(safeStore(), seed, track.name);
  let made;
  try {
    made = installTrack(content, track);
  } catch {
    setScreen('menu');
    return;
  }
  startGame(made.venue, made, { seed, track });
}
/** The seed screen: a code to type, and the random tracks last raced on this device. */
function openSeed(): void {
  const input = $('seedIn') as HTMLInputElement;
  input.value = '';
  input.classList.remove('bad');
  $('seedRecent').replaceChildren(
    ...recentRolls(safeStore()).map((r) => {
      const b = document.createElement('button');
      b.append(
        Object.assign(document.createElement('span'), { textContent: r.name.toUpperCase() }),
        Object.assign(document.createElement('small'), { textContent: r.code }),
      );
      b.onclick = () => startRandom(codeSeed(r.code) ?? undefined);
      return b;
    }),
  );
  show('seed');
}
/** Race a custom track like any venue. */
function raceTrack(t: TrackFile): void {
  startGame(customVenueId(t.id), installTrack(content, t));
}
/**
 * A track's weather areas: the screen takes the weather of the area it is over, laid over the sky
 * the race has (a night race stays dark in it), and goes back to that sky when it leaves. Not in the editor, where the whole map is in view at once.
 */
let areaSky: string | null = null;
function weatherAreas(): void {
  if (!session || !(scene instanceof PixelScene)) return;
  let name: string | null = null;
  if (!editMode && !devMode)
    for (const a of session.world.venue.weather ?? [])
      if (SKIES[a.sky] && Math.hypot(a.x - session.cam.x, a.y - session.cam.y) <= a.r) name = a.sky;
  if (name === areaSky) return;
  areaSky = name;
  const base = SKIES[skyName] ?? SKIES.day!;
  Object.assign(scene.sky, name ? skyOver(base, SKIES[name]!) : base);
}
/** The sky by name (see SKIES); false when there is no such sky or no pixel engine. */
let skyName = 'day';
function setSky(name: string, now = false): boolean {
  const k = SKIES[name];
  if (!k || !(scene instanceof PixelScene)) return false;
  skyName = name;
  areaSky = null;
  Object.assign(scene.sky, k);
  if (now) scene.sky.snap();
  return true;
}
// online races: the lobby screen, and the room it holds while racing
const signalBase = signalUrl(import.meta.env.VITE_SIGNAL_URL, import.meta.env.DEV, location);
const online = new OnlineScreen(
  $('onlinePanel'),
  content,
  cars,
  venues,
  signalBase,
  {
    race: (s, race) => {
      careerRace = null;
      const host = s.seats[0]!;
      // the host's own track: every screen builds the same venue from the same file
      let made: Installed | null = null;
      if (s.track)
        try {
          made = installTrack(content, s.track);
        } catch {
          online.fail('The host’s track could not be built on this device.');
          return;
        }
      // a tournament race: every car comes as its kit makes it, and the rivals are the table's
      const kits = s.tour ? tourEntrants(content, s.tour) : null;
      void launch(
        {
          venue: made?.venue ?? s.venue,
          ...(made ? { content: made.content, laps: made.laps } : {}),
          car: host.car,
          name: host.name,
          paint: host.paint,
          seed: s.seed,
          autopilot: false,
          modifiers: s.mods,
          humans: s.seats
            .slice(1)
            .map((x, i) => ({ ...kits?.humans[i + 1], car: x.car, name: x.name, paint: x.paint })),
          ...(kits ? { player: kits.humans[0] ?? {}, field: kits.field } : {}),
          you: s.you,
          // a derby runs on after its drivers are scrapped: they are in it as ghost cars
          playOn: true,
        },
        `ONLINE · ${(s.track?.name ?? content.venue.get(s.venue)?.meta.name ?? '').toUpperCase()}${modLine(content, s.mods)}`,
        (made) => {
          made.net = race;
          document.body.classList.add('online');
        },
      );
      tourRun = s.tour ?? null;
    },
    back: () => setScreen('menu'),
    show: () => {
      document.body.classList.remove('online');
      // between the races of a tournament everyone goes to the pit, not the room
      const t = online.room?.tour;
      if (t && t.round > 0 && !tourOver(t)) openPit();
      else if (screen !== 'online') setScreen('online');
    },
    pit: () => openPit(),
    changed: () => {
      if (screen !== 'pit') return;
      const t = online.room?.tour;
      if (t && !tourOver(t)) openPit(false);
      else setScreen('online');
    },
    room: (code) => friendsLink.setRoom(code),
    friends: (room) => friendsRow(room),
  },
  () => trackStore.list(),
);
$('onlineMe').append(online.nameField);

/**
 * Friends: a code made on this phone, a list kept on it, and the lobby server telling friends who
 * is online and passing invites (net/friends.ts). Notices drop in over the menus (`Toasts`), and
 * out of view the phone is told by a notification (net/notify.ts, public/sw.js).
 */
const toasts = new Toasts($('toasts'));
const friendsLink = new FriendsLink(signalBase, () => online.driverName, {
  changed: () => {
    if (screen === 'friends') friendsScreen.render();
    friendsBadge();
    if (screen === 'online' && online.room && !online.room.race) online.render();
  },
  asked: (code, name) => {
    toasts.ask(
      name,
      code,
      () => friendsLink.reply(code, true),
      () => friendsLink.reply(code, false),
    );
    tell(`${name} wants to be friends`, 'Open FRIENDS to say yes', './?friends', `ask-${code}`);
  },
  answered: (_code, name, yes) => {
    friendsScreen.say('');
    toasts.info(yes ? `${name} is your friend now` : `${name || 'They'} said no thanks`);
  },
  invited: (inv) => {
    toasts.invite(
      inv,
      () => joinRoom(inv.room),
      () => friendsLink.decline(inv),
    );
    tell(
      `${inv.name} invites you to race`,
      `${inv.summary ? `${inv.summary} · ` : ''}tap to join room ${inv.room}`,
      `./?room=${inv.room}`,
      `invite-${inv.room}`,
    );
  },
  declined: (name) => toasts.info(`${name} can’t come right now`),
  sent: (name, how) =>
    toasts.info(
      how === 'live' ? `Invite sent to ${name}` : `${name} is offline`,
      how === 'live'
        ? 'They can JOIN from wherever they are in the game.'
        : how === 'push'
          ? 'Their phone was sent a notification.'
          : 'They’ll see it if they open the game soon.',
    ),
  error: (reason) => toasts.info(reason),
});
const friendsScreen = new FriendsScreen($('friendsPanel'), friendsLink, signalBase, {
  back: () => setScreen('menu'),
  invite: (code) => void inviteFriend(code),
  join: (room) => joinRoom(room),
  room: () => online.room?.code ?? null,
});
function friendsBadge(): void {
  const n = friendsLink.book.got.length;
  const b = $('friendsBadge');
  b.textContent = n ? String(n) : '';
  b.classList.toggle('hidden', n === 0);
}
function openFriends(add?: string): void {
  setScreen('friends');
  friendsScreen.open(add);
}
/** Into a friend's room, out of any other. */
function joinRoom(code: string): void {
  if (online.room?.code === code) return openOnline();
  if (online.room) online.leave();
  openOnline(code);
}
/** Ask a friend into this player's room, opening one first if there is none. */
async function inviteFriend(code: string): Promise<void> {
  if (screen !== 'online') openOnline();
  const room = await online.hostRoom();
  if (!room) return;
  friendsLink.invite(code, room.code, online.summary());
}
/** Under the seats of a room: the friends online, each with INVITE. */
function friendsRow(room: OnlineRoom): HTMLElement | null {
  // (a seat names a driver, not a code: a friend whose name is on a seat is taken to be in)
  const seated = new Set(room.seats.map((s) => s.name));
  const free = friendsLink.book.friends.filter((f) => !seated.has(f.name));
  const on = free.filter((f) => friendsLink.online.has(f.code));
  const off = free.filter((f) => !friendsLink.online.has(f.code));
  if (!on.length && !off.length) return null;
  const row = document.createElement('div');
  row.className = 'palsRow';
  const tag = document.createElement('b');
  tag.textContent = 'FRIENDS';
  row.append(tag);
  for (const f of [...on, ...off].slice(0, 6)) {
    const b = document.createElement('button');
    b.className = on.includes(f) ? 'pal here' : 'pal';
    b.textContent = `+ ${f.name || f.code}`;
    b.title = on.includes(f) ? 'Online: invite' : 'Offline: their phone is notified if it can be';
    b.onclick = () => friendsLink.invite(f.code, room.code, online.summary());
    row.append(b);
  }
  return row;
}
/**
 * The car on its stand is one thing, home's: every menu about a car borrows it (car, arrows, name
 * and numbers on the left, the screen's own card beside it; `data-stand` in index.html marks where),
 * so every one of them looks like home, and the stand glides from one to the next.
 */
const STANDS = ['menu', 'quick', 'seed', 'tourSetup', 'online', 'career', 'pit'];
function placeStage(s: string | null): void {
  const stage = document.querySelector('.stage');
  if (!stage || s === null || !STANDS.includes(s)) return;
  if (s === 'menu') {
    const home = document.querySelector('#menu .home');
    if (home && stage.parentElement !== home)
      home.insertBefore(stage, home.querySelector('.homeNav'));
  } else {
    const spot = document.querySelector(`#${s} [data-stand]`);
    if (spot && stage.parentElement !== spot) spot.prepend(stage);
  }
  showCar();
}
/** What the stand shows on the screen up now: the career's and the pit's say, elsewhere the car picked. */
function standView(): StandView {
  if (painted === 'career') return careerScreen.stand();
  if (painted === 'pit') return pit.stand();
  return { car: cars[carIdx]!.id, turn: true };
}
function openOnline(join?: string): void {
  setScreen('online');
  online.open(cars[carIdx]!.id, join);
}
let paused = false;
/** The results on screen are a career race's: CONTINUE goes back to the career. */
let lastCareer = false;
let W = 0;
let H = 0;
let DPR = 1;
/** Overlay pixels per canvas pixel: the HUD stays sharp when the game is drawn at a lower resolution. */
let overK = 1;
/** Device pixels per art pixel when driving, and as shown now (a spectator can pull back). */
let scale = 4;
let shown = 4;
/** A scale set from outside to look at the map from (for scripts' pictures): no HUD is drawn. */
let overview: number | null = null;

// once this screen's car is out of it, the camera can follow the others: a viewpoint, not a rule
const spectator = new Spectator();
let specZooms: Zoom[] = [];
const specBar = new SpectateBar({
  next: (dir) => session && spectator.next(session.world, dir),
  zoom: () => spectator.nextZoom(specZooms.length),
  skip: () => {
    if (screen === 'game' && spectator.active && !online.room) finish();
  },
  ghost: (on) => {
    ghostMode = on;
    try {
      localStorage.setItem(GHOST, on ? '1' : '0');
    } catch {
      // (a browser that keeps nothing: the choice lasts the visit)
    }
  },
});
/**
 * Scrapped for good, this screen's driver drives the ghost of the car instead of watching: what
 * they chose last time, kept on the device. `ghosting` is that choice at work in this race.
 */
const GHOST = 'demodogs.ghost';
let ghostMode = params.get('ghost') === '1';
try {
  ghostMode ||= localStorage.getItem(GHOST) === '1';
} catch {
  // (nothing kept)
}
let ghosting = false;

/** How much of the screen's height the whole-arena view may fill. */
const ARENA_FILL = 0.86;

/** Point the session's camera where the spectator is looking, at the zoom picked. */
function spectate(dt: number): void {
  const s = session;
  if (!s) return;
  const w = s.world;
  if (!paused || online.racing) spectator.update(w, dt);
  // out for good, the driver watches the others or drives the ghost of the car
  const can = spectator.active && canGhost(w);
  ghosting = can && ghostMode;
  s.ghost = ghosting;
  const on = spectator.active && !ghosting;
  specBar.setGhost(
    can,
    ghosting && !paused,
    haunting(w.player) ? 'GET IN THEIR WAY' : 'DRIVE TO RISE',
  );
  if (on && specZooms.length === 0)
    // the arena view keeps clear of the bar along the bottom
    specZooms = zooms(w.w, w.h, W / scale, (H / scale / Math.sin(PITCH)) * ARENA_FILL);
  const z = on ? (specZooms[spectator.zoom] ?? specZooms[0]!) : null;
  s.watch = on ? spectator.target : null;
  // whole art pixels where there is room for them; the arena view takes what fits
  const drive = editMode ? editShown : (overview ?? scale);
  const want = z ? (z.whole ? z.k * scale : Math.max(1, Math.round(z.k * scale * 2) / 2)) : drive;
  if (want !== shown) {
    shown = want;
    scene.setScale(shown);
    s.setView(W / shown, H / shown);
  }
  const lift = ((1 - ARENA_FILL) / 2) * (H / shown / Math.sin(PITCH));
  s.spot = z?.whole ? { x: w.w / 2, y: w.h / 2 + lift } : null;
  specBar.show(on && !paused);
  specBar.setSkip(!online.room);
  if (!on || !z) return;
  const c = spectator.target;
  if (c) {
    const place = placeName(w.standings().indexOf(c) + 1);
    const what = c.isPlayer ? 'DRIVER' : 'BOT';
    const state = scrapped(w, c) ? 'SCRAPPED' : c.finished ? 'FINISHED' : place;
    specBar.set(c.name, c.paint, `${state} · ${what}`, z.label);
  } else specBar.set('NOBODY LEFT', '#555', 'ALL SCRAPPED', z.label);
}

function resize(): void {
  const device = devicePixelRatio || 1;
  DPR = resolution.pick(device, Math.min(innerWidth, innerHeight));
  W = Math.round(innerWidth * DPR);
  H = Math.round(innerHeight * DPR);
  // (only when the size changes: setting a canvas's size, even to what it was, wipes it)
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  // the HUD and the words over the game are drawn at the full resolution whatever the game is at
  overK = Math.min(2, device) / DPR;
  const ow = Math.round(W * overK);
  const oh = Math.round(H * overK);
  if (overlay.width !== ow) overlay.width = ow;
  if (overlay.height !== oh) overlay.height = oh;
  const [short, long] = zoomSides(W, H);
  // at NORMAL about 175 art pixels up the short side: far enough out that the cells read as fine
  // grain (on a phone an art pixel is about 4.5 device px, a fire or smoke cell about 2)
  scale = camZoom.scale(short, long);
  shown = editShown = scale;
  specZooms = [];
  scene.setScale(scale);
  if (session) {
    session.setView(W / scale, H / scale);
    hud.layout(session.world, DPR);
  }
  showZoom();
}

/** The RESOLUTION buttons say what is picked, and what it comes to on this screen. */
function showRes(): void {
  const text = `RESOLUTION ${resolution.mode.toUpperCase()} · ${W}×${H}`;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.resBtn')) b.textContent = text;
}
for (const b of document.querySelectorAll<HTMLButtonElement>('.resBtn'))
  b.onclick = () => {
    resolution.next();
    resize();
    showRes();
  };

/** The CAMERA button and slider say which zoom is on, and what this screen can do. */
function showZoom(): void {
  const [short, long] = zoomSides(W, H);
  // between the names: which side of NORMAL it is on
  const name =
    camZoom.name(short, long)?.toUpperCase() ?? (camZoom.view < VIEWS.normal ? 'CLOSER' : 'WIDER');
  for (const b of document.querySelectorAll<HTMLButtonElement>('.zoomBtn'))
    b.textContent = `CAMERA ${name}`;
  for (const r of document.querySelectorAll<HTMLInputElement>('.zoomRange')) {
    r.max = String(zoomStops(short, long).length - 1);
    r.value = String(camZoom.stop(short, long));
  }
  for (const o of document.querySelectorAll<HTMLElement>('.zoomName')) o.textContent = name;
}
for (const b of document.querySelectorAll<HTMLButtonElement>('.zoomBtn'))
  b.onclick = () => {
    camZoom.next();
    resize();
  };
// the slider: the race behind the pause menu zooms as it is dragged
for (const r of document.querySelectorAll<HTMLInputElement>('.zoomRange'))
  r.oninput = () => {
    camZoom.setStop(Number(r.value), ...zoomSides(W, H));
    resize();
  };

// the sun, moved by hand: round the compass, and how long its shadows are (0: as the hour says).
// The race behind the pause menu is relit as the sliders are dragged; ?sun=90,3 sets both.
const sunHand = { turn: 0, long: 0 };
{
  const [a, b] = (params.get('sun') ?? safeStore()?.getItem('dd.sun') ?? '').split(',').map(Number);
  if (Number.isFinite(a)) sunHand.turn = (((a as number) % 360) + 360) % 360;
  if (Number.isFinite(b)) sunHand.long = Math.max(0, Math.min(6, b as number));
}
function showSun(): void {
  if (scene instanceof PixelScene) {
    scene.sky.sunTurn = (sunHand.turn * Math.PI) / 180;
    scene.sky.sunLong = sunHand.long > 0 ? sunHand.long : null;
  }
  for (const r of document.querySelectorAll<HTMLInputElement>('.sunTurn'))
    r.value = String(sunHand.turn);
  for (const r of document.querySelectorAll<HTMLInputElement>('.sunLong'))
    r.value = String(sunHand.long * 2);
  for (const o of document.querySelectorAll<HTMLElement>('.sunTurnName'))
    o.textContent = `${sunHand.turn}°`;
  for (const o of document.querySelectorAll<HTMLElement>('.sunLongName'))
    o.textContent = sunHand.long > 0 ? `×${sunHand.long}` : 'AUTO';
}
function setSun(turn: number, long: number): void {
  sunHand.turn = turn;
  sunHand.long = long;
  try {
    safeStore()?.setItem('dd.sun', `${turn},${long}`);
  } catch {
    // (a full or locked store: the sun stays where it was put for this visit)
  }
  showSun();
}
/** The TILT slider: how far the camera leans from looking straight down, seen as it is dragged. */
function showTilt(): void {
  const t = tilt();
  for (const r of document.querySelectorAll<HTMLInputElement>('.tiltRange')) r.value = String(t);
  for (const o of document.querySelectorAll<HTMLElement>('.tiltName'))
    o.textContent = t === TILT_DEFAULT ? `${t}° NORMAL` : t < TILT_DEFAULT ? `${t}° LOW` : `${t}°`;
}
for (const r of document.querySelectorAll<HTMLInputElement>('.tiltRange'))
  r.oninput = () => {
    setTilt(Number(r.value));
    showTilt();
    if (session) {
      if (scene instanceof PixelScene) scene.retilt(session.world, session.ground);
      else scene.setScale(shown);
      session.setView(W / shown, H / shown);
    }
  };
showTilt();
/** The 3D DEPTH slider: how far what stands up leans away from the middle (render/depth.ts). */
function showDepth(): void {
  const n = viewDepth();
  for (const r of document.querySelectorAll<HTMLInputElement>('.depthRange')) {
    r.value = String(n);
    r.disabled = useCanvas;
  }
  for (const o of document.querySelectorAll<HTMLElement>('.depthName'))
    o.textContent = n ? `${n * 10}%` : 'OFF';
}
for (const r of document.querySelectorAll<HTMLInputElement>('.depthRange'))
  r.oninput = () => {
    setViewDepth(Number(r.value));
    showDepth();
  };
showDepth();
/** The TURNING VIEW slider: whether and how the camera swings round with the road (render/turn.ts). */
function showTurn(): void {
  const n = turnLevel();
  for (const r of document.querySelectorAll<HTMLInputElement>('.turnRange')) {
    r.value = String(n);
    r.disabled = useCanvas;
  }
  for (const o of document.querySelectorAll<HTMLElement>('.turnName'))
    o.textContent = TURN_LEVELS[n] ?? 'OFF';
}
for (const r of document.querySelectorAll<HTMLInputElement>('.turnRange'))
  r.oninput = () => {
    const was = turnLevel();
    setTurnLevel(Number(r.value));
    showTurn();
    // from behind the car the camera leans right over; leaving it, it stands back up
    const now = turnLevel();
    if (now >= CHASE !== was >= CHASE) {
      setTilt(now >= CHASE ? TILT_MIN : TILT_DEFAULT);
      showTilt();
      if (session) {
        if (scene instanceof PixelScene) scene.retilt(session.world, session.ground);
        else scene.setScale(shown);
        session.setView(W / shown, H / shown);
      }
    }
  };
showTurn();
/** The TURN PACE slider: how the road's plan goes round a bend (a cut, or a turn slow to quick). */
function showPace(): void {
  const n = turnPace();
  for (const r of document.querySelectorAll<HTMLInputElement>('.paceRange')) {
    r.value = String(n);
    r.disabled = useCanvas;
  }
  for (const o of document.querySelectorAll<HTMLElement>('.paceName'))
    o.textContent = TURN_PACES[n] ?? 'SLOW';
}
for (const r of document.querySelectorAll<HTMLInputElement>('.paceRange'))
  r.oninput = () => {
    setTurnPace(Number(r.value));
    showPace();
  };
showPace();
for (const r of document.querySelectorAll<HTMLInputElement>('.sunTurn'))
  r.oninput = () => setSun(Number(r.value), sunHand.long);
for (const r of document.querySelectorAll<HTMLInputElement>('.sunLong'))
  r.oninput = () => setSun(sunHand.turn, Number(r.value) / 2);

// flames as light of their own (the traced light takes its shape from them): on unless turned
// off here or with ?flames=0, for a phone that is short of breath
let flameLight = (params.get('flames') ?? safeStore()?.getItem('dd.flames') ?? '1') !== '0';
function showFlames(): void {
  if (scene instanceof PixelScene) scene.flames = flameLight;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.flameBtn'))
    b.textContent = `FLAME LIGHT ${flameLight ? 'ON' : 'OFF'}`;
}
for (const b of document.querySelectorAll<HTMLButtonElement>('.flameBtn'))
  b.onclick = () => {
    flameLight = !flameLight;
    try {
      safeStore()?.setItem('dd.flames', flameLight ? '1' : '0');
    } catch {
      // (a full or locked store: it stays as set for this visit)
    }
    showFlames();
  };

/** The FEEL sliders and the GAMEPAD switch say what is set. */
function showFeel(): void {
  const F = feel.setup;
  const pct = (v: number): string => (v > 0 ? `${Math.round(v * 100)}%` : 'OFF');
  const put = (range: string, name: string, v: number, text: string): void => {
    for (const r of document.querySelectorAll<HTMLInputElement>(range)) r.value = String(v);
    for (const o of document.querySelectorAll<HTMLElement>(name)) o.textContent = text;
  };
  put('.shakeRange', '.shakeName', F.shake, pct(F.shake));
  put('.stopRange', '.stopName', F.stop, pct(F.stop));
  // a phone that cannot vibrate (an iPhone's browser) says so; a gamepad may still rumble
  put('.buzzRange', '.buzzName', F.buzz, canVibrate || pads.state ? pct(F.buzz) : 'GAMEPAD ONLY');
  for (const b of document.querySelectorAll<HTMLButtonElement>('.padBtn'))
    b.textContent = `GAMEPAD ${F.pad ? 'ON' : 'OFF'}`;
}
for (const [cls, key] of [
  ['.shakeRange', 'shake'],
  ['.stopRange', 'stop'],
  ['.buzzRange', 'buzz'],
] as const)
  for (const r of document.querySelectorAll<HTMLInputElement>(cls)) {
    r.max = String(FEEL_RANGE[key].max);
    r.step = String(FEEL_RANGE[key].step);
    r.oninput = () => {
      feel.set({ [key]: Number(r.value) });
      showFeel();
      // each is shown as it is set: the paused race shakes, the phone buzzes
      if (key === 'shake') session?.nudge(9);
    };
    r.onchange = () => {
      if (key === 'buzz') feel.thump(9);
      r.blur();
    };
  }
for (const b of document.querySelectorAll<HTMLButtonElement>('.padBtn'))
  b.onclick = () => {
    feel.set({ pad: !feel.setup.pad });
    showFeel();
  };
showFeel();
addEventListener('gamepadconnected', showFeel);

/** The SPEEDOMETER buttons and size slider say what is picked; the HUD draws it so. */
function showSpeedo(): void {
  const S = speedo.setup;
  hud.dial = { ...S };
  for (const b of document.querySelectorAll<HTMLButtonElement>('.speedoBtn'))
    b.textContent = `SPEEDOMETER ${S.on ? 'ON' : 'OFF'}`;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.speedoPlaceBtn')) {
    b.textContent = `SPEEDOMETER ${DIAL_PLACE_NAMES[S.place]}`;
    b.disabled = !S.on;
  }
  for (const r of document.querySelectorAll<HTMLInputElement>('.speedoSize')) {
    r.value = String(S.size);
    r.disabled = !S.on;
  }
  for (const o of document.querySelectorAll<HTMLElement>('.speedoSizeName'))
    o.textContent = `${Math.round(S.size * 100)}%`;
}
for (const b of document.querySelectorAll<HTMLButtonElement>('.speedoBtn'))
  b.onclick = () => {
    speedo.toggle();
    showSpeedo();
  };
for (const b of document.querySelectorAll<HTMLButtonElement>('.speedoPlaceBtn'))
  b.onclick = () => {
    speedo.nextPlace();
    showSpeedo();
  };
// the slider: the dial behind the pause menu grows and shrinks as it is dragged
for (const r of document.querySelectorAll<HTMLInputElement>('.speedoSize'))
  r.oninput = () => {
    speedo.set({ size: Number(r.value) });
    showSpeedo();
  };
showSpeedo();

/** Put the screen asked for last on the page: a move that is still to happen shows the newest. */
function paint(): void {
  painted = wanted;
  placeStage(wanted);
  document.body.dataset.screen = screen;
  // a track being driven from the track creator shows the way straight back to it
  document.body.classList.toggle('testdrive', editing !== null);
  for (const k of SCREENS) $(k).classList.toggle('hidden', k !== wanted);
}
/**
 * Show one screen (or none, for the race). From one menu to another it is a move (ui/transitions.ts);
 * into the race, out of it and over a paused one it is at once, so a race never waits on a picture.
 */
function show(id: string | null): void {
  const from = painted;
  wanted = id;
  if (from === null || id === null || from === id || from === 'pauseMenu' || id === 'pauseMenu') {
    if (id === null) settleMove();
    paint();
    return;
  }
  // the car stand is on home and every screen about a car: it glides from one place to the next
  const stand = STANDS.includes(from) && STANDS.includes(id);
  morph(paint, wayBetween(from, id), stand ? ['vt-stage'] : []);
}

function setScreen(s: typeof screen): void {
  screen = s;
  toasts.hold(s === 'game' || s === 'loading');
  if (s !== 'game') specBar.show(false);
  if (s !== 'game' && devMode) {
    devMode = false;
    dev.close();
  }
  if (s !== 'game' && lessonMode) {
    lessonMode = lessonEnd = false;
    tutor.close();
    document.body.classList.remove('lessonEnd');
  }
  if (s !== 'game' && editMode) {
    editMode = false;
    editor.close();
    if (scene instanceof PixelScene) {
      scene.bloom = params.get('bloom') !== '0';
      scene.plain = false;
    }
    document.body.classList.remove('editing');
  }
  if (s === 'loading') show('loader');
  else if (s === 'game') {
    show(null);
    sound.engineStart();
    sound.music(session?.tune ?? 'menu');
    sound.musicMuffle(false);
  } else {
    show(s);
    sound.engineStop();
    sound.music('menu');
    sound.musicMuffle(false);
  }
}

function updateFireButton(): void {
  const b = $('btnFire');
  const P = session?.world.player;
  if (!P) return;
  const text = P.weapon ? `${P.weapon.label} ×${P.ammo}` : 'FIRE';
  const label = $('fireLabel');
  if (label.textContent !== text) label.textContent = text;
  b.classList.toggle('empty', !P.weapon);
  keyHints.setFire(text, !P.weapon);
  // stuck in a race: the tow is offered for as long as the car gets nowhere
  const tow = $('btnTow');
  const stuck = !spectator.active && !ghosting && stuckFor(session!.world, P);
  if (tow.classList.contains('on') !== stuck) tow.classList.toggle('on', stuck);
}

function goFullscreen(): void {
  try {
    if (matchMedia('(pointer: coarse)').matches && !document.fullscreenElement)
      // (held either way up: the race is laid out for a phone on its side and for an upright one)
      document.documentElement.requestFullscreen().catch(() => undefined);
  } catch {
    /* not allowed */
  }
}

type Launch = Pick<SessionOptions, 'venue' | 'car' | 'seed'> & Partial<SessionOptions>;
let launching = 0;

/**
 * Build a session behind the loader, which says what is being built as it goes, then show it.
 * A newer launch (or leaving the loader) drops an older one.
 */
async function launch(o: Launch, title: string, ready?: (s: Session) => void): Promise<void> {
  const mine = ++launching;
  hud.aim = null;
  tourRun = null;
  sound.init();
  sound.ui('go');
  goFullscreen();
  $('loadTitle').textContent = title;
  $('loadFill').style.width = '0';
  setScreen('loading');
  const t0 = performance.now();
  const built0 = art.built;
  const made = await Session.load(
    {
      content,
      art,
      sound,
      input,
      autopilot: params.has('autoplay'),
      tuning: tune.values,
      feel,
      difficulty: rivals.level,
      ...o,
    },
    (text, done, of) => {
      $('loadLine').textContent = `${text}…`;
      $('loadFill').style.width = `${Math.round((done / of) * 100)}%`;
      const px = art.built - built0;
      $('loadCount').textContent =
        `Step ${Math.min(done + 1, of)} of ${of} · ${px.toLocaleString('en')} pixels built · ` +
        `${((performance.now() - t0) / 1000).toFixed(1)} s`;
      // let the screen show the line before the next piece is built
      return new Promise((r) => {
        const go = () => setTimeout(r, 0);
        requestAnimationFrame(go);
        setTimeout(go, 60);
      });
    },
    // the pixel engine gets the race's ground, shaders and atlas ready behind the loader
    scene instanceof PixelScene
      ? {
          early: (w, g) => scene.early(w, g),
          steps: 2,
          ready: (s, say) => {
            if (shown !== scale) scene.setScale((shown = scale));
            return scene.prepare(s.world, s.fx, s.ground, s.cam, W, H, say);
          },
        }
      : undefined,
  );
  if (mine !== launching || screen !== 'loading') return;
  session = made;
  spectator.reset();
  specZooms = [];
  if (shown !== scale) scene.setScale((shown = scale));
  session.setView(W / scale, H / scale);
  hud.layout(session.world, DPR);
  paused = false;
  setScreen('game');
  ready?.(made);
}

/** The Top Dog's race, at the end of the career's path. */
function startCareerRace(): void {
  const k = loadCareer();
  // a tournament is finished or left before the Top Dog is raced
  if (k.cup) return openCareer();
  const s = raceSetup(content, k);
  careerRace = 'final';
  const venue = content.venue.get(s.venue)!.meta.name.toUpperCase();
  void launch(
    {
      venue: s.venue,
      car: k.car,
      seed: s.seed,
      field: s.field,
      player: s.player,
      knockout: true,
      purse: true,
    },
    venue,
  );
}

/** The next round of the tournament the career is entered in. */
function startCupRound(): void {
  const k = loadCareer();
  const r = cupRound(content, k);
  if (!r) return openCareer();
  careerRace = 'cup';
  const d = r.def;
  const venue = content.venue.get(r.venue)!.meta.name.toUpperCase();
  const par = r.par;
  const mark = r.mark;
  void launch(
    {
      venue: r.venue,
      car: k.car,
      seed: r.seed,
      field: r.field,
      player: r.player,
      knockout: true,
      purse: true,
      modifiers: r.modifiers,
      ...(r.laps ? { laps: r.laps } : {}),
    },
    `${d.name} ${r.round + 1}/${d.rounds} · ${venue}${modLine(content, r.modifiers)}`,
    () => {
      // beside the clock: the medal still to be had, the wanted car, or what the round is for
      hud.aim = par
        ? (w) => {
            const at = par.findIndex((t) => w.raceTime <= t);
            return at < 0
              ? { text: 'NO MEDAL', colour: '#ff7a6a' }
              : {
                  text: `${MEDALS[3 - at]} ${clock(par[at]!)}`,
                  colour: ['#ffd24a', '#dfe6ee', '#e09a5a'][at]!,
                };
          }
        : mark
          ? () => ({ text: `WANTED: ${mark}`, colour: '#ff6a7a' })
          : d.kind === 'last'
            ? () => ({ text: 'LAST HOME IS OUT', colour: '#c58cff' })
            : null;
    },
  );
}

function startGame(
  venue: string,
  custom: Installed | null = null,
  random: typeof lastRandom = null,
): void {
  careerRace = null;
  lastVenue = venue;
  lastCustom = custom;
  lastRandom = random;
  $('pauseSeed').classList.toggle('hidden', !random);
  if (random) $('pauseSeed').textContent = `RANDOM TRACK · CODE ${seedCode(random.seed)}`;
  const C = custom?.content ?? content;
  const seed = params.has('seed')
    ? Number(params.get('seed'))
    : Math.floor(Math.random() * 2 ** 31);
  const modifiers = resolveMods(content, worldMods, seed);
  // ?ghosts=<n> seats n more drivers who never touch the controls, so the race outlives your car
  const ghosts = Math.min(3, Number(params.get('ghosts')) || 0);
  const humans = Array.from({ length: ghosts }, (_, i) => {
    const c = cars[(carIdx + 1 + i) % cars.length]!;
    return { car: c.id, name: `GHOST ${i + 1}`, paint: c.paint };
  });
  void launch(
    // a derby plays on after you are scrapped: watch it out, or skip to the results
    {
      venue,
      car: cars[carIdx]!.id,
      seed,
      modifiers,
      playOn: true,
      ...(ghosts ? { humans } : {}),
      ...(custom ? { content: C, laps: custom.laps } : {}),
    },
    C.venue.get(venue)!.meta.name.toUpperCase() +
      (random ? ` · ${seedCode(random.seed)}` : '') +
      modLine(content, modifiers),
  );
}

/** The test range: a derby bowl with every other car parked as a target, and endless rockets. */
function startDev(car: string): void {
  careerRace = null;
  // ?dev&venue=<id> opens the range on that venue (a flyover to test on, say); otherwise the
  // range's own plain bowl, which is not one of the game's arenas, so nothing built for a derby
  // (crushers, towers, ramps, hills) ends up under the targets
  const pick = params.get('venue');
  const venue = venues.find((v) => pick !== null && (v.id === pick || v.id === `venue.${pick}`));
  const rocket = [...content.weapon.values()].find((w) => w.kind === 'rocket');
  void launch(
    {
      ...(venue ? { venue: venue.id } : { venue: RANGE, content: withRange(content) }),
      car,
      seed: 1,
      autopilot: false,
      sandbox: true,
      modifiers: resolveMods(content, parseMods(content, params.get('mods')), 1),
      field: cars
        .filter((c) => c.id !== car)
        .map((c) => ({ car: c.id, name: c.meta.name.toUpperCase(), paint: c.paint })),
      ...(rocket ? { player: { weapon: { id: rocket.id, ammo: 9999 } } } : {}),
    },
    'TEST RANGE',
    (s) => {
      devMode = true;
      dev.open(s, car);
    },
  );
}

/** The driving lesson was taken or turned down on this device: it is not offered again. */
function lessonSeen(): void {
  try {
    safeStore()?.setItem(LESSON_KEY, '1');
  } catch {
    // (a full or locked store: it is offered again next visit)
  }
}

const tutor = new Tutor(sound, {
  skip: () => {
    paused = false;
    setScreen('menu');
  },
  finished: endLesson,
});

/**
 * The driving lesson: a fenced lawn of its own, a test range like the dev panel's with two parked
 * cars for targets, and the tutor saying what to do (`from`: begin at that step, for pictures).
 */
function startLesson(from = 0): void {
  careerRace = null;
  lessonSeen();
  const car = cars[carIdx]!;
  void launch(
    {
      venue: SCHOOL,
      content: withSchool(content),
      car: car.id,
      seed: 1,
      autopilot: false,
      sandbox: true,
      // (no rounds: the gun fires by itself, and the lesson's targets are for the rockets)
      player: { rounds: 0 },
      field: [1, 2].map((i) => {
        const c = cars[(carIdx + i) % cars.length]!;
        return { car: c.id, name: 'TARGET', paint: c.paint, rounds: 0 };
      }),
    },
    'DRIVING LESSON',
    (s) => {
      lessonMode = true;
      lessonEnd = false;
      tutor.open(s, input, from);
    },
  );
}

/** The lesson's last card, over the lawn: the two kinds of event, and straight into one. */
function endLesson(): void {
  if (!lessonMode) return;
  lessonEnd = paused = true;
  tutor.close();
  document.body.classList.add('lessonEnd');
  show('tutEnd');
  sound.engineStop();
  sound.musicMuffle(true);
}

function finish(gaveUp = false): void {
  if (!session) return;
  const w = session.world;
  // the race on tape, to be watched again from the results (offline: online the room moves on)
  lastReplay =
    !online.room && !devMode && !lessonMode && session.tape.length > 0 ? session.replayOf() : null;
  $('watchReplay').classList.toggle('hidden', !lastReplay);
  const r = results(w);
  $('resTitle').textContent = r.title;
  let sub = r.sub;
  const pay = $('payout');
  pay.replaceChildren();
  $('again').textContent = careerRace || (tourRun && !online.room) ? 'CONTINUE' : 'GO AGAIN';
  // a random track: a new one, this one's code to hand on, or keep it among your tracks
  const rolled = !online.room && !careerRace && !tourRun && !editing ? lastRandom : null;
  $('seedRow').classList.toggle('hidden', !rolled);
  if (rolled) {
    $('seedShare').textContent = `SHARE · ${seedCode(rolled.seed)}`;
    $('seedKeep').textContent = 'KEEP IT';
    ($('seedKeep') as HTMLButtonElement).disabled = false;
  }
  $('toMenu').classList.toggle('hidden', careerRace !== null);
  $('toMenu').textContent = editing ? 'BACK TO THE EDITOR' : 'MENU';
  if (online.room) {
    $('again').textContent = online.isHost ? 'BACK TO THE ROOM' : 'WAITING FOR THE HOST…';
    $('toMenu').textContent = 'LEAVE ROOM';
  }
  if (careerRace) {
    // settle once: the race is spent, so leaving the results cannot pay twice
    const o: Outcome = gaveUp ? forfeit(w) : readOutcome(w);
    const k = loadCareer();
    const cup = careerRace === 'cup' ? settleCup(content, k, o) : null;
    const { career: next, payout } = cup ?? settle(k, o);
    saveCareer(next);
    careerRace = null;
    lastCareer = true;
    const rep = cup?.payout.cup;
    if (payout.champion) $('resTitle').textContent = 'TOP DOG!';
    else if (rep?.place)
      $('resTitle').textContent =
        rep.place === 1
          ? `${rep.name} WON!`
          : rep.place <= 3
            ? `${placeName(rep.place)} IN THE ${rep.name}`
            : rep.kind === 'last'
              ? 'ELIMINATED'
              : `${rep.name}: NO TROPHY`;
    else if (gaveUp) $('resTitle').textContent = 'GAVE UP';
    else if (o.wrecked && rep?.kind !== 'derby') $('resTitle').textContent = 'WRECKED';
    else if (rep?.medal !== undefined) $('resTitle').textContent = MEDALS[rep.medal]!;
    if (rep) sub = `${rep.name} · ROUND ${rep.round} OF ${rep.rounds} · ${sub}`;
    // the purse is counted out after the flag's own tune: a cup won gets the long one, a trophy
    // the fanfare that opens the next, a tournament ended out of the places a shrug
    if (payout.champion || rep?.place === 1) sound.jingle('cup', 1.2);
    else if (rep?.place && rep.place <= 3) sound.jingle('unlock', 1.2);
    else if (rep?.place) sound.jingle('cup-lost', 1.2);
    else if (payout.total > 0) sound.jingle('cash', 1.6);
    const line = (label: string, cash: string, cls = '') => {
      const d = document.createElement('div');
      d.className = cls;
      d.append(
        Object.assign(document.createElement('span'), { textContent: label }),
        Object.assign(document.createElement('b'), { textContent: cash }),
      );
      pay.append(d);
    };
    for (const l of payout.lines) line(l.label, money(l.cash), l.cash < 0 ? 'neg' : '');
    if (payout.lines.length === 0)
      line(o.wrecked ? 'A WRECK EARNS NOTHING' : 'OUT OF THE MONEY', money(0));
    line(`CASH ${money(next.cash)}`, money(payout.total), 'sum');
    if (rep) {
      // the tournament's table under the money: who leads, who went home
      line(rep.place ? 'FINAL TABLE' : `AFTER ROUND ${rep.round} OF ${rep.rounds}`, '', 'cupHead');
      if (rep.kind === 'trial')
        line(
          rep.time === undefined ? 'NO TIME' : `YOUR TIME ${clock(rep.time)}`,
          MEDALS[rep.medal ?? 0]!,
          `cupRow m${rep.medal ?? 0}`,
        );
      else
        rep.table.forEach((s, i) =>
          line(
            `${i + 1}  ${s.name}`,
            rep.kind === 'last' ? (s.out ? 'OUT' : 'IN') : `${s.points} PTS`,
            `cupRow ${s.me ? 'me' : ''} ${s.out ? 'gone' : ''}`,
          ),
        );
      if (rep.cut) line(`${rep.cut} GOES HOME`, '', 'cupRow');
    }
  } else lastCareer = false;
  lastTour = false;
  if (tourRun) {
    // a tournament race: score it, pay every car, and show the money and the table
    const before = tourRun;
    const seat = online.room ? online.room.you : 0;
    const r = readTourRace(w);
    // walking out is last place
    if (gaveUp)
      r.order.push(
        ...r.order.splice(
          r.order.findIndex((x) => x.seat === seat),
          1,
        ),
      );
    const next = settleTour(content, before, r);
    tourRun = null;
    lastTour = true;
    if (online.room) online.room.settleTour(next);
    else saveTour(next);
    const me = next.drivers.find((d) => d.seat === seat);
    const line = (label: string, cash: string, cls = '') => {
      const d = document.createElement('div');
      d.className = cls;
      d.append(
        Object.assign(document.createElement('span'), { textContent: label }),
        Object.assign(document.createElement('b'), { textContent: cash }),
      );
      pay.append(d);
    };
    const over = tourOver(next);
    const pos = standing(next, seat);
    if (me) {
      const placed = me.place ? (PLACE_PAY[me.place - 1] ?? PLACE_PAY.at(-1)!) : 0;
      line(me.place ? `${placeWord(me.place)} PLACE` : 'NOT PLACED', `+${money(placed)}`);
      if (me.paid > placed)
        line(
          `WRECKS ×${Math.round((me.paid - placed) / WRECK_PAY)}`,
          `+${money(me.paid - placed)}`,
        );
      line(
        over ? 'THE TOURNAMENT IS OVER' : `TO SPEND IN THE PIT`,
        money(cashLeft(content, me)),
        'sum',
      );
    }
    line(over ? 'FINAL TABLE' : `AFTER RACE ${next.round} OF ${next.races}`, '', 'cupHead');
    tourTable(next).forEach((d, i) =>
      line(`${i + 1}  ${d.name}`, `${d.points} PTS`, `cupRow ${d.seat === seat ? 'me' : ''}`),
    );
    if (over) {
      $('resTitle').textContent =
        pos === 1 ? 'TOURNAMENT WON!' : `${placeWord(pos)} IN THE TOURNAMENT`;
      sound.jingle(pos === 1 ? 'cup' : pos <= 3 ? 'unlock' : 'cup-lost', 1.2);
      if (!online.room) $('again').textContent = 'NEW TOURNAMENT';
    } else sub = `TOURNAMENT · RACE ${next.round} OF ${next.races} · ${sub}`;
  }
  if (!lastCareer && !lastTour)
    try {
      const k = `dd-best-${w.venue.id}`;
      const best = Number(localStorage.getItem(k)) || 0;
      if (w.player.score > best) {
        localStorage.setItem(k, String(w.player.score));
        sub += ' · NEW BEST SCORE!';
      }
    } catch {
      /* ignore */
    }
  $('resSub').textContent = sub;
  const table = $<HTMLTableElement>('resTable');
  table.replaceChildren();
  const head = table.insertRow();
  for (const h of r.head) head.appendChild(document.createElement('th')).textContent = h;
  for (const row of r.rows) {
    const tr = table.insertRow();
    if (row.me) tr.className = 'me';
    row.cells.forEach((c, i) => {
      const td = tr.insertCell();
      if (i === 1) {
        const dot = td.appendChild(document.createElement('span'));
        dot.className = 'dot';
        dot.style.background = row.paint;
      }
      td.append(c);
    });
  }
  setScreen('results');
}

/** The last race's replay, while its results are up. */
let lastReplay: SessionOptions | null = null;

/** Play the last race again, filmed by the replay's director, from the green light. */
function startReplay(): void {
  const o = lastReplay;
  if (!o) return;
  void launch({ ...o, sound, input, art, content }, 'REPLAY', (s) => {
    s.skipCountdown();
    document.body.classList.add('replaying');
    $('replayWhy').textContent = s.director?.why ?? '';
  });
}

/** Out of a replay, back to the race's results as they were. */
function endReplay(): void {
  document.body.classList.remove('replaying');
  if (screen === 'game') setScreen('results');
}

/**
 * A replay's cut: the picture just drawn is copied over the canvas and faded out, and the camera
 * jumps to the next shot under it.
 */
function cutReplay(s: Session): void {
  const D = s.director!;
  const fade = $<HTMLCanvasElement>('replayFade');
  const g = fade.getContext('2d');
  if (g) {
    // (half the pixels: it is a picture going out of sight)
    const fw = Math.max(1, canvas.width >> 1);
    const fh = Math.max(1, canvas.height >> 1);
    if (fade.width !== fw || fade.height !== fh) {
      fade.width = fw;
      fade.height = fh;
    }
    g.drawImage(canvas, 0, 0, fw, fh);
    fade.classList.remove('go');
    fade.style.opacity = '1';
    void fade.offsetWidth;
    fade.classList.add('go');
    fade.style.opacity = '0';
  }
  D.take(s.world);
  s.snapTo(s.world.cars[D.car] ?? null);
  $('replayWhy').textContent = D.why;
}

function togglePause(): void {
  if (screen !== 'game' || editMode || lessonEnd) return;
  paused = !paused;
  show(paused ? 'pauseMenu' : null);
  $('restart').classList.toggle(
    'hidden',
    careerRace !== null || tourRun !== null || devMode || online.room !== null,
  );
  $('quit').textContent =
    careerRace || (tourRun && !online.room)
      ? 'GIVE UP THE RACE'
      : online.room
        ? 'LEAVE THE ONLINE RACE'
        : editing
          ? 'BACK TO THE EDITOR'
          : 'QUIT TO MENU';
  sound.musicMuffle(paused);
  if (paused) sound.engineStop();
  else {
    sound.engineStart();
    session?.resetClock();
  }
}

/** The car last put on the stand, so the stand plays its swap only for another car. */
let onStand = '';
/** Fill the stand from what the screen up now says it shows (`standView`). */
function showCar(): void {
  const v = standView();
  const c = content.car.get(v.car) ?? cars[carIdx]!;
  const stage = document.querySelector('.stage');
  if (stage) {
    stage.classList.toggle('fixed', !v.turn);
    // (the stand notices: the car comes in from the side and its name lands)
    if (c.id !== onStand) {
      stage.classList.remove('swap');
      void (stage as HTMLElement).offsetWidth;
      stage.classList.add('swap');
    }
  }
  onStand = c.id;
  $('carName').textContent = c.meta.name.toUpperCase();
  $('carBlurb').textContent = c.meta.description;
  const g = gauges(c.stats, v.tune);
  $('stSpeed').style.width = `${g.speed}%`;
  $('stAccel').style.width = `${g.accel}%`;
  $('stGrip').style.width = `${g.grip}%`;
  $('stArmor').style.width = `${g.armor}%`;
  $('carMore').replaceChildren(...(v.more ?? []));
}

function buildMenu(): void {
  $('worldPick').append(
    modChips(
      content,
      worldMods,
      (m) => {
        worldMods = m;
        try {
          localStorage.setItem(MODS, m.join(','));
        } catch {
          /* private mode */
        }
      },
      true,
    ),
  );
  const list = $('venues');
  swipeRow(list);
  // first in the row: a track nobody has seen, and the way in for one by its code
  {
    const sample = installTrack(content, randomTrack(content, rollSeed(Math.random)));
    const shape = sample.content.venue.get(sample.venue)!;
    const card = (cls: string, mark: string, kind: string, name: string, about: string) => {
      const b = document.createElement('button');
      b.className = `venue race random ${cls}`;
      b.title = about;
      b.append(
        mysteryThumb(shape, mark),
        Object.assign(document.createElement('em'), { textContent: kind }),
        Object.assign(document.createElement('b'), { textContent: name }),
        Object.assign(document.createElement('small'), { textContent: about }),
      );
      list.appendChild(b);
      return b;
    };
    const roll = card(
      'roll',
      '?',
      'RACE · NEW EVERY TIME',
      'RANDOM TRACK',
      'A track nobody has seen, made as the race starts. Never the same twice.',
    );
    roll.dataset.venue = 'random';
    roll.onclick = () => startRandom();
    const cup = card(
      'tour',
      '★',
      'RACES · UPGRADE BETWEEN',
      'TOURNAMENT',
      'Three to five races against seven rivals. Spend what each place pays on your car in the pit.',
    );
    cup.dataset.venue = 'tour';
    cup.onclick = openTourSetup;
    // the tournament comes first in the row
    list.prepend(cup);
    const code = card(
      'code',
      '#',
      'RACE · BY ITS CODE',
      'TRACK CODE',
      'Type a code a friend sent, or go back to a random track you liked.',
    );
    code.dataset.venue = 'code';
    code.onclick = openSeed;
  }
  for (const v of venues) {
    const mode = content.mode.get(v.mode)!;
    const b = document.createElement('button');
    b.dataset.venue = v.id;
    b.className = `venue ${mode.kind}`;
    const about = v.meta.description.replace(/^(Race|Derby)\.\s*/, '');
    b.title = about;
    let best = 0;
    try {
      best = Number(localStorage.getItem(`dd-best-${v.id}`)) || 0;
    } catch {
      /* private mode */
    }
    b.append(
      venueThumb(v),
      Object.assign(document.createElement('em'), {
        textContent: mode.kind === 'race' ? `RACE · ${v.laps ?? mode.laps} LAPS` : 'DERBY',
      }),
      Object.assign(document.createElement('b'), { textContent: v.meta.name.toUpperCase() }),
      Object.assign(document.createElement('small'), {
        textContent: best ? `Best ${best} · ${about}` : about,
      }),
    );
    b.onclick = () => startGame(v.id);
    list.appendChild(b);
  }
}

// ---- the performance recorder (from mudders): REC on the pause menu, or ?perf
let perf: PerfRecorder | null = null;
let glWatch: { take: () => number; stop: () => void } | null = null;
const slow = new SlowWatch();
/** As thin as effects go for a quick screen's own beat: the traced light stays on (it needs over 0.6). */
const BRISK_QUALITY = 0.65;

function perfContext(): PerfContext {
  const s = session!;
  const w = s.world;
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return {
    phase: devMode ? 'range' : w.phase,
    quality: `${s.fx.quality.toFixed(2)} ${W}x${H}`,
    cells: s.fx.cells.live,
    particles: s.fx.fx.length,
    voxels: s.fx.voxels.length,
    slices: scene instanceof PixelScene ? scene.instances : 0,
    fires: s.fx.fires.length,
    pools: w.spills.length,
    fallen: w.statics.reduce((n, p) => n + (p.down ? 1 : 0), 0),
    overdraw:
      scene instanceof PixelScene && scene.meterOn && scene.overdraw
        ? overdrawShort(scene.overdraw)
        : '',
    note: `${w.venue.id} ${w.player.def.id}${scene instanceof PixelScene ? ` atlas ${Math.round(scene.atlasState.fill * 100)}% x${scene.atlasState.flushes}` : ''}`,
    heap: mem ? mem.usedJSHeapSize / 1048576 : 0,
  };
}

/** The overdraw meter for the perf log, per pixel: walks, steps, hits, the share seen, particles. */
function overdrawShort(o: OverdrawStats): string {
  const a = o.avg;
  return [a.walks, a.steps, a.hits, o.visible, a.particles].map((v) => v.toFixed(2)).join(' ');
}

function startPerf(): void {
  if (perf) return;
  perf = new PerfRecorder({
    game: `demodogs ${content.packs.map((p) => `${p.name}@${p.version}`).join(' ')}`,
    when: new Date().toISOString(),
    agent: navigator.userAgent,
    screen: `${innerWidth}x${innerHeight} css px, dpr ${devicePixelRatio}`,
    renderer: rendererName,
    cores: navigator.hardwareConcurrency ?? 0,
  });
  const rec = perf;
  if (scene instanceof PixelScene)
    glWatch = watchGl(scene.gl, (ms) =>
      rec.note(performance.now(), 'shader linked', `${ms.toFixed(1)} ms`),
    );
  document.body.classList.add('recording');
  setRecLabel();
}

/** Stop recording and hand the log over: shared where the device can, downloaded otherwise. */
function stopPerf(): void {
  if (!perf) return;
  const text = perf.report();
  const name = perfFileName(new Date());
  perf = null;
  glWatch?.stop();
  glWatch = null;
  document.body.classList.remove('recording');
  setRecLabel();
  const file = new File([text], name, { type: 'text/plain' });
  const save = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  (window as unknown as { __dd: { perfLog?: string } }).__dd.perfLog = text;
  if (navigator.canShare?.({ files: [file] }))
    navigator.share({ files: [file], title: name }).catch(save);
  else save();
}

function setRecLabel(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('.recBtn'))
    b.textContent = perf ? `STOP AND SAVE LOG (${perf.seconds} s)` : 'RECORD PERFORMANCE';
  $('recDot').textContent = perf ? `REC ${perf.seconds}s` : '';
}

if ('PerformanceObserver' in window)
  for (const type of ['long-animation-frame', 'longtask'])
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries())
          perf?.stall(e.startTime, type, e.duration, stallDetail(e));
      }).observe({ type, buffered: false });
    } catch {
      // this browser does not report that kind of stall
    }
addEventListener('error', (e) => perf?.note(performance.now(), 'error', e.message));
document.addEventListener('visibilitychange', () =>
  perf?.note(performance.now(), 'tab', document.hidden ? 'hidden' : 'shown'),
);

let last = performance.now();
let meterFrames = 0;
let padShown = false;

// the connection in an online race: bars and a ping in the corner, a banner when something is up
let netShown = '';
function showNet(now: number): void {
  const n = online.bars();
  const b = online.banner(now);
  const key = `${n}|${online.status()}|${b?.text ?? ''}`;
  if (key === netShown) return;
  netShown = key;
  const dot = $('netDot');
  const bars = document.createElement('span');
  bars.className = `bars ${n === 0 ? 'none' : n <= 2 ? 'weak' : ''}`;
  for (let i = 1; i <= 4; i++) {
    const bar = document.createElement('i');
    bar.style.height = `${i * 25}%`;
    if (i <= n) bar.className = 'on';
    bars.append(bar);
  }
  dot.replaceChildren(bars, online.status());
  const el = $('netBanner');
  el.textContent = b?.text ?? '';
  el.className = b ? `on ${b.good ? 'good' : 'bad'}` : '';
}

// an online host out of view keeps the race going for everyone (no drawing, only the ticks)
const hostClock = new BackgroundClock((dt) => {
  if (!document.hidden || screen !== 'game' || !session || !online.racing) return;
  if (session.advance(dt)) finish();
});
let hiddenAt = 0;
/** Frames are drawn between the ticks (`?smooth=0`: each tick as it stands, to compare). */
const smooth = params.get('smooth') !== '0';
/**
 * A resolution step the quality watch took, waiting for the next frame (and what to note of it then).
 * Never sized at the end of a frame: a canvas sized is a canvas wiped, so the frame just drawn would
 * reach the screen black, and the words over it with it.
 */
let refit: (() => void) | null = null;

function frame(t: number): void {
  requestAnimationFrame(frame);
  const wall = t - last;
  const dt = Math.min(0.1, Math.max(0, wall / 1000));
  last = t;
  // the gamepad: START pauses a race, and off the road it works the menus
  const pf = pads.poll(dt);
  if (pads.used !== padShown) document.body.classList.toggle('pad', (padShown = pads.used));
  if (pf.start && screen === 'game') togglePause();
  else padMenu.frame(pf);
  if (screen === 'game' && session) {
    const f0 = performance.now();
    if (input.takePause()) togglePause();
    session.ticks = session.simMs = session.stepMs = 0;
    // an online race never stops for one player's pause menu
    if ((!paused || online.racing) && session.advance(dt)) {
      if (session.director) endReplay();
      else finish();
      return;
    }
    // paused, the picture still swings: the SCREEN SHAKE slider is judged by eye
    if (paused && !online.racing) session.idle(dt);
    if (!session.director) spectate(dt);
    weatherAreas();
    if (session && scene instanceof PixelScene) session.night = scene.sky.dark > 0.5;
    // the slice effects run on the frame's clock: the track creator stops the sim, not them
    session.fx.slices.frame(session.world, paused && !online.racing ? 0 : dt);
    // a new resolution the quality watch asked for last frame is put on now, before this frame is
    // drawn: sizing a canvas wipes it, and a frame wiped after it was drawn went to the screen black
    if (refit) {
      const said = refit;
      refit = null;
      resize();
      showRes();
      said();
    }
    const r0 = performance.now();
    // the overdraw meter reads its counts back about twice a second (a GPU stall, so not every frame)
    if (scene instanceof PixelScene && scene.meterOn && ++meterFrames % 30 === 0)
      scene.measureNext();
    // (between the last two ticks, as far as the clock is into the next: as smooth as the screen)
    session.between.put(editMode || !smooth ? 1 : session.part);
    scene.draw(session.world, session.fx, session.ground, session.cam, W, H, DPR);
    // a replay's cut: the shot just drawn is kept and fades out over the next one
    if (session.director?.armed) cutReplay(session);
    const r1 = performance.now();
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, overlay.width, overlay.height);
    octx.setTransform(overK, 0, 0, overK, 0, 0);
    hitboxes.draw(octx, scene, art, session.world, W, H, DPR);
    drawOverlay(octx, scene, session.world, session.fx, W, H, DPR, !lessonMode);
    if (session.director) {
      // (a replay shows the race and nothing over it but its chip)
    } else if (spectator.active && !ghosting)
      drawNames(octx, scene, session.world, spectator.target, W, H, DPR);
    else if (nameTags.shown && !devMode && !lessonMode)
      drawNames(octx, scene, session.world, null, W, H, DPR, session.world.player);
    session.between.back();
    if (editMode) editor.draw(octx, dt);
    else if (devMode) dev.frame(dt);
    else if (lessonMode) tutor.frame(octx, scene, W, H, DPR, paused ? 0 : dt);
    else if (overview === null && !session.director)
      hud.draw(session.world, session.fx, W, H, DPR, session.watch ?? session.world.player);
    updateFireButton();
    if (online.racing) showNet(t);
    // a device that keeps falling behind gets thinner fire and smoke, by itself, then fewer
    // pixels to fill (the bigger lever, but the one that shows), then thinner effects again
    // (what the screen's own beat took is given back only when that beat is kept)
    slow.strict = session.fx.quality >= BRISK_QUALITY - 0.01 && resolution.dropped <= 1;
    if (!paused && slow.frame(t, wall)) {
      const fx = session.fx;
      if (
        fx.quality <= 0.7 &&
        resolution.drop(devicePixelRatio || 1, Math.min(innerWidth, innerHeight))
      ) {
        refit = () => perf?.note(t, 'quality', `resolution down to ${W}x${H}`);
      } else if (fx.quality > 0.3) {
        fx.quality = Math.max(0.3, fx.quality * 0.65);
        perf?.note(t, 'quality', `effects thinned to ${fx.quality.toFixed(2)}`);
      }
    } else if (!paused && slow.brisk(t, wall)) {
      // a 120 Hz screen that keeps missing its own beat gives up the first, cheap steps for it
      // (thinner smoke, with the traced light kept; then one step of pixels) and no more: the
      // deeper cuts are for a device that cannot hold 60
      const fx = session.fx;
      if (fx.quality > BRISK_QUALITY) {
        fx.quality = BRISK_QUALITY;
        perf?.note(
          t,
          'quality',
          `effects thinned to ${fx.quality.toFixed(2)} for the screen's beat`,
        );
      } else if (
        resolution.dropped === 0 &&
        resolution.drop(devicePixelRatio || 1, Math.min(innerWidth, innerHeight))
      ) {
        refit = () =>
          perf?.note(t, 'quality', `resolution down to ${W}x${H} for the screen's beat`);
      }
    } else if (
      !paused &&
      (session.fx.quality < 1 || (resolution.mode === 'auto' && resolution.dropped > 0)) &&
      slow.eased(t)
    ) {
      // (and gets them back when it has run easily for a while, a step at a time: a burst at the
      // start of a race does not cost the whole race its light and its sharpness. Effects first,
      // up to where the traced light is on, then the pixels, then the rest of the effects)
      const fx = session.fx;
      if (fx.quality >= 0.64 && resolution.rise()) {
        refit = () => perf?.note(t, 'quality', `resolution up to ${W}x${H}`);
      } else if (fx.quality < 1) {
        fx.quality = Math.min(1, fx.quality / 0.65);
        perf?.note(t, 'quality', `effects back to ${fx.quality.toFixed(2)}`);
      }
    }
    if (perf && !paused) {
      if (glWatch) perf.drew(glWatch.take());
      const { ticks, simMs, stepMs } = session;
      const other = performance.now() - f0 - simMs - stepMs - (r1 - r0);
      const before = perf.seconds;
      perf.frame(
        t,
        wall,
        ticks,
        simMs,
        stepMs,
        r1 - r0,
        Math.max(0, other),
        dt * 1000 * session.rate,
        perfContext,
      );
      if (perf.seconds !== before) setRecLabel();
    }
    // (a stand is drawn once its screen is on the page: a move puts it there a frame after it is asked for)
  } else if (painted !== null && STANDS.includes(painted)) {
    const car = content.car.get(standView().car);
    if (car) garage.draw(car, dt);
    if (painted === 'pit') pit.draw();
  }
}

function boot(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('.recBtn'))
    b.onclick = () => (perf ? stopPerf() : startPerf());
  if (params.has('perf')) startPerf();
  if (params.has('overdraw') && scene instanceof PixelScene) scene.setMeter(true);
  if (scene instanceof PixelScene) {
    // the sky and its switches: ?sky=night, ?light=flat, ?bloom=0, ?outline=on|off, ?reflect=0, ?fog=0
    if (params.get('light') === 'flat') scene.setFlat(true);
    if (params.get('bloom') === '0') scene.bloom = false;
    // ?relief=0 draws raised ground flat (the cars still feel it): to compare what it costs
    if (params.get('relief') === '0') scene.raised = false;
    if (params.get('reflect') === '0') scene.reflections = false;
    // ?fog=0: no ground fog, whatever the sky says (to compare, and what it costs)
    if (params.get('fog') === '0') scene.groundFog = false;
    // ?shadows=old: tall scenery's baked shadows and ovals under what moves, to compare
    if (params.get('shadows') === 'old') scene.sunCast = scene.lightCast = false;
    // ?gi=0: no traced light (the sun's one bounce, as before); ?gi=show: the traced field itself
    if (params.get('gi') === '0') scene.traced = false;
    if (params.get('gi') === 'show') scene.showTraced = true;
    showSun();
    showFlames();
    const line = params.get('outline');
    if (line === 'on' || line === 'off') scene.outline = line;
    setSky(params.get('sky') ?? 'day', true);
  }
  // ?slices=0: nothing is built slice by slice or seen through
  if (params.get('slices') === '0') SliceFx.enabled = false;
  resize();
  showRes();
  addEventListener('resize', () => {
    resize();
    showRes();
  });
  buildMenu();
  // the car on the turntable blips its own engine, so you hear what you are choosing
  const revCar = () => {
    const c = cars[carIdx]!;
    sound.init();
    sound.rev(engineNote(c.stats, c.engine));
  };
  for (const id of ['prevCar', 'nextCar']) $(id).dataset.snd = '';
  // (the career's arrows look through the dealer's cars instead)
  $('prevCar').onclick = () => {
    if (painted === 'career') return careerScreen.browse(-1);
    carIdx = (carIdx + cars.length - 1) % cars.length;
    showCar();
    revCar();
    if (screen === 'online') online.setCar(cars[carIdx]!.id);
  };
  $('nextCar').onclick = () => {
    if (painted === 'career') return careerScreen.browse(1);
    carIdx = (carIdx + 1) % cars.length;
    showCar();
    revCar();
    if (screen === 'online') online.setCar(cars[carIdx]!.id);
  };
  $('watchReplay').onclick = () => startReplay();
  $('replaySkip').onclick = () => {
    if (session?.director) endReplay();
  };
  addEventListener('keydown', (e) => {
    if (session?.director && screen === 'game' && (e.key === 'Enter' || e.key === 'Escape')) {
      e.preventDefault();
      endReplay();
    }
  });
  $('again').onclick = () => {
    if (online.room) {
      if (online.isHost) online.backToLobby();
    } else if (lastCareer) openCareer();
    else if (lastTour) {
      if (tour && !tourOver(tour)) openPit();
      else openTourSetup();
    } else startGame(lastVenue, lastCustom, lastRandom);
  };
  // home's two side doors: the tracks to pick from, and how to play
  $('toQuick').onclick = () => show('quick');
  // a random track by its code, and what the results offer after one
  $('seedBack').onclick = () => show('quick');
  $('seedRoll').onclick = () => startRandom();
  const seedIn = $('seedIn') as HTMLInputElement;
  const seedGo = (): void => {
    const seed = codeSeed(seedIn.value);
    seedIn.classList.toggle('bad', seed === null);
    if (seed !== null) startRandom(seed);
  };
  $('seedGo').onclick = seedGo;
  seedIn.oninput = () => seedIn.classList.remove('bad');
  seedIn.onkeydown = (e) => {
    if (e.key === 'Enter') seedGo();
  };
  $('seedNew').onclick = () => startRandom();
  $('seedShare').onclick = () => {
    if (!lastRandom) return;
    const { seed, track } = lastRandom;
    const url = seedLink(location, seed);
    const said = (text: string): void => {
      $('seedShare').textContent = text;
    };
    const copy = (): void =>
      void navigator.clipboard
        ?.writeText(url)
        .then(() => said('LINK COPIED'))
        .catch(() => said(`CODE ${seedCode(seed)}`));
    if (typeof navigator.share === 'function')
      navigator
        .share({
          title: 'DemoDogs',
          text: `Race me on ${track.name} in DemoDogs: code ${seedCode(seed)}`,
          url,
        })
        .catch(copy);
    else if (navigator.clipboard) copy();
    else said(`CODE ${seedCode(seed)}`);
  };
  $('seedKeep').onclick = () => {
    if (!lastRandom) return;
    // a copy of its own among your tracks, to race again or to change in the track creator
    const now = new Date().toISOString();
    const t = { ...lastRandom.track, id: newTrackId(Math.random), created: now, updated: now };
    void trackStore.put(t).then(() => {
      $('seedKeep').textContent = 'KEPT IN YOUR TRACKS';
      ($('seedKeep') as HTMLButtonElement).disabled = true;
    });
  };
  $('quickBack').onclick = () => show('menu');
  $('toHelp').onclick = () => show('help');
  $('helpBack').onclick = () => show('menu');
  $('toOnline').onclick = () => openOnline();
  $('toFriends').onclick = () => openFriends();
  $('toCareer').onclick = openCareer;
  // a tournament from the RACE screen
  let races = 4;
  const raceBtns = [...$('tourRaces').querySelectorAll<HTMLButtonElement>('button')];
  for (const b of raceBtns)
    b.onclick = () => {
      races = Number(b.dataset.races);
      for (const x of raceBtns) x.classList.toggle('on', x === b);
    };
  $('tourGo').onclick = () => startTour(races);
  $('tourCarry').onclick = () => (tour && tour.round > 0 ? openPit() : startTourRace());
  $('tourBack').onclick = () => {
    setScreen('menu');
    show('quick');
  };
  $('toDev').onclick = () => startDev(cars[carIdx]!.id);
  $('toTracks').onclick = openTracks;
  $('toMenu').onclick = () => {
    if (online.room) online.leave();
    document.body.classList.remove('online');
    if (editing) startEditor(editing);
    else setScreen('menu');
  };
  $('backToEdit').onclick = () => {
    paused = false;
    if (editing) startEditor(editing);
  };
  $('pauseBtn').onclick = togglePause;
  $('resume').onclick = togglePause;
  $('restart').onclick = () =>
    lessonMode ? startLesson() : startGame(lastVenue, lastCustom, lastRandom);
  $('quit').onclick = () => {
    paused = false;
    // an online tournament race left is the room's to score, not this device's
    if (online.room) tourRun = null;
    if (online.room) {
      online.leave();
      document.body.classList.remove('online');
    }
    // walking out of a career or tournament race is a last place, not a free retry
    if (careerRace || tourRun) finish(true);
    else if (editing) startEditor(editing);
    else setScreen('menu');
  };
  // DEV SETTINGS: from the menu or the pause menu, and back to whichever it was
  const tuneBtns = document.querySelectorAll<HTMLButtonElement>('.tuneBtn');
  const tuneLabel = (): void =>
    tuneBtns.forEach((b) => (b.textContent = tune.changed ? `DEV · ${tune.changed}` : 'DEV'));
  const tuneSync = devSettings($('tuneRows'), tune, () => {
    // a race under way on this device takes the numbers at once (the ground keeps its shape)
    if (session && !online.room) session.world.tuning = { ...tune.values };
    tuneLabel();
  });
  tuneLabel();
  // SETTINGS: one sheet from the menu or the pause menu, and back to whichever it was
  new Settings({
    opened: tuneSync,
    closed: (fromPause) => {
      if (fromPause && paused && screen === 'game') show('pauseMenu');
    },
  });
  const muteBtns = document.querySelectorAll<HTMLButtonElement>('.muteBtn');
  const label = () => muteBtns.forEach((b) => (b.textContent = sound.label));
  const sliders = volumeSliders($('volume'), sound, label);
  muteBtns.forEach((b) => (b.onclick = () => (sound.cycle(), label(), sliders())));
  label();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'game' && !paused && !online.racing) togglePause();
    if (document.hidden) {
      hiddenAt = performance.now();
      if (online.racing && online.isHost) hostClock.start();
    } else {
      hostClock.stop();
      // a phone's connections often die quietly while the page is away: check them now
      online.resume(performance.now() - hiddenAt > 3000);
    }
  });
  addEventListener('online', () => online.resume(true));
  addEventListener('pageshow', (e) => {
    if (e.persisted) online.resume(true);
  });
  showCar();
  setScreen('menu');
  const st = params.get('start');
  if (st) {
    const v = venues.find((x) => x.id === st || x.id === `venue.${st}`);
    const c = params.get('car');
    if (c)
      carIdx = Math.max(
        0,
        cars.findIndex((x) => x.id === c || x.id === `car.${c}`),
      );
    if (v) startGame(v.id);
  }
  // ?random=CODE races that code's track (a link somebody shared); a bare ?random rolls one
  if (params.has('random')) startRandom(seedParam(params.get('random')) ?? undefined);
  if (params.has('dev')) {
    const c = params.get('car');
    startDev(cars.find((x) => x.id === c || x.id === `car.${c}`)?.id ?? cars[carIdx]!.id);
  }
  // the driving lesson: from the menu at any time, and offered once to somebody new. The two
  // cards it ends on start a first race and a first derby.
  const first = (kind: 'race' | 'derby') =>
    // (the gentlest of each, if it is still in the game)
    venues.find((v) => v.id === (kind === 'race' ? 'venue.kennel-loop' : 'venue.the-pit')) ??
    venues.find((v) => content.mode.get(v.mode)?.kind === kind) ??
    venues[0]!;
  const leave = (go: () => void) => () => {
    paused = false;
    go();
  };
  $('tutRace').prepend(venueThumb(first('race')));
  $('tutDerby').prepend(venueThumb(first('derby')));
  $('tutRace').onclick = leave(() => startGame(first('race').id));
  $('tutDerby').onclick = leave(() => startGame(first('derby').id));
  $('tutMenu').onclick = leave(() => setScreen('menu'));
  $('toLesson').onclick = () => startLesson();
  $('tutYes').onclick = () => startLesson();
  $('tutNo').onclick = () => {
    lessonSeen();
    show('menu');
  };
  // ?lesson opens it (?lesson=3 at that step, ?lesson=ask shows the offer). A driven browser
  // (the capture scripts) and an address that asks for something else are never offered it.
  const lesson = params.get('lesson');
  const busy = ['start', 'random', 'dev', 'edit', 'room', 'career'].some((k) => params.has(k));
  if (lesson === 'ask' || (lesson === null && !busy && !navigator.webdriver && !location.hash))
    if (lesson === 'ask' || offerLesson(safeStore())) show('tutAsk');
  if (lesson !== null && lesson !== 'ask')
    startLesson(Math.max(0, Math.min(STEPS.length - 1, Number(lesson) || 0)));
  if (params.has('edit')) void tracksScreen.create();
  // a track somebody sent as a link: kept with your tracks, ready to race or to change
  const linked = linkedTrack(location.hash);
  if (linked) {
    history.replaceState(null, '', location.pathname + location.search);
    void unpackTrack(linked).then(async (r) => {
      if (!r.ok) {
        openTracks();
        tracksScreen.say(r.error);
        return;
      }
      // never over a track of your own that has since gone its own way
      const mine = await trackStore.get(r.track.id);
      const t =
        mine && !sameTrack(mine, r.track) ? { ...r.track, id: newTrackId(Math.random) } : r.track;
      await trackStore.put(t);
      openTracks();
      tracksScreen.say(`${t.name} came in from a link. RACE it, or EDIT it into your own.`);
    });
  }
  // friends: heard from as the game opens when there is anybody to hear from
  if (friendsLink.wanted) friendsLink.start();
  friendsBadge();
  if (params.has('friend')) openFriends(params.get('friend') ?? '');
  else if (params.has('friends')) openFriends();
  // a notification tapped while the game was open in another tab
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller)
    void worker().then(() =>
      navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
        const d = e.data as { type?: string; url?: string } | null;
        if (d?.type !== 'open' || !d.url) return;
        const q = new URL(d.url).searchParams;
        const room = q.get('room');
        if (room && /^[A-Z2-9]{6}$/.test(room) && screen !== 'game') joinRoom(room);
        else if (q.has('friends') && screen !== 'game') openFriends();
      }),
    );
  if (params.has('room')) openOnline(params.get('room') ?? '');
  // a reload (or a tab the phone threw out and brought back) mid-race goes back to its seat
  else if (savedRoom() && !st && !params.has('random') && !params.has('dev') && !params.has('edit'))
    openOnline(savedRoom()!);
  if (params.has('career')) {
    const race = params.get('career');
    if (race === 'final') startCareerRace();
    else if (race === 'cup' && loadCareer().cup) startCupRound();
    else openCareer();
  }
  Object.assign(window, {
    __dd: {
      renderer: rendererName,
      sound,
      /** The renderer, for scripts that switch its passes off to look at one. */
      scene,
      get session() {
        return session;
      },
      finish,
      get career() {
        return loadCareer();
      },
      /** The tournament in hand: the online room's, or the one from the RACE screen. */
      get tour() {
        return online.room?.tour ?? tour;
      },
      setCareer(k: Career) {
        saveCareer(k);
        if (screen === 'career') openCareer();
      },
      get atlas() {
        return scene instanceof PixelScene ? scene.atlasState : null;
      },
      get screen() {
        return screen;
      },
      dev,
      /** For scripts: hand car `i` of the running race the pickup `id`, as if it had opened it. */
      give(i: number, id: string) {
        const w = session?.world;
        const got = w?.content.pickup.get(id);
        return w && got ? grant(w, w.cars[i]!, got) : null;
      },
      /** The hitbox view for scripts: `hitboxes.mode = 'off' | 'boxes' | 'heights'`. */
      hitboxes,
      /** The driving lesson for scripts: `step` is the one that is on, `state` where its things are, `end()` jumps to its last card. */
      lesson: {
        get step() {
          return tutor.step;
        },
        get state() {
          return tutor.state;
        },
        end: endLesson,
      },
      /** For the fight bench (scripts/perf-fight.mjs): a blast in any race, and one frame drawn now. */
      blast: (x: number, y: number, power: number) => {
        if (session) rangeBlast(session.world, x, y, power);
      },
      draw: () => {
        if (session) scene.draw(session.world, session.fx, session.ground, session.cam, W, H, DPR);
      },
      /** What the screen shows: device px size, device px per art px as drawn, device px per CSS px. */
      view: () => ({ w: W, h: H, scale: shown, dpr: DPR }),
      /** Draw the race at k device px to an art px with no HUD, for pictures (null: as it was). */
      overview: (k: number | null) => {
        overview = k;
        // (a map is looked at from straight over every part of it: no depth)
        if (scene instanceof PixelScene) scene.plain = k !== null;
      },
      editor,
      /** The resolution for scripts: the steps this screen has, and `set(n)` to draw n steps down. */
      res: {
        steps: () => resSteps(devicePixelRatio || 1, Math.min(innerWidth, innerHeight)),
        set(drop: number) {
          resolution.mode = 'auto';
          resolution.dropped = drop;
          resize();
          showRes();
        },
      },
      tracks: trackStore,
      online,
      spectator,
      /**
       * The sky for scripts: `set('night')` (see SKIES; `now` skips the fade), `flat(true)` for the
       * old flat light, and `state` to read or set dark, wet and snow directly.
       */
      sky: {
        set: (name: string, now = true) => setSky(name, now),
        flat(on: boolean): void {
          if (scene instanceof PixelScene) scene.setFlat(on);
        },
        get state() {
          return scene instanceof PixelScene ? scene.sky : null;
        },
        get scene() {
          return scene instanceof PixelScene ? scene : null;
        },
        /** Strips still waiting for their lighting to be baked. */
        get baking() {
          return scene instanceof PixelScene ? scene.baking : 0;
        },
      },
      /**
       * The overdraw meter for scripts: `measure()` draws the current frame again with the counts
       * and returns them (averages per pixel); `heat(channel | null)` shows a heat map.
       */
      overdraw: {
        measure(): OverdrawStats | null {
          if (!(scene instanceof PixelScene) || !session) return null;
          scene.setMeter(true);
          scene.measureNext();
          scene.draw(session.world, session.fx, session.ground, session.cam, W, H);
          return scene.overdraw;
        },
        heat(ch: Channel | null): void {
          if (scene instanceof PixelScene) scene.setHeat(ch);
        },
        off(): void {
          if (scene instanceof PixelScene) scene.setMeter(false);
        },
        /** The world as last drawn, read from the canvas (RGBA rows, bottom first), to compare looks. */
        pixels(): Uint8Array | null {
          if (!(scene instanceof PixelScene) || !session) return null;
          scene.draw(session.world, session.fx, session.ground, session.cam, W, H);
          const out = new Uint8Array(W * H * 4);
          scene.gl.readPixels(0, 0, W, H, scene.gl.RGBA, scene.gl.UNSIGNED_BYTE, out);
          return out;
        },
      },
    },
  });
  requestAnimationFrame(frame);
}

boot();
