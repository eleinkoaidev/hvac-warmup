import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from '../functions/api/scan.js';

const env = { TEAM_PASSCODE: 'test-passcode', GEMINI_API_KEY: 'test-key' };
const good = {
  photo: { usable: true, problems: [] },
  fields: { model: { value: 'TEST-123', confidence: 'high', printed: true } },
};
let nextIp = 1;
const send = ({ passcode = 'test-passcode', image = '/9j/AAAA', ip = `ip-${nextIp++}`, settings = env } = {}) =>
  onRequestPost({
    env: settings,
    request: new Request('https://example.test/api/scan', {
      method: 'POST',
      headers: { 'X-Passcode': passcode, 'CF-Connecting-IP': ip },
      body: JSON.stringify({ image }),
    }),
  });
const code = async (response) => [response.status, (await response.json()).error?.code];
const geminiSays = (body, status = 200) => fetch.mockImplementation(async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
  vi.spyOn(console, 'error').mockImplementation(() => {});
  geminiSays({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(good) }] }] });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('scan server', () => {
  it('returns cleaned fields for a good request', async () => {
    const response = await send();
    expect(response.status).toBe(200);
    expect((await response.json()).fields.model.value).toBe('TEST-123');
  });
  it('asks Google not to store the photo, and keeps the key out of the address', async () => {
    await send();
    const [url, options] = fetch.mock.calls[0];
    expect(url).not.toContain('test-key');
    expect(options.headers['x-goog-api-key']).toBe('test-key');
    expect(JSON.parse(options.body)).toMatchObject({ model: 'gemini-helium', store: false });
  });
  it('asks for low thinking and does not demand empty fields, to stay fast', async () => {
    await send();
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.generation_config).toEqual({ thinking_level: 'low' });
    expect(body.response_format.schema.properties.fields.required).toBeUndefined();
  });
  it('fills in fields the AI left out as empty', async () => {
    const { fields } = await (await send()).json();
    expect(Object.keys(fields)).toHaveLength(18);
    expect(fields.serial).toEqual({ value: null, confidence: 'low', printed: false });
  });
  it('rejects a wrong or missing passcode without calling the AI', async () => {
    expect(await code(await send({ passcode: 'wrong' }))).toEqual([401, 'passcode']);
    expect(await code(await send({ passcode: '' }))).toEqual([401, 'passcode']);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('refuses to run if a secret is missing', async () => {
    expect(await code(await send({ settings: { GEMINI_API_KEY: 'k' }, passcode: '' }))).toEqual([503, 'not_set_up']);
    expect(await code(await send({ settings: { TEAM_PASSCODE: 'p' } }))).toEqual([503, 'not_set_up']);
  });
  it('rejects photos that are missing, too big, or not JPEG', async () => {
    expect(await code(await send({ image: null }))).toEqual([400, 'bad_image']);
    expect(await code(await send({ image: 'iVBORw0KGgo' }))).toEqual([400, 'bad_image']);
    expect(await code(await send({ image: `/9j/${'A'.repeat(2_800_000)}` }))).toEqual([413, 'too_big']);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('allows 10 scans a minute from one address, blocks the 11th, not others', async () => {
    for (let i = 0; i < 10; i++) expect((await send({ ip: 'busy' })).status).toBe(200);
    expect(await code(await send({ ip: 'busy' }))).toEqual([429, 'rate_limit']);
    expect((await send({ ip: 'someone-else' })).status).toBe(200);
  });
  it('gives plain errors when the AI fails, without passing on its message', async () => {
    geminiSays({ error: 'secret detail' }, 500);
    const response = await send();
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('secret detail');
    geminiSays({}, 429);
    expect(await code(await send())).toEqual([503, 'ai_limit']);
    geminiSays({ steps: [] });
    expect(await code(await send())).toEqual([502, 'ai_unclear']);
  });
});
