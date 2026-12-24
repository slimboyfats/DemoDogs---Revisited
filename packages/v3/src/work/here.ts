/** What a builder says when it is there. */
export const HERE = 'here';

// it does so before it has read the rest of the game
if ('importScripts' in globalThis) (globalThis as unknown as Worker).postMessage(HERE);
