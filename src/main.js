import r410a from '../data/pt/r-410a.json';
import r22 from '../data/pt/r-22.json';
import r134a from '../data/pt/r-134a.json';
import r404a from '../data/pt/r-404a.json';
import r32 from '../data/pt/r-32.json';
import r454b from '../data/pt/r-454b.json';
import r407c from '../data/pt/r-407c.json';
import { $, all, show } from './dom.js';
import { startScanner } from './scan.js';
import { startUnits } from './units.js';
import { saturationPressure, saturationTemp } from './lib/pt.js';
import {
  GREEN_LIMIT, MIN_TARGET_SUPERHEAT, YELLOW_LIMIT, parseReading, status, subcool, superheat, targetSuperheat,
} from './lib/calc.js';

const tables = [r410a, r22, r134a, r404a, r32, r454b, r407c];
const read = (id) => parseReading($(id).value);

let table = tables[0];
let device = null;

const WHY = {
  piston: 'A fixed orifice cannot adjust itself, so charge is judged by superheat.',
  txv: 'A TXV controls superheat itself, so charge is judged by subcool.',
};

function showSaturation(id, psigId, column) {
  const text = $(psigId).value.trim();
  const temp = saturationTemp(table, read(psigId), column);
  const first = table.rows[0][column];
  const last = table.rows[table.rows.length - 1][column];
  $(id).textContent = temp !== null
    ? `Saturation: ${temp.toFixed(1)}°F`
    : text ? `Enter a number from ${first} to ${last} psig.` : '';
  return temp;
}

function showResult(id, value, target, negativeNote) {
  const result = status(value, target);
  let level = result ? result.level : '';
  let note = '';
  if (result) note = `${result.diff > 0 ? '+' : ''}${result.diff.toFixed(1)}° from target`;
  // Below zero the line reading and the pressure disagree, so never show green.
  if (value !== null && value < 0) {
    level = 'red';
    note = negativeNote;
  }
  $(id).textContent = value === null ? '--' : `${value.toFixed(1)}°`;
  $(id).className = `block text-5xl font-black leading-tight ${level || 'text-white'}`;
  $(`${id}-note`).textContent = note;
  $(`${id}-note`).className = `text-sm font-bold ${level}`;
}

function update() {
  const suctionSat = showSaturation('suction-sat', 'suction-psig', 'dew');
  const headSat = showSaturation('head-sat', 'head-psig', 'bubble');
  const suction = read('suction-psig');
  const head = read('head-psig');
  $('swap-warning').hidden = suction === null || head === null || head > suction;

  let shTarget = null;
  let scTarget = null;
  if (device === 'piston') {
    const target = targetSuperheat(read('indoor-wb'), read('outdoor-db'));
    if (target?.usable) shTarget = target.value;
    $('target-sh').textContent = !target ? '--' : target.usable
      ? `${target.value.toFixed(1)}°`
      : `below ${MIN_TARGET_SUPERHEAT}°. Charge cannot be judged by superheat in these conditions. Check the manufacturer chart.`;
  }
  if (device === 'txv') scTarget = read('target-sc');

  showResult('sh', superheat(read('suction-line'), suctionSat), shTarget, 'Below zero. Check readings, liquid may be returning.');
  showResult('sc', subcool(headSat, read('liquid-line')), scTarget, 'Below zero. Check readings, liquid line may be flashing.');

  all('[data-wb]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.wb) === read('indoor-wb'))));
}

function updateSlider() {
  const t = Number($('slider').value);
  const liquid = saturationPressure(table, t, 'bubble').toFixed(1);
  const vapor = saturationPressure(table, t, 'dew').toFixed(1);
  $('slider-temp').textContent = `${t}°F`;
  $('slider-psig').textContent = table.singleColumn ? `${liquid} psig` : `Liquid ${liquid} / Vapor ${vapor} psig`;
}

function chooseRefrigerant() {
  table = tables.find((t) => t.refrigerant === $('refrigerant').value);
  document.documentElement.style.setProperty('--accent', table.color);
  $('unverified').hidden = table.verified;
  $('a2l').hidden = table.safetyClass !== 'A2L';
  $('source').textContent = table.source.name;
  $('source').href = table.source.url;
  $('retrieved').textContent = `(retrieved ${table.retrievedOn})`;
  const slider = $('slider');
  const temp = slider.dataset.ready ? slider.value : 40;
  slider.min = table.rows[0].t;
  slider.max = table.rows[table.rows.length - 1].t;
  slider.value = temp;
  slider.dataset.ready = 'yes';
  updateSlider();
  update();
}

function chooseDevice(name) {
  device = name;
  all('[data-device]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.device === name)));
  $('device-why').textContent = WHY[name] ?? 'Pick one to see the right target.';
  $('piston-target').hidden = name !== 'piston';
  $('txv-target').hidden = name !== 'txv';
  update();
}

function currentReading() {
  const suctionLine = read('suction-line');
  const liquidLine = read('liquid-line');
  const suctionPsig = read('suction-psig');
  const headPsig = read('head-psig');
  return {
    date: new Date().toISOString(),
    refrigerant: table.refrigerant,
    suctionPsig,
    suctionLine,
    headPsig,
    liquidLine,
    superheat: superheat(suctionLine, saturationTemp(table, suctionPsig, 'dew')),
    subcool: subcool(saturationTemp(table, headPsig, 'bubble'), liquidLine),
  };
}

for (const t of tables) $('refrigerant').add(new Option(t.refrigerant, t.refrigerant));
$('thresholds').textContent =
  `Green: within ${GREEN_LIMIT}° of target. Yellow: within ${YELLOW_LIMIT}°. Red: more than ${YELLOW_LIMIT}° off.`;

all('[data-open]').forEach((b) => b.addEventListener('click', () => show(b.dataset.open)));
all('[data-home]').forEach((b) => b.addEventListener('click', () => show('home')));
all('[data-device]').forEach((b) => b.addEventListener('click', () => chooseDevice(b.dataset.device)));
all('[data-wb]').forEach((b) => b.addEventListener('click', () => {
  $('indoor-wb').value = b.dataset.wb;
  update();
}));
all('[data-step]').forEach((b) => b.addEventListener('click', () => {
  $('slider').value = Number($('slider').value) + Number(b.dataset.step);
  updateSlider();
}));
// iPhone number pads have no minus key.
$('suction-sign').addEventListener('click', () => {
  const field = $('suction-line');
  const text = field.value.trim();
  field.value = text.startsWith('-') ? text.slice(1) : `-${text}`;
  update();
});
all('#charging input[type="text"]').forEach((i) => i.addEventListener('input', update));
$('target-sc').addEventListener('input', () => { $('target-from-plate').hidden = true; });
$('slider').addEventListener('input', updateSlider);
$('refrigerant').addEventListener('change', chooseRefrigerant);

chooseDevice(null);
chooseRefrigerant();
startUnits({ currentReading });
startScanner({
  refrigerants: tables.map((t) => t.refrigerant),
  openCalculator(refrigerant, target) {
    $('refrigerant').value = refrigerant;
    $('target-sc').value = target ?? '';
    $('target-from-plate').hidden = target === null;
    chooseRefrigerant();
    show('charging');
  },
});

// Keeps a copy of the app on the phone so it opens with no signal.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => { $('offline').textContent = 'Saved on this phone. Works with no signal.'; })
    .catch(() => { $('offline').textContent = 'Not saved for offline use yet. Open the app again with a signal.'; });
}
