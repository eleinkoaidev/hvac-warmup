import { describe, expect, it } from 'vitest';
import { exportUnits, groupHouses, importUnits, shareFileName, suggestHouses } from '../src/lib/units.js';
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
    const result = importUnits(exportUnits([unit('a'), unit('b'), unit('b')]), [unit('a')]);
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

describe('importing a newer copy of a unit', () => {
  const later = { ...reading, date: '2026-12-21T09:00:00.000Z', superheat: 12 };
  const bring = (mine, theirs) => importUnits(exportUnits([theirs]), [mine]);

  it('adds the new reading once, in date order', () => {
    const { added, updated } = bring(unit('a', { readings: [later] }), unit('a', { readings: [reading, later] }));
    expect(added).toEqual([]);
    expect(updated[0].readings).toEqual([reading, later]);
  });
  it('keeps both notes when they differ, and the longer one when it contains the other', () => {
    expect(bring(unit('a', { notes: 'Attic' }), unit('a', { notes: 'Bad cap' })).updated[0].notes)
      .toBe('Attic\n\nFrom the imported copy:\nBad cap');
    expect(bring(unit('a', { notes: 'Attic' }), unit('a', { notes: 'Attic, dog' })).updated[0].notes).toBe('Attic, dog');
    expect(bring(unit('a', { notes: 'Attic, dog' }), unit('a', { notes: 'Attic' })).updated).toEqual([]);
  });
  it('importing the same file twice, or sending it back, changes nothing more', () => {
    const mine = unit('a', { notes: 'Attic' });
    const theirs = unit('a', { notes: 'Bad cap', readings: [later] });
    const [merged] = bring(mine, theirs).updated;
    expect(bring(merged, theirs)).toMatchObject({ updated: [], skipped: 1 });
    const [back] = bring(theirs, merged).updated;
    expect(back.notes).toBe(merged.notes);
    expect(back.readings).toHaveLength(2);
  });
  it('fills blanks but never replaces a value, photo or location on this phone', () => {
    const here = { lat: 36, lon: -86 };
    const mine = unit('a', { photo: 'PHOTO', location: here, fields: { model: 'MINE' } });
    const theirs = unit('a', { location: { lat: 1, lon: 1 }, fields: { model: 'THEIRS', serial: 'S1' } });
    const [u] = bring(mine, theirs).updated;
    expect(u).toMatchObject({ photo: 'PHOTO', location: here, fields: { model: 'MINE', serial: 'S1' } });
  });
});

describe('grouping by house', () => {
  const at = (id, nickname, part, extra) => unit(id, { nickname, part, ...extra });
  const ids = (units) => groupHouses(units).map((h) => h.units.map((u) => u.id));

  it('puts the same nickname together, ignoring capitals and spaces, outdoor unit first', () =>
    expect(ids([at('coil', 'Smith  House', 'coil'), at('x', 'Jones', null), at('out', 'smith house ', 'outdoor'), at('f', 'Smith House', 'furnace')]))
      .toEqual([['out', 'f', 'coil'], ['x']]));
  it('never groups units that have no nickname', () =>
    expect(ids([at('a', '', 'furnace'), at('b', '', 'outdoor')])).toEqual([['a'], ['b']]));
  it('keeps the equipment type through export and import, and drops odd ones', () => {
    const { added } = importUnits(exportUnits([at('a', 'H', 'furnace'), at('b', 'H', 'toaster')]), []);
    expect(added.map((u) => u.part)).toEqual(['furnace', null]);
  });
  it('suggests close houses first, then recent ones, three at most', () => {
    const units = [
      at('1', 'Old near', null, { date: '2026-01-01T00:00:00.000Z', location: { lat: 36, lon: -86 } }),
      at('2', 'B', null, { date: '2026-02-01T00:00:00.000Z' }), at('3', 'C', null, { date: '2026-03-01T00:00:00.000Z' }),
      at('4', 'D', null, { date: '2026-04-01T00:00:00.000Z' }), at('5', '', null),
    ];
    expect(suggestHouses(units)).toEqual(['D', 'C', 'B']);
    expect(suggestHouses(units, { lat: 36, lon: -86 })).toEqual(['Old near', 'D', 'C']);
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
