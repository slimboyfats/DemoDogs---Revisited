import { beforeAll, describe, expect, it } from 'vitest';
import type { Solid } from '../world/solid';
import { alone, type Stage } from './testing';
import { idle, type Vehicle } from './vehicle';

/** What one of those that nobody drives is at, as it keeps that to itself. */
interface Mindful {
  goal: { kind: string; s?: Solid } | null;
  next: number;
}

describe('those that nobody drives in an arena', () => {
  let stage: Stage;
  let foe: Vehicle;
  let mind: Mindful;
  let net: Solid;
  beforeAll(() => {
    stage = alone('bruiser', 'lake');
    const { game } = stage;
    foe = game.vehicles.find((v) => v.team !== game.me.team && v.name !== 'mech')!;
    const { drivers } = game as unknown as { drivers: Mindful[] };
    mind = drivers[game.vehicles.indexOf(foe)]!;
    game.world.near(0, 0, 4000, (s) => {
      if (s.model.name === 'ice-goal' && s.x < 0) net = s;
    });
  });
  /** So many seconds with nobody else about, and what it does in them. */
  const goes = (seconds: number, does: () => void): void => {
    const { game } = stage;
    for (let i = 0; i < seconds * 104; i++) {
      for (const [k, v] of game.vehicles.entries())
        if (v !== foe) Object.assign(v, { x: 900 + k * 90, y: 2230, vx: 0, vy: 0, safe: 1 });
      game.step(idle());
      does();
    }
  };
  const off = (): number => Math.hypot(foe.x - net.x, foe.y - net.y);

  it('drives on through what is hollow, and does not go round and round in it', () => {
    stage.put(foe, net.x + 420, net.y, Math.PI, 380);
    foe.z = 0;
    mind.goal = { kind: 'thing', s: net };
    mind.next = stage.game.time + 0.3;
    let [least, inside, long] = [Infinity, 0, 0];
    goes(7, () => {
      least = Math.min(least, off());
      inside = off() < 90 ? inside + 1 / 104 : 0;
      long = Math.max(long, inside);
    });
    // it was there, and never for long
    expect(least).toBeLessThan(60);
    expect(long).toBeLessThan(2);
  });

  it('leaves alone for a while what it has got nothing out of', () => {
    const { game } = stage;
    const at = (): boolean => mind.goal?.kind === 'thing' && mind.goal.s === net;
    let mine = 0;
    // kept right beside it, it has had enough after some seconds
    goes(3.4, () => {
      stage.put(foe, net.x + 120, net.y, 0);
      foe.z = 0;
      if (mine < 0.1) [mind.goal, mind.next] = [{ kind: 'thing', s: net }, game.time + 3];
      mine += 1 / 104;
    });
    expect(at()).toBe(false);
    let again = false;
    goes(8, () => {
      again ||= at();
    });
    expect(again).toBe(false);
  });
});
