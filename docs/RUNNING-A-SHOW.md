# Running a show

## Pages

| URL | Who | Purpose |
|-|-|-|
| `/host?key=…` | Host | Control panel |
| `/buzz` | Players | Buzzer, bids, answers |
| `/casino` | Players | Casino games (linked from the buzzer page when a casino file is loaded) |
| `/overlay/board` | OBS 1920×1080 | Title, join link and QR, game display, leaderboard, run of show |
| `/overlay/alerts` | OBS 1920×1080 | Buzz banner, timer (`?timer=topleft`, `center` or `off`), strikes, flashes |
| `/overlay/scores` | OBS 1920×1080 | Score strip (`?pos=top` for the top edge) |
| `/overlay/player?slot=1` | OBS 640×180 | Player nameplate (`&frame=1` → 640×540 with a camera frame) |
| `/overlay/lowerthird` | OBS 1920×1080 | Lower third |
| `/overlay/sfx` | OBS 100×100 | Sound effects — tick *Control audio via OBS*. Add `?test=1` in a browser to preview |
| `/qr.svg?text=…` | Anyone | QR code for any text (`size`, `margin`, `dark`, `light`) |
| `/api/health` | Anyone | Server status and missing-file check |

## Host panel

- Each card has a **▾** button to collapse it.
- **Edit layout** (top right) lets you drag cards between the three columns; **Reset layout** restores them. The arrangement is remembered in that browser.
- The **Show & settings** card shows the running version and the folder the server runs from.
- **New show** (Show & settings) keeps players but zeroes scores and game progress.

### Keyboard shortcuts

| Key | Action |
|-|-|
| `A` | Open buzzers |
| `R` | Reset buzzers |
| `C` | Correct |
| `W` | Wrong |
| `T` | Start timer |
| `X` | Family Feud strike |
| `B` | Bank (Weakest Link, during a round) |

`C` / `W` judge the player at the front of the buzz queue. During a Weakest Link round they mark the current answer instead, and in Pyramid `C` scores the current word.

### Screens

The Board overlay switches between screens from the host panel: **Title**, **Join** (link + QR), **Game**, **Scores** (leaderboard), **Lineup** (run of show) and **Blank**. Each screen has its own layout.

### Layout editor

Open the layout editor to move, resize or hide overlay pieces (board, scores, lower third, buzz banner, timer, banner) on each screen, with a live preview. You can also place OBS sources (cameras, captures, images) from the editor; the host panel positions them inside OBS when it's connected. **Save layout** stores it as the starting layout for future shows and reloads the overlays.

## Players

- Players join at `/buzz` with a name. Each phone shows its ping, and the host panel shows it beside the player.
- **Join limit:** Show & settings → *Most players who can join* (12 by default). Extra people see "The game is full". You can still add players by hand.
- The score strip uses one row up to 8 players and two rows from 9 (or force one/two rows). The leaderboard switches to two columns above 7 players.
- **Kick phone** (player ⋯ menu) disconnects a buzzer so someone else can claim the name.
- Scores: +/− buttons, typed edits, the points-at-stake value (set automatically by most games), and **Undo last**. Negative scores can be turned off.
- *Re-open buzzers after a wrong answer* locks out the player who missed and re-opens for everyone else.

### Answers from phones

Open an answer prompt (text, number, or A/B/C/D) for wagers, bids, Final answers or polls. Reveal the answers on stream on the nameplates when you're ready, and mark the winners.

### Teams

Newlywed, Mind Meld and Pyramid/Password use teams. In the **Teams** card, click **Auto-pair players** (pairs in list order) or build teams by hand. Points go to every member of a team.

## Multi-game shows (run of show)

Load a show workbook (with a **Lineup** sheet) or a show folder from `games/`. A **Run of show** list appears with **Next game** / **Previous game**; scores carry from game to game unless a game is set to reset them. Notes from the Lineup appear on your host panel only. See [Game files → Multi-game shows](GAME-FILES.md#multi-game-shows).

## Editing games mid-show

Edit the Excel file, save it, and click **Reload after editing**. Board progress is kept.

## Hosting notes by game

- **Jeopardy:** click a clue to show it; the clue value becomes the points at stake. Daily Doubles get their own splash — collect the wager with a number prompt on the player's phone. Final steps through category → clue → answer; use phone prompts for wagers and written answers.
- **Family Feud:** reveal answers as they're guessed and their points (× the round multiplier) build the pot; `X` adds a strike. Award the pot to the winning player or team.
- **Wheel of Fortune:** spin, and the wedge sets the points at stake. Bankrupt/Lose a Turn have value 0.
- **Price is Right:** open bids on phones, then reveal — the closest bid without going over is marked the winner (ties all win).
- **Let's Make a Deal:** offer the cash, then open doors; zonks are marked in the file.
- **Millionaire:** pick the contestant, **Next question**, reveal the choices one at a time, click the choice they lock in, then **Reveal**. *Ask the Audience* opens an A–D vote on everyone else's phone and shows the results as a bar chart. *Phone a Friend* starts a 30-second timer.
- **Weakest Link:** **Start round** runs the timer. `C` correct, `W` wrong, `B` bank. At the end, open the vote on phones and eliminate. Stats show the strongest and weakest link.
- **Deal or No Deal:** click a case to give it to the contestant, open cases, **Call the banker** (offer = average remaining × the round's percent, or type your own), Deal / No Deal, then swap or open at the final two. Cases reshuffle on every load or reset.
- **Plinko:** click a drop position; the chip bounces down on the Board and its value adds to the total.
- **Name That Tune:** clips play through the Sound effects source in OBS, on players' phones, or both. File names are hidden from players, and buzzing in stops the music.
- **Pyramid / Password:** pick the team, clue-giver and category. Only the clue-giver's phone receives the secret word, with **Got it** / **Pass** buttons.
- **Newlywed:** open answers, reveal team by team, flip a match for close spellings, then **Award matches**.
- **Mind Meld:** both partners see the same two words and type a connecting word. A match on try 1/2/3 scores the "Points By Attempt" values. No match: their two answers become the next words. **Count as match** handles close spellings.
- **Casino:** see [Casino Night](CASINO.md).

## Show-day checklist

- [ ] Start Booty Buddy and confirm the public player link printed.
- [ ] Post the link in Discord (or put the Join screen with its QR on stream).
- [ ] Open OBS and check the host panel's overlay status — every overlay should show ✓. Use **Reload all overlays in OBS** if any show "old copy".
- [ ] Load the first game and test one buzz from your own phone.
- [ ] Check Discord camera crops and audio levels.
- [ ] Keep the server window open until the show is over.
