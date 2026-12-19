# Putting the app online

Do these steps yourself, because they involve your accounts and secrets.
Never paste the key or passcode into a chat, a file in this project, or GitHub.

## 1. Get a Google AI key
1. Go to https://aistudio.google.com and sign in.
2. Choose "Get API key" and create one. Keep the page open for step 3.

Privacy: on the free tier Google may use submitted photos to improve its products, and human reviewers may see them.
Google says not to submit sensitive, confidential or personal information. The paid tier has different terms.
Terms: https://ai.google.dev/gemini-api/terms

## 2. Connect Cloudflare to GitHub
1. Sign in at https://dash.cloudflare.com (create a free account if needed).
2. Create a Pages project and connect it to the `hvac-warmup` repository.
3. Build command: `npm run build`. Output folder: `dist`.

## 3. Add two secrets
In the Pages project settings, find "Variables and Secrets" and add both as type Secret:
- `GEMINI_API_KEY`: the key from step 1
- `TEAM_PASSCODE`: a long passcode you make up, at least 12 characters

Then redeploy so the secrets take effect.

## 4. Put it on the phone
Open the site address on the phone. iPhone: Share, then Add to Home Screen. Android: menu, then Install app.

## Changing the AI later
The model is one line in `server/config.js`.
