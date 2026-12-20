// Finds heating and cooling recalls for a brand in the public CPSC recall list.
const SERVICE = 'https://www.saferproducts.gov/RestWebServices/Recall?format=json';
const EXTRA_WORDS = /\b(corporation|corp|incorporated|inc|company|co|llc|ltd|lp|manufacturing|mfg|industries|heating|cooling|and|air conditioning|hvac)\b/gi;
const HVAC = /furnace|heat pump|air.?condition|\bhvac\b|boiler|heater|evaporator|condens|air handler|rooftop|packaged unit|ductless|mini.?split|thermostat|gas\/electric/i;

// "Goodman Manufacturing Co." becomes ["goodman"]. "Amana / Goodman" gives both.
export function brandNames(brand) {
  const names = String(brand ?? '').split('/')
    .map((b) => b.replace(/[^\p{L}\p{N}&\s-]/gu, ' ').replace(EXTRA_WORDS, ' ').trim().replace(/\s+/g, ' ').toLowerCase())
    .filter((b) => b.length > 1);
  return [...new Set(names)].slice(0, 3);
}

export const recallAddresses = (name) => ['Manufacturer', 'RecallTitle', 'ProductName']
  .map((field) => `${SERVICE}&${field}=${encodeURIComponent(name)}`);

const plain = (text) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

// Keeps recalls that name the brand as a whole word and are about heating or cooling.
export function pickRecalls(list, names) {
  const found = new Map();
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const products = (r.Products ?? []).map((p) => p.Name ?? '').join(' ');
    // Maker names end with a place, such as ", of New York", which is not a brand.
    const makers = (r.Manufacturers ?? []).map((m) => String(m.Name ?? '').split(/,? of /i)[0]).join(' ');
    const words = plain(`${r.Title} ${products} ${makers}`.replace(/new york/gi, ' '));
    if (!names.some((n) => words.includes(plain(n)))) continue;
    if (!HVAC.test(`${r.Title} ${products}`)) continue;
    if (!/^https:\/\/www\.cpsc\.gov\//i.test(r.URL ?? '')) continue;
    found.set(r.RecallID, { title: String(r.Title), date: String(r.RecallDate).slice(0, 10), url: r.URL });
  }
  return [...found.values()].sort((a, b) => b.date.localeCompare(a.date));
}
