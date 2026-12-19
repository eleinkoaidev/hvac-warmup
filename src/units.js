import { $, make } from './dom.js';
import { getAll, getOne, put, remove } from './db.js';
import { FIELDS } from './lib/nameplate.js';
import { exportUnits, importUnits } from './lib/units.js';

const title = (u) => u.nickname || [u.fields.brand, u.fields.model].filter(Boolean).join(' ') || 'Unnamed unit';
const day = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const say = (text) => { $('units-status').textContent = text; };
const degrees = (n) => (n === null ? '--' : `${n.toFixed(1)}°`);
const newestFirst = (units) => units.sort((a, b) => b.date.localeCompare(a.date));
let photoUrls = [];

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
  notes.addEventListener('change', async () => {
    const latest = await getOne('units', unit.id);
    if (!latest) return;
    await put('units', { ...latest, notes: notes.value.trim() });
    say('Notes saved.');
  });
  return notes;
}

function unitCard(unit) {
  const details = make('dl', { className: 'grid grid-cols-2 gap-x-4 gap-y-2' });
  for (const [key, label] of Object.entries(FIELDS)) {
    if (!unit.fields[key]) continue;
    details.append(
      make('dt', { className: 'text-gray-300', textContent: label }),
      make('dd', { className: 'font-bold text-white break-words', textContent: unit.fields[key] }),
    );
  }
  const card = make('details', { className: 'panel' },
    make('summary', { className: 'min-h-12 cursor-pointer text-lg font-bold text-white', textContent: title(unit) }),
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
    notesBox(unit),
    make('div', { className: 'mt-4' }, deleteButton(unit)),
  );
  return card;
}

async function showUnits() {
  const units = newestFirst(await getAll('units'));
  photoUrls.forEach((u) => URL.revokeObjectURL(u));
  photoUrls = [];
  $('unit-list').replaceChildren(...units.map(unitCard));
  $('units-empty').hidden = units.length > 0;
  $('units-export').disabled = units.length === 0;
}

async function fillReadingChoices() {
  const units = newestFirst(await getAll('units'));
  $('reading-unit').replaceChildren(...units.map((u) => new Option(title(u), u.id)));
  $('reading-box').hidden = units.length === 0;
  $('reading-status').textContent = '';
}

async function exportFile() {
  const file = new Blob([exportUnits(await getAll('units'))], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  make('a', { href: url, download: `hvac-units-${new Date().toISOString().slice(0, 10)}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  say('Exported. Photos are not included.');
}

async function importFile(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    const ids = (await getAll('units')).map((u) => u.id);
    const { added, skipped } = importUnits(await file.text(), ids);
    for (const unit of added) await put('units', unit);
    await showUnits();
    say(`Added ${added.length}. Skipped ${skipped} already saved or unreadable.`);
  } catch {
    say('That file could not be imported.');
  }
}

export function startUnits({ currentReading }) {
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
