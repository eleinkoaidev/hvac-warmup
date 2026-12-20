// Decides what to say. Only values read from the plate are ever spoken.
import { FIELDS } from './nameplate.js';

export const NO_DATA = 'I do not have verified data for that.';
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

// "24ACC60" becomes "two four A C C, six zero".
export function spellOut(code) {
  let out = '';
  let last = '';
  for (const c of code.toUpperCase()) {
    const kind = /\d/.test(c) ? 'digit' : /[A-Z]/.test(c) ? 'letter' : 'gap';
    if (kind === 'gap') {
      if (last) last = 'gap';
      continue;
    }
    const pause = last === 'gap' || (last === 'letter' && kind === 'digit');
    out += `${out ? (pause ? ', ' : ' ') : ''}${kind === 'digit' ? DIGITS[c] : c}`;
    last = kind;
  }
  return out;
}

const SPELLED = ['model', 'serial', 'refrigerant'];
const AMPS = ['mca', 'mocp', 'compressorRla', 'compressorLra', 'fanFla'];
const SPOKEN_NAME = {
  ...FIELDS,
  mca: 'M C A',
  mocp: 'M O C P',
  compressorRla: 'compressor R L A',
  compressorLra: 'compressor L R A',
  fanFla: 'fan motor F L A',
  capacity: 'capacity',
};

// A value can be spoken if it was printed on the plate, or typed in by the user.
const speakable = (f) => Boolean(f?.value) && f.printed && f.confidence !== 'low';

export function sayField(key, fields) {
  const field = fields[key];
  if (!speakable(field)) return null;
  let value = field.value.replaceAll('/', ' or ');
  if (SPELLED.includes(key)) value = spellOut(field.value);
  else if (AMPS.includes(key)) value = value.replace(/(\d)\s*A(MPS?)?\b/gi, '$1 amps');
  return `${SPOKEN_NAME[key]} ${value}`;
}

const sentence = (keys, fields) => {
  const parts = keys.map((k) => sayField(k, fields)).filter(Boolean);
  return parts.length ? `${parts.join(', ')}.` : '';
};

// Three sentences at most.
export function summary(fields) {
  const unsure = Object.values(fields).filter((f) => f.value && !speakable(f)).length;
  return [
    sentence(['brand', 'model'], fields) || 'I could not read the model clearly.',
    sentence(['refrigerant', 'factoryCharge', 'mca', 'mocp'], fields),
    unsure ? `${unsure} ${unsure === 1 ? 'value needs' : 'values need'} checking on the screen.` : '',
  ].filter(Boolean).join(' ');
}

const IN_SUMMARY = ['brand', 'model', 'refrigerant', 'factoryCharge', 'mca', 'mocp'];
export function moreDetail(fields) {
  return Object.keys(FIELDS).filter((k) => !IN_SUMMARY.includes(k))
    .map((k) => sentence([k], fields)).filter(Boolean).join(' ') || 'There is nothing more I could read clearly.';
}

const QUESTIONS = [
  ['mca', /\bm ?c ?a\b|minimum circuit/],
  ['mocp', /\bm ?o ?c ?p\b|max(imum)? (fuse|breaker|over)|breaker|fuse/],
  ['compressorRla', /\br ?l ?a\b|rated load/],
  ['compressorLra', /\bl ?r ?a\b|locked rotor/],
  ['fanFla', /\bf ?l ?a\b|fan (motor )?amps/],
  ['serial', /\bserial\b/],
  ['model', /\bmodel\b/],
  ['manufactureDate', /\b(manufactured?|date|how old|year)\b/],
  ['factoryCharge', /\bcharge\b/],
  ['refrigerant', /\brefrigerant\b/],
  ['voltage', /\bvolt(s|age)?\b/],
  ['phase', /\bphase\b/],
  ['capacity', /\b(ton|tons|tonnage|btu|capacity)\b/],
  ['brand', /\b(brand|make)\b/],
];
// Settings that are sometimes printed on the plate.
const PLATE_SETTINGS = [
  ['targetSubcool', /\btarget sub ?cool(ing)?\b/],
  ['gasPressure', /\b(gas|manifold) pressure\b/],
  ['temperatureRise', /\btemp(erature)? rise\b/],
  ['btuInput', /\b(btu|gas) input\b|\binput btus?\b/],
];
const ADVICE = /\b(should|why|fix|fault|error|code|add|normal)\b/;
// These ask for advice or a live reading, which the plate cannot answer.
const NOT_ON_PLATE = /\b(should|target|superheat|sub ?cool(ing)?|pressure|why|fix|fault|error|code|add|normal)\b/;

// Returns { action } for a command or { say } for an answer.
export function understand(heard, fields) {
  const text = heard.toLowerCase();
  if (/\b(repeat|again)\b/.test(text)) return { action: 'repeat' };
  if (/\bnext unit\b/.test(text)) return { action: 'next' };
  if (/\bmore( detail| details)?\b/.test(text)) return { action: 'more' };
  const setting = !ADVICE.test(text) && PLATE_SETTINGS.find(([, pattern]) => pattern.test(text));
  if (!setting && NOT_ON_PLATE.test(text)) return { say: NO_DATA };
  const match = setting || QUESTIONS.find(([, pattern]) => pattern.test(text));
  const answer = match && sayField(match[0], fields);
  return { say: answer ? `${answer}.` : NO_DATA };
}
