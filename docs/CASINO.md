# Casino Night

A mock casino where players bet their game-show points from their phones. Points only — no real money.

## Loading it

Load `Casino-Night-Template.xlsx` (all six games) or a single-game file (`Casino-Roulette-…`, `Casino-Blackjack-…`, `Casino-Craps-…`, `Casino-Mines-…`, `Casino-Coin-Flip-…`, `Casino-Slots-…`) from the host panel like any game, or include one in a show lineup.

## How it plays

- Players tap **Enter the casino** on their buzzer page and bet their own score. Nobody can bet more than they have, so the casino never takes a score below zero.
- The stake leaves the score when a bet starts; the result lands when it settles. The score log gets one line per round, so **Undo last** still works.
- The Board shows the casino leaderboard (profit this session) and a **BIG WIN** banner.
- All results are decided on the server. Hidden information (mine positions, the dealer's hole card) is never sent to phones until the round ends.

## Host controls

- **Follow a player:** click **Follow** next to a player and the Board shows that player's table live — every card, tile, flip and roll, their bet, session profit and last plays — until you click **Back to leaderboard** or follow someone else. Roulette and craps show the felt with that player's chips and the winning number lit. The stream only ever shows what the player's own phone shows. Their phone shows 📺 LIVE while they're on stream.
- **Live bets feed:** tick *also show the live bets feed* to show every player's bets next to the leaderboard.
- Open or close the casino, turn individual games on or off, change bet limits live, see each player's wagered amount and profit, and refund unfinished hands.

## Settings

**Show sheet**

| Setting | Meaning |
|-|-|
| Min Bet / Max Bet | Limits for every game unless a game row sets its own |
| House Edge % | 0–10. Sets the Mines and Coin Flip multipliers. Roulette, Blackjack, Craps and Slots use their normal odds |
| Max Payout | Caps any single win |
| Big Win Multiplier | Win size (× bet) that triggers the BIG WIN banner |
| Max Flips | Longest Coin Flip streak |

**Games sheet:** `Game | Enabled | Min Bet | Max Bet`. Only enabled games appear on phones.

## Games and payouts

| Game | Rules |
|-|-|
| Roulette | European single zero, laid out like the real felt (turned on its side on narrow phones). Tap chips onto the table: straight number 35:1, dozen/column 2:1, red/black/odd/even/1–18/19–36 1:1 |
| Blackjack | Hit, stand, double on two cards. Dealer stands on 17; blackjack pays 3:2 |
| Craps | Full table layout — see below |
| Mines | 5×5 grid, 1–24 mines. More mines means bigger multipliers per gem; cash out any time |
| Coin Flip | About 1.98× per correct call; keep flipping to double it again, up to Max Flips |
| Slots | 3 reels with Low / Medium / High risk paytables (about 96% return), up to 2000× on High |

### Craps

Real table layout: number boxes, Come, Field, Don't Pass bar, Pass Line and centre props.

- **Line bets** (Pass / Don't Pass) pay 1:1, with **odds** at 3-4-5× paying true odds: 2:1 on 4 and 10, 3:2 on 5 and 9, 6:5 on 6 and 8.
- **Come / Don't Come** travel to their own numbers and can take odds.
- **Place** 4·5·6·8·9·10 pay 9:5 / 7:5 / 7:6 and stay up when they win.
- **Hardways** pay 7:1 (4·10) and 9:1 (6·8).
- **Field** pays double on 2 and triple on 12.
- **Props:** Any 7, Any Craps, Yo, Ace-deuce, Aces, Boxcars, Horn.
- Place and hardway bets are off on the come-out roll unless switched on. **Take down place / odds** returns those chips.

Payouts have been checked by simulating millions of rolls — every bet lands on its textbook house edge.
