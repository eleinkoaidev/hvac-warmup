# Handoff notes, 2026-12-20

Start here in a new session. Plain-language status first, technical details after.

## Where things stand

- Live at https://hvac.eleinko.com. A push to master goes live by itself in about a minute. Both scanner secrets are set in Cloudflare.
- Everything is pushed. 127 automatic checks passed on the last run (`npm test`).
- Working: calculator with seven refrigerants, offline use, nameplate scanner with confidence colors and a progress screen, recall lookup (CPSC), spoken results and voice commands.
- Saved units: grouped by house, editable, notes with a save button, share one unit or a whole house as a file, importing merges instead of duplicating.
- Units Near Me: shows that it is looking, then flashes and shows a NEARBY badge when a saved house is close.
- Units, notes and locations are stored only on each phone. Locations are included in shared files. There is no online database.

## Proven on the owner's real phone

- Scanning one 1989 furnace plate. The second scan took 6.1 seconds and every value matched the plate.
- Saving a location, finding the house again, and the flash.

## Resume here

1. The owner scans an outdoor unit, taps "Same house", saves, and sends the plate photo and result screenshots. Compare every value, especially refrigerant, charge and amp ratings.
2. If that is good, the owner sends the tech the address and the passcode. The tech is in another state and tests alone.
3. The owner sends `QUESTIONS.md` (12 questions) to the tech and brings back the answers. Offered: rewrite it as a short text message.

## Later, not started

- Fault codes by brand, and unit age from serial numbers. Both need the brand list (question 9) and verified sources.
- A button that finds the manual for a scanned model.
- A shared online database. Advice given: use the app for a week or two first. It would also need a change to the "no database" rule below.
- Revisit color limits, wet bulb presets and safety text after the answers arrive.
- Change `verified` to true only after the tech has checked a table against a chart they trust.

## Never tested for real

- An outdoor unit plate.
- Sharing a unit or house between two phones.
- Offline use on the live site.
- Voice commands, a real microphone or a Bluetooth headset.

## Lessons learned

- Leave `THINKING_LEVEL` in `server/config.js` at `low`. `high` was slow. At `low`, one faint date digit was already marked green instead of yellow, so do not go down to `minimal`.
- The first open after an update can show the old version. Close and reopen the app.
- A Cloudflare secret once failed because its name had a trailing space.
- The address sometimes fails to resolve on the owner's home network. Cause not confirmed. Trying again works.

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
