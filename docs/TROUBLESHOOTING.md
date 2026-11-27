# Troubleshooting

## Starting up

**"Node.js is not installed"** — Install the LTS version from <https://nodejs.org> and run the launcher again.

**macOS: "permission denied" when double-clicking `Start-Mac.command`** — Run `chmod +x Start-Mac.command` in Terminal from the Booty Buddy folder. The first time, right-click → **Open** to get past Gatekeeper.

**macOS: `EPERM: process.cwd failed` / operation not permitted** — macOS blocks Terminal from cloud-synced folders such as OneDrive. Move the Booty Buddy folder to your home folder (recommended, so show data doesn't sync mid-show), or give Terminal Full Disk Access in System Settings → Privacy & Security.

**"Port 3000 is busy"** — Booty Buddy is already running in another window. Close it, or change `port` in `data/config.json` and update your OBS URLs.

**Red bar at the top of the host panel listing missing files** — Some program files are missing. The bar shows the folder the running server was started from; make sure your copy of Booty Buddy is complete in *that* folder, then restart. `/api/health` shows the same information.

## Players

**No public link** — `cloudflared` isn't installed or isn't on your PATH (on Windows, you can also put `cloudflared.exe` in the Booty Buddy folder). Players on your Wi-Fi can use the network link shown in the host panel.

**The link stopped working** — The tunnel link changes every restart. Post the new one from the host panel's join card.

**Buzzes don't reach the host** — Open the buzzers first (host panel → Open buzzers, or press `A`); the phone says "Buzzers are closed" otherwise. If the phone's connection dot stays red, it couldn't hold a live connection and falls back to polling every 1.5 s, so buzzing still works.

**Phone shows "Not joined" and a warning bar** — The phone can't reach the server. Check the link (it changes every restart) and that Booty Buddy is still running.

**A player can't reuse their name** — Their old phone is still connected. Host panel → player ⋯ → **Kick phone**, then they join again.

**"The game is full"** — Raise *Most players who can join* in Show & settings, or add the player by hand.

**Ping / latency** — Each phone shows its ping, and the host panel shows it next to the player. Buzz order is server arrival time minus each phone's measured latency, so a slower connection isn't penalised. Through a Cloudflare tunnel, 80–150 ms is normal; players on your own Wi-Fi can use the local link for about 5 ms.

## OBS

**Overlay is blank** — The server window is closed, or the port in the URL is wrong. Right-click the source → **Refresh**.

**Host panel says an overlay is showing an "old copy"** — That browser source loaded the page before the server restarted with different files. Click **Reload all overlays in OBS** (works when the OBS scenes card is connected), or select the source in OBS and click **Refresh**.

**No sound from effects or Name That Tune** — The Sound effects source needs *Control audio via OBS* ticked, and its audio must not be muted in the OBS mixer. Open `/overlay/sfx?test=1` in a normal browser to preview the sounds.

**Can't connect to OBS for scene switching** — In OBS, enable the WebSocket server (Tools → WebSocket Server Settings) and copy the address and password from **Show Connect Info**.

## Game files

**Excel file won't load** — The message names the missing sheet or column. Check the file is `.xlsx` (not `.xls` or `.csv`) and that the header row is intact.

**Edits don't show** — Save in Excel, then click **Reload after editing** in the host panel.

**Image or song doesn't appear** — The host panel lists missing media. Check the file is in `media/` (or `media/songs/`) and that the name in Excel matches exactly, including the extension.

**QR code** — The Board's Join screen shows a scannable QR of the player link, drawn in the page with nothing to fetch. Tick *also show the link text on stream* in the join card to show the link too. The host panel has **Open big QR** for a full-size one. Any text: `/qr.svg?text=...`.
