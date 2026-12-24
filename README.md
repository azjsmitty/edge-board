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

- It refreshes around 7:47 AM Denver time in winter and 8:47 AM in summer. GitHub can start it late. Change the time in `.github/workflows/refresh.yml` (it is in UTC).
- The free odds plan has 500 credits a month. The updater spreads them out, so on some days a sport keeps yesterday's odds. The site shows how old each sport's odds are.
- While someone has the page open, these update every 2 minutes: live scores and DraftKings' current lines (ESPN's public scoreboard), live win chances (Polymarket's public price feed), the Live top 10, the price checker and how the locks are doing. If a line has moved since the morning odds, that bet is flagged and dropped from the top 10.
- FanDuel and the other books come from The Odds API once every morning. The price to beat next to each bet updates every 2 minutes and uses no credits. Faster updates for those need a paid odds plan.
- ESPN does not promise to keep its feed open. If a live feed stops, the rest of the site keeps working.
- Expert picks, public betting and hot hands come from `extras.json`. When a new one is saved, the site adds it without using odds credits. Without it, everything else keeps working.
- If a refresh fails, the site keeps its last odds and GitHub emails you.
- Prices are snapshots and no bet is safe. The scoring has not been tested on past seasons.
- `model.mjs` rates every team from this season's scores (ESPN, no key) and projects each game. It tests itself on past games and logs its real record.
- Kalshi prices come from its public market data through `kalshi.mjs` about every 10 minutes (no account, key or credits) and sit on the `live` branch.
- The page has four tabs: Games, Picks, Props and Record. Team colors and short names are in `teams.js`. Teams that are not listed there take theirs from ESPN.
- My bets are saved in each visitor's own browser and never sent anywhere. The page settles them from ESPN's final scores and box scores.
- `data.json` keeps each line from the last refresh under `was`, so the page can show what changed.
