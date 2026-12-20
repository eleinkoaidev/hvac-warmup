# Handoff notes, 2026-12-19

Start here in a new session. Plain-language status first, technical details after.

## Where things stand

- Done and pushed to master: calculator with seven refrigerants, offline use, nameplate scanner, spoken results and voice commands, saved units.
- 91 automatic checks passed on the last full run (`npm test`).
- Live since 2026-12-20 at https://hvac.eleinko.com. A push to master goes live by itself. Both scanner secrets are set.
- First real scan worked on 2026-12-20 (a 1989 furnace plate).
- Added 2026-12-20: confidence colors, recall lookup (CPSC, called from the phone), furnace and subcool plate fields, units near me.
- Unit locations stay on the phone and go into exported files. There is still no online database.

## Waiting on the owner

1. Follow `SETUP.md`: Google Gemini key, Cloudflare Pages project, two secrets. Never paste the key or passcode into chat.
2. Send `QUESTIONS.md` (12 questions) to the tech and bring back the answers.
3. Share the site's web address once it is up, so it can be checked.

## Next work

1. Check the live site, then run the checklist below.
2. Fault codes by brand. Needs the brand list (question 9) and manufacturer sources.
3. Serial number date decoding. No rules exist in `data/` yet. Needs brands and verified sources.
4. Revisit color limits, wet bulb presets and safety text after the answers arrive.
5. Change `verified` to true only after the tech has checked a table against a chart they trust.

## Never tested for real

- A real Gemini call. AI replies were simulated, so nameplate reading accuracy is unknown.
- A real phone, live camera, real microphone or Bluetooth headset.
- A live deployment.
- The Export button was not clicked in a browser. Its logic has unit tests.

## Checklist on a real phone

1. R-454B: suction 107, suction line 52, head 345.9, liquid line 100. Expect superheat 12.0 and subcool 10.0.
2. R-407C: suction 63.2, suction line 50, head 260.3, liquid line 101. Expect superheat 10.0 and subcool 9.0.
3. Open once, turn on airplane mode, reopen. The calculator should still work.
4. Scan a real nameplate and compare every value with the plate.
5. Try the summary, "repeat", "more detail" and "next unit" through the headset.

## Standing rules

- No em dashes in comments, app text or messages. Explain things in plain language.
- Say whether each command is read-only or changes something before running it.
- Never write refrigerant numbers, fault codes or serial rules from memory. Every record in `data/` needs `source`, `retrievedOn` and `verified`. Leave out anything without a credible source and say so. If a source cannot be opened, ask for the exact chart or PDF text.
- Show the UNVERIFIED badge for `verified: false`.
- Unreadable nameplate fields are null, never guessed. Speak only plate data, typed values or verified records.
- Keep the API key out of client code. No accounts, login system or database.
- Strip photo location data, shrink photos, and do not store them by default.
- Use Vitest only. Every calculation needs at least three worked examples in test names.
- Small steps, one commit each. Finish a phase with a manual checklist and a list of uncertainties.
- Pushing straight to master was approved, as was continuing between phases without stopping.

## Technical details

- `npm test` runs the checks. `npm run build` writes `dist/`.
- Local app with the scan server: build, then `npx wrangler pages dev --port 8788 --ip 127.0.0.1`.
- `.dev.vars` is local, ignored by git, and holds a test passcode and a fake Gemini key. Real scans fail with it.
- Scan model and limits: `server/config.js`. Google code: `server/providers/gemini.js`. Endpoint: `functions/api/scan.js`.
- The rate limit of 10 scans a minute is kept in server memory, so it is approximate. The passcode is the main protection.
- Offline support: `src/sw-template.js`. Keep `ignoreVary: true`; without it the offline page lost its styling and scripts.
- Icon artwork: `art/gauge.py` (Blender).
- Google's free tier may let staff see submitted photos. The tech should ask their employer before photographing customer equipment.
