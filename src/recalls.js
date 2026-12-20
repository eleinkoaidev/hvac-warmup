// A button that looks up safety recalls for a brand. Only the brand name is sent.
import { make } from './dom.js';
import { brandNames, pickRecalls, recallAddresses } from './lib/recalls.js';

async function findRecalls(names) {
  const lists = await Promise.all(names.flatMap(recallAddresses).map(async (url) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Recall service returned ${response.status}`);
    return response.json();
  }));
  return pickRecalls(lists.flat(), names);
}

export function recallCheck(getBrand) {
  const button = make('button', { className: 'choice', type: 'button', textContent: 'Check for safety recalls' });
  const result = make('div', { className: 'mt-3 grid gap-3 text-sm text-gray-200' });
  result.setAttribute('role', 'status');
  const say = (text) => result.replaceChildren(make('p', { className: 'font-bold', textContent: text }));

  button.addEventListener('click', async () => {
    const names = brandNames(getBrand());
    if (!names.length) {
      say('Enter the brand first.');
      return;
    }
    button.disabled = true;
    say('Checking the government recall list...');
    try {
      const recalls = await findRecalls(names);
      if (recalls.length) {
        result.replaceChildren(
          make('p', {
            className: 'yellow font-bold',
            textContent: `${recalls.length} found for this brand, newest first. They may not cover this unit. `
              + 'Open each one and compare the model and serial.',
          }),
          ...recalls.map((r) => make('a', {
            className: 'block rounded-xl border border-gray-600 p-3 underline',
            href: r.url,
            target: '_blank',
            rel: 'noopener',
            textContent: `${r.date}: ${r.title}`,
          })),
        );
      } else {
        say('No heating or cooling recalls found under this brand name. That does not prove there are none. '
          + 'The maker may be listed under another name.');
      }
    } catch {
      say('The recall list could not be reached. Check your signal and try again.');
    }
    button.disabled = false;
  });
  return make('div', {}, button, result);
}
