# Edge board

An odds comparison site that refreshes itself every morning. It runs on GitHub for free and does not use Claude.

## Set it up once (about 10 minutes, easiest on a computer)

1. **Get a free odds key.** Sign up for the free plan at https://the-odds-api.com. The key arrives by email.
2. **Make the repository.** On https://github.com choose New repository, name it `edge-board`, and set it to **Public**.
3. **Upload the files.** Unzip this package. On the new repository choose "uploading an existing file", drag in everything from the unzipped folder, and commit. The `.github` folder must go in too. On a Mac, press Command + Shift + . to see it.
4. **Add your key.** Settings, Secrets and variables, Actions, New repository secret. Name: `ODDS_API_KEY`. Value: your key. Never put the key in a file, because the repository is public.
5. **Turn on the site.** Settings, Pages, and under Source pick **GitHub Actions**.
6. **Run it now.** Actions, Refresh the odds, Run workflow. When it turns green, open Settings, Pages for your link.

## Good to know

- **The clock.** `kalshi.yml` runs every 10 minutes (30 overnight). Each run starts the next one, because GitHub's own timer did not fire at all at first. It also starts the bigger refresh (`refresh.yml`) about once an hour. To stop everything, disable both workflows under Actions.
- **Odds credits.** The odds load once a day, from 7:45 AM Denver time in winter, or earlier when Claude's morning run asks for them by updating `wake.txt`. `due.mjs` makes sure it happens only once. If Claude's run never comes, the clock does it alone.
- **What needs Claude.** Expert picks, public betting and hot hands (`extras.json`) and Claude's $100 bets (`claude-picks.json`) come from Claude's scheduled runs. Everything else keeps going without them.
- **When something breaks.** A part that fails does not stop the site. `health.mjs` writes it down, the page shows a yellow note, and "How it works" lists how old everything is.
- **New versions of the page** are tested in Chrome's and Safari's engines first (`tests/`). If a test fails, visitors keep the last good version.

## What each file does

- `index.html`, `js/`, `teams.js`, `engine.js`: the page. `js/board.js` holds the thinking, `engine.js` the pricing.
- `update.mjs` odds, `players.mjs` box scores, injuries and weather, `model.mjs` and `props/` projections, `kalshi.mjs` Kalshi prices, `more.mjs` halves, quarters, team totals, other sports, futures and DraftKings props, `futures.mjs` DraftKings futures, `past-lines.mjs` closing lines of finished games, `push.mjs` phone alerts.
- `grade.mjs` writes down the top 10 and every fair price each morning and settles them (`board-log.json`). `paper.mjs` does the same for Claude's bets. `settle.mjs` is the shared grading.
- `props/retrain.py` refits the player models every week and keeps a new one only if it tests at least as well.
- `tests/history/` holds the tests on past seasons. `research/` collects past prices for them.

## How good is it?

On 9,296 college football games (2006 to 2019), bets this method priced at 3% or more earned about 5%, give or take 3. Bets under 2% broke even. The win chances were accurate. The closing prices in that test are kinder than real life, and pro football, basketball and hockey are not tested yet. On 42,481 soccer matches the same bets lost about 4%, give or take 4, so soccer is never called good. On 86,981 Kalshi player prices (`research/blend.py`), Kalshi was about as good as any mix with our own numbers, so props use 30% ours in the NBA, none in the NFL and 20% for hockey and first touchdowns, which are untested. The projections alone have not beaten the sportsbooks.

## Phone alerts
The bell on the page signs a phone up. The phone's address is locked so only `push.mjs` can open it, then arrives as a GitHub issue or a line in `phones.txt`. The site's key for this is worked out from `ODDS_API_KEY`, so if that secret changes, every phone has to sign up again.

## Same-game parlays
`js/sgp.js` holds how bets move together, measured by `tests/history/sgp.py`.

## Score projections
`props/games.py` rates teams from past scores and, through `props/lines.py`, from past closing lines. `tests/history/projections.py` sets the weights and tests them on the latest seasons. Average miss before and after, against the closing line: NFL 9.75, 9.69 (line 9.53). NBA 11.20, 11.14 (11.00). College football 12.70, 12.52 (11.82). College basketball 10.40, 9.69 (9.32). Hockey and the Premier League about match the closing odds. None of them beats the line.

## The clock
`kalshi.yml` runs start each other. `watch.yml` is a second chain that checks the first every 5 minutes and restarts it if it stopped, and each `kalshi.yml` run restarts the watcher if that stopped. Every push checks too.
