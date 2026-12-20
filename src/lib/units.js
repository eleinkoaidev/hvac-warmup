// Saved unit records: building, exporting and safely importing them.
import { cleanLocation } from './geo.js';
import { FIELDS } from './nameplate.js';

const READING_NUMBERS = ['suctionPsig', 'suctionLine', 'headPsig', 'liquidLine', 'superheat', 'subcool'];
const text = (v, limit) => (typeof v === 'string' ? v.trim().slice(0, limit) : '');
const isDate = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

function cleanReading(r) {
  if (!r || typeof r !== 'object' || !isDate(r.date)) return null;
  const numbers = READING_NUMBERS.map((k) => [k, Number.isFinite(r[k]) ? r[k] : null]);
  return { date: r.date, refrigerant: text(r.refrigerant, 20), ...Object.fromEntries(numbers) };
}

export function cleanUnit(u) {
  if (!u || typeof u !== 'object' || !text(u.id, 100) || !isDate(u.date)) return null;
  return {
    id: text(u.id, 100),
    date: u.date,
    nickname: text(u.nickname, 100),
    notes: text(u.notes, 5000),
    location: cleanLocation(u.location),
    fields: Object.fromEntries(Object.keys(FIELDS).map((k) => [k, text(u.fields?.[k], 120) || null])),
    readings: (Array.isArray(u.readings) ? u.readings : []).map(cleanReading).filter(Boolean),
  };
}

// Photos are left out to keep the file small and private.
export function exportUnits(units) {
  return JSON.stringify({ app: 'hvac-pocket-guide', version: 1, units: units.map(cleanUnit) }, null, 2);
}

// A safe file name for one shared unit. Phones refuse to share .json files, so it ends in .txt.
export function shareFileName(title) {
  const name = title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return `hvac-unit-${name || 'shared'}.txt`;
}

// Returns only units that are not already on the phone. Nothing is overwritten.
export function importUnits(fileText, existingIds) {
  const data = JSON.parse(fileText);
  if (data?.app !== 'hvac-pocket-guide' || data.version !== 1 || !Array.isArray(data.units)) {
    throw new Error('Not an HVAC Pocket Guide file');
  }
  const seen = new Set(existingIds);
  const added = [];
  let skipped = 0;
  for (const unit of data.units.map(cleanUnit)) {
    if (!unit || seen.has(unit.id)) skipped += 1;
    else {
      seen.add(unit.id);
      added.push(unit);
    }
  }
  return { added, skipped };
}
