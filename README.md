# Hex

A browser game of Hex: offline vs the computer, pass-and-play on one screen, and a multiplayer
lobby (simulated for now). Plain HTML, CSS and JavaScript. There is no build step.

## Run it

Open `index.html` in a browser. To serve it locally instead: `python3 -m http.server`, then
visit http://localhost:8000.

## Structure

```
index.html            page shell: header, screen containers, drawers, script list
css/
  base.css            tokens, reset, typography, page shell
  components.css      buttons, inputs, cards, tabs, chat, drawers, result sheet
  screens.css         home, multiplayer, rooms, profile, setup
  game.css            game screen layout and the board
js/
  core/               utils (DOM, storage, toast), state, audio
  game/               rules, ai, board (SVG), game (turn flow, timer, session score)
  ui/                 icons, controls (shared HTML builders), nav (screens, top bar), chat
  screens/            home, setup, multiplayer, profile, stats, settings, social
  main.js             boot
```

Scripts are classic (non-module) scripts loaded in the order listed in `index.html`, so the
game also works when opened straight from disk. Screens are rendered by their module and
shown with `show('name')`; each screen has a matching `<section id="s-name">` in `index.html`.

## Status

- Playable offline: board sizes 7 to 19, swap rule, turn timer, four AI levels, undo, replay,
  head-to-head session score with side swapping.
- Simulated until a server exists: online players, rooms, chat opponents, leaderboard, friends,
  Google sign-in, admin numbers.
- Settings, profile and offline stats are stored in the browser (localStorage).

## Updates

Each update ships as a zip containing only the changed files, laid out from the project root.
Extract it over the project folder and overwrite.
