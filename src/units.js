import { $, make, show } from './dom.js';
import { getAll, getOne, put, remove } from './db.js';
import { alreadyAllowed, quickLocation, whereAmI } from './location.js';
import { recallCheck } from './recalls.js';
import { NEAR_FEET, byDistance, distanceText } from './lib/geo.js';
import { FIELDS, PARTS } from './lib/nameplate.js';
import { exportUnits, groupHouses, importUnits, shareFileName } from './lib/units.js';

const plate = (u) => [u.fields.brand, u.fields.model].filter(Boolean).join(' ');
// Inside a house: "Furnace: Brand Model". On its own: "Smith house, Furnace".
const partTitle = (u) => [PARTS[u.part], plate(u)].filter(Boolean).join(': ') || 'Unnamed unit';
const title = (u) => (u.nickname ? [u.nickname, PARTS[u.part] ?? plate(u)].filter(Boolean).join(', ') : partTitle(u));
const day = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const say = (text) => { $('units-status').textContent = text; };
const degrees = (n) => (n === null ? '--' : `${n.toFixed(1)}°`);
const newestFirst = (units) => units.sort((a, b) => b.date.localeCompare(a.date));
let photoUrls = [];
let here = null; // set while the list is sorted by distance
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

// Opens the phone's share menu with a small file holding one unit or one house. Downloads it if sharing is not available.
function shareBox(label, name, getUnits) {
  const button = make('button', { className: 'choice', textContent: label });
  button.addEventListener('click', async () => {
    const file = new File([exportUnits(await getUnits())], shareFileName(name), { type: 'text/plain' });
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

// Lets the user correct anything that was scanned, and name or move the unit.
function editBox(unit) {
  const holder = make('div', {});
  const open = make('button', { className: 'choice', textContent: 'Edit details' });
  const row = (label, input) => {
    input.setAttribute('aria-label', label);
    return make('div', {}, make('p', { className: 'field-label', textContent: label }), input);
  };
  const textBox = (value, maxLength) => make('input', {
    className: 'field', type: 'text', autocomplete: 'off', maxLength, value: value ?? '',
  });

  open.addEventListener('click', async () => {
    const now = await getOne('units', unit.id);
    if (!now) return;
    const nickname = textBox(now.nickname, 100);
    const part = make('select', { className: 'field' }, new Option('Not chosen', ''),
      ...Object.entries(PARTS).map(([value, label]) => new Option(label, value)));
    part.value = now.part ?? '';
    const inputs = Object.keys(FIELDS).map((key) => [key, textBox(now.fields[key], 120)]);
    const save = make('button', { className: 'choice primary', textContent: 'Save changes' });
    const cancel = make('button', { className: 'choice', textContent: 'Cancel' });
    cancel.addEventListener('click', () => holder.replaceChildren(open));
    save.addEventListener('click', async () => {
      const latest = await getOne('units', unit.id);
      if (!latest) return;
      await put('units', {
        ...latest,
        nickname: nickname.value.trim(),
        part: part.value || null,
        fields: Object.fromEntries(inputs.map(([key, input]) => [key, input.value.trim() || null])),
      });
      await showUnits(unit.id);
      say('Changes saved.');
    });
    holder.replaceChildren(make('div', { className: 'grid gap-4 rounded-xl border border-gray-600 p-4' },
      row('What is this?', part), row('House or address nickname', nickname),
      ...inputs.map(([key, input]) => row(FIELDS[key], input)),
      make('div', { className: 'grid grid-cols-2 gap-3' }, save, cancel)));
  });
  holder.append(open);
  return holder;
}

function houseCard(house, feet) {
  const name = `${house.name}, ${house.units.length} units`;
  return make('details', { className: 'panel' },
    make('summary', {
      className: 'min-h-12 cursor-pointer text-lg font-bold text-white',
      textContent: feet === null ? name : `${name}, ${distanceText(feet)}`,
    }),
    make('div', { className: 'my-4 grid gap-4' }, ...house.units.map((u) => unitCard(u, partTitle(u), true))),
    shareBox('Share this house', house.name, async () => {
      const ids = house.units.map((u) => u.id);
      return (await getAll('units')).filter((u) => ids.includes(u.id));
    }));
}

function unitCard(unit, heading, inHouse = false) {
  const notes = notesBox(unit);
  const details = make('dl', { className: 'grid grid-cols-2 gap-x-4 gap-y-2' });
  for (const [key, label] of Object.entries(FIELDS)) {
    if (!unit.fields[key]) continue;
    details.append(
      make('dt', { className: 'text-gray-300', textContent: label }),
      make('dd', { className: 'font-bold text-white break-words', textContent: unit.fields[key] }),
    );
  }
  const card = make('details', { className: inHouse ? 'rounded-xl border border-gray-600 p-4' : 'panel' },
    make('summary', { className: 'min-h-12 cursor-pointer text-lg font-bold text-white', textContent: heading }),
    make('p', { className: 'mb-4 text-sm text-gray-300', textContent: `Saved ${day(unit.date)}` }),
    details);
  if (unit.photo) {
    const url = URL.createObjectURL(unit.photo);
    photoUrls.push(url);
    card.append(make('img', { src: url, alt: 'Nameplate photo', className: 'mt-4 w-full rounded-xl' }));
  }
  card.dataset.unit = unit.id;
  const readings = unit.readings.map((r) => make('li', { textContent: readingText(r) }));
  card.append(
    make('h3', { className: 'mt-5 font-bold text-white', textContent: 'Readings' }),
    readings.length
      ? make('ul', { className: 'mt-2 grid gap-2 text-sm' }, ...readings)
      : make('p', { className: 'text-sm text-gray-300', textContent: 'None yet. Save them from the calculator.' }),
    make('h3', { className: 'mt-5 mb-2 font-bold text-white', textContent: 'Notes' }),
    notes.box,
    make('div', { className: 'mt-4 grid gap-4' },
      editBox(unit),
      shareBox('Share this unit', title(unit), async () => [{ ...(await getOne('units', unit.id) ?? unit), notes: notes.text() }]), recallCheck(() => unit.fields.brand), locationButton(unit), deleteButton(unit)),
  );
  return card;
}

async function showUnits(openId = null) {
  const mine = ++drawing;
  const units = newestFirst(await getAll('units'));
  if (mine !== drawing) return [];
  const near = here ? byDistance(units, here) : [];
  const rest = units.filter((u) => !near.some((n) => n.unit === u));
  photoUrls.forEach((u) => URL.revokeObjectURL(u));
  photoUrls = [];
  const feetTo = new Map(near.map((n) => [n.unit, n.feet]));
  $('unit-list').replaceChildren(...groupHouses([...near.map((n) => n.unit), ...rest]).map((house) => {
    const known = house.units.filter((u) => feetTo.has(u)).map((u) => feetTo.get(u));
    const feet = known.length ? Math.min(...known) : null;
    if (house.units.length > 1) return houseCard(house, feet);
    const [unit] = house.units;
    return unitCard(unit, feet === null ? title(unit) : `${title(unit)}, ${distanceText(feet)}`);
  }));
  const opened = [...$('unit-list').querySelectorAll('[data-unit]')].find((c) => c.dataset.unit === openId);
  if (opened) {
    for (let box = opened; box; box = box.parentElement.closest('details')) box.open = true;
    opened.scrollIntoView({ block: 'start' });
  }
  $('units-empty').hidden = units.length > 0;
  $('units-export').disabled = units.length === 0;
  return near;
}

async function showNearby() {
  say('Finding your location...');
  try {
    const found = await quickLocation(100);
    if ($('units').hidden) return;
    here = found;
    const [closest] = await showUnits();
    if (!closest) {
      say('No saved units have a location yet. Open a unit while you are there and tap "Set location to here".');
      return;
    }
    const where = `${closest.unit.nickname || title(closest.unit)}, ${distanceText(closest.feet)}.`;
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
// Runs each time the main screen opens, so deleted or renamed units never linger.
const NEAR_TEXT = $('near-text').textContent;
let greeting = 0;
let flashed = ''; // flash once per place, not on every visit to the main screen

function showNear(state, text) {
  $('home-near').dataset.state = state;
  $('near-badge').hidden = state !== 'found';
  $('near-text').textContent = text;
  if (state === 'found' && flashed !== text) {
    flashed = text;
    $('home-near').classList.add('flash');
    setTimeout(() => $('home-near').classList.remove('flash'), 2000); // four half-second flashes
  }
}

async function greetNearby() {
  const mine = ++greeting;
  const tell = (...args) => { if (mine === greeting) showNear(...args); };
  try {
    const units = (await getAll('units')).filter((u) => u.location);
    if (!units.length || !(await alreadyAllowed())) {
      tell('', NEAR_TEXT);
      return;
    }
    tell('looking', 'Checking if you are near a saved house...');
    const [closest] = byDistance(units, await quickLocation(NEAR_FEET));
    const { nickname } = closest.unit;
    if (closest.feet > NEAR_FEET) tell('', 'No saved houses close by. Tap to see the closest one.');
    else tell('found', `${nickname ? `Saved house: "${nickname}"` : `Saved unit: ${title(closest.unit)}`}. Tap to open it.`);
  } catch {
    tell('', NEAR_TEXT);
  }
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
  document.addEventListener('unit-located', () => { if (!$('home').hidden) greetNearby(); });
  greetNearby();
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
      here = null;
      showUnits();
    }
    if (event.detail === 'charging') fillReadingChoices();
    if (event.detail === 'home') greetNearby();
  });
}
