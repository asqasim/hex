# Hex

A browser game of Hex: offline vs the computer, pass-and-play on one screen, and real-time multiplayer
with accounts and a leaderboard. The website is plain HTML, CSS and JavaScript (no build step); the
backend is a Cloudflare Worker on the free plan.

## Run it

- **Offline modes only:** open `index.html` in a browser. Multiplayer shows as unavailable.
- **Everything, locally:** see `DEPLOY.md` ("Run it on your computer"), then open http://localhost:8787.
- **Put it online for free:** follow `DEPLOY.md`.

## Structure

```
index.html            page shell: header, screen containers, drawers, script list
privacy.html, terms.html   public policy pages (replace the highlighted placeholders)
css/
  base.css            tokens, reset, typography, page shell
  components.css      buttons, inputs, cards, tabs, chat, drawers, result sheet
  screens.css         home, multiplayer, rooms, profile, setup
  game.css            game screen layout and the board
js/
  core/               utils (DOM, storage, toast), state, audio
  game/               rules, ai, board (SVG), game (turn flow, time control, session score)
  ui/                 icons, controls (shared HTML builders), viewport (sideways play + keyboard handling),
                      dialog (in-app confirm), profile (the player card, levels), flags (country flags, name on hover), nav (screens, top bar), chat
  screens/            home, setup, multiplayer, account, profile, stats, settings, social
  main.js             boot
  net/                api (session, profile), socket (reconnecting WebSocket), online (lobby + room state)
server/               Cloudflare Worker: worker (routing), api, auth, account, lobby, room (Durable Objects), util
migrations/           D1 database schema
wrangler.jsonc        Cloudflare configuration
_headers              security headers for the static files
.assetsignore         files that are not published
DEPLOY.md             step-by-step deployment and the free-plan limits
```

Scripts are classic (non-module) scripts loaded in the order listed in `index.html`, so the
game also works when opened straight from disk. Screens are rendered by their module and
shown with `show('name')`; each screen has a matching `<section id="s-name">` in `index.html`.

## Status

- Playable offline: board sizes 7 to 19, swap rule, chess-style time control, four AI levels, undo, replay,
  head-to-head session score with side swapping.
- Online (needs the backend): guest and email accounts (Google sign-in is built but switched off), profiles, quick play, private and public rooms,
  invite links, in-room chat with replies, server-checked games with time control and reconnects, rematches
  with side swapping, ranked ratings, leaderboard, reports and an admin dashboard.
- Phone play: on game start the app goes fullscreen and locks the orientation to landscape (Android Chrome). Where the
  browser cannot lock it (iPhone Safari), upright phones play the game sideways instead; the game and every overlay (chat, menu, rooms, dialogs,
  toasts) live in one rotated layer (`#gl`, `body.rot`). The on-screen keyboard never resizes the game: only the
  sheet holding the text field is lifted above it. `python tests/mobile.test.py` checks this (offline).
- Avatars: a fixed gallery of 232 illustrated SVGs (`img/av/a0.svg` to `a231.svg`; DiceBear Open Peeps, CC0, ~9 KB each). A new user gets one
  at random and can switch to any other in Edit profile. There is no upload: users send an id, and the server accepts only ids that exist.
  `tools/make-avatars.mjs` builds the set (raise `POOL` for more) and enforces an 18 KB per-file and 2.5 MB total budget;
  `node tests/avatars.test.mjs` checks the budget, that the client and server counts agree, and that only gallery ids are accepted.
- Player card: every name opens a small floating card (level, record, bio). Levels are basic: 10 XP per game and 10 more per win. There are no achievements.
- Time control: chess style. Each player has a bank of 1, 3, 5, 10, 15 or 30 minutes (or no clock) that runs only on their own turn, so
  a long think early leaves less for later. Running out of time loses the game. Offline games run the clock in the browser; online the server
  keeps the banks (`clocks()`, `charge()`, `arm()` in server/room.js) and the browser only displays them. There is no increment yet.
- Computer opponents: Chick, Fox, Owl and Red Panda (Easy to Expert). Artwork lives in `img/ai/`; names and paths are in `AIA` (js/ui/icons.js).
- Not built yet: friends list, PWA install.
- Settings and offline stats stay in the browser (localStorage); accounts, results and rankings live on the server.
- The game rules in `js/game/rules.js` are shared by the browser and the server.

## Updates

Each update ships as a zip containing only the changed files, laid out from the project root.
Extract it over the project folder and overwrite.

## Art
The board, table and pieces are rendered rasters in `img/` (regenerate with `python tools/make-assets.py`). Fonts in `fonts/` are Barlow (SIL OFL).
