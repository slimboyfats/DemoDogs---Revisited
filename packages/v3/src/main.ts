import { Renderer } from './engine/renderer';
import { DT, Game } from './game/game';
import { MAKES, type Make } from './game/garage';
import { Rival } from './game/rival';
import type { Controls } from './game/vehicle';
import { BUTTONS, Hands, type Button } from './input/hands';
import { SpeedTest, Steady } from './speed';
import { showModels } from './stage';
import { Sound } from './sound/sound';
import { wav } from './sound/tape';
import { Board } from './ui/board';
import { $, shows } from './ui/dom';
import { Hud } from './ui/hud';
import { keep, kept } from './ui/keep';
import { Picker } from './ui/picker';
import { Pool } from './work/pool';
import Builder from './work/builder?worker&inline';

const loading = $('#loading');

/** Say on the screen what went wrong: a phone has no console to look in. */
function sorry(what: string): void {
  loading.textContent = what;
  document.body.append(loading);
}
addEventListener('error', (e) => sorry(e.message));
addEventListener('unhandledrejection', (e) => sorry(String(e.reason)));

const canvas = $<HTMLCanvasElement>('#view');
canvas.addEventListener('webglcontextlost', () =>
  sorry('The phone ran out of room for the picture'),
);
const query = new URLSearchParams(location.search);
const r = new Renderer(canvas, { samples: Number(query.get('msaa') ?? 4) });
let scale = Number(query.get('scale') ?? 1);

function fit(): { w: number; h: number } {
  const k = Math.min(devicePixelRatio || 1, 2) * scale;
  canvas.width = Math.round(innerWidth * k);
  canvas.height = Math.round(innerHeight * k);
  return { w: canvas.width, h: canvas.height };
}
addEventListener('resize', fit);
fit();

/** Leave the clock to a script: `window.v3.draw(t)`. */
const still = query.has('still');
/** Let the driver's own vehicle be driven by one who knows how. */
const auto = (): Rival => new Rival(9, { fierce: 0.7, rough: 0.5, sharp: 0.8 });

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
const hands = new Hands($('#pad'), $('#stick'), buttons, Math.sin((48 * Math.PI) / 180));

async function play(): Promise<void> {
  const set = kept();
  const asked = query.get('ride') ?? set.make;
  const ride = MAKES.find((m) => m === asked) ?? 'bruiser';
  const laps = Number(query.get('laps') ?? set.laps);
  const game = new Game(r, builders(), ride);
  let zoom = Number(query.get('zoom') ?? set.zoom / 100);
  const view = (): ReturnType<Game['view']['camera']> =>
    game.view.camera(canvas.width / canvas.height, zoom);
  if (still) {
    // `?pick` stays with the picking of a vehicle, else the race is on
    if (!query.has('pick')) {
      game.begin(laps);
      game.view.jump();
      if (query.has('auto')) game.autopilot = auto();
    }
    let now = 0;
    // `?tape=20`: that many seconds of sound are taken down as the game goes
    const long = Number(query.get('tape') ?? 0);
    const tape = long ? new OfflineAudioContext(2, long * 44100, 44100) : null;
    const sound = tape && new Sound(tape);
    const draw = (t: number, controls?: Partial<Controls>): void => {
      for (let i = 0; now < t; now += DT, i++) {
        game.step({ ...hands.read(), ...controls });
        if (!sound) continue;
        sound.at(now);
        sound.hear(game.noises, game.me);
        if (i % 2 === 0) sound.engines(game, game.me);
      }
      game.noises.length = 0;
      game.draw(view());
      over?.say(game.news);
      over?.draw();
      const { time } = game.mark;
      if (!over || time === null || game.race.clock < time + 2.6) return;
      racing(false);
      end.draw();
    };
    // `?hud` puts the display over the picture as well
    const over = query.has('hud') ? new Hud(game, buttons) : null;
    const end = new Board(
      game,
      () => undefined,
      () => undefined,
    );
    const racing = (on: boolean): void => {
      $('#hud').hidden = $('#gear').hidden = !on;
    };
    if (over) racing(true);
    const heard = async (): Promise<string> => (tape ? wav(await tape.startRendering()) : '');
    Object.assign(window, { v3: { r, game, draw, heard } });
    loading.remove();
    return;
  }
  while (game.world.land.ready < 1 || !loading.style.getPropertyValue('--done')) {
    game.prepare(view());
    loading.style.setProperty('--done', String(game.world.land.ready));
    await shown();
  }
  loading.remove();

  // ---- the screens: picking a vehicle, racing, and the results over the end of the race

  const hud = new Hud(game, buttons);
  const settings = $('#settings');
  const pick = (make: Make = game.me.name): void => {
    settings.hidden = true;
    board.close();
    $('#hud').hidden = true;
    $('#gear').hidden = true;
    picker.open = true;
    game.lineUp(make);
  };
  const race = (make: Make, laps: number): void => {
    Object.assign(set, { make, laps });
    keep(set);
    settings.hidden = true;
    picker.open = false;
    board.close();
    hud.clear();
    hands.drop();
    $('#hud').hidden = false;
    $('#gear').hidden = false;
    // what was fought over is made good; a grid that has not moved is as it should be
    if (!game.waiting || game.me.name !== make) game.lineUp(make);
    game.begin(laps);
    if (query.has('auto')) game.autopilot = auto();
  };
  const again = (): void => race(game.me.name, game.race.laps);
  const board = new Board(game, again, () => pick());
  const picker = new Picker(ride, laps, (m) => game.lineUp(m), race);
  if (query.has('auto')) race(ride, laps);
  else pick(ride);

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
    if (document.hidden) void speaker?.suspend();
    else if (speaker) wake();
  });

  // ---- the settings

  const slide = (id: string, first: number, put: (v: number) => void): HTMLInputElement => {
    const s = $<HTMLInputElement>(id);
    s.value = String(first);
    s.addEventListener('input', () => {
      put(Number(s.value));
      keep(set);
      game.draw(view());
    });
    return s;
  };
  const sharp = slide('#sharp', scale * 100, (v) => {
    scale = v / 100;
    steady = null;
    fit();
  });
  slide('#zoom', zoom * 100, (v) => (zoom = (set.zoom = v) / 100));
  slide('#loud', set.loud, (v) => {
    set.loud = v;
    if (sound) sound.loud = v / 100;
  });
  const good = (v: number): void => {
    game.rivals = (set.rivals = v) / 100;
    $('#rivals + b').textContent =
      v < 92 ? 'EASY' : v < 104 ? 'NORMAL' : v < 111 ? 'HARD' : 'FIERCE';
  };
  slide('#rivals', set.rivals, good);
  good(set.rivals);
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
  press('#tow', () => game.tow());
  press('#over', again);
  press('#quit', () => pick());
  press('#test', () => {
    again();
    test.start();
  });
  const test = new SpeedTest(
    $('#speed'),
    r.chip,
    (s) => {
      scale = s;
      sharp.value = String(s * 100);
      return fit();
    },
    (on) => {
      game.autopilot = on ? auto() : null;
      if (!on) steady = new Steady(scale);
    },
  );
  $('#speed').addEventListener('click', () => {
    if (!test.running) $('#speed').hidden = true;
  });
  // until the driver sets the sharpness by hand it looks after itself
  let steady: Steady | null = query.has('scale') ? null : new Steady(scale);
  Object.assign(window, { v3: { r, game } });

  // ---- frame after frame

  const rate = shows<number>((n) => {
    $('#rate').textContent = `${n} a second`;
  });
  let last = 0;
  let owed = 0;
  /** Seconds since the driver came home. */
  let home = 0;
  const loop = (t: number): void => {
    requestAnimationFrame(loop);
    const paused = !settings.hidden;
    const took = last ? (t - last) / 1000 : DT;
    const change = last && !paused && !test.running ? steady?.frame(t - last) : null;
    if (change) {
      scale = change;
      sharp.value = String(scale * 100);
      fit();
    }
    // a page that was away does not catch up
    owed = Math.min(owed + took, DT * 7);
    last = t;
    // to the nearest step, so that a screen that keeps time shows as many each frame
    const n = Math.max(0, Math.round(owed / DT));
    owed -= n * DT;
    test.frame(t);
    if (paused) {
      sound?.quiet();
      rate(test.fps);
      return;
    }
    const c = hands.read();
    for (let i = 0; i < n; i++) game.step(c);
    game.draw(view());
    if (game.felt > 0.05) {
      navigator.vibrate?.(Math.round(12 + game.felt * 60));
      game.felt = 0;
    }
    if (game.waiting) {
      game.noises.length = 0;
      sound?.quiet();
      return;
    }
    sound?.hear(game.noises, game.me);
    game.noises.length = 0;
    sound?.engines(game, game.me);
    hud.say(game.news);
    hud.draw();
    home = game.mark.time === null ? 0 : home + took;
    if (home <= 2.6) return;
    $('#hud').hidden = true;
    $('#gear').hidden = true;
    board.draw();
  };
  requestAnimationFrame(loop);
}

if (query.has('show')) {
  const draw = showModels(r, query);
  loading.remove();
  Object.assign(window, { v3: { r, draw } });
  const loop = (t: number): void => {
    draw(t / 1000);
    requestAnimationFrame(loop);
  };
  if (!still) requestAnimationFrame(loop);
} else void play();
