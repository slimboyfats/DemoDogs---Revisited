import { fileURLToPath } from 'node:url';
import { build, type Rolldown } from 'vite';
import { expect, it } from 'vitest';
import { builders } from './builders';

const root = fileURLToPath(new URL('.', import.meta.url));

it('calls what the builders make by one word, that is the same for as long as they are', async () => {
  const [one, two] = await Promise.all([builders(), builders()]);
  expect(one).toEqual(two);
  expect(one.made).toMatch(/^[0-9a-f]{12}$/);
  // they know it themselves, as they are who puts all of it away
  expect(one.script).toContain(one.made);
});

it('has them at work in a page that is one file before the page itself is read', async () => {
  const { output } = (await build({
    ...{ root, mode: 'one', logLevel: 'error', build: { write: false } },
  })) as Rolldown.RolldownOutput;
  const page = output.find((o) => o.fileName === 'index.html') as Rolldown.OutputAsset;
  const main = output.find((o) => o.type === 'chunk') as Rolldown.OutputChunk;
  const scripts = [...String(page.source).matchAll(/<script([^>]*)>(.*?)<\/script>/gs)];
  const { script, made } = await builders();
  const at = scripts.findIndex(([, about]) => about === ' type="text/plain" id="builders"');
  const inIt = scripts.slice(at, at + 2);
  // what is of no type is done there and then, while the page's own waits for the end of the page
  expect(inIt.map(([, about]) => about)).toEqual([' type="text/plain" id="builders"', '']);
  const [theirs, calls] = inIt.map(([, , says]) => says!);
  // a browser is to take none of it for the end of it
  expect(theirs).toBe(script.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--'));
  expect(calls).toContain(made);
  expect(calls).toMatch(/^var calledIn=/);
  expect(main.code).toContain('globalThis.calledIn');
  expect(main.code).not.toContain('new Worker(');
  expect(output.filter((o) => o.type === 'chunk')).toHaveLength(1);
});
