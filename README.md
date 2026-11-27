# Booty Buddy

**Host game-show nights on stream.** Booty Buddy runs on your computer, puts the game on screen through OBS browser sources, and turns every player's phone into a buzzer and answer pad. Players join from a link — no account, no app, no plugin.

It ships with 15 game-show formats and a points-only casino:

> Jeopardy · Family Feud · Wheel of Fortune · The Price is Right · Let's Make a Deal · Trivia · Who Wants to Be a Millionaire · The Weakest Link · Deal or No Deal · Plinko · Name That Tune · Pyramid · Password · Newlywed · Mind Meld
>
> **Casino Night:** Roulette · Blackjack · Craps · Mines · Coin Flip · Slots

Every game is an Excel file you can copy and edit. Nothing to `npm install` — it only needs Node.js.

---

## Features

- **Phone buzzers** with server-side timing and per-phone latency compensation, so a slow connection isn't penalised. Lock-out order shows millisecond gaps.
- **Answers from phones** — text, numbers, or A/B/C/D — for wagers, bids, Final answers and polls, revealed on stream when you choose.
- **One host panel** for scores, timers, buzzers, game controls, teams, lower thirds and OBS scene switching.
- **Six OBS overlays** (board, alerts/timer, score strip, nameplates, lower third, sound) that run every game.
- **Build shows from Excel**: one workbook per game, or a folder/workbook that strings several games into a run of show with scores carried through.
- **Mix-and-match add-ons**: put a wheel, Plinko board or dice into any game.
- **Themes and layouts**: 12 built-in themes (including holiday looks), your own saved themes, and a drag-and-drop layout editor for every screen.
- **Up to 12 players**, with automatic score-strip sizing and 12 distinct player colours.
- **Crash-safe**: scores and progress save continuously and are restored on restart.
- **Remote players** through a free Cloudflare quick tunnel, or local players on your Wi-Fi.

## Quick start

1. Install **Node.js LTS** (18 or newer) from <https://nodejs.org>.
2. *(Remote players only)* install **cloudflared**:
   - macOS: `brew install cloudflared`
   - Windows: `winget install --id Cloudflare.cloudflared`, then reopen the window — or put `cloudflared.exe` in the Booty Buddy folder.
3. Start Booty Buddy:
   - macOS: double-click `Start-Mac.command` (first time: right-click → **Open**)
   - Windows: double-click `Start-Windows.bat`
   - Any OS: `node server.js --open` (or `npm start`)
4. The **host panel** opens in your browser. The server window also prints:
   - **HOST PANEL** — your private link (it contains your host key)
   - **PUBLIC PLAYER LINK** — the `…trycloudflare.com/buzz` link to post for players. It changes every restart.
5. In OBS, import `obs/Booty-Buddy-Scene-Collection.json` (**Scene Collection → Import**), or add the browser sources listed in the host panel's **OBS browser source URLs** card yourself.

Keep the server window open during the show. Full first-show walkthrough: [docs/GETTING-STARTED.md](docs/GETTING-STARTED.md).

## Documentation

| Guide | What's in it |
|-|-|
| [Getting started](docs/GETTING-STARTED.md) | Install, first launch, player links, your first game |
| [Running a show](docs/RUNNING-A-SHOW.md) | Host panel, shortcuts, players and teams, run of show, hosting notes for every game, show-day checklist |
| [Game files (Excel)](docs/GAME-FILES.md) | Sheet and column reference for every format, add-ons, multi-game shows, media |
| [Casino Night](docs/CASINO.md) | Casino games, betting rules, payouts and settings |
| [Configuration](docs/CONFIGURATION.md) | `data/config.json`, ports, saved state, themes, layouts, custom sounds |
| [OBS scene collection](obs/README.md) | Ready-made OBS setup to import, with every overlay already added |
| [OBS guide](docs/OBS-Guide.html) | Scenes, layer order, Discord cameras and audio, layout blueprints (open in a browser) |
| [Troubleshooting](docs/TROUBLESHOOTING.md) | Fixes for common problems |
| [Changelog](CHANGELOG.md) | Release history |

## Folder layout

| Path | Contents |
|-|-|
| `server.js`, `lib/` | The server and game logic |
| `public/` | Host panel, player buzzer and casino pages, OBS overlays (`public/overlay/`) |
| `games/` | Excel game files: 25 templates (15 shows, 7 casino, 2 custom, 1 one-file show) and two example show folders |
| `media/` | Images for questions, items and doors · `media/sounds/` custom sound effects · `media/songs/` Name That Tune audio |
| `docs/` | Documentation |
| `obs/` | Importable OBS scene collection |
| `data/` | Created on first run: settings, host key, saved state and your themes/layouts. Not part of the repository. |
| `Start-Mac.command`, `Start-Windows.bat` | Double-click launchers |

## Requirements

- Node.js 18 or newer (no other dependencies)
- OBS Studio 28+ for the overlays and optional scene switching (OBS WebSocket is built in)
- macOS, Windows or Linux
- Optional: `cloudflared` for remote players

## A note on content

The bundled Name That Tune clips are simple synth versions of public-domain tunes. Only use music, images and other media you have the rights to stream. The casino is for game points only — no real money.
