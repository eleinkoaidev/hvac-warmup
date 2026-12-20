import { describe, expect, it } from 'vitest';
import { brandNames, pickRecalls, recallAddresses } from '../src/lib/recalls.js';

let id = 1;
const recall = (Title, maker = '', date = '2020-01-01') => ({
  RecallID: id++,
  Title,
  RecallDate: `${date}T00:00:00`,
  URL: 'https://www.cpsc.gov/Recalls/test',
  Products: [{ Name: Title }],
  Manufacturers: [{ Name: maker }],
});
const titles = (list, brand) => pickRecalls(list, brandNames(brand)).map((r) => r.title);

describe('brand names', () => {
  it('drops company words and splits shared plates', () => {
    expect(brandNames('Goodman Manufacturing Co.')).toEqual(['goodman']);
    expect(brandNames('American Standard')).toEqual(['american standard']);
    expect(brandNames('Amana / Goodman')).toEqual(['amana', 'goodman']);
    expect(brandNames(null)).toEqual([]);
  });
  it('is safely encoded in the address', () =>
    expect(recallAddresses('a&b c')[0]).toMatch(/&Manufacturer=a%26b%20c$/));
});

describe('choosing recalls', () => {
  it('Carrier keeps heat pumps, not child carriers', () => {
    const list = [recall('Carrier Recalls Heat Pumps'), recall('Bicycle Child Carrier Recalled')];
    expect(titles(list, 'Carrier')).toEqual(['Carrier Recalls Heat Pumps']);
  });
  it('York ignores New York and New Yorker', () => {
    const list = [recall('Heater Recalled', 'Acme, of New York'), recall('New Yorker Boiler Recalls Boilers'),
      recall('York Recalls Furnaces')];
    expect(titles(list, 'York')).toEqual(['York Recalls Furnaces']);
  });
  it('finds the brand by its maker, newest first, with no repeats', () => {
    const old = recall('Furnaces Recalled', 'Trane Inc., of Tyler, Texas', '2001-01-01');
    expect(titles([old, old, recall('Trane Recalls Furnaces')], 'Trane')).toEqual(['Trane Recalls Furnaces', 'Furnaces Recalled']);
  });
  it('drops links that do not go to cpsc.gov', () => {
    const bad = { ...recall('Trane Recalls Furnaces'), URL: 'https://example.com/' };
    expect(pickRecalls([bad], ['trane'])).toEqual([]);
  });
});
