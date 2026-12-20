// Distances between the phone and saved units.
export const NEAR_FEET = 500;
const EARTH_FEET = 20_902_231; // mean radius, 6371 km
const rad = (degrees) => (degrees * Math.PI) / 180;

export function cleanLocation(l) {
  const ok = l && Number.isFinite(l.lat) && Number.isFinite(l.lon) && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180;
  return ok ? { lat: l.lat, lon: l.lon } : null;
}

export function feetBetween(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_FEET * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const distanceText = (feet) => (feet < 1000
  ? `about ${Math.max(10, Math.round(feet / 10) * 10)} feet away`
  : `about ${(feet / 5280).toFixed(1)} miles away`);

// Closest first. Units with no saved location are left out.
export function byDistance(units, here) {
  return units.filter((u) => cleanLocation(u.location))
    .map((unit) => ({ unit, feet: feetBetween(here, unit.location) }))
    .sort((a, b) => a.feet - b.feet);
}
