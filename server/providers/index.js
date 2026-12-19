import * as gemini from './gemini.js';

// To add another AI service, write a file with the same two exports
// (keyName and readImage) and list it here.
const providers = { gemini };

export function pickProvider(setting) {
  const split = setting.indexOf(':');
  const provider = providers[setting.slice(0, split)];
  if (!provider) throw new Error(`Unknown AI provider in "${setting}"`);
  return { provider, model: setting.slice(split + 1) };
}
