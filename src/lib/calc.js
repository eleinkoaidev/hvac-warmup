// Charging math. Temperatures are F. Missing inputs give null, never a guess.

export const GREEN_LIMIT = 3;
export const YELLOW_LIMIT = 5;

// Below this target the charge cannot be judged by superheat.
// Source: BSC Information Sheet 608, published by US DOE Building America.
// https://www1.eere.energy.gov/buildings/publications/pdfs/building_america/refrigerant_material.pdf
export const MIN_TARGET_SUPERHEAT = 5;

const ready = (...values) => values.every(Number.isFinite);

// Drops floating point dust so 43.1 minus 40.1 counts as exactly 3.
const clean = (n) => Math.round(n * 1e6) / 1e6;

export function superheat(suctionLineTemp, dewTemp) {
  return ready(suctionLineTemp, dewTemp) ? clean(suctionLineTemp - dewTemp) : null;
}

export function subcool(bubbleTemp, liquidLineTemp) {
  return ready(bubbleTemp, liquidLineTemp) ? clean(bubbleTemp - liquidLineTemp) : null;
}

// Fixed orifice (piston) systems only.
export function targetSuperheat(indoorWetBulb, outdoorDryBulb) {
  if (!ready(indoorWetBulb, outdoorDryBulb)) return null;
  const value = clean((3 * indoorWetBulb - 80 - outdoorDryBulb) / 2);
  return { value, usable: value >= MIN_TARGET_SUPERHEAT };
}

export function status(actual, target) {
  if (!ready(actual, target)) return null;
  const diff = clean(actual - target);
  const off = Math.abs(diff);
  const level = off <= GREEN_LIMIT ? 'green' : off <= YELLOW_LIMIT ? 'yellow' : 'red';
  return { diff, level };
}

// Accepts what a phone keypad can type. Anything else is treated as missing.
export function parseReading(text) {
  const t = String(text).trim().replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
}
