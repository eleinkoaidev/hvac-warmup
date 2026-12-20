// Which AI reads nameplates, written as "provider:model".
// Change this one line, or set VISION_MODEL in Cloudflare, to switch.
export const DEFAULT_VISION_MODEL = 'gemini:gemini-helium';

// How long the AI reasons before answering: minimal, low, medium, high or xhigh.
// Lower is faster. If plates are misread too often, try medium.
export const THINKING_LEVEL = 'low';

export const MAX_IMAGE_BASE64_LENGTH = 2_800_000; // about 2 MB of photo
export const MAX_REQUESTS_PER_MINUTE = 10;
export const PROVIDER_TIMEOUT_MS = 45_000;
