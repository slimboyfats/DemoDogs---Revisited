import { Renderer } from './engine/renderer';
import { DT, Game, type Kind } from './game/game';
import { Rival } from './game/rival';
import type { Controls } from './game/vehicle';
import { BUTTONS, Hands, type Button } from './input/hands';
import { SpeedTest, Steady } from './speed';
import { showModels } from './stage';
import { Pool } from './work/pool';
import Builder from './work/builder?worker&inline';

const $ = <T extends HTMLElement = HTMLElement>(q: string): T => document.querySelector<T>(q)!;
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

async function play(): Promise<void> {
  const game = new Game(r, builders(), (query.get('ride') ?? 'car') as Kind);
  let zoom = Number(query.get('zoom') ?? 1);
  const view = (): ReturnType<Game['camera']> => game.camera(canvas.width / canvas.height, zoom);
  if (query.has('auto')) game.autopilot = new Rival(9, 1, true);
  if (still) {
    let now = 0;
    const draw = (t: number, controls?: Partial<Controls>): void => {
      for (; now < t; now += DT) game.step({ ...hands.read(), ...controls });
      game.draw(view());
    };
    Object.assign(window, { v3: { r, game, draw } });
    loading.remove();
    return;
  }
  while (game.world.land.ready < 1 || !loading.style.getPropertyValue('--done')) {
    game.prepare(view());
    loading.style.setProperty('--done', String(game.world.land.ready));
    await shown();
  }
  loading.remove();
  $('#hud').hidden = false;

  const settings = $('#settings');
  const sharp = $<HTMLInputElement>('#sharp');
  const test = new SpeedTest(
    $('#speed'),
    r.chip,
    (s) => {
      scale = s;
      sharp.value = String(s * 100);
      return fit();
    },
    (on) => {
      game.autopilot = on ? new Rival(9, 1, true) : null;
      if (!on) steady = new Steady(scale);
    },
  );
  // until the driver sets the sharpness by hand it looks after itself
  let steady: Steady | null = query.has('scale') ? null : new Steady(scale);
  sharp.value = String(scale * 100);
  sharp.addEventListener('input', () => {
    scale = Number(sharp.value) / 100;
    steady = null;
    fit();
    game.draw(view());
  });
  const far = $<HTMLInputElement>('#zoom');
  far.value = String(zoom * 100);
  far.addEventListener('input', () => {
    zoom = Number(far.value) / 100;
    game.draw(view());
  });
  for (const b of ['#gear', '#on'])
    $(b).addEventListener('click', () => {
      settings.hidden = !settings.hidden;
      hands.drop();
    });
  $('#test').addEventListener('click', () => {
    settings.hidden = true;
    test.start();
  });
  $('#tow').addEventListener('click', () => {
    settings.hidden = true;
    game.tow();
  });
  $('#speed').addEventListener('click', () => {
    if (!test.running) $('#speed').hidden = true;
  });
  for (const b of document.querySelectorAll<HTMLElement>('[data-ride]'))
    b.addEventListener('click', () => {
      settings.hidden = true;
      game.ride(b.dataset.ride as Kind);
    });
  Object.assign(window, { v3: { r, game } });

  const score = $('#score');
  const rate = $('#rate');
  const shows = { score: -1, fps: -1 };
  let last = 0;
  let owed = 0;
  const loop = (t: number): void => {
    requestAnimationFrame(loop);
    const paused = !settings.hidden;
    const change = last && !paused && !test.running ? steady?.frame(t - last) : null;
    if (change) {
      scale = change;
      sharp.value = String(scale * 100);
      fit();
    }
    // a page that was away does not catch up
    owed = Math.min(owed + (last ? (t - last) / 1000 : DT), DT * 7);
    last = t;
    // to the nearest step, so that a screen that keeps time shows as many each frame
    const n = Math.max(0, Math.round(owed / DT));
    owed -= n * DT;
    test.frame(t);
    if (paused) return;
    const c = hands.read();
    for (let i = 0; i < n; i++) game.step(c);
    game.draw(view());
    if (game.felt > 0.05) {
      navigator.vibrate?.(Math.round(12 + game.felt * 60));
      game.felt = 0;
    }
    gauges(game);
    if (shows.score !== game.score) score.textContent = String((shows.score = game.score));
    if (shows.fps !== test.fps) rate.textContent = `${(shows.fps = test.fps)}`;
  };
  requestAnimationFrame(loop);
}

const buttons = Object.fromEntries(BUTTONS.map((b) => [b, $(`#${b}`)])) as Record<
  Button,
  HTMLElement
>;
const hands = new Hands($('#pad'), $('#stick'), buttons, Math.sin((48 * Math.PI) / 180));

/** How full the boost is and how far the next rocket, on their own buttons; a gun gone is crossed. */
function gauges({ me }: Game): void {
  const full = (b: Button, much: number): void =>
    buttons[b].style.setProperty('--full', much.toFixed(2));
  full('boost', me.boost);
  full('big', 1 - Math.max(0, me.reload) / me.spec.big.every);
  buttons.fire.classList.toggle('gone', !me.has(me.spec.gun.part));
  buttons.big.classList.toggle('gone', !me.has(me.spec.big.part));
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
