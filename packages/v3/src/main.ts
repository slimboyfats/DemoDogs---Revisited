import { Renderer } from './engine/renderer';
import { SpeedTest } from './speed';
import { showModels } from './stage';
import { LAP, showBend } from './world/drive';

const loading = document.querySelector<HTMLElement>('#loading')!;

/** Say on the screen what went wrong: a phone has no console to look in. */
function sorry(what: string): void {
  loading.textContent = what;
  document.body.append(loading);
}
addEventListener('error', (e) => sorry(e.message));
addEventListener('unhandledrejection', (e) => sorry(String(e.reason)));

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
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

const still = query.has('still');

async function start(): Promise<void> {
  const draw = query.has('show')
    ? showModels(r, query)
    : await showBend(r, query, async (done) => {
        loading.style.setProperty('--done', String(done));
        // let the page show it
        if (!still) await new Promise((next) => setTimeout(next, 0));
      });
  loading.remove();
  Object.assign(window, { v3: { r, draw } });
  if (still) return;
  const panel = document.querySelector<HTMLElement>('#panel')!;
  const test = query.has('show')
    ? null
    : new SpeedTest(LAP, r.chip, (s) => {
        scale = s;
        return fit();
      });
  panel.hidden = !test;
  let first = 0;
  const loop = (t: number): void => {
    first ||= t;
    test?.frame(t);
    draw((t - first) / 1000);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

void start();
