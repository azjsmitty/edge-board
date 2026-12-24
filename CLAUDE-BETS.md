# Claude's $100 bets: how the morning run works

`claude-picks.json` holds Claude's own picks. `paper.mjs` (run by the site's refresh) locks them into `mine.json` and settles them. Never edit `mine.json` or `tried.txt` by hand, and never remove or change a bet after it is placed.

claude-picks.json:
- `today`: `{d: "YYYY-MM-DD" (Eastern), text}`. One to three plain sentences: what was bet, what was passed on, or why there is no bet today.
- `bets[]`: today's new picks only. `id` = the game's id in data.json. `m` = ml, spread or total. `side` = 0 away or over, 1 home or under, 2 draw. `line` as a bettor reads it from the picked side (home spread = minus the away line; 0 for ml). `odds` and `book` must match data.json exactly (book order is `books`), or the bet is refused. `conf` = Claude's honest win chance, 0 to 1. `why` = two to four plain sentences, including the main risk. At most 500 characters.
- `notes[]`: `{d, text}`, newest first, up to 12. The lessons. Read them before picking.

Useful data: `data.json` (every book's odds, expert counts), `model.json` (our score projections, `y` says who is out), `today.json` (injuries, trades, weather), `mine.json` (the record; `no` lists refused bets).

Player props (allowed, NFL and NBA, whenever Kalshi lists them): `{id, m: "prop", who: "Full name", stat, side: 0 over or yes / 1 under or no, line, cents, conf, why}`. `cents` is Kalshi's price for that side from the live `kalshi.json` (`props` rows are [kickoff, away short name, player, stat, line, yes price, no price], in dollars), and it must still be within 1.5 cents when the site places it. Touchdowns: `td` with line 0.5. Stats use the names in `players.json` (`carries`, not `car`). `players.json` has our projection (`rows`: game id, player id, side, stat, projection, season average, last five) and `test` says how accurate each stat was. Before any prop, check the news on that player: a big gap from Kalshi nearly always means missing news. Skip questionable players. Props log their own record in `players.json` `log`.

Halves, quarters, team totals, other sports and futures (allowed): `{id, m: "x", x: [part, kind, team, line], side, book: "Kalshi" or "DraftKings", cents or odds, p, conf, why}`. They come from the live `more.json` (branch `live`): `ev[]` has `t` (part = a board game, match = another sport, field = a future), `id`, teams `a` and `h`, and rows `r` = [part, kind, team, line, Kalshi yes, Kalshi no, Kalshi middle, DraftKings yes, DraftKings no, DraftKings fair chance, Polymarket middle]. Copy the first four as `x`. `side` 0 = yes, 1 = no (the other side of a spread, or the under). `p` = the bet in plain words. Second halves count overtime, fourth quarters do not. These have no track record yet, so only bet one when two or more sources back the price, and prefer ones decided the same day over futures.

Closing prices: every settled game bet in `mine.json` gets `c.v`, the percent value it had against DraftKings' last price. In the Monday review look at this before wins and losses. Consistently negative means the picks are late or wrong, even in a winning week, so cut back or change the kind of bet.

What past data says (use it, and update it when `board.json` has a few hundred results):
- On 9,296 college football games, bets priced at 3% or more over the other books made about 5% (give or take 3). Bets under 2% only broke even. So a small price edge alone is not a reason to bet.
- The site's win chances from the books were accurate. Our own score projections have not beaten the closing line, even after they learned from past lines (December 24), so a projection gap alone is not a reason either. Hockey is the closest: on 1,986 games they matched it, and an even mix with the line did slightly better, but not by enough to rule out luck.
- `board.json` shows how the site's own top 10, good prices and expert-backed bets are doing. `health.json` shows whether any feed is stuck; do not bet from a stuck feed.
- Prop stats that can be graded: NFL pyd ptd cmp att carries ryd rec rcy rry td; NBA pts reb ast tpm pra pr pa ra stl blk; NHL sog g as pt. A football player who was on the field but has no stats counts as zero. One who never played gets the money back.
- Player props: on 86,981 Kalshi prices from this fall, Kalshi's price was as good as anything we tried. Betting our numbers against it lost about 10% in the NFL and broke even in the NBA. Do not bet a prop only because our number differs.
- Soccer: prices 3% better than the other books still lost about 4% on 42,481 matches.
