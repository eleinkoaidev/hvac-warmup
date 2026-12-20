// Google Gemini, Interactions API.
// Docs: https://ai.google.dev/gemini-api/docs/image-understanding
//       https://ai.google.dev/gemini-api/docs/structured-output

export const keyName = 'GEMINI_API_KEY';

export async function readImage({ model, apiKey, prompt, schema, imageBase64, thinking, signal }) {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'Api-Revision': '2026-05-20',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      model,
      store: false, // do not keep the photo as a saved interaction
      input: [
        { type: 'text', text: prompt },
        { type: 'image', data: imageBase64, mime_type: 'image/jpeg' },
      ],
      generation_config: { thinking_level: thinking },
      response_format: { type: 'text', mime_type: 'application/json', schema },
    }),
  });
  if (!response.ok) {
    const error = new Error(`Gemini returned ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return findText(await response.json());
}

function findText(reply) {
  if (typeof reply.output_text === 'string') return reply.output_text;
  const output = (reply.steps ?? []).filter((s) => s.type === 'model_output');
  return output.flatMap((s) => s.content ?? [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('');
}
