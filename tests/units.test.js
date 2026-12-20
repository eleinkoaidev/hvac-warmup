import { describe, expect, it } from 'vitest';
import { exportUnits, importUnits, shareFileName } from '../src/lib/units.js';
import { fitWithin } from '../src/lib/photo.js';

const reading = {
  date: '2026-12-19T10:05:00.000Z', refrigerant: 'R-410A', suctionPsig: 118.8, suctionLine: 55,
  headPsig: 366.4, liquidLine: 100, superheat: 15, subcool: 10,
};
const unit = (id, extra = {}) => ({
  id, date: '2026-12-19T10:00:00.000Z', nickname: 'Test house', notes: 'Attic',
  fields: { model: 'TEST-123' }, readings: [reading], ...extra,
});

describe('export and import', () => {
  it('a unit survives export then import', () => {
    const { added } = importUnits(exportUnits([unit('a')]), []);
    expect(added[0]).toMatchObject({ id: 'a', nickname: 'Test house', notes: 'Attic', fields: { model: 'TEST-123', serial: null } });
    expect(added[0].readings).toEqual([reading]);
  });
  it('keeps a good location and drops a bad one', () => {
    const trip = (location) => importUnits(exportUnits([unit('a', { location })]), []).added[0].location;
    expect(trip({ lat: 36.16, lon: -86.78 })).toEqual({ lat: 36.16, lon: -86.78 });
    expect(trip({ lat: 'x', lon: 1 })).toBeNull();
    expect(trip({ lat: 91, lon: 1 })).toBeNull();
    expect(trip(undefined)).toBeNull();
  });
  it('never exports photos', () =>
    expect(exportUnits([unit('a', { photo: 'PHOTO' })])).not.toContain('PHOTO'));
  it('skips units already on the phone and repeats in the file', () => {
    const result = importUnits(exportUnits([unit('a'), unit('b'), unit('b')]), ['a']);
    expect(result.added.map((u) => u.id)).toEqual(['b']);
    expect(result.skipped).toBe(2);
  });
  it('skips broken units and drops unknown data', () => {
    const units = [null, { id: 'x' }, unit('c', { other: 1, readings: 'no' })];
    const { added, skipped } = importUnits(JSON.stringify({ app: 'hvac-pocket-guide', version: 1, units }), []);
    expect(skipped).toBe(2);
    expect(added[0].other).toBeUndefined();
    expect(added[0].readings).toEqual([]);
  });
  it('refuses files from anything else', () => {
    for (const t of ['', '{}', '[]', '{"units":[]}']) expect(() => importUnits(t, [])).toThrow();
  });
});

describe('shared file name', () => {
  it('is safe and ends in .txt', () => {
    expect(shareFileName('Smith house #2')).toBe('hvac-unit-Smith-house-2.txt');
    expect(shareFileName('../a/b')).toBe('hvac-unit-a-b.txt');
    expect(shareFileName('***')).toBe('hvac-unit-shared.txt');
  });
});

describe('photo size', () => {
  it('4000 x 3000 becomes 1600 x 1200', () => expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 }));
  it('3000 x 4000 becomes 1200 x 1600', () => expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 }));
  it('800 x 600 is left alone', () => expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 }));
});
