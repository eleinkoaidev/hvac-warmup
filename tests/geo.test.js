import { describe, expect, it } from 'vitest';
import { byDistance, distanceText, feetBetween } from '../src/lib/geo.js';

const here = { lat: 36, lon: -86 };

describe('distance', () => {
  it('the same spot is 0 feet', () => expect(feetBetween(here, here)).toBe(0));
  it('one degree of latitude is about 69.1 miles', () =>
    expect(feetBetween(here, { lat: 37, lon: -86 }) / 5280).toBeCloseTo(69.1, 1));
  it('one degree of longitude at latitude 60 is half that, about 34.5 miles', () =>
    expect(feetBetween({ lat: 60, lon: 0 }, { lat: 60, lon: 1 }) / 5280).toBeCloseTo(34.5, 1));
  it('reads as feet up close and miles further out', () => {
    expect(distanceText(3)).toBe('about 10 feet away');
    expect(distanceText(123)).toBe('about 120 feet away');
    expect(distanceText(7920)).toBe('about 1.5 miles away');
  });
});

describe('closest units', () => {
  it('sorts closest first and leaves out units with no location', () => {
    const units = [
      { id: 'far', location: { lat: 37, lon: -86 } },
      { id: 'none' },
      { id: 'near', location: { lat: 36.0001, lon: -86 } },
    ];
    expect(byDistance(units, here).map((n) => n.unit.id)).toEqual(['near', 'far']);
  });
});
