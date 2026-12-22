import { Renderer } from './engine/renderer';
import { showModels } from './stage';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const query = new URLSearchParams(location.search);
const r = new Renderer(canvas, { samples: Number(query.get('msaa') ?? 4) });

function fit(): void {
  const k = Math.min(devicePixelRatio || 1, 2) * Number(query.get('scale') ?? 1);
  canvas.width = Math.round(innerWidth * k);
  canvas.height = Math.round(innerHeight * k);
}
addEventListener('resize', fit);
fit();

const draw = showModels(r, query);
Object.assign(window, { v3: { r, draw } });
if (!query.has('still')) {
  const loop = (t: number): void => {
    draw(t / 1000);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
