import { Renderer } from './engine/renderer';
import { SpeedTest } from './speed';
import { showModels } from './stage';
import { LAP, showBend } from './world/drive';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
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

const loading = document.querySelector<HTMLElement>('#loading')!;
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
    : new SpeedTest(LAP, (s) => {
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

start().catch((e: unknown) => {
  loading.textContent = e instanceof Error ? e.message : String(e);
  throw e;
});
