import { describe, expect, it } from 'vitest';
import { parseReading, status, subcool, superheat, targetSuperheat } from '../src/lib/calc.js';

describe('superheat = suction line temp minus dew temp', () => {
  it('55 line, 40 saturation gives 15', () => expect(superheat(55, 40)).toBe(15));
  it('62.5 line, 45 saturation gives 17.5', () => expect(superheat(62.5, 45)).toBe(17.5));
  it('38 line, 40 saturation gives -2', () => expect(superheat(38, 40)).toBe(-2));
  it('missing line temp gives no answer', () => expect(superheat(null, 40)).toBeNull());
});

describe('subcool = bubble temp minus liquid line temp', () => {
  it('110 saturation, 100 line gives 10', () => expect(subcool(110, 100)).toBe(10));
  it('105 saturation, 92.5 line gives 12.5', () => expect(subcool(105, 92.5)).toBe(12.5));
  it('100 saturation, 103 line gives -3', () => expect(subcool(100, 103)).toBe(-3));
  it('missing saturation gives no answer', () => expect(subcool(null, 90)).toBeNull());
});

describe('target superheat = (3 x wet bulb - 80 - outdoor) / 2', () => {
  it('67 wet bulb, 95 outdoor: (201 - 80 - 95) / 2 = 13', () =>
    expect(targetSuperheat(67, 95)).toEqual({ value: 13, usable: true }));
  it('62 wet bulb, 90 outdoor: (186 - 80 - 90) / 2 = 8', () =>
    expect(targetSuperheat(62, 90)).toEqual({ value: 8, usable: true }));
  it('70 wet bulb, 85 outdoor: (210 - 80 - 85) / 2 = 22.5', () =>
    expect(targetSuperheat(70, 85)).toEqual({ value: 22.5, usable: true }));
  it('60 wet bulb, 90 outdoor gives exactly 5, still usable', () =>
    expect(targetSuperheat(60, 90)).toEqual({ value: 5, usable: true }));
  it('62 wet bulb, 100 outdoor gives 3, below 5 so not usable', () =>
    expect(targetSuperheat(62, 100)).toEqual({ value: 3, usable: false }));
  it('62 wet bulb, 110 outdoor gives -2, not rounded up to 0', () =>
    expect(targetSuperheat(62, 110)).toEqual({ value: -2, usable: false }));
});

describe('status: green within 3, yellow within 5, red beyond', () => {
  it('actual 15, target 13 is +2, green', () =>
    expect(status(15, 13)).toEqual({ diff: 2, level: 'green' }));
  it('actual 43.1, target 40.1 is exactly +3, green', () =>
    expect(status(43.1, 40.1)).toEqual({ diff: 3, level: 'green' }));
  it('actual 5, target 10 is -5, yellow', () =>
    expect(status(5, 10)).toEqual({ diff: -5, level: 'yellow' }));
  it('actual 20, target 10 is +10, red', () =>
    expect(status(20, 10)).toEqual({ diff: 10, level: 'red' }));
  it('no target gives no status', () => expect(status(20, null)).toBeNull());
});

describe('reading typed text', () => {
  it('"118.8" is 118.8', () => expect(parseReading('118.8')).toBe(118.8));
  it('"118,8" is 118.8', () => expect(parseReading('118,8')).toBe(118.8));
  it('"-5" is -5', () => expect(parseReading('-5')).toBe(-5));
  it('empty or junk text is missing, not zero', () => {
    for (const t of ['', ' ', '-', '.', 'abc', '1.2.3', '12x']) expect(parseReading(t)).toBeNull();
  });
});
