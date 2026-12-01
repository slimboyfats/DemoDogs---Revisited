import { describe, expect, it } from 'vitest';
import { gauges } from './stand';

const mutt = { speed: 1, accel: 1, grip: 1, armor: 1, mass: 1 };

describe('the gauges on the car stand', () => {
  it('lights a stock car by its own numbers, never empty and never past full', () => {
    const g = gauges(mutt);
    for (const v of Object.values(g)) {
      expect(v).toBeGreaterThanOrEqual(10);
      expect(v).toBeLessThanOrEqual(100);
    }
    expect(gauges({ ...mutt, speed: 9 }).speed).toBe(100);
    expect(gauges({ ...mutt, speed: 0 }).speed).toBe(10);
  });

  it('shows what is bought: each upgrade lights its own gauges and no other', () => {
    const stock = gauges(mutt);
    const engine = gauges(mutt, { engine: 2, tyres: 0, armor: 0 });
    expect(engine.speed).toBeGreaterThan(stock.speed);
    expect(engine.accel).toBeGreaterThan(stock.accel);
    expect(engine.grip).toBe(stock.grip);
    const tyres = gauges(mutt, { engine: 0, tyres: 3, armor: 0 });
    expect(tyres.grip).toBeGreaterThan(stock.grip);
    expect(tyres.speed).toBe(stock.speed);
    expect(gauges(mutt, { engine: 0, tyres: 0, armor: 1 }).armor).toBeGreaterThan(stock.armor);
  });
});
