# Alea

A dice game for phones and desktop: **10,000**, **Pig**, and **Alea** (a roguelike run against bots), with Balatro-style sound, shader backdrops, daily and weekly tasks, coins and 250+ achievements.
Plain HTML, CSS and JavaScript. No framework, no build step needed to play.

## Quick start (no server, no setup)

Double-click **`Play.html`**. It is the whole game in one file and works offline.
To apply an update: extract the new zip over this folder (say yes to replace files), then double-click `Play.html` again. The version number is at the bottom of Settings > Credits.
`Play.html` is built from the loose files and is not stored in git (it is 14 MB); rebuild it with `python3 tools/build_single.py -o Play.html`.

## Run the loose files instead


The game loads its sounds and pictures from the `assets/` folder, so serve the folder over HTTP (browsers block file loading when you double-click `index.html`):

```
python3 -m http.server 8000      # then open http://localhost:8000
```

Or push to GitHub and turn on **Settings > Pages > Source: GitHub Actions**. The included workflow (`.github/workflows/pages.yml`) publishes it on every push to `main`.

Want one file that works by double-clicking (and offline)?

```
python3 tools/build_single.py    # writes dist/alea-single.html (about 14 MB, everything embedded)
```

## Accounts and online

The `server/` folder is a small Node server (accounts + serves the game). See **SERVER-SETUP.md** for the free Neon + Render setup. Offline play never needs it.

## Where things live

| Folder / file | What is in it |
|---|---|
| `index.html` | The page markup (all screens) and the list of CSS and JS files. **The order of the `<script>` tags matters.** |
| `css/` | Styles, one file per topic (see below). Loaded in the order listed in `index.html`; later files can override earlier ones. |
| `js/` | The game, split into files (see below). |
| `assets/` | `audio/sfx`, `audio/music`, `img/bg` (picture backdrops), `img/av` (profile picture sheets), `vfx` (effect sprite sheets). |
| `tools/build_single.py` | Builds the one-file version. |

### JavaScript files (in load order)

| File | Job |
|---|---|
| `assets.js` | Finds assets: real files normally, or embedded copies in the single-file build. |
| `vfx-data.js` | Frame sizes and timings for the effect sprite sheets. |
| `engine.js` | **Rules only** (scoring, bots, turn state). No page code, so it is easy to test. |
| `core.js` | Small helpers, settings and remembered options. |
| `audio.js` | Sound effects table and music. |
| `quality.js` | Detects how strong the device is and picks a graphics level. |
| `backgrounds.js` | Shader backdrops, picture backdrops, the "eat" transition. |
| `dice-ui.js` | Drawing dice, the dialog box, the rules text. |
| `screens.js` | Screen navigation, Settings, Player tab (name, picture, reset), game options. |
| `game.js` | Game plumbing, drawing the board, dice animation, buttons. |
| `tenk.js` / `pig.js` | The turn loops for each game. |
| `startup.js` | First start-up calls. |
| `vfx.js` | Sprite-sheet effects and particles. |
| `alea.js` | The Alea run mode, its shop and the tutorial. |
| `progress.js` | Coins, lifetime counters, **the achievement list**, and the `track()` event hub. |
| `tasks.js` | Daily and weekly task templates and the Tasks screen. |
| `desktop.js` | The PC extras: backdrop stage, side cards, keyboard shortcuts. |
| `main.js` | Last lines: logo clicks and showing the title screen. |

### CSS files (in load order)

`base` (layout, phone frame, colours) · `juice` · `glass` · `motion` · `tasks` · `desktop` · `perf` · `theme-alea` · `dice3d` · `run` · `skins` · `hub` (tab bar) · `player` · `vfx`

## Things worth knowing

* **Scripts share one global scope** (they are plain scripts, not ES modules, so it also works from disk in the single-file build). A function declared in a *later* file cannot be called from the top level of an *earlier* file while it loads. Calling it later (from a click, a timer, or a function) is fine.
* **Saves are in the browser** (`localStorage`, every key starts with `fdh-`). Clearing site data or switching browsers starts fresh.
* **Adding an achievement:** add a `ladder(...)` line in `js/progress.js`. **Adding a daily or weekly task:** add a template to `T_DAILY` / `T_WEEKLY` in `js/tasks.js`.
* **Adding an asset:** drop the file into `assets/` and refer to it by its path inside `assets/` (for example `assetURL('img/bg/foo.png')`). Only `.mp3`, `.gif` and `.png` are included in the single-file build.
* Fonts (Bungee, Outfit) come from Google Fonts. Self-host them if you want a fully offline game.

## Credits and licences

See [CREDITS.md](CREDITS.md). **Read it before making the repository public.**
