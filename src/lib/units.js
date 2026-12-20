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
    notes: text(u.notes, 20_000),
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

const NOTE_BREAK = '\n\nFrom the imported copy:\n';

function joinNotes(mine, theirs) {
  if (mine.includes(theirs)) return mine;
  if (theirs.includes(mine)) return theirs;
  return `${mine}${NOTE_BREAK}${theirs}`;
}

// Combines two copies of one unit. Nothing on this phone is lost: if both have a value, this phone's is kept.
export function mergeUnit(mine, theirs) {
  const seen = new Set();
  const readings = [...mine.readings, ...theirs.readings].filter((r) => {
    const key = JSON.stringify(cleanReading(r));
    return !seen.has(key) && seen.add(key);
  }).sort((a, b) => a.date.localeCompare(b.date));
  return {
    ...mine,
    nickname: mine.nickname || theirs.nickname,
    notes: joinNotes(mine.notes, theirs.notes),
    location: mine.location ?? theirs.location,
    fields: Object.fromEntries(Object.keys(FIELDS).map((k) => [k, mine.fields[k] || theirs.fields[k] || null])),
    readings,
  };
}

// Sorts a file into units that are new, units that gained something, and the rest.
export function importUnits(fileText, existing) {
  const data = JSON.parse(fileText);
  if (data?.app !== 'hvac-pocket-guide' || data.version !== 1 || !Array.isArray(data.units)) {
    throw new Error('Not an HVAC Pocket Guide file');
  }
  const mine = new Map(existing.map((u) => [u.id, u]));
  const added = new Map();
  const updated = new Map();
  let skipped = 0;
  for (const unit of data.units.map(cleanUnit)) {
    const current = unit && (added.get(unit.id) ?? updated.get(unit.id) ?? mine.get(unit.id));
    if (!unit) skipped += 1;
    else if (!current) added.set(unit.id, unit);
    else {
      const merged = mergeUnit(current, unit);
      if (JSON.stringify(cleanUnit(merged)) === JSON.stringify(cleanUnit(current))) skipped += 1;
      else (added.has(unit.id) ? added : updated).set(unit.id, merged);
    }
  }
  return { added: [...added.values()], updated: [...updated.values()], skipped };
}
