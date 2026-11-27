# OBS scene collection

`Booty-Buddy-Scene-Collection.json` is a ready-made OBS setup with every Booty Buddy overlay already added, sized and layered for a **1920×1080** canvas.

## Import it

1. Start Booty Buddy first, so the overlays have something to load.
2. In OBS: **Scene Collection → Import**, choose `Booty-Buddy-Scene-Collection.json`, then **Scene Collection → Booty Buddy** to switch to it.
3. Set **Settings → Video → Base (Canvas) Resolution** to **1920×1080**.

## What's inside

One scene, **GAMESHOW**, from top to bottom:

| Source | URL / type | Notes |
|-|-|-|
| Cams (group) | Player 1–4 Cam | VDO.Ninja browser sources, hidden by default |
| Score Strips (group) | Player 1–4 nameplates | Hidden by default |
| Player 1–4 | `/overlay/player?slot=N` | Nameplates, 640×180 |
| SFX | `/overlay/sfx` | Sound effects and Name That Tune audio ("Control audio via OBS" is on) |
| Lower Third | `/overlay/lowerthird` | |
| Alerts | `/overlay/alerts` | Buzz banner, timer, strikes |
| Scores | `/overlay/scores` | Score strip |
| Main Board | `/overlay/board` | The game itself |

## After importing

- **Cameras:** the Player Cam sources use placeholder VDO.Ninja IDs (`bbP1-change-me` …). Replace them with your own hard-to-guess IDs, or delete the Cams group and use Discord window captures instead. See the [OBS guide](../docs/OBS-Guide.html#cams).
- **Port:** the URLs assume the default port 3000. If you changed `port` in `data/config.json`, edit each browser source URL to match.
- **Layout:** move the nameplates and cameras where you want them, or use the host panel's layout editor.
- **Host panel:** it isn't included in the collection, because the link contains your private host key. Add it yourself as a dock: **Docks → Custom Browser Docks**.
