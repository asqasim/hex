# Deploying Hex on Cloudflare (free plan)

Everything runs on Cloudflare's free plan: the website (static files), the API and live games (one Worker
with Durable Objects) and the database (D1). Allow about 30 minutes the first time.

## 1. One-time setup

1. Create a free account at https://dash.cloudflare.com/sign-up and confirm your email.
   You stay on the **Free** plan. Ignore any upgrade prompts.
2. Install Node.js 20 or newer from https://nodejs.org (the LTS download).
3. In a terminal, inside the project folder:
   ```
   npm install
   npx wrangler login
   ```
   `wrangler login` opens a browser tab; click **Allow**.

## 2. Create the database

```
npm run db:create
```
It prints a `database_id`. Open `wrangler.jsonc` and replace `REPLACE_WITH_YOUR_DATABASE_ID` with it.
Then create the tables:
```
npm run db:migrate
```

## 3. Deploy

```
npm run deploy
```
The first time, Wrangler asks you to choose a free `*.workers.dev` subdomain. When it finishes it prints your
address, for example `https://hex.your-name.workers.dev`.

Now set the secret that signs player sessions (any long random text; this command generates one):
```
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
npx wrangler secret put SESSION_SECRET
```
Paste the generated text when asked. Open your address: the game loads, the home screen shows
"N players online", and Multiplayer works with guest accounts.

## 4. Accounts: email sign-in (works out of the box)

Players start as guests and can **create an account with an email and password** from Settings > Account or
their profile. Guests keep their games when they sign up. Nothing extra to configure.

How it works, and its limits:
- The password is stretched in the browser and only the result is sent, so the server never sees the password.
  (This is also what makes it fit the free plan's 10 ms of CPU per request.)
- On sign-up the player gets a one-time **recovery code** and is told to save it. It is the only way back in
  after a forgotten password, because the game cannot send email.
- Five wrong passwords lock that email for 15 minutes.
- Emails are **not verified**, so an email address alone proves nothing. That is why admin rights are given by
  player ID, not by email.
- Not built yet: changing your password while signed in, and email verification or reset emails (these need a
  domain to send from).

**Make yourself admin:** create your own account in the game, open **Settings > Account**, copy your *player ID*
(it looks like `u_ABC123DEF456`), put it in `ADMIN_IDS` in `wrangler.jsonc` (several IDs separated by commas),
and run `npm run deploy`. **Settings > Data** then shows **Admin dashboard**.

**If you deployed an earlier version:** run `npm run db:migrate` before `npm run deploy` (a new migration adds
the email index), and run `npm install` if you have not since the last update.

## Optional: Google sign-in (switched off for now)

The game already has email accounts, so this is not needed. If you want it later: Google's console changes its layout from time to time; these steps follow the current "Google Auth
Platform" layout.

**What you are creating:** a *Client ID*, a public text that tells Google which website is asking people to
sign in. The game's server only accepts sign-ins made for your Client ID. No client secret is needed.

**Before you start:** open `privacy.html` and `terms.html` and replace `YOUR_NAME` and `YOUR_EMAIL` (they are
highlighted) with your details, then run `npm run deploy`. Google needs these pages to be live.

1. **Open the console.** Go to https://console.cloud.google.com and sign in with the Google account that
   will own this project.
2. **Create a project.** Click the project picker at the top (next to the "Google Cloud" logo), then
   **New project**. Name it `Hex` and click **Create**. Make sure `Hex` is the selected project.
3. **Open Google Auth Platform.** Go to https://console.cloud.google.com/auth, or type
   `Google Auth Platform` in the search bar. If it says it is not configured yet, click **Get started**
   and fill in: *App name* `Hex`, *User support email*, *Audience* **External**, *Contact email*, accept the
   policy and **Create**.
4. **Branding page** (left menu). Fill in: app name, support email, developer contact email, and under
   *App domain*: *Application home page* `https://hex.your-name.workers.dev/`, *Privacy policy link*
   `https://hex.your-name.workers.dev/privacy.html`, *Terms of service link*
   `https://hex.your-name.workers.dev/terms.html` (use your own address). Under *Authorized domains* add
   `your-name.workers.dev` (your address without the `hex.` part). Click **Save**.
5. **Audience page.** Click **Publish app** and confirm. Google requires the home page and privacy links
   (step 4) before it allows this. Basic sign-in (name and email) needs no review.
   *If Google refuses the `workers.dev` domain*, keep the status on **Testing** and add every player's Google
   email under **Test users** (up to 100). That works for friends and small groups, and for anything bigger a
   custom domain is the clean fix.
6. **Create the Client ID.** Left menu **Clients**, then **Create client**. *Application type*:
   **Web application**, *Name* `Hex web`. Under **Authorized JavaScript origins** click **Add URI** and enter
   your game's address exactly as Wrangler printed it, for example `https://hex.your-name.workers.dev` (no
   `/` at the end, no path), then add `http://localhost:8787` for local testing. Leave *Authorized redirect
   URIs* empty and click **Create**.
7. **Copy the Client ID** (it ends in `.apps.googleusercontent.com`). You can find it again under **Clients**.
   Ignore the client secret.
8. **Give it to the game.** In `wrangler.jsonc`, inside `vars`, set `"GOOGLE_CLIENT_ID": "<your id>"`, save, and
   run `npm run deploy`.
9. **Try it.** Open your game, then **Settings > Account**. A "Sign in with Google" button appears; after
   signing in your profile shows "Google account".
10. **Admin dashboard (optional).** Put your Google email in `ADMIN_EMAILS` in `wrangler.jsonc` and deploy.
    **Settings > Data** then shows **Admin dashboard**.

If you cannot find "Credentials": older guides say **APIs & Services > Credentials > Create credentials >
OAuth client ID**. That path still exists in some accounts and ends at the same place, but **Google Auth
Platform > Clients** above is the current one.

Problems: an `origin_mismatch` error means the address in step 5 does not match the address in your browser
exactly (check `http` vs `https` and the port). Changes in Google's console can take from 5 minutes to a few
hours to apply. The button not appearing means `GOOGLE_CLIENT_ID` is empty or was not deployed.

What the game stores from Google: your Google account id, email and first name. The email is only used to
recognise admins. "Delete my account" in Settings > Data removes it.

## 5. Optional: human check for new guests (Turnstile)

Cloudflare dashboard > **Turnstile > Add widget** (free). Put the *site key* in `TURNSTILE_SITE_KEY`
(`wrangler.jsonc`) and store the *secret key* with `npx wrangler secret put TURNSTILE_SECRET`, then deploy.
Turn it on if you see bots creating guest accounts; it is invisible for normal players.

## Run it on your computer

```
copy .dev.vars.example .dev.vars        (use `cp` on Mac/Linux)
npm run db:migrate:local
npm run dev
```
Open http://localhost:8787. Local data lives in `.wrangler/` and is never uploaded.

## What the free plan gives you (checked against Cloudflare's docs)

| Resource | Free allowance per day | Typical use at 20 players online, 200 games a day (estimate) |
|---|---|---|
| Worker requests (`/api`, `/ws` only) | 100,000 | a few thousand |
| Durable Object requests | 100,000 (a WebSocket message counts as 1/20) | about 5,000 |
| D1 rows written | 100,000 | under 2,000 |
| D1 rows read | 5,000,000 | under 50,000 |
| Static files (HTML, CSS, JS) | unlimited | any |

Limits reset at 00:00 UTC. If one is ever exceeded, Cloudflare rejects that kind of request until the reset,
so the app also protects itself (below) to stay well inside the allowance.

## Spam control and limits built in

| Protection | Where |
|---|---|
| Guest sign-ups, Google sign-in and WebSocket connections are rate limited per IP; API calls too | Worker (Cloudflare rate-limit bindings) |
| Optional invisible human check for new guests | Turnstile |
| Chat: 300 characters, about 1 message a second, links removed, bad words masked, repeats ignored; 5 strikes = timed mute (5, 15, then 60 minutes) | Room |
| Any socket sending more than ~10 messages a second is disconnected | Room |
| Moves are checked by the server with the same rules as the browser; turn order, time control and swap rule cannot be bypassed | Room |
| Rooms: one open room per host, rooms per minute limited, 40 open rooms and 1,500 games a day in total, 10 spectators per room, 150 live connections, 10 per IP | Lobby |
| Rating changes only in ranked games between two Google accounts, 8+ moves, at most 6 per pair per day | Room |
| Three different players reporting the same player within a day suspends them for 24 hours; admins can suspend or reinstate | API |
| Raw IP addresses are deleted after 30 days; empty guest accounts after 60 days | Daily clean-up |
| Strict security headers (`_headers`) | Static files |

When a cap is reached, players see a plain message ("Servers are busy right now") and offline modes keep working.

Things to know:
- Many phones in Pakistan share one carrier IP, so per-IP limits are deliberately generous; the stricter limits are per account.
- A banned guest can create a new guest account. Sign-in with Google makes bans stick, and Turnstile slows this down.
- The word filter in `server/util.js` is short. Add the words you need (including Roman Urdu) to `STRONG` and `WORDS`.

## Day to day

- **Update the game:** replace the changed files, then `npm run deploy`. Database changes ship as new files in `migrations/`; apply with `npm run db:migrate`.
- **Watch live logs:** `npx wrangler tail`.
- **See usage:** Cloudflare dashboard > Workers & Pages > hex > Metrics.
- **Leaderboard and stats** are in the D1 database: dashboard > Storage & Databases > D1 > hex.

## Troubleshooting

- *"SESSION_SECRET is not set"* on the site: run the `secret put` command in step 3.
- *Multiplayer says it needs a connection:* the API did not answer. Check `npx wrangler tail`, and that the database id and migrations (step 2) are done.
- *Google button missing:* `GOOGLE_CLIENT_ID` is empty, or your address is not in the authorized origins.
- *Deploy errors about the assets directory or `.assetsignore`:* copy the full message to me.


## Checking a deployment

After every deploy, open `https://YOUR-SITE/api/health`. It should answer `{"ok":true,...}` with database, lobby and room all ok.
If a player cannot connect, ask them to open Multiplayer and press **Test connection**, then **Copy report**: it shows which step fails
(game server, live WebSocket connection, session, lobby).

Automated tests (they start their own local server):

    npm run test        # server: rooms, games, reconnects, quick play (Node 22+)
    npm run test:ui     # browser: two players through the real screens (Python + Playwright, server running on :8799)

## Compatibility mode (networks that block WebSockets)

If a player's network or software blocks WebSockets, the game switches by itself to ordinary HTTPS requests (`/rt/...`, long-polling).
`wrangler.jsonc` must list `/rt/*` in `run_worker_first` (it does). Players in this mode see "(compatibility mode)" on the Multiplayer
screen and get slightly slower updates. On the free plan each polling player keeps a Durable Object busy while they are in a room or the
lobby, so very many such players at once will use up the daily free duration sooner than WebSocket players do.
