import { describe, expect, it } from 'vitest';
import { FIELDS, cleanResult, matchRefrigerant, splitFields } from '../src/lib/nameplate.js';

const field = (value, confidence = 'high', printed = true) => ({ value, confidence, printed });
const answer = (fields, photo = { usable: true, problems: [] }) => cleanResult(JSON.stringify({ photo, fields }));

describe('cleaning the AI answer', () => {
  it('keeps a good value exactly as printed', () =>
    expect(answer({ model: field('TEST-123') }).fields.model).toEqual(field('TEST-123')));
  it('always returns every field, with missing ones null', () => {
    const { fields } = answer({ model: field('TEST-123') });
    expect(Object.keys(fields)).toEqual(Object.keys(FIELDS));
    expect(fields.serial.value).toBeNull();
  });
  it('turns filler such as "N/A" or "unknown" into null', () => {
    for (const v of ['N/A', 'unknown', 'Not visible', '--', '  ', 42, {}]) {
      expect(answer({ model: field('X'), serial: field(v) }).fields.serial.value).toBeNull();
    }
  });
  it('drops a manufacture date that was worked out instead of printed', () => {
    expect(answer({ model: field('X'), manufactureDate: field('2019', 'high', false) }).fields.manufactureDate.value).toBeNull();
    expect(answer({ model: field('X'), manufactureDate: field('03/2019') }).fields.manufactureDate.value).toBe('03/2019');
  });
  it('treats a missing or odd confidence as low', () =>
    expect(answer({ model: field('X', 'certain') }).fields.model.confidence).toBe('low'));
  it('flags MCA 30 with MOCP 20, accepts MCA 20 with MOCP 30', () => {
    const bad = answer({ mca: field('30.0 A'), mocp: field('20 A') });
    expect(bad.fields.mca.confidence).toBe('low');
    expect(bad.warnings).toHaveLength(1);
    expect(answer({ mca: field('20.0 A'), mocp: field('30 A') }).warnings).toEqual([]);
  });
  it('is not usable when the photo is bad, not a nameplate, or empty', () => {
    expect(answer({ model: field('X') }, { usable: false, problems: ['glare'] }).photo).toEqual({ usable: false, problems: ['glare'] });
    expect(answer({ model: field('X') }, { usable: true, problems: ['not_a_nameplate'] }).photo.usable).toBe(false);
    expect(answer({}).photo.usable).toBe(false);
  });
  it('rejects replies that are not the agreed JSON', () => {
    for (const t of ['', 'hello', 'null', '[]', '{}']) expect(() => cleanResult(t)).toThrow();
  });
});

describe('tucking away empty fields', () => {
  it('a furnace plate with 4 values shows 4 and tucks away 10', () => {
    const { fields } = answer({ brand: field('A'), model: field('B'), serial: field('C'), manufactureDate: field('08-89') });
    const { shown, empty } = splitFields(fields);
    expect(shown).toEqual(['brand', 'model', 'serial', 'manufactureDate']);
    expect(empty).toHaveLength(10);
  });
  it('a full plate shows all 14 and tucks away none', () => {
    const full = Object.fromEntries(Object.keys(FIELDS).map((k) => [k, field('X')]));
    expect(splitFields(answer(full).fields)).toEqual({ shown: Object.keys(FIELDS), empty: [] });
  });
  it('brand, model and serial stay visible even when not found', () => {
    const { shown, empty } = splitFields(answer({ voltage: field('208/230') }).fields);
    expect(shown).toEqual(['brand', 'model', 'serial', 'voltage']);
    expect(empty).toContain('refrigerant');
  });
});

describe('matching a refrigerant', () => {
  const ids = ['R-410A', 'R-22', 'R-134a', 'R-404A', 'R-32', 'R-454B', 'R-407C'];
  it('reads the usual spellings', () => {
    expect(matchRefrigerant('R410A', ids)).toBe('R-410A');
    expect(matchRefrigerant('HFC-410A', ids)).toBe('R-410A');
    expect(matchRefrigerant('R-134a', ids)).toBe('R-134a');
    expect(matchRefrigerant('HCFC-22', ids)).toBe('R-22');
  });
  it('gives nothing when unsure', () => {
    for (const t of [null, '', 'R-410', 'R-220', 'R-448A', 'R-22 or R-407C']) expect(matchRefrigerant(t, ids)).toBeNull();
  });
});
