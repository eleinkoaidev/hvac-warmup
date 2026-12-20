// Cloudflare Pages Function: POST /api/scan
// Holds the AI key, checks the team passcode, and returns cleaned nameplate fields.
import {
  DEFAULT_VISION_MODEL, MAX_IMAGE_BASE64_LENGTH, MAX_REQUESTS_PER_MINUTE, PROVIDER_TIMEOUT_MS, THINKING_LEVEL,
} from '../../server/config.js';
import { pickProvider } from '../../server/providers/index.js';
import { PROMPT, SCHEMA, cleanResult } from '../../src/lib/nameplate.js';

const reply = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});
const problem = (status, code, message) => reply(status, { error: { code, message } });

// Basic limit, counted in memory on each Cloudflare server. It slows abuse but is not exact.
const recent = new Map();
function tooMany(ip, now = Date.now()) {
  if (recent.size > 5000) recent.clear();
  const times = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  times.push(now);
  recent.set(ip, times);
  return times.length > MAX_REQUESTS_PER_MINUTE;
}

// Comparing fixed-length hashes avoids leaking how much of the passcode was right.
async function samePasscode(given, expected) {
  const hash = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([hash(given), hash(expected)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export async function onRequestPost({ request, env }) {
  // Counted before the passcode check so guessing is limited too.
  if (tooMany(request.headers.get('CF-Connecting-IP') ?? 'unknown')) {
    return problem(429, 'rate_limit', 'Too many scans in a row. Wait a minute and try again.');
  }

  const { provider, model } = pickProvider(env.VISION_MODEL || DEFAULT_VISION_MODEL);
  const apiKey = env[provider.keyName];
  if (!env.TEAM_PASSCODE || !apiKey) {
    return problem(503, 'not_set_up', 'The scanner is not set up on the server yet.');
  }
  if (!(await samePasscode(request.headers.get('X-Passcode') ?? '', env.TEAM_PASSCODE))) {
    return problem(401, 'passcode', 'That passcode is not right.');
  }

  const tooBig = () => problem(413, 'too_big', 'That photo is too large.');
  if (Number(request.headers.get('Content-Length')) > MAX_IMAGE_BASE64_LENGTH + 1000) return tooBig();
  const image = (await request.json().catch(() => null))?.image;
  if (typeof image !== 'string') return problem(400, 'bad_image', 'No photo was received.');
  if (image.length > MAX_IMAGE_BASE64_LENGTH) return tooBig();
  // Every JPEG starts with these characters in base64.
  if (!image.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
    return problem(400, 'bad_image', 'That file is not a JPEG photo.');
  }

  let text;
  try {
    text = await provider.readImage({
      model, apiKey, prompt: PROMPT, schema: SCHEMA, imageBase64: image, thinking: THINKING_LEVEL,
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch (error) {
    console.error('AI request failed:', error.message);
    return error.status === 429
      ? problem(503, 'ai_limit', 'The AI service has reached its limit for now. Try again later.')
      : problem(502, 'ai_failed', 'The AI service did not answer. Try again.');
  }
  try {
    return reply(200, cleanResult(text));
  } catch {
    return problem(502, 'ai_unclear', 'The AI answer could not be read. Try another photo.');
  }
}
