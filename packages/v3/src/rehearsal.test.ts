import { describe, expect, it } from 'vitest';
import { blankGame, party, thumb } from './game/testing';
import { Rehearsal } from './rehearsal';
import { Pool } from './work/pool';
import { Layout } from './world/layout';
import type { ArenaName } from './world/worlds';

const engine = import.meta.glob<string>('./engine/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** As much of a canvas and a graphics chip as the renderer asks for: every number has its name, and
 * all that is done with it does nothing. */
function screen(): HTMLCanvasElement {
  const gl: Record<string, unknown> = {};
  for (const [, name] of Object.values(engine).flatMap((s) => [...s.matchAll(/\bgl\.(\w+)/g)]))
    gl[name!] = /^[A-Z]/.test(name!) ? Object.keys(gl).length + 1 : (): null => null;
  gl['getParameter'] = (): number => 2048;
  return { width: 750, height: 290, getContext: () => gl } as unknown as HTMLCanvasElement;
}

/** All of it, as if there was all the time in the world. */
function plays(world: ArenaName, seconds: number, each: () => void = () => undefined): Rehearsal {
  const it = new Rehearsal(screen(), new Pool(), new Layout(world), 'bruiser', seconds);
  while (!it.done) {
    it.goes(performance.now() + 50);
    each();
  }
  return it;
}

/** So many seconds of a round with others, `also` being done all the while: what it comes to. */
function round(world: ArenaName, seconds: number, also?: () => void): number {
  const { game } = blankGame('wasp', undefined, world);
  game.lineUp(party(['bruiser', 'mule']));
  game.begin(1);
  game.race.clock = -0.5;
  for (let i = 0; i < seconds * 120; i++) {
    game.step([thumb(game, 0, i), thumb(game, 1, i)]);
    game.news.length = game.noises.length = 0;
    if (i % 24 === 0) also?.();
  }
  return game.print;
}

describe('a fight nobody sees', () => {
  it.each(['arena', 'gulch'] as const)('goes on to its end in the world %s', (world) => {
    const it = plays(world, 3);
    expect(it.fault).toBe(null);
  });

  it('is let be if anything goes wrong', () => {
    const none = { width: 1, height: 1, getContext: () => null } as unknown as HTMLCanvasElement;
    const it = new Rehearsal(none, new Pool(), new Layout('arena'), 'bruiser', 3);
    it.goes(performance.now() + 50);
    expect(it.fault).not.toBe(null);
    expect(it.done).toBe(true);
  });

  it('changes nothing about a round that goes on beside it', () => {
    const alone = round('arena', 5);
    const it = new Rehearsal(screen(), new Pool(), new Layout('arena'), 'tank', 60);
    const beside = round('arena', 5, () => it.goes(performance.now() + 40));
    expect(it.fault).toBe(null);
    expect(it.time).toBeGreaterThan(0.5);
    expect(beside).toBe(alone);
  });
});
