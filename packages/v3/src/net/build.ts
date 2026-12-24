/** Which build of the game a text names: its script is called by eight letters that are others for
 * each. Nothing if it names none, as at home, or on a page that has the script within it. */
export const named = (text: string): string => /\/index-([\w-]{8})\.js/.exec(text)?.[1] ?? '';

/** The one of this page. Only pages of one build work out the same race. */
export const BUILD = named(import.meta.url);

/** Milliseconds to find that out in: without an answer one goes on with what one has. */
const PATIENCE = 2500;
const TRIED = 'demodogs.v3.build';

/** Where a page can be read, and what is remembered for as long as its window is open. */
export interface Desk {
  read(): Promise<string>;
  readonly tried: Pick<Storage, 'getItem' | 'setItem'>;
}

const desk: Desk = {
  read: async () => {
    const answer = await fetch(location.pathname, { cache: 'no-store' });
    return answer.ok ? answer.text() : '';
  },
  get tried() {
    return sessionStorage;
  },
};

/** Whether there is another build by now where this page came from: it was open for days, or the phone
 * had kept it. It is to be loaded anew then, but only once for each build, as what comes may be the
 * old one again. */
export async function outdated(build = BUILD, { read, ...on }: Desk = desk): Promise<boolean> {
  if (!build) return false;
  try {
    const late = new Promise<string>((is) => setTimeout(() => is(''), PATIENCE));
    const now = named(await Promise.race([read(), late]));
    if (!now || now === build || on.tried.getItem(TRIED) === now) return false;
    on.tried.setItem(TRIED, now);
    return true;
  } catch {
    // no connection, or a page that may keep nothing
    return false;
  }
}
