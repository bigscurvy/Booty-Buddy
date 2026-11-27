# Game files (Excel)

Every game is an `.xlsx` workbook in the `games/` folder.

**To make a game:** copy a template from `games/`, rename it, edit it in Excel (or Google Sheets / LibreOffice, saved as `.xlsx`), save it back into `games/`, then pick it in the host panel and click **Load**. You can also upload a workbook straight from the host panel, and optionally keep a copy in `games/`.

**Rules that apply to every file**

- Keep the sheet names and the header row (row 1). Column order doesn't matter — headers are matched by name, ignoring case and spaces.
- Add or delete rows freely.
- Save as `.xlsx` (not `.xls` or `.csv`). If a file won't load, the error names the missing sheet or column.
- **Image** columns take a file name from `media/` (e.g. `blender.jpg`) or a full `https://` link.

## The Show sheet

Any workbook can have a **Show** sheet: setting names in column A, values in column B.

| Setting | Example | Notes |
|-|-|-|
| Game Type | Jeopardy | Jeopardy, Family Feud, Wheel of Fortune, Price is Right, Lets Make a Deal, Trivia, Millionaire, Weakest Link, Deal or No Deal, Plinko, Name That Tune, Pyramid, Password, Newlywed, Mind Meld, Casino, Custom. Usually detected from the sheets if left out. |
| Title | Brain Blast | Shown on the Board |
| Subtitle | Answer in the form of a question | |
| Accent Color | #FFC233 | |
| Theme | Vegas Gold | Optional — a built-in theme or one you saved in the host panel |

Game-specific settings (below) go on the same sheet.

## Formats

### Jeopardy
- Sheets `Round 1`, `Round 2`, … (any sheet whose name starts with *Round*): `Category | Value | Clue | Answer | Daily Double (Y/N)`. Up to 6 categories × 5 clues per round.
- Optional `Final` sheet: `Category | Clue | Answer` (one row).

### Family Feud
- Sheet `Rounds`: `Round | Question | Multiplier | Answer | Points` — one row per answer. Question and Multiplier only need to be on the first row of each round. Up to 8 answers per round, sorted by points automatically.

### Wheel of Fortune
- Sheet `Puzzles`: `Category | Puzzle`. The board holds 4 rows of up to 14 letters; words wrap automatically and punctuation (`& ' - ? !`) is shown.
- Optional `Wheel` sheet: `Label | Value | Color`. Value 0 for Bankrupt / Lose a Turn. Leave the sheet out to use the default wheel.

### The Price is Right
- Sheet `Items`: `Item | Description | Price | Image`.

### Let's Make a Deal
- Sheet `Deals`: `Deal | Title | Prompt | Cash Offer | Door | Prize | Value | Zonk (Y/N) | Image` — one row per door. Deal, Title, Prompt and Cash Offer go on the first row of each deal.

### Trivia
Generic questions — also works for Fast Money, polls and custom formats.
- Sheet `Questions`: `Category | Question | A | B | C | D | Answer | Points | Image`.
- Leave A–D blank for open buzz-in questions. Fill them in for multiple choice (players tap A/B/C/D on their phone); Answer can be the letter or the exact choice text.

### Who Wants to Be a Millionaire
- Optional `Ladder`: `Level | Value | Safe Haven (Y/N)` (bottom = level 1). Leave it out for the classic 15 steps.
- `Questions`: `Level | Question | A | B | C | D | Answer`. Extra rows at a level are spares, used in order.
- Lifelines: 50:50, Ask the Audience (other players vote on phones), Phone a Friend (30-second timer).

### The Weakest Link
- `Questions`: `Question | Answer | Category` (category optional).
- `Chain`: `Step | Value`, lowest first. Reaching the top banks the top value and ends the round.
- `Rounds`: `Round | Seconds`.

### Deal or No Deal
- `Values`: `Amount` — one per case, 8–30 cases. Cases reshuffle on every load or reset.
- `Rounds`: `Round | Cases To Open | Banker Percent`.

### Plinko
- `Slots`: `Slot | Value | Label | Color`, left to right.
- Show sheet: `Rows` (4–20), `Chips` (per player).

### Name That Tune
- `Songs`: `Title | Artist | File | Start | Seconds | Points | Category | Image`.
- File is a path inside `media/`, e.g. `songs/track1.mp3`. Supported audio: mp3, wav, flac, m4a/aac, ogg/opus.
- Show sheet: `Play On` = OBS, Phones, or Both.

### Pyramid
- `Categories`: `Category | Word | Hint`, one row per word.
- Show sheet: `Seconds`, `Points Per Word`.

### Password
- Same `Categories` sheet as Pyramid.
- Show sheet: `Mode` = Password, `Password Start Points` (default 10).

### Newlywed / Couples
- `Questions`: `Round | Question | Prompt A | Prompt B | Points`. The prompts are what each partner sees on their phone; `{partner}` inserts the partner's name.

### Mind Meld
- `Starters`: `Word 1 | Word 2`.
- Show sheet: `Points By Attempt` (default `5,3,1`; the number of values also sets the number of tries).

### Casino
See [Casino Night](CASINO.md).

## Add-ons: build your own game

Any game can borrow pieces by adding a sheet or Show setting:

| Add-on | How to add it | Modes |
|-|-|-|
| **Wheel** | A `Wheel` sheet (`Label | Value | Color`) | Show sheet `Wheel Mode`: **Points** (wedge value becomes the points at stake), **Multiplier** (multiplies the points at stake), **Category** (wedge label picks the next question from that category), **Players** (wheel is built from your players and picks one), **Display** |
| **Plinko** | A `Plinko` sheet (`Slot | Value | Label | Color`) | `Plinko Mode`: Points, Multiplier, Display. `Plinko Rows` sets the height |
| **Dice** | Show setting `Dice` = 1–6 | `Dice Mode`: Display, Points (total × `Dice Value`, default 100), Multiplier (points at stake × total) |

Examples: add a `Wheel` sheet to a Jeopardy file to get a Spin button, or see `Custom-Wheel-Trivia-Template.xlsx`.

**Game Type = Custom** with no Questions sheet gives a blank stage. An optional `Cards` sheet (`Title | Text | Answer | Points | Image`) holds screens you can put up — round titles, challenges, prompts. See `Custom-Blank-Stage-Template.xlsx`. Buzzers, timer, teams, phone answers and scoring all work on top.

## Multi-game shows

A show is several games played back to back with scores carried through. Load it like any game; a **Run of show** list appears in the host panel and on the Board.

### One workbook with a Lineup sheet
See `Show-Night-Template.xlsx`.
- Each game keeps its normal sheets with a short prefix: `WOF Puzzles`, `J Round 1`, `FF Rounds`.
- `Lineup` sheet: `Order | Sheet Prefix | File | Game Type | Title | Subtitle | Theme | Reset Scores | Notes`.
- Use **Sheet Prefix** for games inside this workbook, or **File** to pull a game from another workbook in `games/`.
- Title, Subtitle, Theme and Game Type on a Lineup row override that game's own Show sheet.
- **Reset Scores** = Y starts that game from zero. **Notes** show only on your host panel.
- An optional `Enabled` column set to N skips a row.

### A folder of workbooks
See `games/Sample-Show-Folder/` and `games/Holiday-Sample-Show/`.
- Any folder inside `games/` can be a show — pick it in the host panel and click **Load**.
- With a `Lineup.xlsx` in the folder, its Lineup sheet sets the order. `File` can name a workbook in the folder or in the main `games/` folder.
- Without one, the games play in file-name order — name them `1 - Wheel.xlsx`, `2 - Jeopardy.xlsx`, …

## Media

| Folder | What goes there |
|-|-|
| `media/` | Images for questions, items and doors; backdrop pictures for themes. Type just the file name in Excel. |
| `media/songs/` | Audio for Name That Tune |
| `media/sounds/` | Custom sound effects — see [Configuration](CONFIGURATION.md#sound-effects) |

The host panel warns you when a loaded game names a media file that isn't there. Media file names are never shown to players.
