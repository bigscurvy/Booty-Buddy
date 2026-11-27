# Getting started

This guide takes you from a fresh download to a working test game in about ten minutes.

## 1. Install the requirements

| What | Why | How |
|-|-|-|
| **Node.js LTS** (18+) | Runs the Booty Buddy server | Download from <https://nodejs.org> |
| **OBS Studio** 28+ | Shows the game on stream | <https://obsproject.com> |
| **cloudflared** *(optional)* | Gives remote players a public link | macOS: `brew install cloudflared` · Windows: `winget install --id Cloudflare.cloudflared` (then reopen the window), or put `cloudflared.exe` in the Booty Buddy folder |

Players on the same Wi-Fi as you don't need cloudflared — they can use the local network link.

> **macOS tip:** keep the Booty Buddy folder in your home folder, not in iCloud Drive, OneDrive or Dropbox. macOS blocks Terminal from some cloud-synced folders, and you don't want show data syncing mid-show.

## 2. Start the server

- **macOS:** double-click `Start-Mac.command`. The first time, right-click → **Open**. If you see "permission denied", run `chmod +x Start-Mac.command` in Terminal from the Booty Buddy folder.
- **Windows:** double-click `Start-Windows.bat`. Allow Node.js through the firewall if asked.
- **Any OS / terminal:** `node server.js --open` (or `npm start`, which starts without opening the browser).

The server window prints:

```
  ==============  BOOTY BUDDY v1.0.0  ==============
  Running from: /path/to/booty-buddy
  HOST PANEL (keep private):  http://localhost:3000/host?key=…
  Overlays for OBS:           http://localhost:3000/overlay/board
  Players on your network:    http://192.168.x.x:3000/buzz
  PUBLIC PLAYER LINK: https://….trycloudflare.com/buzz
```

On first run Booty Buddy creates a `data/` folder with your settings and a random host key.

**Keep the server window open for the whole show.** Closing it stops the game (your progress is saved and comes back on the next start).

## 3. Know your links

| Link | Who gets it |
|-|-|
| `/host?key=…` | **Only you.** Anyone with this link controls the game. |
| `/buzz` (public or network link) | Players. Post it in Discord or show the QR code on stream. |
| `/overlay/…` | OBS browser sources. |

The public tunnel link changes every time you restart, so post the new one at the start of each show. The host panel's **Player join link** card always shows the current one, and the Board overlay's "Join" screen shows a scannable QR code of it.

## 4. Set up OBS

**Fastest:** import the ready-made scene collection — see [obs/README.md](../obs/README.md). Then skip to step 3 below.

**By hand:**

1. **Settings → Video:** Base and Output resolution **1920×1080**.
2. In the host panel, open the **OBS browser source URLs** card. For each overlay, add an OBS **Browser** source with that URL and the listed size. Start with **Board** and **Alerts + timer** (1920×1080 each) and **Sound effects** (tick *Control audio via OBS*).
3. *(Optional)* add the host panel to OBS as a dock: **Docks → Custom Browser Docks**, paste your host link.
4. *(Optional)* connect the host panel to OBS for scene switching: in OBS, **Tools → WebSocket Server Settings → Enable**, then enter the address and password in the host panel's **OBS scenes** card.

The [OBS guide](OBS-Guide.html) covers cameras, Discord audio, layer order and full layouts.

## 5. Play a test game

1. Open `/buzz` on your phone and join with a name.
2. In the host panel's game card, pick **Trivia-Template.xlsx** and click **Load**.
3. Press `A` to open the buzzers, tap **BUZZ** on your phone, then press `C` (correct) or `W` (wrong).
4. Watch the score change on the Board and score strip.

That's the whole loop. Next: [Running a show](RUNNING-A-SHOW.md) and [Game files](GAME-FILES.md) for making your own content.
