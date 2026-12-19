import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { saturationPressure, saturationTemp } from '../src/lib/pt.js';
import { subcool, superheat } from '../src/lib/calc.js';
import { findSuspiciousRows } from '../src/lib/check-table.js';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../data/pt/${f}`, import.meta.url)));
const tables = fs.readdirSync(new URL('../data/pt/', import.meta.url)).map(load);
const get = (id) => tables.find((t) => t.refrigerant === id);

describe('pressure to saturation temperature, values printed by Arkema', () => {
  it('R-410A 118.8 psig is 40F', () => expect(saturationTemp(get('R-410A'), 118.8, 'dew')).toBeCloseTo(40));
  it('R-22 226.4 psig is 110F', () => expect(saturationTemp(get('R-22'), 226.4, 'bubble')).toBeCloseTo(110));
  it('R-134a 35.0 psig is 40F', () => expect(saturationTemp(get('R-134a'), 35, 'dew')).toBeCloseTo(40));
  it('R-32 121.0 psig is 40F', () => expect(saturationTemp(get('R-32'), 121, 'dew')).toBeCloseTo(40));
  it('R-404A 173.4 psig vapor is 80F, but 175.4 psig liquid is 80F', () => {
    expect(saturationTemp(get('R-404A'), 173.4, 'dew')).toBeCloseTo(80);
    expect(saturationTemp(get('R-404A'), 175.4, 'bubble')).toBeCloseTo(80);
  });
  it('R-454B 107.0 psig vapor is 40F, but 112.0 psig liquid is 40F', () => {
    expect(saturationTemp(get('R-454B'), 107, 'dew')).toBeCloseTo(40);
    expect(saturationTemp(get('R-454B'), 112, 'bubble')).toBeCloseTo(40);
  });
  it('R-407C 63.2 psig vapor is 40F, but 80.2 psig liquid is 40F', () => {
    expect(saturationTemp(get('R-407C'), 63.2, 'dew')).toBeCloseTo(40);
    expect(saturationTemp(get('R-407C'), 80.2, 'bubble')).toBeCloseTo(40);
  });
  it('halfway: R-410A 124.7 psig sits between 118.8 (40F) and 130.6 (45F), so 42.5F', () =>
    expect(saturationTemp(get('R-410A'), 124.7, 'dew')).toBeCloseTo(42.5));
  it('off the chart gives no answer', () => {
    expect(saturationTemp(get('R-410A'), 900, 'dew')).toBeNull();
    expect(saturationTemp(get('R-410A'), -5, 'dew')).toBeNull();
    expect(saturationTemp(get('R-410A'), null, 'dew')).toBeNull();
  });
});

describe('temperature to pressure, values printed by Arkema', () => {
  it('R-410A 110F is 366.4 psig', () => expect(saturationPressure(get('R-410A'), 110, 'bubble')).toBeCloseTo(366.4));
  it('R-22 40F is 68.6 psig', () => expect(saturationPressure(get('R-22'), 40, 'dew')).toBeCloseTo(68.6));
  it('R-404A 100F is 236.8 liquid and 234.6 vapor', () => {
    expect(saturationPressure(get('R-404A'), 100, 'bubble')).toBeCloseTo(236.8);
    expect(saturationPressure(get('R-404A'), 100, 'dew')).toBeCloseTo(234.6);
  });
});

describe('whole system: superheat and subcool use different saturation temps', () => {
  const run = (id, suction, suctionLine, head, liquidLine) => [
    superheat(suctionLine, saturationTemp(get(id), suction, 'dew')),
    subcool(saturationTemp(get(id), head, 'bubble'), liquidLine),
  ];
  it('R-410A 118.8 / 55F and 366.4 / 100F gives 15 superheat, 10 subcool', () =>
    expect(run('R-410A', 118.8, 55, 366.4, 100)).toEqual([15, 10]));
  it('R-22 68.6 / 52F and 226.4 / 98F gives 12 superheat, 12 subcool', () =>
    expect(run('R-22', 68.6, 52, 226.4, 98)).toEqual([12, 12]));
  it('R-404A 55.3 / 30F and 236.8 / 92F: 10 superheat, 8 subcool', () =>
    expect(run('R-404A', 55.3, 30, 236.8, 92)).toEqual([10, 8]));
  it('R-454B 107.0 / 52F and 345.9 / 100F gives 12 superheat, 10 subcool', () =>
    expect(run('R-454B', 107, 52, 345.9, 100)).toEqual([12, 10]));
  it('R-407C 63.2 / 50F and 260.3 / 101F gives 10 superheat, 9 subcool', () =>
    expect(run('R-407C', 63.2, 50, 260.3, 101)).toEqual([10, 9]));
});

describe('every PT file', () => {
  it('there are seven tables', () => expect(tables).toHaveLength(7));
  for (const t of tables) {
    it(`${t.refrigerant} names its source, date and verified flag`, () => {
      expect(t.source.name).toBeTruthy();
      expect(t.source.url).toMatch(/^https:/);
      expect(t.retrievedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(typeof t.verified).toBe('boolean');
      expect(t.unit).toBe('psig');
    });
    it(`${t.refrigerant} is smooth, and liquid pressure is never below vapor`, () => {
      expect(findSuspiciousRows(t.rows, 'bubble')).toEqual([]);
      expect(findSuspiciousRows(t.rows, 'dew')).toEqual([]);
      for (const r of t.rows) expect(r.bubble).toBeGreaterThanOrEqual(r.dew);
    });
  }
});

describe('the table checker catches bad rows', () => {
  it('flags the old R-404A row, 160.1 psig at 80F', () => {
    const old = [{ t: 70, dew: 147 }, { t: 80, dew: 160.1 }, { t: 90, dew: 202 }];
    expect(findSuspiciousRows(old, 'dew')).toEqual(['80F is -6.9% off its neighbors']);
  });
});
