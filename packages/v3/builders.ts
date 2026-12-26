import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build, type HtmlTagDescriptor, type Plugin, type Rolldown } from 'vite';
import { numbers } from './numbers';
import { unlists } from './unlisted';

/**
 * How a page comes by its builders (src/work/crew.ts, `import Builder from 'virtual:builder'`). They have
 * most of the game to read too, so whichever way it is: they are sent for long before the page has the rest
 * of it.
 */

const BUILDER = '/src/work/builder.ts';
const CREW = '/src/work/crew.ts';
const VIRTUAL = 'virtual:builder';

const root = fileURLToPath(new URL('.', import.meta.url));

/** One script of the game with all that it is made of, in one piece. */
async function alone(
  entry: string,
  made: string,
  name?: string,
  plugins: Plugin[] = [],
): Promise<string> {
  const { output } = (await build({
    ...{ root, configFile: false, publicDir: false, logLevel: 'error' },
    define: { MADE: JSON.stringify(made) },
    plugins: [...plugins, unlists(), numbers()],
    build: {
      ...{ target: 'es2022', write: false, modulePreload: false },
      rolldownOptions: {
        input: `${root}${entry}`,
        ...(name && { preserveEntrySignatures: 'strict' }),
        output: { format: 'iife', ...(name && { name }) },
      },
    },
  })) as Rolldown.RolldownOutput;
  return output[0].code;
}

/** What stands in the builders' script for the word that is made out of it. */
const WORD = '@made@';

/** The builders' script, and that as one short word: whatever they make comes out the same for as long as
 * their script does, so what a phone has put away is of use until then (src/work/cellar.ts), however much
 * else is new in the game. */
export async function builders(): Promise<{ readonly script: string; readonly made: string }> {
  const script = await alone(BUILDER, WORD);
  const made = createHash('sha1').update(script).digest('hex').slice(0, 12);
  return { script: script.replaceAll(WORD, made), made };
}

/** At home they are read as they are. */
export const atHome = (): Plugin => ({
  name: 'builders',
  resolveId: (id) => (id === VIRTUAL ? `\0${id}` : null),
  load: (id) => (id === `\0${VIRTUAL}` ? `export { default } from '${BUILDER}?worker';` : null),
});

/** On the web their script lies beside the page's and shares with it all that both are made of, so a phone
 * loads that once; and the few lines that send for them are a script of their own, that the page has long
 * before the rest of the game. */
export const onTheWeb = (): Plugin => ({
  name: 'builders',
  resolveId: (id) => (id === VIRTUAL ? `\0${id}` : null),
  load(id) {
    if (id !== `\0${VIRTUAL}`) return null;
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

/** Where their script stands in a page that is all one file, and what the page knows them by. */
const STANDS = 'builders';
const CALLED = 'calledIn';

/** A script as it may stand in a page: nothing in it looks like the end of it. */
const inside = (script: string): string =>
  script.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');

/** A page that is all one file (`vite build --mode one`) has them within it, before its own script: that is
 * read only once all of the page is there, and by then they are at work. */
export const inOne = (script: string, made: string): Plugin => ({
  name: 'builders',
  load: (id) => (id.endsWith(CREW) ? `export const { crew, heard } = globalThis.${CALLED};` : null),
  transformIndexHtml: {
    order: 'post',
    async handler() {
      const calls = await alone(CREW, made, CALLED, [
        {
          name: 'in-the-page',
          resolveId: (id) => (id === VIRTUAL ? `\0${id}` : null),
          load: (id) =>
            id === `\0${VIRTUAL}`
              ? `const type = 'text/javascript;charset=utf-8';
              const script = document.getElementById('${STANDS}').textContent;
              const at = URL.createObjectURL(new Blob([script], { type }));
              export default function (o) {
                try {
                  return new Worker(at, o);
                } catch {
                  return new Worker(\`data:\${type},\${encodeURIComponent(script)}\`, o);
                }
              }`
              : null,
        },
      ]);
      const put = (children: string, attrs = {}): HtmlTagDescriptor => ({
        ...{ tag: 'script', attrs, children: inside(children), injectTo: 'body' },
      });
      return [put(script, { type: 'text/plain', id: STANDS }), put(calls)];
    },
  },
});
