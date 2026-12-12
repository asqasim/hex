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
  game/               rules, ai, board (SVG), game (turn flow, timer, session score)
  ui/                 icons, controls (shared HTML builders), viewport (sideways play + keyboard handling),
                      dialog (in-app confirm), flags (country flags, name on hover), nav (screens, top bar), chat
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

- Playable offline: board sizes 7 to 19, swap rule, turn timer, four AI levels, undo, replay,
  head-to-head session score with side swapping.
- Online (needs the backend): guest and email accounts (Google sign-in is built but switched off), profiles, quick play, private and public rooms,
  invite links, in-room chat with replies, server-checked games with timers and reconnects, rematches
  with side swapping, ranked ratings, leaderboard, reports and an admin dashboard.
- Phone play: on game start the app goes fullscreen and locks the orientation to landscape (Android Chrome). Where the
  browser cannot lock it (iPhone Safari), upright phones play the game sideways instead; the game and every overlay (chat, menu, rooms, dialogs,
  toasts) live in one rotated layer (`#gl`, `body.rot`). The on-screen keyboard never resizes the game: only the
  sheet holding the text field is lifted above it. `python tests/mobile.test.py` checks this (offline).
- Not built yet: friends list, PWA install.
- Settings and offline stats stay in the browser (localStorage); accounts, results and rankings live on the server.
- The game rules in `js/game/rules.js` are shared by the browser and the server.

## Updates

Each update ships as a zip containing only the changed files, laid out from the project root.
Extract it over the project folder and overwrite.

## Art
The board, table and pieces are rendered rasters in `img/` (regenerate with `python tools/make-assets.py`). Fonts in `fonts/` are Barlow (SIL OFL).
