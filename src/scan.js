import { $, all, make, show } from './dom.js';
import { getAll, getOne, put, remove } from './db.js';
import { alreadyAllowed, whereAmI } from './location.js';
import { suggestHouses } from './lib/units.js';
import { recallCheck } from './recalls.js';
import { FIELDS, PARTS, matchRefrigerant, plateTarget, splitFields, trafficLight } from './lib/nameplate.js';
import { shrinkPhoto, toBase64 } from './lib/photo.js';
import { quiet, speakSummary, startVoice, unlockAudio } from './voice.js';

const PASSCODE_KEY = 'team-passcode';
const PHOTO_KEY = 'save-photos';
const LOCATION_KEY = 'save-location';
const ADVICE = {
  blurry: 'The photo is blurry. Hold still and tap the plate to focus.',
  glare: 'Glare is covering part of the plate. Try from an angle.',
  cropped: 'Part of the plate is cut off. Step back a little.',
  too_dark: 'The photo is too dark. Use a light.',
  not_a_nameplate: 'This does not look like an equipment nameplate.',
};

let waiting = null; // photo held while the passcode is entered: { photo, queueId }
let currentPhoto = null; // photo behind the confirmation screen
let camera = null;
let busy = false;
let spot = null; // the phone's location, looked up while the user checks the values
let supported = [];
let scanned = {}; // fields as they stand on screen, used for speech

function say(text, isProblem = false) {
  $('scan-status').textContent = text;
  $('scan-status').className = `my-4 text-lg font-bold ${isProblem ? 'red' : 'text-white'}`;
}

// Covers the screen while a photo is being read, so it is clear the tap worked.
let busyTimer = null;
let busyUrl = null;
function showBusy(text, photo = null) {
  if (!busyTimer) {
    const started = Date.now();
    const tick = () => { $('busy-seconds').textContent = `${Math.round((Date.now() - started) / 1000)} seconds`; };
    tick();
    busyTimer = setInterval(tick, 1000);
  }
  if (photo) {
    if (busyUrl) URL.revokeObjectURL(busyUrl);
    busyUrl = URL.createObjectURL(photo);
    $('busy-photo').src = busyUrl;
  }
  $('busy-photo').hidden = !busyUrl;
  $('scan-busy').hidden = false;
  $('busy-text').textContent = text;
}

function hideBusy() {
  clearInterval(busyTimer);
  busyTimer = null;
  $('scan-busy').hidden = true;
  $('busy-photo').removeAttribute('src');
  if (busyUrl) URL.revokeObjectURL(busyUrl);
  busyUrl = null;
}

async function showQueue() {
  const queue = await getAll('queue');
  $('queue').hidden = queue.length === 0;
  $('queue-count').textContent = `${queue.length} ${queue.length === 1 ? 'photo' : 'photos'} waiting to be sent`;
}

async function keepForLater(photo, queueId, message) {
  if (!queueId) await put('queue', { id: crypto.randomUUID(), date: new Date().toISOString(), photo });
  await showQueue();
  say(`${message} The photo is saved on this phone. Tap "Send next photo" to try again.`, true);
}

function askPasscode(photo, queueId, message) {
  waiting = { photo, queueId };
  $('passcode-box').hidden = false;
  say(message);
  $('passcode').focus();
}

async function send(photo, queueId = null) {
  if (!navigator.onLine) return keepForLater(photo, queueId, 'Needs signal.');
  const passcode = localStorage.getItem(PASSCODE_KEY);
  if (!passcode) return askPasscode(photo, queueId, 'Enter the team passcode to scan.');

  showBusy('Reading the nameplate', photo);
  const started = performance.now();
  const image = await toBase64(photo);
  let response;
  try {
    response = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Passcode': passcode },
      body: JSON.stringify({ image }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    return keepForLater(photo, queueId, 'Needs signal.');
  }
  const body = await response.json().catch(() => null);

  if (response.status === 401) {
    localStorage.removeItem(PASSCODE_KEY);
    return askPasscode(photo, queueId, 'That passcode is not right. Try again.');
  }
  if (!response.ok || !body?.fields) {
    const message = body?.error?.message ?? 'The scanner did not answer.';
    const worthRetrying = response.status >= 500 || response.status === 429;
    return worthRetrying ? keepForLater(photo, queueId, message) : say(message, true);
  }
  if (queueId) {
    await remove('queue', queueId);
    await showQueue();
  }
  if (!body.photo.usable) {
    const advice = body.photo.problems.map((p) => ADVICE[p]).filter(Boolean).join(' ');
    return say(`${advice || 'The plate could not be read.'} Please take another photo.`, true);
  }
  hideBusy();
  say('');
  $('scan-time').textContent = `Read in ${((performance.now() - started) / 1000).toFixed(1)} seconds.`;
  return showResult(body, photo, queueId !== null);
}

// One scan at a time, so double taps do not send twice.
async function run(work) {
  if (busy) return;
  busy = true;
  try {
    await work();
  } catch (error) {
    console.error(error);
    say(error.forUser ? error.message : 'Something went wrong. Try again.', true);
  } finally {
    hideBusy();
    busy = false;
  }
}

const scanPicture = (source) => run(async () => {
  quiet();
  $('scan-result').hidden = true;
  say('');
  showBusy('Preparing the photo');
  await send(await shrinkPhoto(source));
});

function noteFor(field) {
  if (field.value === null) return 'Not found on the plate.';
  const why = field.unclear ? ` ${field.unclear.replace(/\.$/, '')}.` : '';
  if (!field.printed) return `\u25CF Red: worked out by the AI, not printed. Check this.${why}`;
  if (field.confidence === 'low') return `\u25CF Red: low confidence. Check this against the plate.${why}`;
  if (field.confidence === 'medium') return `\u25CF Yellow: medium confidence. Check this.${why}`;
  return '\u25CF Green: high confidence.';
}

function showConfidence() {
  const lights = Object.values(scanned).map(trafficLight);
  const part = (color, words) => make('span', {
    className: `${color} font-bold`, textContent: `\u25CF ${lights.filter((l) => l === color).length} ${words}`,
  });
  $('confidence').replaceChildren(part('green', 'look clear'), part('yellow', 'to check'), part('red', 'doubtful'));
}

function fieldRow(key, field) {
  const id = `field-${key}`;
  const light = trafficLight(field);
  const note = make('p', {
    className: `mt-1 text-sm font-bold ${light ?? 'text-gray-300'}`,
    textContent: noteFor(field),
  });
  const input = make('input', {
    id, className: `field ${light ? `light-${light}` : ''}`, type: 'text', autocomplete: 'off', value: field.value ?? '',
  });
  input.dataset.field = key;
  input.addEventListener('input', () => {
    input.className = 'field';
    note.className = 'mt-1 text-sm font-bold text-gray-300';
    note.textContent = 'Edited by you.';
    scanned[key] = { value: input.value.trim() || null, confidence: 'high', printed: true };
    showConfidence();
    if (key === 'refrigerant') offerCalculator();
  });
  const row = make('div', {}, make('label', { className: 'field-label', htmlFor: id, textContent: FIELDS[key] }), input, note);
  if (key === 'manufactureDate' && field.value === null) {
    row.append(make('p', { className: 'text-sm text-gray-300', textContent: 'Serial number: date not decoded for this brand.' }));
  }
  return row;
}

function offerCalculator() {
  const match = matchRefrigerant($('field-refrigerant').value, supported);
  const button = $('use-refrigerant');
  button.hidden = !match;
  button.dataset.refrigerant = match ?? '';
  button.textContent = `Open calculator with ${match}`;
}

function showEmptyFields(open) {
  const count = $('empty-fields').childElementCount;
  $('empty-fields').hidden = !open;
  $('empty-toggle').setAttribute('aria-expanded', String(open));
  $('empty-toggle').textContent = `${open ? 'Hide' : 'Show'} ${count} empty ${count === 1 ? 'field' : 'fields'}`;
}

// Buttons with the names of nearby or recent houses, so units at one address end up together.
async function offerHouses() {
  const draw = (names) => {
    $('house-choices').replaceChildren(...names.map((name) => {
      const button = make('button', { className: 'choice', type: 'button', textContent: `Same house: ${name}` });
      button.addEventListener('click', () => { $('unit-nickname').value = name; });
      return button;
    }));
  };
  draw([]);
  const units = await getAll('units');
  draw(suggestHouses(units));
  if (units.some((u) => u.location) && await alreadyAllowed()) draw(suggestHouses(units, await whereAmI()));
}

function showResult(body, photo, takenEarlier) {
  currentPhoto = photo;
  scanned = { ...body.fields };
  const { shown, empty } = splitFields(body.fields);
  const rows = (keys) => keys.map((k) => fieldRow(k, body.fields[k]));
  $('fields').replaceChildren(...rows(shown));
  $('empty-fields').replaceChildren(...rows(empty));
  $('empty-toggle').hidden = empty.length === 0;
  showEmptyFields(false);
  showConfidence();
  $('scan-recalls').replaceChildren(recallCheck(() => $('field-brand').value));
  spot = takenEarlier ? null : alreadyAllowed().then((ok) => (ok ? whereAmI() : null)).catch(() => null);
  // A photo from the waiting list may have been taken at another address.
  $('save-location').checked = !takenEarlier && localStorage.getItem(LOCATION_KEY) !== 'no';
  const warnings = [...body.warnings, ...body.photo.problems.map((p) => ADVICE[p])];
  $('scan-warnings').replaceChildren(...warnings.map((w) => make('p', { className: 'yellow mb-2 font-bold', textContent: w })));
  $('unit-nickname').value = '';
  $('unit-part').value = body.equipment ?? '';
  $('part-note').textContent = body.equipment ? 'The AI chose this. Change it if it is wrong.' : 'The AI could not tell. Please choose.';
  offerHouses().catch(() => {});
  $('unit-notes').value = '';
  offerCalculator();
  $('scan-result').hidden = false;
  $('scan-result').scrollIntoView({ block: 'start' });
  speakSummary();
}

async function saveUnit() {
  const unit = {
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    nickname: $('unit-nickname').value.trim(),
    part: $('unit-part').value || null,
    notes: $('unit-notes').value.trim(),
    fields: Object.fromEntries(all('[data-field]').map((i) => [i.dataset.field, i.value.trim() || null])),
    readings: [],
  };
  if ($('save-photos').checked) unit.photo = currentPhoto;
  await put('units', unit);
  if ($('save-location').checked) addLocation(unit.id);
}

// Runs after the unit is safely saved, because finding the location can take a while.
async function addLocation(id) {
  const tell = (text) => {
    $('scan-status').textContent = text;
    $('units-status').textContent = text;
  };
  try {
    const { lat, lon } = await spot ?? await whereAmI();
    const latest = await getOne('units', id);
    if (!latest) return;
    await put('units', { ...latest, location: { lat, lon } });
    tell('Unit saved with its location.');
    document.dispatchEvent(new Event('unit-located'));
  } catch (error) {
    tell(`Unit saved without a location. ${error.message}`);
  }
}

function closeResult(message) {
  quiet();
  currentPhoto = null;
  scanned = {};
  $('scan-result').hidden = true;
  say(message);
}

function stopCamera() {
  camera?.getTracks().forEach((t) => t.stop());
  camera = null;
  $('live').hidden = true;
}

async function startCamera() {
  stopCamera();
  try {
    camera = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    $('video').srcObject = camera;
    $('live').hidden = false;
    await $('video').play();
  } catch {
    stopCamera();
    say('The live camera is not available. Use "Take nameplate photo" instead.', true);
  }
}

function captureFrame() {
  const video = $('video');
  const canvas = make('canvas', { width: video.videoWidth, height: video.videoHeight });
  canvas.getContext('2d').drawImage(video, 0, 0);
  stopCamera();
  scanPicture(canvas);
}

export function startScanner({ refrigerants, openCalculator }) {
  supported = refrigerants;
  for (const [value, label] of Object.entries(PARTS)) $('unit-part').add(new Option(label, value));
  for (const id of ['photo-camera', 'photo-library']) {
    $(id).addEventListener('change', (event) => {
      const [file] = event.target.files;
      event.target.value = '';
      if (file) scanPicture(file);
    });
  }
  // Every button that can start a scan also unlocks sound.
  for (const id of ['photo-camera', 'photo-library', 'live-capture', 'queue-send']) {
    $(id).addEventListener('click', unlockAudio);
  }
  startVoice({
    fields: () => scanned,
    next: () => run(async () => {
      await saveUnit();
      closeResult('Unit saved. Ready for the next one.');
      window.scrollTo(0, 0);
    }),
  });
  $('live-start').addEventListener('click', startCamera);
  $('live-capture').addEventListener('click', captureFrame);
  $('live-stop').addEventListener('click', stopCamera);

  $('passcode-form').addEventListener('submit', (event) => {
    event.preventDefault();
    unlockAudio();
    const passcode = $('passcode').value.trim();
    if (!passcode) return;
    localStorage.setItem(PASSCODE_KEY, passcode);
    $('passcode').value = '';
    $('passcode-box').hidden = true;
    const held = waiting;
    waiting = null;
    if (held) run(() => send(held.photo, held.queueId));
  });

  $('queue-send').addEventListener('click', () => run(async () => {
    const [next] = await getAll('queue');
    $('scan-result').hidden = true;
    if (next) await send(next.photo, next.id);
  }));
  $('queue-delete').addEventListener('click', () => run(async () => {
    const [next] = await getAll('queue');
    if (next) await remove('queue', next.id);
    await showQueue();
    say('One waiting photo deleted.');
  }));

  $('save-photos').checked = localStorage.getItem(PHOTO_KEY) === 'yes';
  $('save-photos').addEventListener('change', (e) => localStorage.setItem(PHOTO_KEY, e.target.checked ? 'yes' : 'no'));
  $('empty-toggle').addEventListener('click', () => showEmptyFields($('empty-fields').hidden));
  $('save-location').addEventListener('change', (e) => localStorage.setItem(LOCATION_KEY, e.target.checked ? 'yes' : 'no'));
  $('use-refrigerant').addEventListener('click', (e) => {
    openCalculator(e.target.dataset.refrigerant, plateTarget(scanned.targetSubcool));
  });
  $('unit-save').addEventListener('click', () => run(async () => {
    await saveUnit();
    closeResult('');
    show('units');
  }));
  $('scan-discard').addEventListener('click', () => closeResult('Scan discarded.'));

  document.addEventListener('screen', (event) => {
    if (event.detail === 'scan') showQueue();
    else {
      stopCamera();
      quiet();
    }
  });
}
