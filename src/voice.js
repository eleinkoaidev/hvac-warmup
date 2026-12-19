// Spoken results and voice commands for the scan screen.
import { $ } from './dom.js';
import { moreDetail, summary, understand } from './lib/speech.js';

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const synth = window.speechSynthesis;

let getFields = () => ({});
let onNext = () => {};
let lastSpoken = '';
let listening = false; // the user turned voice commands on
let ear = null;

// Phones only allow speech after a tap, so the scan buttons call this.
export function unlockAudio() {
  if (!synth || synth.speaking) return;
  const silent = new SpeechSynthesisUtterance(' ');
  silent.volume = 0;
  synth.speak(silent);
}

export function speak(text) {
  lastSpoken = text;
  $('spoken-text').textContent = text;
  if (!synth) return;
  stopEar(); // so the app does not hear itself
  synth.cancel();
  const words = new SpeechSynthesisUtterance(text);
  words.lang = 'en-US';
  words.rate = 0.95;
  words.onend = words.onerror = () => { if (listening && !synth.speaking) startEar(); };
  synth.speak(words);
}

export function speakSummary() {
  speak(summary(getFields()));
}

function act(action) {
  if (action === 'repeat') speak(lastSpoken || summary(getFields()));
  if (action === 'more') speak(moreDetail(getFields()));
  if (action === 'next') onNext();
}

function stopEar() {
  const old = ear;
  ear = null;
  old?.abort();
}

function startEar() {
  stopEar();
  const mine = new Recognition();
  ear = mine;
  mine.lang = 'en-US';
  mine.onresult = (event) => {
    if (ear !== mine) return;
    const heard = event.results[0][0].transcript;
    $('voice-status').textContent = `Heard: ${heard}`;
    const { action, say } = understand(heard, getFields());
    if (action) act(action);
    else speak(say);
  };
  mine.onerror = (event) => {
    if (ear !== mine || event.error === 'no-speech') return;
    turnOff(event.error === 'network'
      ? 'Voice commands need a signal. Use the buttons.'
      : 'Voice commands are not available. Use the buttons.');
  };
  // Phones stop listening after a few seconds of silence, so start again.
  mine.onend = () => { if (ear === mine && listening) setTimeout(() => { if (ear === mine) startEar(); }, 250); };
  mine.start();
}

function turnOff(message = '') {
  listening = false;
  stopEar();
  $('voice-toggle').setAttribute('aria-pressed', 'false');
  $('voice-toggle').textContent = 'Turn on voice commands';
  $('voice-status').textContent = message;
}

function turnOn() {
  listening = true;
  synth?.cancel();
  $('voice-toggle').setAttribute('aria-pressed', 'true');
  $('voice-toggle').textContent = 'Turn off voice commands';
  $('voice-status').textContent = 'Listening. Say "repeat", "more detail", "next unit", or ask for a value such as "voltage".';
  startEar();
}

export function quiet() {
  turnOff();
  synth?.cancel();
}

export function startVoice({ fields, next }) {
  getFields = fields;
  onNext = next;
  $('say-repeat').addEventListener('click', () => act('repeat'));
  $('say-more').addEventListener('click', () => act('more'));
  $('say-next').addEventListener('click', () => act('next'));
  $('say-stop').addEventListener('click', quiet);
  $('voice-toggle').hidden = !Recognition;
  if (Recognition) $('voice-toggle').addEventListener('click', () => (listening ? turnOff() : turnOn()));
  else $('voice-status').textContent = 'This browser has no voice commands. Use the buttons.';
}
