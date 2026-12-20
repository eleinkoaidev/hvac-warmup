import { describe, expect, it } from 'vitest';
import { NO_DATA, moreDetail, spellOut, summary, understand } from '../src/lib/speech.js';

const f = (value, confidence = 'high', printed = true) => ({ value, confidence, printed });
const fields = {
  brand: f('TestBrand'), model: f('24ACC60'), serial: f('S0001', 'low'), refrigerant: f('R-410A'),
  factoryCharge: f('6 LBS 4 OZ'), voltage: f('208/230'), mca: f('20.5 A'), mocp: f('30 A'),
  capacity: f('5 ton', 'high', false), phase: f(null, 'low', false),
};

describe('spelling out codes', () => {
  it('24ACC60 is "two four A C C, six zero"', () => expect(spellOut('24ACC60')).toBe('two four A C C, six zero'));
  it('R-410A is "R, four one zero A"', () => expect(spellOut('R-410A')).toBe('R, four one zero A'));
  it('S0001 is "S, zero zero zero one"', () => expect(spellOut('S0001')).toBe('S, zero zero zero one'));
});

describe('spoken summary', () => {
  it('is at most three sentences, and counts the values that need checking', () => {
    const text = summary(fields);
    expect(text).toBe('Brand TestBrand, Model two four A C C, six zero. '
      + 'Refrigerant R, four one zero A, Factory charge 6 LBS 4 OZ, M C A 20.5 amps, M O C P 30 amps. '
      + '2 values need checking on the screen.');
    expect(text.split(/[.] (?=[A-Z0-9])/)).toHaveLength(3);
  });
  it('says so when the model is unreadable', () =>
    expect(summary({ model: f(null) })).toBe('I could not read the model clearly.'));
  it('more detail leaves out low confidence and worked-out values', () =>
    expect(moreDetail(fields)).toBe('Voltage 208 or 230.'));
});

describe('voice commands', () => {
  it('"say that again", "more detail" and "next unit" are commands', () => {
    expect(understand('say that again', fields)).toEqual({ action: 'repeat' });
    expect(understand('More detail please', fields)).toEqual({ action: 'more' });
    expect(understand('next unit', fields)).toEqual({ action: 'next' });
  });
  it('"what is the voltage" reads the plate', () =>
    expect(understand('what is the voltage', fields)).toEqual({ say: 'Voltage 208 or 230.' }));
  it('"what size breaker" reads MOCP', () =>
    expect(understand('what size breaker', fields)).toEqual({ say: 'M O C P 30 amps.' }));
  it('reads settings only when they are on the plate', () => {
    const plate = { targetSubcool: f('10 F'), gasPressure: f('3.5 IN WC'), temperatureRise: f('35-65 F') };
    expect(understand('what is the target subcooling', plate)).toEqual({ say: 'Target subcool 10 F.' });
    expect(understand('what is the gas pressure', plate)).toEqual({ say: 'Gas manifold pressure 3.5 IN WC.' });
    expect(understand('what is the temperature rise', plate)).toEqual({ say: 'Temperature rise 35-65 F.' });
    expect(understand('what is the target subcooling', fields)).toEqual({ say: NO_DATA });
    expect(understand('what should the gas pressure be', plate)).toEqual({ say: NO_DATA });
  });
  it('refuses anything not clearly printed on the plate', () => {
    for (const q of ['what is the serial', 'what phase is it', 'how many tons', 'what is the target superheat',
      'how much charge should I add', 'what does fault code 3 mean', 'tell me a joke', '']) {
      expect(understand(q, fields)).toEqual({ say: NO_DATA });
    }
  });
});
