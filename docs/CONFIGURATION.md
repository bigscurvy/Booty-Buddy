# Configuration

## `data/config.json`

Created on first run.

```json
{
  "port": 3000,
  "hostKey": "a1b2c3d4",
  "autoTunnel": true
}
```

| Key | Default | Meaning |
|-|-|-|
| `port` | `3000` | Main port. If you change it, update your OBS browser source URLs. The five ports after it are also used (see below). |
| `hostKey` | random | The key in your host-panel link. Delete the line and restart to generate a new one — do this if the host link ever leaks. |
| `autoTunnel` | `true` | Start a Cloudflare quick tunnel automatically when `cloudflared` is installed. |

The `PORT` environment variable overrides `port` (e.g. `PORT=4000 node server.js`).

### Command-line options

| Option | Effect |
|-|-|
| `--open` | Open the host panel in your browser on start (the launchers use this) |

## Ports

OBS runs all its browser sources in one browser, and a browser keeps only 6 live connections to one address. To support five overlays plus twelve nameplates, Booty Buddy also listens on the five ports after the main one (3001–3005 by default) and the pages spread their connections across them: nameplates 1–4, 5–8 and 9–12 each use their own port, as do the host panel and the layout-editor preview. Nothing to configure — if one of those ports is taken, that page falls back to the main port.

For players on your own network, allow Node.js through your firewall.

## The `data/` folder

Everything Booty Buddy writes lives here. It's created automatically and isn't part of the repository.

| File | Contents |
|-|-|
| `config.json` | Settings above, including your host key |
| `state.json` | The live show: players, scores, current game and progress. Saved continuously, so a crash or restart picks up where you left off |
| `state.backup.json` | Copy of `state.json` from the previous start, used automatically if `state.json` is damaged |
| `themes.json` | Themes you saved or edited in the host panel |
| `layout.json` | The overlay layout saved with **Save layout** — the starting layout for every new show |

- **Start completely fresh:** stop the server and delete `state.json` (deleting it means "start fresh"; the backup is only used when the file exists but can't be read). Or use **New show** in the host panel to keep players and zero everything else.
- **Reset everything:** stop the server and delete the whole `data/` folder. You'll get a new host key.
- **Back up your setup:** copy `themes.json` and `layout.json`.

## Themes

The host panel's **Theme** card sets colours, fonts, panel style, backdrop, corner roundness, panel opacity, marquee lights and title effects. Changes show on stream straight away.

Built-in themes: Classic Blue, Vegas Gold, Neon Night, Retro 70s, Showtime Red, Emerald Casino, Candy Pop, Clean Slate, Classic Christmas, Winter Wonderland, Candy Cane, Holiday Lights.

- **Save as new theme** stores the current look under a name. **Save changes** writes edits back to the theme you started from; **Restore original** puts a built-in theme back.
- A game file can pick a theme: Show sheet → `Theme`.
- An **Image** backdrop uses a file from `media/` or an `https://` link.
- Leave the backdrop on **None** to keep the Board see-through over your cameras.
- `public/theme.css` only holds the starting values; edit themes in the host panel instead.

## Sound effects

Sounds are built in. To replace one, drop a file with the matching name into `media/sounds/`:

`buzz`, `armed`, `correct`, `wrong`, `ding`, `strike`, `reveal`, `dailydouble`, `win`, `zonk`, `timeup`, `spin`, `click`, `input-open`, `timer-start`, `score-up`, `submitted`

Formats: `.mp3 .wav .ogg .m4a .flac .aac .opus` — for example `media/sounds/buzz.mp3`.

## Game settings (host panel)

In **Show & settings**:

| Setting | Default |
|-|-|
| Most players who can join | 12 |
| Score strip rows | Auto (one row, two rows from 9 players) |
| Allow negative scores | On |
| Re-open buzzers for others after a wrong answer | On |
| Show the join link text on stream | Off (QR only) |

## OBS WebSocket

For scene switching and one-click overlay refresh: in OBS, **Tools → WebSocket Server Settings → Enable WebSocket server**, then click **Show Connect Info** and enter the address (e.g. `192.168.1.10:4455` or `localhost:4455`) and password in the host panel's **OBS scenes** card. The connection is remembered in that browser and reconnects automatically.
