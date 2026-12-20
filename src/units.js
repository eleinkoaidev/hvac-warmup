import { $, make, show } from './dom.js';
import { getAll, getOne, put, remove } from './db.js';
import { alreadyAllowed, whereAmI } from './location.js';
import { recallCheck } from './recalls.js';
import { NEAR_FEET, byDistance, distanceText } from './lib/geo.js';
import { FIELDS } from './lib/nameplate.js';
import { exportUnits, importUnits, shareFileName } from './lib/units.js';

const title = (u) => u.nickname || [u.fields.brand, u.fields.model].filter(Boolean).join(' ') || 'Unnamed unit';
const day = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const say = (text) => { $('units-status').textContent = text; };
const degrees = (n) => (n === null ? '--' : `${n.toFixed(1)}°`);
const newestFirst = (units) => units.sort((a, b) => b.date.localeCompare(a.date));
let photoUrls = [];
let drawing = 0; // only the newest request to draw the list wins

const readingText = (r) => `${day(r.date)}, ${r.refrigerant}: `
  + `suction ${r.suctionPsig ?? '--'} psig / ${r.suctionLine ?? '--'}°F, `
  + `head ${r.headPsig ?? '--'} psig / ${r.liquidLine ?? '--'}°F. `
  + `Superheat ${degrees(r.superheat)}, subcool ${degrees(r.subcool)}.`;

// Deleting takes two taps.
function deleteButton(unit) {
  const button = make('button', { className: 'back', textContent: 'Delete unit' });
  let armed = false;
  button.addEventListener('click', async () => {
    if (!armed) {
      armed = true;
      button.textContent = 'Tap again to delete forever';
      setTimeout(() => { armed = false; button.textContent = 'Delete unit'; }, 4000);
      return;
    }
    await remove('units', unit.id);
    await showUnits();
    say('Unit deleted.');
  });
  return button;
}

function notesBox(unit) {
  const notes = make('textarea', { className: 'field py-3 text-lg', rows: 3, value: unit.notes });
  notes.setAttribute('aria-label', 'Notes');
  const button = make('button', { className: 'choice mt-3', textContent: 'Save note' });
  const status = make('p', { className: 'mt-2 font-bold text-white' });
  status.setAttribute('role', 'status');
  const save = async () => {
    try {
      const latest = await getOne('units', unit.id);
      if (!latest) return;
      await put('units', { ...latest, notes: notes.value.trim() });
      status.textContent = 'Note saved on this phone.';
    } catch {
      status.textContent = 'The note could not be saved. Try again.';
    }
  };
  notes.addEventListener('input', () => { status.textContent = 'Not saved yet.'; });
  notes.addEventListener('change', save); // also saves when tapping outside the box
  button.addEventListener('click', save);
  return { box: make('div', {}, notes, button, status), text: () => notes.value.trim() };
}

function locationButton(unit) {
  const label = (hasOne) => (hasOne ? 'Change location to here' : 'Set location to here');
  const button = make('button', { className: 'choice', textContent: label(unit.location) });
  button.addEventListener('click', async () => {
    button.disabled = true;
    say('Finding your location...');
    try {
      const { lat, lon } = await whereAmI();
      const latest = await getOne('units', unit.id);
      if (latest) await put('units', { ...latest, location: { lat, lon } });
      button.textContent = label(true);
      say(`Location saved for ${title(unit)}.`);
    } catch (error) {
      say(error.message);
    }
    button.disabled = false;
  });
  return button;
}

function download(file) {
  const url = URL.createObjectURL(file);
  make('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Opens the phone's share menu with one unit in a small file. Downloads it if sharing is not available.
function shareBox(unit, currentNotes) {
  const button = make('button', { className: 'choice', textContent: 'Share this unit' });
  button.addEventListener('click', async () => {
    const latest = { ...(await getOne('units', unit.id) ?? unit), notes: currentNotes() };
    const file = new File([exportUnits([latest])], shareFileName(title(unit)), { type: 'text/plain' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'HVAC unit' });
        say('Shared. The other tech saves the file, then taps Saved Units and Import file.');
        return;
      } catch (error) {
        if (error.name === 'AbortError') return; // the user closed the share menu
      }
    }
    download(file);
    say('Saved to your downloads. Send that file to the other tech, who taps Saved Units and Import file.');
  });
  return make('div', {}, button, make('p', {
    className: 'mt-2 text-sm text-gray-300',
    textContent: 'Sends the plate values, readings, nickname, notes and location. Not the photo.',
  }));
}

function unitCard(unit, feet = null) {
  const notes = notesBox(unit);
  const details = make('dl', { className: 'grid grid-cols-2 gap-x-4 gap-y-2' });
  for (const [key, label] of Object.entries(FIELDS)) {
    if (!unit.fields[key]) continue;
    details.append(
      make('dt', { className: 'text-gray-300', textContent: label }),
      make('dd', { className: 'font-bold text-white break-words', textContent: unit.fields[key] }),
    );
  }
  const card = make('details', { className: 'panel' },
    make('summary', { className: 'min-h-12 cursor-pointer text-lg font-bold text-white', textContent: feet === null ? title(unit) : `${title(unit)}, ${distanceText(feet)}` }),
    make('p', { className: 'mb-4 text-sm text-gray-300', textContent: `Saved ${day(unit.date)}` }),
    details);
  if (unit.photo) {
    const url = URL.createObjectURL(unit.photo);
    photoUrls.push(url);
    card.append(make('img', { src: url, alt: 'Nameplate photo', className: 'mt-4 w-full rounded-xl' }));
  }
  const readings = unit.readings.map((r) => make('li', { textContent: readingText(r) }));
  card.append(
    make('h3', { className: 'mt-5 font-bold text-white', textContent: 'Readings' }),
    readings.length
      ? make('ul', { className: 'mt-2 grid gap-2 text-sm' }, ...readings)
      : make('p', { className: 'text-sm text-gray-300', textContent: 'None yet. Save them from the calculator.' }),
    make('h3', { className: 'mt-5 mb-2 font-bold text-white', textContent: 'Notes' }),
    notes.box,
    make('div', { className: 'mt-4 grid gap-4' },
      shareBox(unit, notes.text), recallCheck(() => unit.fields.brand), locationButton(unit), deleteButton(unit)),
  );
  return card;
}

async function showUnits(here = null) {
  const mine = ++drawing;
  const units = newestFirst(await getAll('units'));
  if (mine !== drawing) return [];
  const near = here ? byDistance(units, here) : [];
  const rest = units.filter((u) => !near.some((n) => n.unit === u));
  photoUrls.forEach((u) => URL.revokeObjectURL(u));
  photoUrls = [];
  $('unit-list').replaceChildren(...near.map((n) => unitCard(n.unit, n.feet)), ...rest.map((u) => unitCard(u)));
  $('units-empty').hidden = units.length > 0;
  $('units-export').disabled = units.length === 0;
  return near;
}

async function showNearby() {
  say('Finding your location...');
  try {
    const here = await whereAmI();
    if ($('units').hidden) return;
    const [closest] = await showUnits(here);
    if (!closest) {
      say('No saved units have a location yet. Open a unit while you are there and tap "Set location to here".');
      return;
    }
    const where = `${title(closest.unit)}, ${distanceText(closest.feet)}.`;
    if (closest.feet <= NEAR_FEET) {
      $('unit-list').firstElementChild.open = true;
      say(`Closest unit: ${where} Make sure the model matches before relying on it.`);
    } else {
      say(`Nothing saved close by. The closest is ${where}`);
    }
  } catch (error) {
    say(error.message);
  }
}

// If location was already allowed, the home button names the unit you are standing near.
async function greetNearby() {
  if (!(await alreadyAllowed())) return;
  const units = (await getAll('units')).filter((u) => u.location);
  if (!units.length) return;
  const [closest] = byDistance(units, await whereAmI());
  if (closest?.feet <= NEAR_FEET) $('near-text').textContent = `You are near ${title(closest.unit)}. Tap to open it.`;
}

async function fillReadingChoices() {
  const units = newestFirst(await getAll('units'));
  $('reading-unit').replaceChildren(...units.map((u) => new Option(title(u), u.id)));
  $('reading-box').hidden = units.length === 0;
  $('reading-status').textContent = '';
}

async function exportFile() {
  const name = `hvac-units-${new Date().toISOString().slice(0, 10)}.json`;
  download(new File([exportUnits(await getAll('units'))], name, { type: 'application/json' }));
  say('Exported. Photos are not included.');
}

async function importFile(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    const { added, updated, skipped } = importUnits(await file.text(), await getAll('units'));
    for (const unit of [...added, ...updated]) await put('units', unit);
    await showUnits();
    say(`Added ${added.length}. Updated ${updated.length}. Skipped ${skipped} with nothing new or unreadable.`);
  } catch {
    say('That file could not be imported.');
  }
}

export function startUnits({ currentReading }) {
  $('home-near').addEventListener('click', () => {
    show('units');
    showNearby();
  });
  $('units-near').addEventListener('click', showNearby);
  greetNearby().catch(() => {});
  $('units-export').addEventListener('click', exportFile);
  $('units-import').addEventListener('change', importFile);
  $('reading-save').addEventListener('click', async () => {
    const reading = currentReading();
    if (reading.superheat === null && reading.subcool === null) {
      $('reading-status').textContent = 'Enter readings first.';
      return;
    }
    const unit = await getOne('units', $('reading-unit').value);
    await put('units', { ...unit, readings: [...unit.readings, reading] });
    $('reading-status').textContent = `Saved to ${title(unit)}.`;
  });
  document.addEventListener('screen', (event) => {
    if (event.detail === 'units') {
      say('');
      showUnits();
    }
    if (event.detail === 'charging') fillReadingChoices();
  });
}
