import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin, type Rolldown } from 'vite';
import { numbers } from './numbers';
import { unlists } from './unlisted';

// With `/?hall` a page at home meets others by the server at home (`pnpm signal`), through its own
// address, so that a phone in the same network needs only the one.
const proxy = {
  '/hall': { target: process.env.SIGNAL_TARGET ?? 'http://127.0.0.1:8787', ws: true },
};

/** All that the game is made of as one short word: what the builders made and put away on a phone is
 * of use for as long as that is the same (src/work/cellar.ts). */
const made = (): string => {
  const all = createHash('sha1');
  const src = new URL('src/', import.meta.url);
  for (const file of readdirSync(src, { recursive: true }).map(String).sort())
    if (/(?<!\.test)\.ts$/.test(file)) all.update(file).update(readFileSync(new URL(file, src)));
  return all.digest('hex').slice(0, 12);
};

const BUILDER = '/src/work/builder.ts';
const CREW = '/src/work/crew.ts';

/**
 * How a page comes by its builders (`import Builder from 'virtual:builder'` in src/work/crew.ts). On
 * the web their script lies beside the page's and shares with it all that both are made of, so a phone
 * loads that once; and the few lines that send for them are a script of their own, that the page has
 * long before the rest of the game. A page that is all one file (`vite build --mode one`) has them
 * within it, and at home they are read as they are.
 */
const builders = (web: boolean, one: boolean): Plugin => ({
  name: 'builders',
  resolveId: (id) => (id === 'virtual:builder' ? `\0${id}` : null),
  load(id) {
    if (id !== '\0virtual:builder') return null;
    if (!web) return `export { default } from '${BUILDER}?worker${one ? '&inline' : ''}';`;
    const script = this.emitFile({
      type: 'chunk',
      id: BUILDER,
      name: 'builder',
      preserveSignature: 'allow-extension',
    });
    return `export default function (o) {
      return new Worker(import.meta.ROLLUP_FILE_URL_${script}, { ...o, type: 'module' });
    }`;
  },
  buildStart() {
    if (web)
      this.emitFile({
        type: 'chunk',
        id: CREW,
        name: 'crew',
        preserveSignature: 'allow-extension',
      });
  },
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      if (!web) return [];
      const entry = (name: string): Rolldown.OutputChunk =>
        Object.values(bundle!).find(
          (c): c is Rolldown.OutputChunk => c.type === 'chunk' && c.isEntry && c.name === name,
        )!;
      const crew = entry('crew');
      const builder = entry('builder');
      // a line that brings one thing after another brings first what the builders are waiting for
      const first = [crew, builder].flatMap((c) => [c.fileName, ...c.imports]);
      const links = [...new Set(first)].map((file) => ({
        tag: 'link',
        attrs: { rel: 'modulepreload', crossorigin: true, href: `./${file}` },
      }));
      const calls = {
        tag: 'script',
        attrs: { type: 'module', crossorigin: true, async: true, src: `./${crew.fileName}` },
      };
      const once = (l: string): boolean =>
        !/rel="modulepreload"/.test(l) || !first.some((file) => l.includes(file));
      const tags = [calls, ...links].map((t) => ({ ...t, injectTo: 'head-prepend' as const }));
      return { html: html.split('\n').filter(once).join('\n'), tags };
    },
  },
});

export default defineConfig(({ command, mode }) => ({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0 },
  plugins: [builders(command === 'build' && mode !== 'one', mode === 'one'), unlists(), numbers()],
  // (at home it changes all the time, so nothing is put away there)
  define: command === 'build' ? { MADE: JSON.stringify(made()) } : {},
  server: { host: true, proxy },
  preview: { host: true, proxy },
}));
