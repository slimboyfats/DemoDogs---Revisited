import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUILD, named, outdated, type Desk } from './build';

const WEB = 'https://slimboyfats.github.io/DemoDogs---Revisited/v3';
const page = (build: string) => `<!doctype html>
  <link rel="stylesheet" crossorigin href="./assets/index-Cx81aIe_.css" />
  <script type="module" crossorigin src="./assets/index-${build}.js"></script>`;

/** A place that has this page now, and what the window remembers. */
function desk(read: Desk['read']): Desk {
  const kept = new Map<string, string>();
  return {
    read,
    tried: {
      getItem: (k) => kept.get(k) ?? null,
      setItem: (k, v) => void kept.set(k, v),
    },
  };
}

afterEach(() => vi.useRealTimers());

describe('which build of the game a page has', () => {
  it('is in the name of its script, and there is none at home', () => {
    expect(named(`${WEB}/assets/index-BSXqi9sV.js`)).toBe('BSXqi9sV');
    expect(named(page('a-_4Bc7Z'))).toBe('a-_4Bc7Z');
    expect(named('http://localhost:5174/src/net/build.ts?t=17')).toBe('');
    expect(named('')).toBe('');
    expect(BUILD).toBe('');
  });

  it('is an old one if there is another where it came from, and that is told once', async () => {
    const web = desk(() => Promise.resolve(page('newnewne')));
    expect(await outdated('newnewne', web)).toBe(false);
    expect(await outdated('oldoldol', web)).toBe(true);
    // it was loaded anew, and the old one came once more
    expect(await outdated('oldoldol', web)).toBe(false);
    // at home nobody asks
    expect(await outdated('', web)).toBe(false);
  });

  it('keeps nobody waiting who has no connection', async () => {
    expect(
      await outdated(
        'oldoldol',
        desk(() => Promise.reject(new Error('none'))),
      ),
    ).toBe(false);
    expect(
      await outdated(
        'oldoldol',
        desk(() => Promise.resolve('')),
      ),
    ).toBe(false);
    vi.useFakeTimers();
    const asked = outdated(
      'oldoldol',
      desk(() => new Promise<string>(() => {})),
    );
    await vi.advanceTimersByTimeAsync(3000);
    expect(await asked).toBe(false);
  });
});
